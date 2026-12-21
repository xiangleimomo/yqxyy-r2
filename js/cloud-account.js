/* Story Fox account / cross-device learning sync. Static Netlify; no server secret. */
window.SFCloud = {
  client: null,
  app: null,
  user: null,
  active: false,
  ready: false,
  syncing: false,
  pending: false,
  timer: null,
  loginTask: null,
  switchingAccount:false,
  rememberedKey:'sf-remembered-sessions-v1',
  remembered(){
    try{const rows=JSON.parse(localStorage.getItem(this.rememberedKey)||'{}');return rows&&typeof rows==='object'&&!Array.isArray(rows)?rows:{};}catch{return {};}
  },
  forgetAccount(uid){
    const rows=this.remembered();delete rows[uid];localStorage.setItem(this.rememberedKey,JSON.stringify(rows));this.renderAccountSwitcher();
  },
  rememberSession(session,explicit=false){
    const u=session?.user;if(!u?.id)return;
    if(u.app_metadata?.site_admin===true){if(this.remembered()[u.id])this.forgetAccount(u.id);return;}
    const rows=this.remembered();if(!explicit&&!rows[u.id])return;
    if(!session.access_token||!session.refresh_token)return;
    rows[u.id]={id:u.id,email:u.email||'',name:u.user_metadata?.display_name||u.email||'学习账号',access_token:session.access_token,refresh_token:session.refresh_token};
    localStorage.setItem(this.rememberedKey,JSON.stringify(rows));
  },
  async flushBeforeSwitch(){
    window.MovieClassroom?.cleanup();
    this.app?.disposeHlsPlayers?.(this.app.el());
    window.BookReader?.cleanup();
    await window.BookCommunity?.flushProgress();
    await window.MediaShelf?.flush();
    await window.SFFamily?.flush();
    await this.sync();
  },
  async rememberCurrent(){
    if(!this.user||!this.client||this.switchingAccount)return;
    if(!window.confirm('仅在你信任的个人或家庭设备上使用。记住后，能够使用本设备的人也可能切换进入该账号。是否继续？'))return;
    try{
      const {data:verified,error:verifyError}=await this.client.auth.getUser();
      if(verifyError||verified.user?.id!==this.user?.id)throw Error('请重新登录后再保存。');
      if(verified.user.app_metadata?.site_admin===true)throw Error('管理员账号不支持免密切换。');
      const {data,error}=await this.client.auth.getSession();
      if(error||data.session?.user?.id!==verified.user.id)throw Error('登录状态已变化，请重试。');
      this.rememberSession(data.session,true);this.renderAccountSwitcher();this.setMessage('已记住本设备的登录状态。');
    }catch(error){this.setMessage(error.message,true);}
  },
  async switchRemembered(uid){
    if(this.switchingAccount||!this.client||uid===this.user?.id)return;
    const target=this.remembered()[uid];if(!target)return;
    this.switchingAccount=true;this.renderAccountSwitcher();
    let previous=null;
    try{
      await this.flushBeforeSwitch();
      const old=await this.client.auth.getSession();previous=old.data?.session||null;
      if(previous)this.rememberSession(previous);
      this.adminCheckVersion++;this.adminVerified=false;this.adminUserId=null;
      const {data,error}=await this.client.auth.setSession({access_token:target.access_token,refresh_token:target.refresh_token});
      if(error||data.session?.user?.id!==uid)throw error||Error('会话身份校验失败');
      const verified=await this.client.auth.getUser();
      if(verified.error||verified.data.user?.id!==uid||verified.data.user.app_metadata?.site_admin===true)throw Error('该账号需要重新验证身份。');
      this.rememberSession(data.session,true);
      await this.onSession(verified.data.user);
      this.mode('account');this.setMessage('账号切换成功，已加载该账号的记录。');
    }catch(error){
      this.forgetAccount(uid);
      let restored=false;
      if(previous){try{const r=await this.client.auth.setSession({access_token:previous.access_token,refresh_token:previous.refresh_token});if(!r.error&&r.data.session?.user?.id===previous.user.id){this.rememberSession(r.data.session);await this.onSession(r.data.session.user);restored=true;}}catch{}}
      if(!restored){await this.client.auth.signOut({scope:'local'}).catch(()=>{});this.onSignedOut();}
      this.mode(restored?'account':'login');this.setMessage('该账号会话已失效，请重新登录。',true);
    }finally{this.switchingAccount=false;this.renderAccountSwitcher();}
  },
  renderAccountSwitcher(){
    const host=document.getElementById('rememberedAccounts');if(!host)return;
    host.replaceChildren();
    const add=(label,action,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled||this.switchingAccount;b.onclick=action;return b;};
    if(this.user)return;
    const rows=this.remembered();
    for(const row of Object.values(rows)){
      if(!row?.id)continue;
      const line=document.createElement('div');line.className='remembered-account-row';
      const label=document.createElement('span');label.textContent=row.name+(row.id===this.user?.id?'（当前）':'');
      line.append(label,add('切换',()=>this.switchRemembered(row.id),row.id===this.user?.id),add('移除',()=>{if(window.confirm('移除此设备保存的登录状态？'))this.forgetAccount(row.id);}));
      host.append(line);
    }
    if(this.user&&this.authMode==='account'){
      if(!rows[this.user.id]&&!this.isAdmin())host.append(add('记住当前账号',()=>this.rememberCurrent()));
      host.append(add('添加其他账号',()=>{this.mode('login');document.getElementById('accountEmail').value='';document.getElementById('accountPassword').value='';}));
    }
  },
  adminVerified: false,
  adminUserId: null,
  adminCheckVersion: 0,
  keys: ['progress','quizScores','wordbank','sentences','points','checkins'],

  isAdmin(){return !!this.user && this.adminVerified===true && this.adminUserId===this.user.id;},
  async verifyAdmin(user){
    const version=++this.adminCheckVersion;this.adminVerified=false;this.adminUserId=null;
    try{
      // getUser verifies with Auth; never authorize from editable user_metadata or cached session flags.
      const {data,error}=await this.client.auth.getUser();
      if(version!==this.adminCheckVersion||this.user?.id!==user.id)return;
      if(!error&&data.user?.id===user.id&&data.user.app_metadata?.site_admin===true){this.adminVerified=true;this.adminUserId=user.id;}
    }catch{/* Fail closed when administrator verification is unavailable. */}
    if(version===this.adminCheckVersion)document.dispatchEvent(new CustomEvent('sf-access-change'));
  },

  configured(){
    const c=window.STORYFOX_SUPABASE || {};
    return Boolean(/^https:\/\/[^/]+\.supabase\.co\/?$/.test((c.url||'').trim()) && c.publishableKey);
  },
  storageKey(key, uid=this.user?.id){
    return uid ? `sf_account_${uid}_${key}` : `sf_${key}`;
  },
  read(key, uid=this.user?.id){
    const raw=localStorage.getItem(this.storageKey(key,uid));
    if(key==='points') return Math.max(0,Number(raw||0)||0);
    try { return raw ? JSON.parse(raw) : (key==='wordbank'||key==='sentences'||key==='checkins' ? [] : {}); }
    catch { return key==='wordbank'||key==='sentences'||key==='checkins' ? [] : {}; }
  },
  write(key, value, uid=this.user?.id){
    localStorage.setItem(this.storageKey(key,uid), key==='points' ? String(value) : JSON.stringify(value));
  },
  snapshot(uid=this.user?.id){
    return {
      progress:this.read('progress',uid),
      quiz_scores:this.read('quizScores',uid),
      wordbank:this.read('wordbank',uid),
      sentences:this.read('sentences',uid),
      checkins:this.read('checkins',uid),
      points:this.read('points',uid)
    };
  },
  writeSnapshot(s, uid=this.user?.id){
    this.write('progress',s.progress||{},uid);
    this.write('quizScores',s.quiz_scores||{},uid);
    this.write('wordbank',s.wordbank||[],uid);
    this.write('sentences',s.sentences||[],uid);
    this.write('checkins',s.checkins||[],uid);
    this.write('points',Math.max(0,Number(s.points)||0),uid);
  },
  // Never drop a completed module or best quiz result when reconciling two devices.
  merge(a={},b={}){
    const progress={...(a.progress||{})};
    for(const [key, value] of Object.entries(b.progress||{})){
      if(!progress[key]) {progress[key]=value; continue;}
      const old=progress[key];
      progress[key]={...old,...value,
        modules:{...(old.modules||{}),...(value.modules||{})},
        typingCorrect:{...(old.typingCorrect||{}),...(value.typingCorrect||{})},
        pointSpends:{...(old.pointSpends||{}),...(value.pointSpends||{})},
        updatedAt:[old.updatedAt,value.updatedAt].filter(Boolean).sort().at(-1)||''};
    }
    const quiz_scores={...(a.quiz_scores||{})};
    for(const [key,value] of Object.entries(b.quiz_scores||{})){
      const old=quiz_scores[key];
      if(!old || (Number(value.score)/Math.max(1,Number(value.total))) > (Number(old.score)/Math.max(1,Number(old.total))) ||
        ((Number(value.score)/Math.max(1,Number(value.total)))===(Number(old.score)/Math.max(1,Number(old.total))) && (value.date||'')>(old.date||''))) quiz_scores[key]=value;
    }
    const unique=(xs,ys)=>{
      const m=new Map();
      for(const item of [...(Array.isArray(xs)?xs:[]),...(Array.isArray(ys)?ys:[])]){
        const key=item.id || [item.seriesId,item.episodeId,item.word||item.sentence||''].join(':');
        const old=m.get(key),stamp=value=>String(value?.updatedAt||value?.deletedAt||value?.date||'');
        if(!old||stamp(item)>=stamp(old))m.set(key,item);
      }
      return [...m.values()];
    };
    return {progress,quiz_scores,
      wordbank:unique(a.wordbank,b.wordbank), sentences:unique(a.sentences,b.sentences),
      checkins:[...new Set([...(a.checkins||[]),...(b.checkins||[]),
        ...Object.values(a.progress||{}).map(x=>(x.updatedAt||'').slice(0,10)).filter(Boolean),
        ...Object.values(b.progress||{}).map(x=>(x.updatedAt||'').slice(0,10)).filter(Boolean)])].sort(),
      // Compare earned totals before subtracting the union of unique game purchases.
      // A stale high-balance snapshot must not undo a game purchase.
      points:Math.max(0,Math.max((Number(a.points)||0)+this.spent(a.progress),(Number(b.points)||0)+this.spent(b.progress))-this.spent(progress))};
  },
  spent(progress={}){
    const events=new Map();for(const entry of Object.values(progress||{}))for(const [id,event] of Object.entries(entry.pointSpends||{}))if(event?.amount===2)events.set(id,2);
    return [...events.values()].reduce((sum,n)=>sum+n,0);
  },
  hasData(s){
    return Object.keys(s.progress||{}).length || Object.keys(s.quiz_scores||{}).length ||
      (s.wordbank||[]).length || (s.sentences||[]).length || (s.checkins||[]).length || Number(s.points)>0;
  },
  setMessage(text, error=false){
    const node=document.getElementById('accountNotice');
    if(node){node.textContent=text;node.className='account-notice'+(error?' error':'');}
  },
  updateHeader(){
    const link=document.getElementById('accountLink');
    if(link){
      const admin=this.isAdmin();
      // Account status may change, but it must not replace the supplied account image.
      let image=link.querySelector('.utility-image');
      if(!image){
        link.querySelectorAll('.utility-icon').forEach(icon=>icon.remove());
        image=document.createElement('img');
        image.className='utility-image';
        image.alt='';
        image.setAttribute('aria-hidden','true');
        image.width=48; image.height=48; image.decoding='async';
        link.prepend(image);
      }
      image.src='assets/icons/account.webp';
      const label=admin?'管理员账户':this.user?(this.nickname()||'我的账户'):'登录';
      link.setAttribute('aria-label',label);
      link.setAttribute('title',label);
    }
    const state=document.getElementById('syncState');
    if(state){state.textContent=this.isAdmin()?'管理员账号 · 课程和游戏已开放':this.user?'已登录 · 学习记录可云端同步':'游客模式 · 记录仅在本设备';}
  },
  nickname(){return String(this.user?.user_metadata?.display_name||'').trim();},
  async saveNickname(){
    const button=document.querySelector('#accountNicknameForm button'),uid=this.user?.id;
    if(!uid||!this.client)return;
    const nickname=document.getElementById('accountProfileNickname').value.trim();
    if(nickname.length<2||nickname.length>40){this.setMessage('昵称需要 2–40 个字。',true);return;}
    button.disabled=true;
    try{
      const {data,error}=await this.client.auth.updateUser({data:{display_name:nickname}});
      if(error)throw error;
      if(this.user?.id!==uid)return;
      this.user=data.user;this.updateHeader();document.getElementById('accountEmailLabel').textContent=this.nickname();
      this.setMessage('昵称已保存，上传绘本会使用这个昵称。');await this.app?.render();
    }catch(error){this.setMessage('昵称保存失败：'+error.message,true);}finally{button.disabled=false;}
  },
  async loadLibrary(){
    if(window.supabase?.createClient) return;
    const load=url=>new Promise((resolve,reject)=>{
      const s=document.createElement('script'); s.src=url; s.async=true;
      s.onload=()=>window.supabase?.createClient ? resolve() : reject(new Error('Supabase SDK 未正确加载'));
      s.onerror=()=>reject(new Error('无法加载 Supabase SDK，请检查网络'));
      document.head.appendChild(s);
    });
    try{await load('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');}
    catch {await load('https://unpkg.com/@supabase/supabase-js@2');}
  },
  async init(app){
    this.app=app;
    const entryURL=new URL(location.href);
    this.shiguangReturn=entryURL.searchParams.get('shiguangLogin')==='1';
    const openAccountFromArchive=entryURL.searchParams.get('account')==='1';
    if(this.shiguangReturn||openAccountFromArchive){entryURL.searchParams.delete('shiguangLogin');entryURL.searchParams.delete('account');history.replaceState(history.state,'',entryURL.pathname+entryURL.search+entryURL.hash);}
    document.getElementById('accountLink')?.addEventListener('click',e=>{e.preventDefault();this.open();});
    document.getElementById('accountClose')?.addEventListener('click',()=>this.close());
    document.getElementById('accountDialog')?.addEventListener('click',e=>{if(e.target.id==='accountDialog')this.close();});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')this.close();});
    document.getElementById('accountForm')?.addEventListener('submit',e=>{e.preventDefault();this.submit();});
    document.querySelectorAll('[data-auth-mode]').forEach(btn=>btn.addEventListener('click',()=>this.mode(btn.dataset.authMode)));
    document.getElementById('accountLogout')?.addEventListener('click',()=>this.signOut());
    document.getElementById('accountImport')?.addEventListener('click',()=>this.importGuest());
    document.getElementById('accountSync')?.addEventListener('click',()=>this.sync(true));
    document.getElementById('accountNicknameForm')?.addEventListener('submit',e=>{e.preventDefault();this.saveNickname();});
    document.getElementById('accountMyBooks')?.addEventListener('click',()=>this.close());
    document.getElementById('accountMyMagazines')?.addEventListener('click',()=>this.close());
    window.addEventListener('online',()=>this.schedule());
    window.addEventListener('focus',()=>this.pull());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)this.pull();});
    this.updateHeader();
    if(!this.configured()) return;
    try{
      await this.loadLibrary();
      const c=window.STORYFOX_SUPABASE;
      this.client=window.supabase.createClient(c.url,c.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
      this.client.auth.onAuthStateChange((event, session)=>{
        if(event==='SIGNED_OUT'){if(!this.switchingAccount){const uid=this.user?.id;if(uid)this.forgetAccount(uid);this.onSignedOut();}}
        else if(this.switchingAccount)return;
        else if(event==='PASSWORD_RECOVERY') { this.open();this.mode('newPassword');this.setMessage('请设置一个新密码。'); }
        else if(['SIGNED_IN','INITIAL_SESSION','TOKEN_REFRESHED','USER_UPDATED'].includes(event) && session?.user){
          // Auth calls must run after the callback releases the SDK's session lock.
          this.rememberSession(session);
          setTimeout(async()=>{if(this.switchingAccount)return;const current=await this.client.auth.getSession();if(current.data?.session?.user?.id===session.user.id)await this.onSession(current.data.session.user).catch(()=>{});},0);
        }
      });
      const {data,error}=await this.client.auth.getSession();
      if(error) throw error;
      if(data.session?.user) await this.onSession(data.session.user);
      this.ready=true;
      if(this.shiguangReturn){if(this.user){this.shiguangReturn=false;location.replace('/shiguang/');}else this.open();}
      else if(openAccountFromArchive)this.open();
    }catch(e){this.setMessage('云端连接失败：'+e.message,true);this.updateHeader();}
  },
  async admit(user){
    const {data}=await this.client.auth.getSession();
    if(!user?.id||user.id!==data.session?.user?.id)throw Error('请重新登录');
    const app=!!window.YQXYYAndroidApp;
    const r=await fetch(app?'/_app-session':'/_admission',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+data.session.access_token}});
    if(!r.ok)throw Error(r.status===403?'账号未授权或已到期，请联系管理员。':'暂时无法验证权限，请重新登录。');
    const rights=app?await r.json():{uid:user.id,enabled:true,little_fox:true};
    if(!rights.enabled||rights.uid!==user.id||(await this.client.auth.getSession()).data.session?.user.id!==user.id)throw Error('身份验证失败');
    if(this.rights&&(this.rights.uid!==rights.uid||this.rights.little_fox!==rights.little_fox)){
      document.documentElement.classList.add('locked');location.reload();throw Error('正在更新访问权限');
    }
    this.rights=rights;
    document.documentElement.classList.toggle('limited',!rights.little_fox);
    document.documentElement.classList.remove('locked');
    if(!this.admissionTimer){
      const refresh=async()=>{
        if(!this.user||this.switchingAccount||this.checking||document.hidden)return;
        this.checking=true;
        try{await this.admit(this.user)}catch{this.lock()}finally{this.checking=false}
      };
      this.admissionTimer=setInterval(refresh,60000);
      document.addEventListener('visibilitychange',refresh);
    }
  },
  lock(){
    this.rights=null;
    document.documentElement.classList.add('locked');
    document.querySelectorAll('video,audio').forEach(el=>el.pause());
    fetch('/_admission',{method:'POST',signal:AbortSignal.timeout(4000)}).catch(()=>{}).finally(()=>location.replace('/'));
  },
  async onSession(user){
    try{await this.admit(user)}catch(e){
      if(this.user){this.lock();return}
      this.open();this.setMessage(e.message,true);throw e;
    }
    if(this.user?.id===user.id && this.active){this.user=user;const before=this.isAdmin();await this.verifyAdmin(user);this.updateHeader();if(before!==this.isAdmin()){this.app?.windowLayer?.replaceChildren();this.app?.updateUtilityNav();await this.app?.render();}return;}
    if(this.loginTask) return this.loginTask;
    this.loginTask=this.enterAccount(user).finally(()=>{this.loginTask=null;});
    return this.loginTask;
  },
  async enterAccount(user){
    window.SFMembership?.reset();
    window.SFMedals?.identitySwitch();
    // Close previous account/guest floating windows before switching identity.
    this.app?.windowLayer?.replaceChildren();
    // Switch scope BEFORE rendering; another account's cache is never shown.
    this.user=user;this.active=false;window.SFFamily?.identitySwitch();this.updateHeader();
    // Both requests are independent; keep admin verification fail-closed.
    const adminCheck=this.verifyAdmin(user);
    try{
      const learning=this.client.from('user_learning_state').select('*').eq('user_id',user.id).maybeSingle();
      const [{data,error}]=await Promise.all([learning,adminCheck]);this.updateHeader();
      if(this.user?.id!==user.id)return;
      if(error) throw error;
      const cloud=data||{};
      if(this.user?.id!==user.id)return;
      const local=this.snapshot(user.id);
      let merged=this.merge(cloud,local);
      const guest=this.snapshot(null);
      const importKey=`sf_guest_imported_${user.id}`;
      if(this.hasData(guest) && !localStorage.getItem(importKey)){
        if(window.confirm('此浏览器还有游客学习记录。是否将它们导入当前账号？\n如果这些记录属于其他人，请选择取消。')){
          merged=this.merge(merged,guest);
          localStorage.setItem(importKey,'1');
        }
      }
      this.writeSnapshot(merged,user.id);
      this.active=true;
      window.SFFamily?.accountChanged();
      this.updateHeader();
      this.app.updateUtilityNav();await this.app.render();
      if(!data || JSON.stringify(merged)!==JSON.stringify(this.merge(cloud,{}))) this.schedule();
      this.setMessage('登录成功，学习进度已加载。');
    }catch(e){
      await adminCheck;this.updateHeader();
      if(this.user?.id!==user.id)return;
      this.active=true; window.SFFamily?.accountChanged(); // scoped offline fallback (not another user's guest state)
      this.setMessage('已登录，但云端读取失败。此设备记录仍可使用；网络恢复后重试同步。'+e.message,true);
      this.app.updateUtilityNav(); await this.app.render();
    }
    if(this.ready&&this.shiguangReturn&&this.user?.id===user.id){this.shiguangReturn=false;location.replace('/shiguang/');}
  },
  onSignedOut(){
    this.lock();
    window.SFMedals?.identitySwitch();
    window.SFFamily?.reset();
    this.adminCheckVersion++;this.adminVerified=false;this.adminUserId=null;
    if(this.timer)clearTimeout(this.timer);
    this.app?.windowLayer?.replaceChildren();
    this.user=null;this.active=false;this.pending=false;
    document.dispatchEvent(new CustomEvent('sf-access-change'));
    this.updateHeader();this.app?.updateUtilityNav();this.app?.render();
    this.setMessage('已退出账号，当前处于游客模式。');
  },
  schedule(){
    if(!this.user||!this.client)return;
    this.pending=true;
    if(this.timer)clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.sync(),850);
  },
  async sync(manual=false){
    if(!this.user||!this.client){if(manual)this.setMessage('请先登录并配置 Supabase。',true);return;}
    if(this.syncing){this.pending=true;return;}
    this.syncing=true;this.pending=false;
    const uid=this.user.id;
    try{
      const {data,error}=await this.client.from('user_learning_state').select('*').eq('user_id',uid).maybeSingle();
      if(error)throw error;
      if(this.user?.id!==uid)return;
      const state=this.merge(data||{},this.snapshot(uid));
      const {error:saveError}=await this.client.from('user_learning_state').upsert({user_id:uid,...state,updated_at:new Date().toISOString()},{onConflict:'user_id'});
      if(saveError)throw saveError;
      if(this.user?.id!==uid)return;
      const latest=this.snapshot(uid);
      this.writeSnapshot(this.merge(state,latest),uid);
      if(JSON.stringify(latest)!==JSON.stringify(this.merge(state,latest))) this.pending=true;
      this.app.updateUtilityNav();
      if(manual)this.setMessage('云端同步完成。');
    }catch(e){this.pending=true;this.setMessage('同步暂时失败，已保存本机数据：'+e.message,true);}
    finally{this.syncing=false; if(this.pending && navigator.onLine){this.pending=false; if(this.timer)clearTimeout(this.timer); this.timer=setTimeout(()=>this.sync(),5000);}}
  },
  async pull(){
    if(!this.user||!this.client||this.syncing||this.pullPending)return;
    const uid=this.user.id;this.pullPending=true;
    try{
      const {data,error}=await this.client.from('user_learning_state').select('*').eq('user_id',uid).maybeSingle();
      if(error||!data||this.user?.id!==uid)return;
      const merged=this.merge(data,this.snapshot(uid));
      const before=JSON.stringify(this.snapshot(uid));
      this.writeSnapshot(merged,uid);
      if(before!==JSON.stringify(merged)){
        this.app.updateUtilityNav();
        const page=this.app.route?.()[0];
        // Background sync must not destroy an active player, reader, or a user's open form.
        if(['wordbank','writing'].includes(page))this.app.refreshStudyCollection?.();
        else if(['home','mobile-me','checkin','rewards'].includes(page)&&!document.querySelector('dialog[open],form:focus-within'))await this.app.render();
        this.schedule();
      }
    }catch(e){/* Offline: retain scoped local cache. */}finally{this.pullPending=false;}
  },
  open(){
    const modal=document.getElementById('accountDialog');if(!modal)return;
    modal.hidden=false;this.mode(this.user?'account':'login');
  },
  close(){if(!this.rights)return;this.shiguangReturn=false;window.SFMembership?.reset();const modal=document.getElementById('accountDialog');if(modal)modal.hidden=true;if(window.SFFamily)window.SFFamily.settingsVersion++;},
  mode(mode){
    this.authMode=mode;document.querySelector('.account-modes').hidden=mode==='account';
    document.getElementById('authNicknameRow').hidden=mode!=='signup';
    document.getElementById('accountNickname').required=mode==='signup';
    if(mode==='account')document.getElementById('accountProfileNickname').value=this.nickname();
    if(mode==='account'){window.SFFamily?.renderSettings();window.SFMembership?.render();}
    else {window.SFMembership?.reset();if(window.SFFamily)window.SFFamily.settingsVersion++;document.getElementById('familyAccountSettings')?.replaceChildren();}
    document.getElementById('accountForm').hidden=mode==='account';
    document.getElementById('accountActions').hidden=mode!=='account';
    document.getElementById('authPasswordRow').hidden=mode==='reset';
    const confirmRow=document.getElementById('authPasswordConfirmRow');if(confirmRow)confirmRow.hidden=mode!=='signup';
    const confirmInput=document.getElementById('accountPasswordConfirm');if(confirmInput)confirmInput.required=mode==='signup';
    document.getElementById('authEmailRow').hidden=mode==='newPassword';
    document.getElementById('accountPassword').required=mode==='login'||mode==='signup'||mode==='newPassword';
    document.getElementById('accountEmail').required=mode!=='newPassword';
    document.getElementById('accountSubmit').textContent=mode==='signup'?'注册':mode==='reset'?'发送重置邮件':mode==='newPassword'?'设置新密码':'登录';
    document.getElementById('accountLogin').hidden=mode==='account';
    document.getElementById('accountReset').hidden=mode==='account';
    document.getElementById('accountEmailLabel').textContent=this.user?(this.nickname()||'请设置账号昵称'):'';
    this.renderAccountSwitcher();
    this.setMessage(!this.configured()?'网站管理员尚未配置 Supabase；暂时只能使用游客模式。':'');
  },
  async submit(){
    if(!this.client){this.setMessage('Supabase 尚未配置或连接失败，请联系网站管理员。',true);return;}
    if(this.switchingAccount)return;
    const email=document.getElementById('accountEmail').value.trim();
    const password=document.getElementById('accountPassword').value;
    const submit=document.getElementById('accountSubmit');
    submit.disabled=true;this.setMessage('正在处理…');
    const remember=!!document.getElementById('rememberDevice')?.checked;
    const signingIn=this.authMode==='login'||this.authMode==='signup';
    if(signingIn)this.switchingAccount=true;
    try{
      let result;
      if(signingIn&&this.user){await this.flushBeforeSwitch();const old=await this.client.auth.getSession();if(old.data?.session)this.rememberSession(old.data.session);}
      if(this.authMode==='newPassword'){
        if(password.length<8)throw new Error('新密码至少需要 8 位。');
        result=await this.client.auth.updateUser({password});
      }else if(this.authMode==='signup'){throw Error('请联系管理员开通账号');
      }else if(this.authMode==='reset'){
        result=await this.client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
      }else result=await this.client.auth.signInWithPassword({email,password});
      if(result.error)throw result.error;
      if(this.authMode==='signup'&&!result.data.session) this.setMessage('请打开注册邮箱，点击确认邮件里的链接，再回来登录。');
      else if(this.authMode==='reset')this.setMessage('如账号存在，密码重置邮件已发送。');
      else if(this.authMode==='newPassword'){this.setMessage('密码已更新。');this.mode('account');}
      else {this.setMessage('登录成功，正在同步学习记录…');if(result.data?.user)await this.onSession(result.data.user);if(remember&&result.data?.session&&!this.isAdmin())this.rememberSession(result.data.session,true);this.mode('account');document.getElementById('accountPassword').value='';}
    }catch(e){
      const authCode=String(e?.code||'');
      const authMessage=String(e?.message||'');
      if(authCode==='over_email_send_rate_limit'||/email rate limit exceeded/i.test(authMessage)){
        this.setMessage('邮件发送额度已用完：当前网站使用的 Supabase 默认邮件服务每小时仅允许发送 2 封邮件。现在暂时无法发送注册验证邮件或密码重置邮件。请稍后再试；网站管理员需要配置正式 SMTP 邮件服务，才能恢复正常注册。',true);
      }else{
        if(authCode==='invalid_credentials'||/invalid login credentials/i.test(authMessage)){
          this.setMessage('邮箱或密码不正确。请检查注册时使用的密码；如果忘记密码，请点击上方「忘记密码」重设。账号和学习记录不会丢失。',true);
        }else this.setMessage('操作失败：'+(authMessage||'请稍后重试。'),true);
      }
    }finally{submit.disabled=false;if(signingIn)this.switchingAccount=false;this.renderAccountSwitcher();}
  },
  async signOut(){
    if(!this.client)return;
    await window.BookCommunity?.flushProgress();
    await window.MediaShelf?.flush();
    await window.SFFamily?.flush();
    await this.sync();
    const uid=this.user?.id;
    const {error}=await this.client.auth.signOut({scope:'local'});
    if(!error&&uid)this.forgetAccount(uid);
    if(error)this.setMessage('退出失败：'+error.message,true);
    else {this.onSignedOut();this.mode('login');}
  },
  importGuest(){
    if(!this.user)return;
    if(!window.confirm('将本设备游客记录合并到当前账号？请确认这些记录属于你。'))return;
    const merged=this.merge(this.snapshot(this.user.id),this.snapshot(null));
    this.writeSnapshot(merged,this.user.id);
    localStorage.setItem(`sf_guest_imported_${this.user.id}`,'1');
    this.app.updateUtilityNav();this.app.render();this.schedule();this.setMessage('已导入本地游客记录，正在同步。');
  }
};

