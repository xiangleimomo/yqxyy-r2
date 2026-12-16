import { Converter } from './vendor/opencc-t2cn.js';
const convert = Converter({ from: 'hk', to: 'cn' });
export const simplified = value => convert(String(value ?? ''));
export function simplifyMusic(entry) {
  if (entry.kind !== 'music') return entry;
  return { ...entry, title: simplified(entry.title), creator: simplified(entry.creator), metadata: { ...entry.metadata, album: simplified(entry.metadata?.album), ...(entry.metadata?.lyrics ? { lyrics: simplified(entry.metadata.lyrics) } : {}) } };
}
export function simplifyLyrics(data) {
  return { ...data, ...(data.syncedLyrics ? { syncedLyrics: simplified(data.syncedLyrics) } : {}), ...(data.plainLyrics ? { plainLyrics: simplified(data.plainLyrics) } : {}) };
}
