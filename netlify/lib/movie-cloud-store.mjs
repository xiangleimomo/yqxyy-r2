import { getDeployStore } from '@netlify/blobs';
// A separate store for this deployment: previews cannot alter existing website data.
export const movieCloudStore = () => getDeployStore({ name: 'movie-cloud-v1', consistency: 'strong' });
