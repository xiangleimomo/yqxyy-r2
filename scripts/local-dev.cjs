const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
process.chdir(root);
if (fs.existsSync('.env')) process.loadEnvFile('.env');
const requiredR2 = ['R2_ENDPOINT', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'];
const missingR2 = requiredR2.filter(name => !process.env[name]);
if (missingR2.length) {
  console.warn('缺少 R2 本地环境变量：' + missingR2.join(', ') + '。本机预览将尝试从公开 R2 只读加载影视及课程目录；管理上传仍不可用。');
}
require('./build-static.cjs');
let timer;
const rebuild = () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { delete require.cache[require.resolve('./build-static.cjs')]; require('./build-static.cjs'); }
    catch (error) { console.error('预览构建失败：', error.message); }
  }, 250);
};
const watchers = ['assets', 'css', 'js', 'arcade', 'source-lab', 'netlify'].map(name => fs.watch(name, { recursive: true }, rebuild));
watchers.push(fs.watch(root, (_, name) => { if (name === 'index.html') rebuild(); }));
// Keep local CLI state and Deno cache inside the ignored project directory.
const child = spawn(process.execPath, [path.join(root, 'node_modules/netlify-cli/bin/run.js'), 'dev', '--framework', '#static', '--dir', 'dist', '--port', '8888', '--no-open'], {
  cwd: root, stdio: 'inherit', env: { ...process.env, YQX_LOCAL_PUBLIC_READ: missingR2.length?'1':'0', APPDATA: path.join(root, '.netlify/cli-profile'), DENO_DIR: path.join(root, '.netlify/deno-cache') }
});
let probing = false;
const probe = setInterval(async () => {
  if (probing) return;
  probing = true;
  try {
    const response = await fetch('http://localhost:8888/', { signal: AbortSignal.timeout(2000) });
    if (response.ok) { clearInterval(probe); console.log('LOCAL_PREVIEW_READY http://localhost:8888'); }
    await response.body?.cancel();
  } catch {} finally { probing = false; }
}, 1500);
const cleanup = () => { clearInterval(probe); clearTimeout(timer); watchers.forEach(w => w.close()); };
child.on('error', error => { console.error(error.message); cleanup(); process.exitCode = 1; });
child.on('exit', code => { cleanup(); process.exitCode = code ?? 1; });
process.on('SIGINT', () => { cleanup(); child.kill('SIGINT'); });
process.on('SIGTERM', () => { cleanup(); child.kill('SIGTERM'); });
