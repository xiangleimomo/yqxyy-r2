import { movieCloudStore } from '../lib/movie-cloud-store.mjs';
import { createMovieCloudWorker } from '../lib/movie-cloud-service.mjs';
import { resolveMovieCloud } from '../lib/movie-cloud-browser.mjs';

export default async request => {
  if (request.method !== 'POST') return;
  const body = await request.text();
  if (body.length > 512) return;
  let payload;
  try { payload = JSON.parse(body); } catch { return; }
  await createMovieCloudWorker({ store: movieCloudStore(), resolve: resolveMovieCloud })(payload);
};
export const config = { background: true };
