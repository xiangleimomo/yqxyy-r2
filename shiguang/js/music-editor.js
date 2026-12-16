import { simplified } from './chinese.js';
import { uploadPone } from './pone-upload.js';
import { readMusicTags } from './music-tags.js';
import { escapeHTML as esc } from './model.js';
export function setupMusicEditor() {
  let version=0,busy=false;
  const form=document.querySelector('#entry-form');
  const $=s=>document.querySelector(s);
  const section=document.createElement('section');section.id='music-editor';section.hidden=true;
  section.innerHTML=`<div class="travel-upload-group"><h3>上传音乐文件</h3><input id="music-file" type="file" accept="audio/*,.mp3,.m4a,.flac,.wav,.ogg"><p>音乐上传至 pone，自动填入播放链接。单文件最大 1 GiB；约 130 秒超时，大文件受网速影响。音乐文件使用公开链接。</p><p id="music-upload-status" role="status"></p></div><label class="field">导入歌词文件（LRC / TXT）<input id="music-lrc-file" type="file" accept=".lrc,.txt,text/plain"><small>导入后保存歌曲，播放时优先使用自己的歌词。</small></label><label class="field">搜索音乐资料<input id="music-query" type="search" maxlength="160" placeholder="输入歌名和歌手"></label><button type="button" id="music-search" class="button">匹配音乐资料</button><p id="music-search-status" role="status"></p><div id="music-results"></div><p class="movie-credit">资料来自 iTunes。只匹配资料，播放使用你自己上传的文件。</p>`;
  $('#entry-extra-fields').after(section);
  $('#music-lrc-file').addEventListener('change', async event => {
    const file=event.target.files?.[0],token=version;if(!file)return;
    try {if(file.size>20000)throw Error('歌词文件过大，请使用 10 KB 左右的歌词文件。');
      const text=simplified(await file.text());if(token!==version)return;
      if(text.length>6000||new TextEncoder().encode(text).length>10000)throw Error('歌词最多 6000 字且不超过 10 KB。');
      if(text.includes('�'))throw Error('歌词编码无法识别，请将文件另存为 UTF-8 后导入。');
      form.elements.meta_lyrics.value=text;$('#music-upload-status').textContent='歌词已导入，保存歌曲后生效。';
    }catch(error){if(token===version)$('#music-upload-status').textContent=error.message;}finally{event.target.value='';}
  });
  $('#music-file').addEventListener('change',async event=>{
    const file=event.target.files?.[0];if(!file||busy)return;
    const token=version;busy=true;$('#music-file').disabled=true;
    try {
      const tags=await readMusicTags(file);if(token!==version)return;
      if(!form.elements.title.value)form.elements.title.value=(tags.title||file.name.replace(/\.[^.]+$/,'')).slice(0,160);
      if(tags.artist&&!form.elements.creator.value)form.elements.creator.value=tags.artist.slice(0,120);
      if(tags.album&&!form.elements.meta_album.value)form.elements.meta_album.value=tags.album.slice(0,160);
      $('#music-query').value=[form.elements.title.value,form.elements.creator.value].filter(Boolean).join(' ').slice(0,160);
      const url=await uploadPone(file,percent=>{if(token===version)$('#music-upload-status').textContent=`上传中 ${percent}%${percent===100?'，正在获取链接…':''}`;});
      if(token!==version)return;form.elements.meta_audio_url.value=url;$('#music-upload-status').textContent='上传成功，点击“好好收藏”保存。';
    }catch(error){if(token===version)$('#music-upload-status').textContent=error.message;}
    finally{if(token===version){busy=false;$('#music-file').disabled=false;$('#music-file').value='';}}
  });
  $('#music-search').addEventListener('click',async()=>{
    const token=version,q=$('#music-query').value.trim();if(!q)return;
    $('#music-search').disabled=true;$('#music-results').replaceChildren();$('#music-search-status').textContent='正在查找音乐资料…';
    try {
      const r=await fetch(`/.netlify/functions/shiguang-music?q=${encodeURIComponent(q)}`,{signal:AbortSignal.timeout(20000)}),items=await r.json();
      if(token!==version)return;if(!r.ok||!Array.isArray(items))throw Error(items.error||'搜索失败。');
      $('#music-search-status').textContent=items.length?'选择正确版本，自动填写歌名、歌手、专辑和封面。':'没有找到，可修改关键词或手动填写。';
      items.forEach(item=>{const button=document.createElement('button');button.type='button';button.className='movie-result';button.innerHTML=`${item.cover?`<img src="${esc(item.cover)}" alt="专辑封面" loading="lazy">`:''}<span><strong>${esc(item.title)}</strong><small>${esc(item.artist)} · ${esc(item.album)}</small></span>`;button.onclick=()=>{form.elements.title.value=item.title;form.elements.creator.value=item.artist;form.elements.meta_album.value=item.album;if(item.cover)form.elements.image_url.value=item.cover;if(item.source)form.elements.source_url.value=item.source;$('#music-search-status').textContent='资料已填入，音乐文件链接保持不变。';};$('#music-results').append(button);});
    }catch(error){if(token===version)$('#music-search-status').textContent=error.message;}
    finally{if(token===version)$('#music-search').disabled=false;}
  });
  return {busy:()=>busy,reset(enabled){version++;busy=false;section.hidden=!enabled;$('#music-file').disabled=false;$('#music-file').value='';$('#music-search').disabled=false;$('#music-results').replaceChildren();$('#music-upload-status').textContent='';$('#music-search-status').textContent='';$('#music-query').value=enabled?form.elements.title.value:'';}};
}
