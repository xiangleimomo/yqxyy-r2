/* Animation Stories access is a separate permission, not an administrator role. */
(() => {
  const panel = document.getElementById('storyAccessAdmin');
  if (!panel) return;
  const form = document.getElementById('storyAccessGrant');
  const input = document.getElementById('storyAccessEmail');
  const list = document.getElementById('storyAccessList');
  const status = document.getElementById('storyAccessAdminStatus');
  const toggle = document.getElementById('storyAccessAdminOpen');
  let version = 0;
  let busy = false;
  const identity = () => window.SFCloud?.isAdmin?.() ? window.SFCloud.user?.id : null;
  const say = text => { status.textContent = text; };
  function identityChanged() {
    version++;
    busy = false;
    panel.hidden = !identity();
    toggle.open = false;
    input.value = '';
    list.replaceChildren();
    say('');
    form.querySelector('button').disabled = false;
  }
  async function request(action, email) {
    const cloud = window.SFCloud;
    const id = identity();
    if (!id) throw Error('请先用管理员账号登录。');
    const {data,error} = await cloud.client.auth.getSession();
    const token = data?.session?.access_token;
    if (error || !token || id !== identity() || data.session.user?.id !== id) throw Error('登录状态已变化，请重新打开管理页面。');
    const response = await fetch('/data/_story-access-admin', {
      method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({action,email}), cache:'no-store', signal:AbortSignal.timeout(12000)
    });
    if ([404,405].includes(response.status)) throw Error('正式站尚未启用动态授权，目前仍按原名单访问。');
    if (response.status === 422) throw Error('找不到唯一匹配且已验证邮箱的账号。请先让对方注册并验证邮箱。');
    if ([401,403].includes(response.status)) throw Error('管理员权限验证未通过。');
    if (!response.ok) throw Error('暂时无法更新或读取授权，请稍后重试。');
    return response.json();
  }
  function render(rows) {
    list.replaceChildren();
    if (!rows.length) list.append('暂无单独授权的账号。');
    for (const row of rows) {
      const line = document.createElement('div');
      line.className = 'remembered-account-row';
      const name = document.createElement('span');
      name.textContent = row.email + (row.enabled ? (row.source === 'legacy' ? '（原白名单）' : '（已开通）') : '（未开通）');
      line.append(name);
      if (row.enabled) {
        const revoke = document.createElement('button');
        revoke.type = 'button'; revoke.textContent = '撤销';
        revoke.addEventListener('click', () => {
          if (!busy && window.confirm('撤销 '+row.email+' 的动画故事权限？')) run('revoke',row.email);
        });
        line.append(revoke);
      }
      list.append(line);
    }
  }
  async function run(action,email) {
    if (busy || !identity()) return;
    const snapshot = ++version;
    const id = identity();
    const current = () => snapshot === version && id === identity();
    busy = true;
    form.querySelector('button').disabled = true;
    say(action === 'list' ? '正在读取名单…' : '正在更新…');
    try {
      if (action !== 'list') {
        await request(action,email);
        if (!current()) return;
        if (action === 'grant') input.value = '';
        say(action === 'grant' ? '已开通。' : '已撤销。');
      }
      try {
        const rows = await request('list');
        if (current()) { render(rows); if(action === 'list') say(''); }
      } catch (error) {
        if (action === 'list') throw error;
        if (current()) say('已保存，但名单未能刷新。请关闭并重新打开授权面板。');
      }
    } catch (error) {
      if (current()) say(error.message || '操作未完成，请重新打开面板核对。');
    } finally {
      if (current()) { busy = false; form.querySelector('button').disabled = false; }
    }
  }
  toggle.addEventListener('toggle', () => { if (toggle.open) run('list'); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (form.reportValidity()) run('grant',input.value);
  });
  document.addEventListener('sf-access-change',identityChanged);
  identityChanged();
})();
