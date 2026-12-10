alter table public.book_change_requests add column publication_request_id text check(publication_request_id ~ '^[a-f0-9]{64}$');
alter table public.book_change_requests drop constraint book_change_requests_book_id_fkey;
alter table public.book_change_requests add constraint book_change_requests_book_id_fkey foreign key (book_id) references public.book_ownership(book_id) on delete cascade;
create unique index book_requests_one_pending on public.book_change_requests(book_id) where status='pending';
create table sf_medals_private.book_upload_tickets(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,resource_key text not null,expires_at timestamptz not null default now()+interval '5 minutes');
alter table sf_medals_private.book_upload_tickets enable row level security;
revoke all on sf_medals_private.book_upload_tickets from public,anon,authenticated;
-- Private one-use ticket issuance; only service_role may call.
create or replace function public.issue_book_badge_ticket(p_user uuid,p_resource text) returns uuid language plpgsql security invoker set search_path='' as $$
declare v uuid;
begin
 delete from sf_medals_private.book_upload_tickets where expires_at<=now();
 if not exists(select 1 from sf_medals_private.resources where key=p_resource and active and resource_type in ('book','magazine')) then raise exception 'Invalid resource';end if;
 insert into sf_medals_private.book_upload_tickets(user_id,resource_key) values(p_user,p_resource) returning id into v;
 return v;
end $$;
revoke all on function public.issue_book_badge_ticket(uuid,text) from public,anon,authenticated;
grant execute on function public.issue_book_badge_ticket(uuid,text) to service_role;
grant usage on schema sf_medals_private to service_role;
grant select on sf_medals_private.resources to service_role;
grant select,insert,delete on sf_medals_private.book_upload_tickets to service_role;
CREATE OR REPLACE FUNCTION sf_books_private.api(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 u uuid:=auth.uid(); admin boolean:=coalesce(auth.jwt()->'app_metadata'->>'site_admin','false')='true';
 nick text;
 bid text; patch jsonb:=coalesce(p_payload->'changes','{}'); kind text; eligible boolean; result jsonb;
begin
 if u is null then raise exception '请先登录'; end if;
 select nickname into nick from public.book_profiles where user_id=u;
 eligible:=admin or (not exists(select 1 from sf_family_private.profiles where user_id=u and role='child') and
 exists(select 1 from auth.users a where a.id=u and (a.email_confirmed_at is not null or exists(select 1 from sf_books_private.legacy_accounts l where l.user_id=u))));
 if p_action='access' then return jsonb_build_object('admin',admin,'eligible',eligible,'nickname',nick,'can_upload',sf_books_private.parent_access()); end if;
 if p_action='setup' then
  if not eligible then raise exception '请完成邮箱验证，并使用家长账号'; end if;
  if nick is not null then return jsonb_build_object('nickname',nick); end if;
  nick:=trim(p_payload->>'nickname');
  if nick is null or length(nick) not between 2 and 40 then raise exception '昵称需要 2–40 个字'; end if;
  insert into public.book_profiles(user_id,nickname) values(u,nick);
  return jsonb_build_object('nickname',nick);
 end if;
 if p_action='publish' then raise exception '公共书目已迁移至R2，请升级APP后提交发布'; end if;
 if p_action='personal' then
  bid:=p_payload->>'book_id';
  if bid !~ '^[a-z0-9-]{1,100}$' then raise exception '绘本编号无效'; end if;
  insert into public.book_personal(user_id,book_id) values(u,bid) on conflict do nothing;
  update public.book_personal set
   favorite=case when patch ? 'favorite' then (patch->>'favorite')::boolean else favorite end,
   category=case when patch ? 'category' then trim(patch->>'category') else category end,
   last_page=case when patch ? 'page' then (patch->>'page')::integer else last_page end,
   last_cfi=case when patch ? 'cfi' then patch->>'cfi' else last_cfi end,
   last_read_at=case when patch ? 'page' or patch ? 'cfi' then now() else last_read_at end
  where user_id=u and book_id=bid;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='request' then
  if not sf_books_private.parent_access() then raise exception '请使用家长账号'; end if;
  bid:=p_payload->>'book_id'; kind:=p_payload->>'kind';
  if not exists(select 1 from public.book_ownership where book_id=bid and user_id=u) then raise exception '只能申请修改或删除自己上传的绘本'; end if;
  if kind not in ('edit','delete') then raise exception '申请类型无效'; end if;
  if (patch - array['title','title_zh','level','description','source_url','cover_url','audio_url','video_url'])<>'{}'::jsonb then raise exception '申请包含不允许修改的字段'; end if;
  if exists(select 1 from public.book_change_requests where book_id=bid and status='pending') then raise exception '这本书已有待审核申请'; end if;
  insert into public.book_change_requests(user_id,book_id,kind,changes,reason) values(u,bid,kind,patch,coalesce(p_payload->>'reason','')); 
  return jsonb_build_object('ok',true);
 end if;
 if p_action='review' then raise exception '请使用新版R2审核入口'; end if;
 raise exception '未知操作';
end $function$
;
CREATE OR REPLACE FUNCTION sf_books_private.sync_account_nickname()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare nick text:=trim(new.raw_user_meta_data->>'display_name');
begin
 if nick is null or nick='' then return new; end if;
 if length(nick) not between 2 and 40 then raise exception '昵称需要 2–40 个字'; end if;
 insert into public.book_profiles(user_id,nickname) values(new.id,nick)
 on conflict(user_id) do update set nickname=excluded.nickname;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION sf_medals_private.api(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid();admin boolean:=coalesce(auth.jwt()->'app_metadata'->>'site_admin','false')='true';
 me sf_family_private.profiles%rowtype;r sf_medals_private.resources%rowtype;t sf_medals_private.honor_templates%rowtype;b sf_medals_private.work_badges%rowtype;
 a sf_medals_private.honor_awards%rowtype;v_id uuid;child uuid;source text;res text;items jsonb;own_items jsonb;target text;mode text;fingerprint text;n integer:=0;affected integer;asset uuid;
begin
 if u is null or not exists(select 1 from auth.users where id=u) then raise exception '请先登录';end if;
 if p_payload ? 'creator_user_id' and p_payload->>'creator_user_id'<>u::text then raise exception '不能冒用创作者身份';end if;
 if p_payload ? 'parent_user_id' and p_payload->>'parent_user_id'<>u::text then raise exception '不能冒用家长身份';end if;
 select * into me from sf_family_private.profiles where user_id=u;
 if me.role is null and sf_books_private.parent_access() then me.role:='parent';end if;
 if p_action='dashboard' then
  child:=case when me.role='child' then u else nullif(p_payload->>'child_id','')::uuid end;
  if child is not null and not admin and not sf_medals_private.can_view(u,child) then raise exception '只能查看本人或已绑定孩子的荣誉';end if;
  return jsonb_build_object('role',me.role,'admin',admin,'name',sf_medals_private.nickname(u),'child_id',child,
   'children',coalesce((select jsonb_agg(jsonb_build_object('id',l.child_id,'name',p.name) order by p.name) from sf_family_private.links l join sf_family_private.profiles p on p.user_id=l.child_id where l.parent_id=u and l.status='active'),'[]'),
   'works',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'title',w.title,'description',w.description,'asset_id',w.asset_id,'resource_key',w.resource_key,'resource_title',x.title,'href',x.href,'template_id',w.template_id,'rule',w.unlock_rule,'quiz_min',w.quiz_min,'mainline',w.unlock_rule in ('series_quiz','movie_quiz'),'required',w.required_count,'ready',w.quiz_ready_count,'progress',sf_medals_private.mainline_progress(w.id,case when p_action='dashboard' then child else u end),'earned',c.id is not null,'unlocked_at',c.unlocked_at,'unlock_source',c.unlock_source) order by w.created_at) from sf_medals_private.work_badges w join sf_medals_private.resources x on x.key=w.resource_key left join sf_medals_private.child_work_badges c on c.badge_id=w.id and c.child_id=child where w.active and x.active),'[]'),
   
 'manual_works',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'template_id',x.template_id,'title',x.title_snapshot,'asset_id',case when h.review_status='removed' then null else x.asset_id end,'removed',h.review_status='removed','creator',x.creator_nickname_snapshot,'giver',x.giver_nickname_snapshot,'awarded_at',x.awarded_at,'completion_date',x.completion_date,'message',x.message,'resource_title',x.resource_title_snapshot,'href',rr.href,'manual',true,'earned',true) order by x.awarded_at desc)
 from sf_medals_private.honor_awards x join sf_medals_private.honor_templates h on h.id=x.template_id left join sf_medals_private.resources rr on rr.key=x.resource_key
 where x.child_id=child and x.status='active' and x.medal_type='work'),'[]'),
'awards',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'title',x.title_snapshot,'asset_id',case when h.review_status='removed' then null else x.asset_id end,'removed',h.review_status='removed','creator',x.creator_nickname_snapshot,'giver',x.giver_nickname_snapshot,'awarded_at',x.awarded_at,'completion_date',x.completion_date,'message',x.message,'resource_title',x.resource_title_snapshot,'href',rr.href) order by x.awarded_at desc) from sf_medals_private.honor_awards x join sf_medals_private.honor_templates h on h.id=x.template_id left join sf_medals_private.resources rr on rr.key=x.resource_key where x.child_id=child and x.status='active' and x.medal_type='honor'),'[]'));
 end if;
 
 if p_action in ('movie_questions','movie_submit') then
  res:=p_payload->>'resource_key';
  select q.questions,q.version into own_items,target from sf_medals_private.movie_quizzes q join sf_medals_private.resources rr on rr.key=q.resource_key and rr.active
   where q.resource_key=res and exists(select 1 from sf_medals_private.work_badges w where w.resource_key=res and w.active and w.unlock_rule='movie_quiz');
  if own_items is null then raise exception '该影片的主线题库尚未开放';end if;
  if p_action='movie_questions' then
   return jsonb_build_object('version',target,'questions',(select jsonb_agg(question-'answer') from jsonb_array_elements(own_items) question),'pass_percent',(select quiz_min from sf_medals_private.work_badges where resource_key=res and unlock_rule='movie_quiz'));
  end if;
  if me.role is distinct from 'child' then raise exception '请使用孩子账号完成主线答题';end if;
  if jsonb_typeof(p_payload->'answers') is distinct from 'object' then raise exception '请提交全部题目的答案';end if;
  if p_payload->>'version' is distinct from target then raise exception '题库已更新，请重新打开答题';end if;
  n:=0;affected:=0;
  for items in select value from jsonb_array_elements(own_items) loop
   if not exists(select 1 from jsonb_array_elements(items->'options') option where option->>'key'=p_payload->'answers'->>(items->>'id')) then raise exception '请完成所有题目';end if;
   affected:=affected+1;if p_payload->'answers'->>(items->>'id')=items->>'answer' then n:=n+1;end if;
  end loop;
  insert into sf_medals_private.movie_quiz_results(child_id,resource_key,score,total,version) values(u,res,n,affected,target)
   on conflict(child_id,resource_key) do update set score=case when sf_medals_private.movie_quiz_results.version=excluded.version then greatest(sf_medals_private.movie_quiz_results.score,excluded.score) else excluded.score end,total=excluded.total,version=excluded.version,updated_at=now();
  items:=sf_medals_private.api('complete',jsonb_build_object('resource_key',res));
  return jsonb_build_object('score',n,'total',affected,'passed',n*100>=affected*(select quiz_min from sf_medals_private.work_badges where resource_key=res and unlock_rule='movie_quiz'),'unlocked',items->'unlocked');
 end if;
if p_action='resources' then
  return coalesce((select jsonb_agg(to_jsonb(x)) from(select key,resource_type,title,href,canonical_key,expected_count from sf_medals_private.resources where active and (coalesce(p_payload->>'query','')='' or title ilike '%'||(p_payload->>'query')||'%' or key ilike '%'||(p_payload->>'query')||'%') and (coalesce(p_payload->>'type','')='' or resource_type=p_payload->>'type') order by resource_type,title limit 100)x),'[]');
 end if;
 if p_action='available' then
  select * into r from sf_medals_private.resource_for(p_payload->>'resource_key') where key is not null and active;
  if not found then return '[]';end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'title',w.title,'asset_id',w.asset_id,'rule',w.unlock_rule,'quiz_min',w.quiz_min,'mainline',w.unlock_rule in ('series_quiz','movie_quiz'),'required',w.required_count,'ready',w.quiz_ready_count,'progress',sf_medals_private.mainline_progress(w.id,case when p_action='dashboard' then child else u end),'quiz_min',w.quiz_min,'is_series',w.resource_key<>r.canonical_key,'earned',c.id is not null,'source',c.unlock_source,'eligible',sf_medals_private.eligibility(w.id,u) is not null)) from sf_medals_private.work_badges w left join sf_medals_private.child_work_badges c on c.badge_id=w.id and c.child_id=u where w.active and (w.resource_key=r.canonical_key or (w.resource_key=r.parent_key and w.unlock_rule in ('series_all','series_quiz')))),'[]');
 end if;
 if p_action='complete' then
  if me.role is distinct from 'child' then raise exception '请使用孩子账号收集作品徽章';end if;
  if p_payload ? 'child_id' and p_payload->>'child_id'<>u::text then raise exception '只能为自己领取';end if;
  select * into r from sf_medals_private.resource_for(p_payload->>'resource_key') where key is not null and active;
  if not found then raise exception '作品未配置';end if;
  if coalesce((p_payload->>'self_report')::boolean,false) then source:='self_report';
  elsif r.resource_type='episode' and exists(select 1 from public.user_learning_state s where s.user_id=u and (s.progress->r.resource_id->'modules'->>'watch'='true' or s.progress->r.resource_id->'modules'->>'read'='true')) then source:='existing_self_report';end if;
  if source is not null and exists(select 1 from sf_medals_private.resources where key=r.canonical_key) then insert into sf_medals_private.completions(child_id,resource_key,source) values(u,r.canonical_key,source) on conflict do nothing;end if;
  for b in select * from sf_medals_private.work_badges where active and (resource_key=r.canonical_key or(resource_key=r.parent_key and unlock_rule in ('series_all','series_quiz'))) loop
   source:=sf_medals_private.eligibility(b.id,u);
   if source is not null then
    insert into sf_medals_private.child_work_badges(child_id,badge_id,resource_key,unlock_source) values(u,b.id,b.resource_key,source) on conflict do nothing;
    get diagnostics affected=row_count;n:=n+affected;
   end if;
  end loop;
  return jsonb_build_object('unlocked',n,'message',case when n>0 then '作品徽章已收集' else '完成记录已保存；已领取或尚未达到徽章条件' end);
 end if;
 if p_action='templates' then
  if me.role is distinct from 'parent' and not admin then raise exception '奖章工坊供家长使用，请先设置家庭身份';end if;
  mode:=coalesce(p_payload->>'mode','public');
  if mode='review' and not admin then raise exception '仅管理员可审核';end if;
  return coalesce((select jsonb_agg(x) from(select h.id,h.title,h.description,h.theme,h.asset_id,h.resource_key,h.is_system,h.medal_type,h.review_status,h.visibility,h.version,
    case when h.is_system then '平台原创' else sf_medals_private.nickname(h.creator_id) end as creator_nickname,
    case when h.creator_id=u or admin then h.review_note else '' end as review_note,
    exists(select 1 from sf_medals_private.collections c where c.parent_id=u and c.template_id=h.id) as collected,
    h.creator_id=u as own,case when h.creator_id=u or admin then h.rights_note else '' end as rights_note,case when h.creator_id=u or admin then h.rights_confirmed_at else null end as rights_confirmed_at
   from sf_medals_private.honor_templates h where not exists(select 1 from sf_medals_private.work_badges mainline where mainline.template_id=h.id and mainline.unlock_rule in ('series_quiz','movie_quiz')) and
    (case when mode='mine' then h.creator_id=u or(admin and h.is_system) when mode='review' then h.review_status='pending' when mode='collections' then exists(select 1 from sf_medals_private.collections c where c.parent_id=u and c.template_id=h.id) and h.visibility='public' and h.review_status='approved' else h.visibility='public' and h.review_status='approved' end)
    and (coalesce(p_payload->>'query','')='' or h.title ilike '%'||(p_payload->>'query')||'%' or h.theme ilike '%'||(p_payload->>'query')||'%' or sf_medals_private.nickname(h.creator_id) ilike '%'||(p_payload->>'query')||'%') order by h.updated_at desc limit 200)x),'[]');
 end if;
 if p_action in ('template_save','share','withdraw','collect','report','award','issued','revoke') then
  if me.role is distinct from 'parent' and not (admin and p_action in ('template_save','share','withdraw','report','issued','revoke')) then raise exception '仅家长可执行此操作';end if;
 end if;
 if p_action='template_save' then
  if not coalesce((p_payload->>'rights_confirmed')::boolean,false) then raise exception '请确认原创或必要授权';end if;
  asset:=(p_payload->>'asset_id')::uuid;
  if not exists(select 1 from sf_medals_private.assets where id=asset and ready and not blocked and (owner_id=u or(admin and owner_id is null))) then raise exception '图片不可用或不属于本人';end if;
  v_id:=coalesce(nullif(p_payload->>'id','')::uuid,gen_random_uuid());
  select * into t from sf_medals_private.honor_templates where id=v_id for update;
  if found and not(coalesce(t.creator_id=u,false) or(admin and t.is_system)) then raise exception '不能修改他人的设计';end if;
  if t.review_status='removed' then raise exception '已下架设计不能重新发布，请提交新的合规设计';end if;
  res:=nullif(p_payload->>'resource_key','');
 if p_action='template_save' and coalesce(p_payload->>'medal_type','honor')<>'work' then res:=null;end if;
  insert into sf_medals_private.honor_templates(id,creator_id,is_system,title,description,theme,asset_id,resource_key,rights_confirmed_at,rights_note,medal_type)
  values(v_id,case when admin and coalesce((p_payload->>'is_system')::boolean,false) then null else u end,admin and coalesce((p_payload->>'is_system')::boolean,false),trim(p_payload->>'title'),coalesce(p_payload->>'description',''),coalesce(p_payload->>'theme',''),asset,res,now(),coalesce(p_payload->>'rights_note',''),coalesce(p_payload->>'medal_type','honor'))
  on conflict(id) do update set title=excluded.title,description=excluded.description,theme=excluded.theme,asset_id=excluded.asset_id,resource_key=excluded.resource_key,medal_type=excluded.medal_type,rights_note=excluded.rights_note,rights_confirmed_at=now(),visibility='private',review_status='draft',review_note='',version=sf_medals_private.honor_templates.version+1,updated_at=now();
  insert into sf_medals_private.audit_events(actor_id,action,entity_id) values(u,'template_save',v_id::text);
  return jsonb_build_object('id',v_id);
 end if;
 if p_action in ('share','withdraw','collect','report') then
  select * into t from sf_medals_private.honor_templates where id=(p_payload->>'id')::uuid for update;
  if not found then raise exception '设计不存在';end if;
  if p_action in ('share','withdraw') then
   if not(coalesce(t.creator_id=u,false) or(admin and t.is_system)) or t.review_status='removed' then raise exception '没有分享管理权限';end if;
   if p_action='share' and not coalesce((p_payload->>'rights_confirmed')::boolean,false) then raise exception '请确认有权公开分享并允许家长采用';end if;
   update sf_medals_private.honor_templates set visibility=case when p_action='share' then 'public' else 'private' end,review_status=case when p_action='share' then 'approved' else 'draft' end,rights_confirmed_at=now(),updated_at=now() where id=t.id;
  elsif p_action='collect' then
   if coalesce((p_payload->>'collect')::boolean,true) then
    if t.visibility<>'public' or t.review_status<>'approved' then raise exception '只能收藏已上架的公开设计';end if;
    insert into sf_medals_private.collections(parent_id,template_id) values(u,t.id) on conflict do nothing;
   else delete from sf_medals_private.collections where parent_id=u and template_id=t.id;end if;
  else
   if t.visibility<>'public' or t.review_status<>'approved' then raise exception '设计当前未公开';end if;
   insert into sf_medals_private.reports(reporter_id,template_id,reason) values(u,t.id,trim(p_payload->>'reason')) on conflict(reporter_id,template_id) where status='pending' do nothing;
  end if;
  insert into sf_medals_private.audit_events(actor_id,action,entity_id) values(u,p_action,t.id::text);
  return jsonb_build_object('ok',true);
 end if;
 if p_action='award' then
  if exists(select 1 from sf_medals_private.work_badges mainline where mainline.template_id=(p_payload->>'template_id')::uuid and mainline.unlock_rule in ('series_quiz','movie_quiz')) then raise exception '主线勋章只能通过完成答题自动解锁';end if;
  child:=(p_payload->>'child_id')::uuid;
  perform 1 from sf_family_private.links l join sf_family_private.profiles p on p.user_id=l.child_id and p.role='child' where l.parent_id=u and l.child_id=child and l.status='active' for share of l;
  if not found then raise exception '只能向已确认绑定的孩子颁章';end if;
  select * into t from sf_medals_private.honor_templates where id=(p_payload->>'template_id')::uuid for share;
  if not found or t.review_status in ('removed','rejected') or not(coalesce(t.creator_id=u,false) or(t.visibility='public' and t.review_status='approved' and(t.is_system or exists(select 1 from sf_medals_private.collections where parent_id=u and template_id=t.id)))) then raise exception '模板不可授予，请先收藏已上架的设计';end if;
  if not exists(select 1 from sf_medals_private.assets where id=t.asset_id and ready and not blocked) then raise exception '图片已停用';end if;
  res:=nullif(p_payload->>'resource_key','');
 if p_action='template_save' and coalesce(p_payload->>'medal_type','honor')<>'work' then res:=null;end if;
  fingerprint:=md5(jsonb_build_array(child,t.id,res,coalesce(p_payload->>'message',''),p_payload->>'completion_date')::text);
  perform pg_advisory_xact_lock(hashtextextended(u::text||fingerprint,0));
  select * into a from sf_medals_private.honor_awards where parent_id=u and (idempotency_key=(p_payload->>'idempotency_key')::uuid or(request_hash=fingerprint and awarded_at>now()-interval '1 minute' and status='active')) order by awarded_at desc limit 1;
  if found then return jsonb_build_object('id',a.id,'duplicate',true);end if;
  insert into sf_medals_private.honor_awards(child_id,parent_id,template_id,asset_id,title_snapshot,creator_nickname_snapshot,giver_nickname_snapshot,resource_key,resource_title_snapshot,message,completion_date,idempotency_key,request_hash)
  values(child,u,t.id,t.asset_id,t.title,case when t.is_system then '平台原创' else sf_medals_private.nickname(t.creator_id) end,sf_medals_private.nickname(u),res,coalesce((select title from sf_medals_private.resources where key=res),''),coalesce(p_payload->>'message',''),nullif(p_payload->>'completion_date','')::date,(p_payload->>'idempotency_key')::uuid,fingerprint) returning id into v_id;
  insert into sf_medals_private.audit_events(actor_id,action,entity_id) values(u,'award',v_id::text);
  return jsonb_build_object('id',v_id);
 end if;
 if p_action='issued' then
  return coalesce((select jsonb_agg(x) from(select issued_award.id,issued_award.medal_type,issued_award.title_snapshot as title,issued_award.child_id,p.name as child_name,issued_award.giver_nickname_snapshot as giver,issued_award.creator_nickname_snapshot as creator,issued_award.awarded_at,issued_award.message,issued_award.completion_date,issued_award.status,issued_award.revoke_reason,case when issued_template.review_status='removed' then null else issued_award.asset_id end as asset_id from sf_medals_private.honor_awards issued_award join sf_family_private.profiles p on p.user_id=issued_award.child_id join sf_medals_private.honor_templates issued_template on issued_template.id=issued_award.template_id where (admin or(issued_award.parent_id=u and sf_medals_private.can_view(u,issued_award.child_id))) order by issued_award.awarded_at desc limit 200)x),'[]');
 end if;
 if p_action='revoke' then
  select * into a from sf_medals_private.honor_awards where id=(p_payload->>'id')::uuid for update;
  if not found or not(admin or(a.parent_id=u and sf_medals_private.can_view(u,a.child_id))) then raise exception '没有撤销权限';end if;
  if length(trim(coalesce(p_payload->>'reason','')))<2 then raise exception '请填写撤销原因';end if;
  update sf_medals_private.honor_awards set status='revoked',revoked_at=now(),revoke_reason=trim(p_payload->>'reason') where id=a.id;
  insert into sf_medals_private.audit_events(actor_id,action,entity_id,detail) values(u,'revoke',a.id::text,jsonb_build_object('reason',p_payload->>'reason'));
  return jsonb_build_object('ok',true);
 end if;
 
 if p_action in ('work_upload','work_list','work_toggle') then
  if not admin and (me.role is distinct from 'parent' or not sf_books_private.parent_access()) then raise exception '仅已注册家长或管理员可管理作品徽章';end if;
  if p_action='work_list' then
   return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select w.id,w.title,w.asset_id,w.resource_key,w.active,w.removed_by_admin,rr.title as resource_title
    from sf_medals_private.work_badges w join sf_medals_private.resources rr on rr.key=w.resource_key
    where w.creator_id=u order by w.created_at desc limit 200
   )x),'[]');
  elsif p_action='work_toggle' then
   select * into b from sf_medals_private.work_badges where id=(p_payload->>'id')::uuid for update;
   if not found or not(admin or coalesce(b.creator_id=u,false)) then raise exception '只能管理自己的作品徽章';end if;
   if not admin and b.removed_by_admin then raise exception '该徽章已由管理员停用';end if;
   if coalesce((p_payload->>'active')::boolean,false) and not exists(select 1 from sf_medals_private.assets where id=b.asset_id and ready and not blocked) then raise exception '图片不可用';end if;
   update sf_medals_private.work_badges set active=coalesce((p_payload->>'active')::boolean,false),
    removed_by_admin=case when admin then not coalesce((p_payload->>'active')::boolean,false) else removed_by_admin end,updated_at=now() where id=b.id;
   insert into sf_medals_private.audit_events(actor_id,action,entity_id) values(u,'work_toggle',b.id::text);
   return jsonb_build_object('ok',true);
  end if;
  -- A one-use authorization comes only from the server after checking R2.
  res:=p_payload->>'resource_key';
  if not exists(select 1 from public.book_ownership o where o.book_id=split_part(res,':',2) and o.user_id=u) and not admin then raise exception '只能为本人上传的绘本或期刊添加徽章';end if;
  if jsonb_typeof(p_payload->'assets') is distinct from 'array' or jsonb_array_length(p_payload->'assets') not between 1 and 8 then raise exception '每次请选择 1–8 张徽章图片';end if;
  if not coalesce((p_payload->>'rights_confirmed')::boolean,false) then raise exception '请确认图片原创或已获授权';end if;
  delete from sf_medals_private.book_upload_tickets where id=nullif(p_payload->>'ticket','')::uuid and user_id=u and resource_key=res and expires_at>now();
  if not found then raise exception '请升级APP并重新核验R2作品授权';end if;
  select * into r from sf_medals_private.resources where key=res and active and resource_type in ('book','magazine');
  if not found then raise exception '作品尚未上架';end if;
  for items in select value from jsonb_array_elements(p_payload->'assets') loop
   asset:=(items->>'asset_id')::uuid;
   if not exists(select 1 from sf_medals_private.assets where id=asset and owner_id=u and ready and not blocked) then raise exception '徽章图片不可用或不属于本人';end if;
   insert into sf_medals_private.work_badges(title,asset_id,resource_key,source_type,rights_note,creator_id)
    values(left(r.title,80)||' · 作品徽章',asset,r.canonical_key,'story_inspired','上传者确认原创或已获必要授权',u)
    on conflict(resource_key,asset_id) do nothing;
   get diagnostics affected=row_count;n:=n+affected;
  end loop;
  insert into sf_medals_private.audit_events(actor_id,action,entity_id,detail) values(u,'work_upload',res,jsonb_build_object('count',n));
  return jsonb_build_object('added',n);
 end if;
if not admin then raise exception '仅管理员可执行';end if;
 if p_action='badge_save' then
  select * into b from sf_medals_private.work_badges where id=nullif(p_payload->>'id','')::uuid;
  if b.unlock_rule in ('series_quiz','movie_quiz') and (p_payload->>'unlock_rule' is distinct from b.unlock_rule or p_payload->>'resource_key' is distinct from b.resource_key) then raise exception '主线任务的作品和答题规则由目录维护，不能改为自报领取';end if;
  if (p_payload->>'unlock_rule') in ('series_quiz','movie_quiz') and b.id is null then raise exception '主线任务须由目录脚本建立';end if;
  select * into r from sf_medals_private.resource_for(p_payload->>'resource_key') where key is not null and active;
  if not found then raise exception '请关联真实作品';end if;
  if p_payload->>'unlock_rule'='quiz' and r.resource_type<>'episode' then raise exception '测验规则仅用于分集';end if;
  if p_payload->>'unlock_rule'='series_all' and r.resource_type<>'series' then raise exception '全集规则仅用于系列';end if;
  asset:=(p_payload->>'asset_id')::uuid;
  if not(asset is null and b.id is not null and b.unlock_rule in ('series_quiz','movie_quiz')) and not exists(select 1 from sf_medals_private.assets where id=asset and ready and not blocked and(owner_id=u or owner_id is null)) then raise exception '图片不可用';end if;
  v_id:=coalesce(nullif(p_payload->>'id','')::uuid,gen_random_uuid());
  insert into sf_medals_private.work_badges(id,title,description,asset_id,resource_key,source_type,rights_note,unlock_rule,quiz_min,active)
  values(v_id,trim(p_payload->>'title'),coalesce(p_payload->>'description',''),asset,r.canonical_key,p_payload->>'source_type',p_payload->>'rights_note',coalesce(p_payload->>'unlock_rule','self_report'),coalesce((p_payload->>'quiz_min')::integer,80),coalesce((p_payload->>'active')::boolean,true))
  on conflict(id) do update set title=excluded.title,description=excluded.description,asset_id=excluded.asset_id,resource_key=excluded.resource_key,source_type=excluded.source_type,rights_note=excluded.rights_note,unlock_rule=excluded.unlock_rule,quiz_min=excluded.quiz_min,active=excluded.active,updated_at=now();
  insert into sf_medals_private.audit_events(actor_id,action,entity_id) values(u,'badge_save',v_id::text);
  return jsonb_build_object('id',v_id);
 elsif p_action='resource_link' then
  select * into r from sf_medals_private.resources where key=p_payload->>'canonical_key' and canonical_key=key;
  if not found then raise exception '请选择独立的作品主记录';end if;
  update sf_medals_private.resources set canonical_key=r.key where key=p_payload->>'resource_key' and resource_type=r.resource_type;
  if not found then raise exception '仅可关联相同类型的作品';end if;
  return jsonb_build_object('ok',true);
 elsif p_action='review' then
  select * into t from sf_medals_private.honor_templates where id=(p_payload->>'id')::uuid for update;
  if not found or t.review_status='removed' then raise exception '设计不存在或已下架';end if;
  mode:=p_payload->>'decision';
  if mode not in ('approved','rejected','removed') then raise exception '审核操作无效';end if;
  if mode<>'approved' and length(trim(coalesce(p_payload->>'note','')))<2 then raise exception '请填写处理理由';end if;
  if mode='approved' and t.review_status<>'pending' then raise exception '只能通过待审设计';end if;
  update sf_medals_private.honor_templates set review_status=mode,visibility=case when mode='approved' then 'public' else 'private' end,reviewed_by=u,reviewed_at=now(),review_note=coalesce(p_payload->>'note',''),updated_at=now() where id=t.id;
  if mode='removed' then update sf_medals_private.assets set blocked=true where id=t.asset_id or id in(select asset_id from sf_medals_private.honor_awards where template_id=t.id);end if;
  insert into sf_medals_private.audit_events(actor_id,action,entity_id,detail) values(u,'review',t.id::text,jsonb_build_object('decision',mode,'note',p_payload->>'note'));
  return jsonb_build_object('ok',true);
 elsif p_action='admin' then
  return jsonb_build_object('badges',coalesce((select jsonb_agg(to_jsonb(w)||jsonb_build_object('resource_title',catalog_row.title)) from sf_medals_private.work_badges w join sf_medals_private.resources catalog_row on catalog_row.key=w.resource_key),'[]'),
   'reports',coalesce((select jsonb_agg(to_jsonb(x)) from(select catalog_row.id,catalog_row.template_id,catalog_row.reason,catalog_row.status,catalog_row.created_at,review_template.title from sf_medals_private.reports catalog_row join sf_medals_private.honor_templates review_template on review_template.id=catalog_row.template_id where catalog_row.status='pending' order by catalog_row.created_at)x),'[]'),
   'audit',coalesce((select jsonb_agg(to_jsonb(x)) from(select id,action,entity_id,detail,created_at from sf_medals_private.audit_events order by created_at desc limit 100)x),'[]'),
   'unconfigured',(select count(*) from sf_medals_private.resources catalog_row where catalog_row.active and catalog_row.resource_type<>'episode' and not exists(select 1 from sf_medals_private.work_badges w where w.resource_key=catalog_row.canonical_key and w.active)));
 elsif p_action='resolve_report' then
  update sf_medals_private.reports set status='resolved',resolution=left(coalesce(p_payload->>'note','已处理'),1500) where id=(p_payload->>'id')::uuid;
  insert into sf_medals_private.audit_events(actor_id,action,entity_id) values(u,'resolve_report',p_payload->>'id');
  return jsonb_build_object('ok',true);
 end if;
 raise exception '未知操作';
end $function$
;