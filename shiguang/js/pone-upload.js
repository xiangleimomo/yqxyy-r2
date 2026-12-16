import { getClient, currentUser } from './store.js';
export const MAX_PONE_FILE = 1024 ** 3;
export async function uploadPone(file, onProgress = () => {}) {
  if (!file.size || file.size > MAX_PONE_FILE) throw new Error('单文件最大 1 GiB。');
  if (!/^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp3|mp4|x-m4a|aac|flac|x-flac|wav|x-wav|ogg|webm))$/.test(file.type)) throw new Error('请选择支持的图片、视频或 MP3、M4A、FLAC、WAV、OGG 音频文件。');
  const client = getClient();
  if (!client || !currentUser()) throw new Error('请先登录收藏馆再上传文件。');
  const { data, error } = await client.auth.getSession();
  if (error || !data.session) throw new Error('登录已失效，请重新登录。');
  const { APP_CONFIG } = await import('/shiguang/config.js');
  const body = new FormData(); body.append('files[]', file);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${APP_CONFIG.supabaseUrl}/functions/v1/shiguang-pone-upload`);
    xhr.setRequestHeader('Authorization', `Bearer ${data.session.access_token}`);
    xhr.setRequestHeader('apikey', APP_CONFIG.supabasePublishableKey);
    xhr.timeout = 140000;
    xhr.upload.onprogress = event => { if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100)); };
    xhr.onload = () => {
      try { const result = JSON.parse(xhr.responseText); if (xhr.status !== 200 || !/^https:\/\/u\.pone\.rs\//.test(result.url || '')) throw new Error(result.error || '上传失败。'); resolve(result.url); }
      catch (error) { reject(error); }
    };
    xhr.onerror = () => reject(new Error('上传连接中断，请检查网络后重试。'));
    xhr.ontimeout = () => reject(new Error('上传超时，请重试或压缩视频后上传。'));
    xhr.send(body);
  });
}
