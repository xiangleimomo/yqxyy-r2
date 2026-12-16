import { escapeHTML as esc } from './model.js';
import * as store from './store.js';

// Authentication and password management belong to the main English site.
export function setupAccounts({ getEntries, showDialog, openProfile }) {
  const $ = selector => document.querySelector(selector);
  return async function showAccount() {
    const user = store.currentUser();
    if (!user) { location.assign('/?shiguangLogin=1#/home'); return; }
    showDialog($('#account-dialog'));
    $('#account-title').textContent = '我的统一账户';
    $('#account-content').innerHTML = `<p class="account-subtitle">${esc(user.email || '')}</p><div class="account-stat"><span>生活档案</span><strong>${getEntries().length} 条记录</strong></div><p class="account-subtitle">此账户与一起学英语共用。收藏内容与私人照片仅自己可见。</p><button class="button button-orange" id="edit-profile-account">编辑时光馆资料</button><div class="auth-switch"><a class="text-link" href="/?account=1#/home">统一账号管理 / 退出</a></div>`;
    $('#edit-profile-account').addEventListener('click', () => { $('#account-dialog').close(); openProfile(); });
  };
}
