import { DEMO_ENTRIES } from './demo.js';
import { KINDS, normalizeProfile, safeURL } from './model.js';

const STORAGE_KEY = 'shiguang.archive.v1';
const PROFILE_KEY = 'shiguang.profile.v1';
export const PRIVATE_BUCKET = 'archive-photos';
let client = null;
let user = null;
let config = null;

export function currentUser() { return user; }
export function cloudConfigured() { return Boolean(client); }
export function getClient() { return client; }

export async function initialize(onAuthChange) {
  try {
    const { APP_CONFIG } = await import('/shiguang/config.js');
    config = APP_CONFIG;
    if (!config.supabaseUrl || !config.supabasePublishableKey) throw new Error('统一账号配置缺失。');
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/+esm');
    client = createClient(config.supabaseUrl, config.supabasePublishableKey, {
      auth: { detectSessionInUrl: false, persistSession: true, autoRefreshToken: true, storageKey: `sb-${new URL(config.supabaseUrl).hostname.split('.')[0]}-auth-token` }
    });
    client.auth.onAuthStateChange((event, session) => {
      user = session?.user || null;
      // Supabase auth callbacks must finish before other client requests run.
      setTimeout(() => onAuthChange(event, user), 0);
    });
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    user = data.session?.user || null;
  } catch (error) {
    throw new Error('账户服务暂时无法连接，请稍后刷新。你的本机收藏仍然保留。', { cause: error });
  }
}

function readLocal() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return structuredClone(DEMO_ENTRIES);
  try {
    const records = JSON.parse(raw);
    if (!Array.isArray(records)) throw new Error();
    return records.filter(record => record && typeof record.id === 'string' && typeof record.title === 'string' && Object.hasOwn(KINDS, record.kind))
      .map(record => ({ ...record, created_at: String(record.created_at || ''), notes: String(record.notes || ''), creator: String(record.creator || ''), image_url: safeURL(record.image_url), local_photo: safeURL(record.local_photo, { allowData: true }) }));
  } catch { throw new Error('本机收藏暂时无法读取。原始记录仍保留，请先导出备份。'); }
}

function writeLocal(records) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); }
  catch { throw new Error('本机存储空间不足或被浏览器禁用。这次修改没有保存，请导出备份后重试。'); }
}

export async function listEntries() {
  if (!user) return readLocal();
  const { data, error } = await client.from('entries').select('*').order('created_at', { ascending: false });
  if (error) throw new Error('收藏加载失败，请检查网络后重试。', { cause: error });
  // photo_path is the durable identifier; signed URLs never enter the database.
  return Promise.all(data.map(async record => {
    if (!record.photo_path) return record;
    const { data: photo } = await client.storage.from(PRIVATE_BUCKET).createSignedUrl(record.photo_path, 3600);
    return { ...record, signed_photo: photo?.signedUrl || '' };
  }));
}

export async function saveEntry(entry, { id, photoBlob = null, oldPhotoPath = null, removePhoto = false, localPhoto = '' } = {}) {
  if (!user) {
    const records = readLocal();
    const existing = records.find(record => record.id === id);
    const record = { ...existing, ...entry, id: id || crypto.randomUUID(), created_at: existing?.created_at || new Date().toISOString(), local_photo: removePhoto ? '' : localPhoto || existing?.local_photo || '', photo_path: null };
    writeLocal(existing ? records.map(item => item.id === id ? record : item) : [record, ...records]);
    return record;
  }
  const ownerId = user.id;
  let photoPath = removePhoto ? null : oldPhotoPath;
  let uploadedPath = null;
  const recordId = id || crypto.randomUUID();
  if (photoBlob) {
    uploadedPath = `${ownerId}/${recordId}/${crypto.randomUUID()}.jpg`;
    const { error } = await client.storage.from(PRIVATE_BUCKET).upload(uploadedPath, photoBlob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw new Error('照片上传失败，这条收藏还没有保存。请重试。', { cause: error });
    photoPath = uploadedPath;
  }
  if (user?.id !== ownerId) throw new Error('账户已切换，请重新打开编辑。');
  const payload = { ...entry, photo_path: photoPath, user_id: ownerId };
  const request = id ? client.from('entries').update(payload).eq('id', id).eq('user_id', ownerId) : client.from('entries').insert({ ...payload, id: recordId });
  const { data, error } = await request.select().single();
  if (error) {
    if (uploadedPath) await client.storage.from(PRIVATE_BUCKET).remove([uploadedPath]);
    throw new Error('收藏保存失败。输入的内容仍在，请稍后重试。', { cause: error });
  }
  if (oldPhotoPath && oldPhotoPath !== photoPath) await client.storage.from(PRIVATE_BUCKET).remove([oldPhotoPath]);
  return data;
}

export async function deleteEntry(entry) {
  if (!user) { writeLocal(readLocal().filter(record => record.id !== entry.id)); return; }
  const { error } = await client.from('entries').delete().eq('id', entry.id).eq('user_id', user.id);
  if (error) throw new Error('移除失败，收藏仍然保留，请重试。', { cause: error });
  if (entry.photo_path) await client.storage.from(PRIVATE_BUCKET).remove([entry.photo_path]);
}

export async function toggleFavorite(entry) {
  if (!user) {
    writeLocal(readLocal().map(record => record.id === entry.id ? { ...record, favorite: !entry.favorite } : record));
    return;
  }
  const { error } = await client.from('entries').update({ favorite: !entry.favorite }).eq('id', entry.id).eq('user_id', user.id);
  if (error) throw new Error('暂时没有保存成功，请重试。', { cause: error });
}

export const DEFAULT_PROFILE = { display_name: '拾光的人', bio: '一路收藏美好的瞬间、故事和风景。', handle: null, location: '', avatar_url: '', banner_url: '', signatures: {}, discoverable: false };

export async function getProfile() {
  if (!user) {
    try { return { ...DEFAULT_PROFILE, ...JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}') }; }
    catch { return { ...DEFAULT_PROFILE }; }
  }
  const { data, error } = await client.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) throw new Error('个人资料加载失败，请重试。', { cause: error });
  const profile = { ...DEFAULT_PROFILE, ...data, display_name: data?.display_name || user.user_metadata?.display_name || DEFAULT_PROFILE.display_name };
  for (const slot of ['avatar', 'banner']) {
    if (!profile[`${slot}_path`]) continue;
    const { data: photo } = await client.storage.from(PRIVATE_BUCKET).createSignedUrl(profile[`${slot}_path`], 3600);
    profile[`signed_${slot}`] = photo?.signedUrl || '';
  }
  return profile;
}

export async function saveProfile(input, { photos = {} } = {}) {
  const profile = normalizeProfile(input);
  if (!user) {
    const previous = await getProfile();
    const next = { ...previous, ...profile };
    for (const slot of ['avatar', 'banner']) if (photos[slot]) next[`${slot}_local`] = photos[slot].dataURL;
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(next)); }
    catch { throw new Error('个人资料没有保存成功，请检查浏览器存储空间。'); }
    return;
  }
  const ownerId = user.id;
  const previous = await getProfile();
  const uploaded = [];
  try {
    for (const slot of ['avatar', 'banner']) {
      if (!photos[slot]) continue;
      const path = `${ownerId}/profile/${slot}-${crypto.randomUUID()}.jpg`;
      const { error } = await client.storage.from(PRIVATE_BUCKET).upload(path, photos[slot].blob, { contentType: 'image/jpeg', upsert: false });
      if (error) throw error;
      uploaded.push(path);
      profile[`${slot}_path`] = path;
      profile[`${slot}_url`] = '';
    }
    if (user?.id !== ownerId) throw new Error('账户已切换，请重新打开资料编辑。');
    for (const slot of ['avatar', 'banner']) if (profile[`${slot}_url`] && profile[`${slot}_url`] !== previous[`${slot}_url`]) profile[`${slot}_path`] = null;
    const { error } = await client.from('profiles').upsert({ ...profile, id: ownerId });
    if (error) throw error;
    for (const slot of ['avatar', 'banner']) if (Object.hasOwn(profile, `${slot}_path`) && previous[`${slot}_path`] && previous[`${slot}_path`] !== profile[`${slot}_path`]) await client.storage.from(PRIVATE_BUCKET).remove([previous[`${slot}_path`]]);
  } catch (error) {
    if (uploaded.length) await client.storage.from(PRIVATE_BUCKET).remove(uploaded);
    throw new Error(error.code === '23505' ? '这个用户名已经被使用，请换一个。' : '个人资料没有保存成功，请重试。', { cause: error });
  }
}

export async function socialSummary() {
  if (!user) return { followers: 0, following: 0 };
  const { data, error } = await client.from('follows').select('follower_id,following_id');
  if (error) throw new Error('关注信息加载失败。', { cause: error });
  return { followers: data.filter(row => row.following_id === user.id).length, following: data.filter(row => row.follower_id === user.id).length };
}

export async function discoverPeople(query = '') {
  if (!user) return [];
  const { data, error } = await client.from('profiles').select('id,display_name,handle,bio,location,avatar_url').eq('discoverable', true).neq('id', user.id).order('display_name').limit(100);
  if (error) throw new Error('暂时无法查找用户，请重试。', { cause: error });
  const { data: follows, error: followError } = await client.from('follows').select('following_id').eq('follower_id', user.id);
  if (followError) throw new Error('关注状态暂时无法加载。', { cause: followError });
  const followed = new Set(follows.map(row => row.following_id));
  const needle = query.trim().toLocaleLowerCase();
  return data.filter(row => `${row.display_name} ${row.handle || ''} ${row.bio}`.toLocaleLowerCase().includes(needle)).map(row => ({ ...row, followed: followed.has(row.id) }));
}

export async function followPerson(id, following) {
  if (!user) throw new Error('请先登录。');
  const request = following ? client.from('follows').insert({ follower_id: user.id, following_id: id }) : client.from('follows').delete().eq('follower_id', user.id).eq('following_id', id);
  const { error } = await request;
  if (error) throw new Error('关注设置没有保存，请重试。', { cause: error });
}
