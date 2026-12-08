import { movieCloudStore } from '../lib/movie-cloud-store.mjs';
import { createMovieCloudApi } from '../lib/movie-cloud-service.mjs';
import { json } from '../lib/movie-cloud-core.mjs';

export default async request => {
  try {
    return await createMovieCloudApi({ store: movieCloudStore() })(request);
  } catch {
    return json({ message: '云端解析服务暂时不可用，请返回原播放页。' }, 503);
  }
};
export const config = { rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 40 } };
