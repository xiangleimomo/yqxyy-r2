import '/js/supabase-config.js';
const config = window.STORYFOX_SUPABASE;
if (!config?.url || !config?.publishableKey) throw new Error('统一账户服务未配置');
export const APP_CONFIG = Object.freeze({ supabaseUrl: config.url, supabasePublishableKey: config.publishableKey });
