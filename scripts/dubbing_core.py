# Shared FFmpeg and Groq helpers for the cloud worker.
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import time
import urllib.error
import urllib.request
import uuid

def ffmpeg():
    custom = os.environ.get('FFMPEG_EXE')
    if custom:
        return custom
    found = shutil.which('ffmpeg')
    if found:
        return found
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        raise ValueError('未找到 FFmpeg，请运行 install.bat')

def run_ff(args, timeout=900):
    return subprocess.run([ffmpeg(), '-hide_banner', '-nostdin', '-protocol_whitelist', 'file,pipe', *map(str, args)],
                          capture_output=True, timeout=timeout,
                          creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))

def inspect_video(path):
    result = run_ff(['-i', path], timeout=60)
    info = result.stderr.decode('utf-8', 'replace')
    duration = re.search(r'Duration: (\d+):(\d+):(\d+(?:\.\d+)?)', info)
    if not duration or 'Video:' not in info:
        raise ValueError('文件不是可读取的有时长视频，或 MP4 已损坏')
    h, m, s = map(float, duration.groups())
    return {'duration': h * 3600 + m * 60 + s, 'audio': 'Audio:' in info}

def frame(path, at):
    r = run_ff(['-ss', at, '-i', path, '-map', '0:v:0', '-frames:v', '1',
                '-vf', 'scale=64:36,format=gray', '-f', 'rawvideo', '-'], timeout=60)
    if r.returncode or len(r.stdout) != 64 * 36:
        return None
    return r.stdout

def recognize(path, prompt='', on_retry=None):
    key = load_key()
    boundary = '----Subtitle' + uuid.uuid4().hex
    parts = []
    fields = [('model', MODEL), ('language', 'en'), ('response_format', 'verbose_json'),
              ('timestamp_granularities[]', 'word'), ('timestamp_granularities[]', 'segment'),
              ('temperature', '0')]
    if prompt:
        fields.append(('prompt', prompt[:800]))
    for name, val in fields:
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{val}\r\n'.encode())
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="speech.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode())
    parts.append(Path(path).read_bytes())
    parts.append(f'\r\n--{boundary}--\r\n'.encode())
    body = b''.join(parts)
    if len(body) >= 24_000_000:
        raise ValueError('音频分段过大，超过本工具的 24 MB 安全上限')
    for attempt in range(4):
        request = urllib.request.Request('https://api.groq.com/openai/v1/audio/transcriptions', data=body,
            headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'multipart/form-data; boundary=' + boundary})
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                result = json.load(response)
            if not isinstance(result, dict) or not isinstance(result.get('segments'), list):
                raise ValueError('云端响应缺少 segments，尚未保存分段，请重试')
            return result
        except urllib.error.HTTPError as e:
            if e.code not in (408, 429, 500, 502, 503, 504) or attempt == 3:
                # Never log request headers, key, or a server response that could echo them.
                raise ValueError(f'Groq 请求失败 HTTP {e.code}。401：检查 Key；413：文件限制；429：额度或速率限制') from None
            try:
                delay = float(e.headers.get('Retry-After', 2 ** (attempt+1)))
            except ValueError:
                delay = 2 ** (attempt+1)
            if delay > 60:
                raise ValueError(f'Groq 要求等待约 {math.ceil(delay)} 秒；请稍后点击重试，已完成分段会保留') from None
        except (urllib.error.URLError, TimeoutError):
            if attempt == 3:
                raise ValueError('连接 Groq 超时或网络异常，请检查网络后重试；已完成分段会保留') from None
            delay = 2 ** (attempt+1)
        if on_retry:
            on_retry(attempt+1, max(1, delay))
        time.sleep(max(1, delay))

def split_words(words):
    cues, group = [], []
    def flush():
        if group:
            cues.append({'start': round(float(group[0]['start']), 3),
                         'end': round(float(group[-1]['end']), 3),
                         'text': ' '.join(w['word'].strip() for w in group).strip()})
            group.clear()
    for w in words:
        if float(w['end']) <= float(w['start']) or not w['word'].strip():
            continue
        if group and (float(w['start']) - float(group[-1]['end']) > .7 or
                      float(w['end']) - float(group[0]['start']) > 6 or len(group) >= 14):
            flush()
        group.append(w)
        if re.search(r'[.!?][\"\')]*$', w['word']):
            flush()
    flush()
    # Whisper word endpoints can overlap slightly; ensure valid editable cues.
    for i in range(len(cues)-1):
        cues[i]['end'] = min(cues[i]['end'], cues[i+1]['start'])
    return [c for c in cues if c['end'] > c['start']]

def validate_cues(cues, duration):
    if not isinstance(cues, list) or len(cues) > 100000:
        raise ValueError('字幕格式错误或行数过多')
    out, last = [], 0.0
    for i, cue in enumerate(cues):
        start, end = float(cue['start']), float(cue['end'])
        text = str(cue['text']).strip().replace('-->', '→')
        if not all(math.isfinite(v) for v in (start, end)) or start < 0 or end <= start or end > duration + .05:
            raise ValueError(f'第 {i+1} 行时间无效：需在视频范围内且结束大于开始')
        if start < last - .001:
            raise ValueError(f'第 {i+1} 行与前一行重叠，请调整时间')
        if not text or len(text) > 10000:
            raise ValueError(f'第 {i+1} 行文字为空或过长')
        out.append({'start': round(start, 3), 'end': round(end, 3), 'text': text})
        last = end
    return out

def stamp(seconds, separator=','):
    n = round(seconds * 1000)
    h, n = divmod(n, 3600000)
    m, n = divmod(n, 60000)
    s, ms = divmod(n, 1000)
    return f'{h:02}:{m:02}:{s:02}{separator}{ms:03}'
ROOT = Path(__file__).resolve().parent
MODEL = 'whisper-large-v3'
def load_key():
    key = os.environ.get('GROQ_API_KEY', '').strip()
    if not key:
        raise ValueError('GitHub Secrets 未配置 GROQ_API_KEY')
    return key
