const NERO='little-fox-nero-the-talking-dog-fs0183';
export const TARGETED_SERIES=Object.freeze({'three-kingdoms':'FS0182',[NERO]:'FS0183'});
export function isNeroHint(hint){return hint.seriesId===NERO;}
export async function verifyNeroPublicPlayback(hint,http){
  if(!isNeroHint(hint)||hint.officialSeriesId!=='FS0183'||!/^C\d{7}$/.test(hint.contentId))
    throw Error('Nero episode identity is not verified');
  const url='https://www.littlefox.com/en/readers/detail_v2/'+hint.contentId;
  const response=await http(url,{
    method:'POST', redirect:'error',
    headers:{'X-Requested-With':'XMLHttpRequest'},
    body:new URLSearchParams({fc_id:hint.contentId,fs_id:'FS0183'})
  });
  const data=await response.json(), episode=data?.rs;
  if(episode?.FC_ID!==hint.contentId||episode?.FS_ID!=='FS0183')
    throw Error('Official Nero episode metadata does not match series and C-ID');
  return {publicPlayback:episode.FREE_YN==='Y',title:String(episode.CONT_TITLE||'')};
}
export async function verifyNeroOfficialCatalog(hint,http){
  if(!isNeroHint(hint)||hint.officialSeriesId!=='FS0183'||!/^C\d{7}$/.test(hint.contentId))
    throw Error('Nero episode identity is not verified');
  const r=await http('https://www.littlefox.com/en/readers/contents_list_v2/FS0183',{redirect:'error'});
  const rows=(await r.text()).match(/<dd\b[^>]*>/gi)||[];
  const read=(tag,name)=>tag.match(new RegExp('\\b'+name+'\\s*=\\s*["\']([^"\']*)["\']','i'))?.[1];
  const matched=rows.filter(tag=>read(tag,'data-fcid')===hint.contentId);
  if(matched.length!==1 || Number(read(matched[0],'data-idx'))!==hint.episodeNumber)
    throw Error('Official Nero catalog C-ID or absolute episode number does not match hint');
  const date=read(matched[0],'data-opendate');
  if(date&&date!==String(hint.releaseDate).replaceAll('-',''))
    throw Error('Official Nero release date does not match hint');
  return {seriesEpisodeNumber:hint.episodeNumber,contentId:hint.contentId};
}
