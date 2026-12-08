import { movieCloudStore } from '../lib/movie-cloud-store.mjs';
import { createMovieCloudApi } from '../lib/movie-cloud-service.mjs';
import { json } from '../lib/movie-cloud-core.mjs';

export default async (request, context) => {
  try {
    return await createMovieCloudApi({
      store: movieCloudStore(),
      dispatch: async payload => {
        const { id } = context?.deploy || {}, { name } = context?.site || {};
        if (!/^[a-f0-9]{24}$/.test(id || '') || !/^[a-z0-9-]+$/.test(name || '')) throw new Error('Deployment context is unavailable');
        const deployUrl = `https://${id}--${name}.netlify.app`;
        const response = await fetch(new URL('/.netlify/functions/movie-cloud-worker', deployUrl), {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload), redirect: 'error', signal: AbortSignal.timeout(8000),
        });
        if (response.status !== 202) throw new Error('Background task was not accepted');
      },
    })(request);
  } catch {
    return json({ message: '�ƶ˽���������ʱ�����ã��뷵��ԭ����ҳ��' }, 503);
  }
};
export const config = { rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 40 } };
