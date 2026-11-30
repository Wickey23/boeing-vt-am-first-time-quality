\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
grant usage on schema auth to authenticated,anon;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
\i docs/collaboration-schema.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
insert into public.orientai_shared_documents(id,owner_id,title) values ('10000000-0000-0000-0000-000000000001',auth.uid(),'Test');
insert into public.orientai_shared_revisions(document_id,revision,snapshot) values ('10000000-0000-0000-0000-000000000001',1,'{}');
insert into public.orientai_shared_reviewers values ('10000000-0000-0000-0000-000000000001',auth.uid(),'00000000-0000-0000-0000-000000000002');
do $$begin
 begin insert into public.orientai_shared_revisions(document_id,revision,previous_revision,snapshot) values ('10000000-0000-0000-0000-000000000001',1,null,'{}'); raise exception 'duplicate revision allowed'; exception when unique_violation then null; end;
 begin update public.orientai_shared_revisions set snapshot='{"bad":1}'; raise exception 'revision overwrite allowed'; exception when insufficient_privilege then null; end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$begin
 if (select count(*) from public.orientai_shared_revisions)<>1 then raise exception 'reviewer cannot read'; end if;
 begin insert into public.orientai_shared_revisions(document_id,revision,previous_revision,snapshot) values ('10000000-0000-0000-0000-000000000001',2,1,'{}'); raise exception 'reviewer publish allowed'; exception when insufficient_privilege then null; end;
 begin insert into public.orientai_shared_reviewers values ('10000000-0000-0000-0000-000000000001',auth.uid(),'00000000-0000-0000-0000-000000000003'); raise exception 'reviewer escalated privileges'; exception when foreign_key_violation or insufficient_privilege then null; end;
end$$;
insert into public.orientai_shared_comments(document_id,revision,author_id,body) values ('10000000-0000-0000-0000-000000000001',1,auth.uid(),'review');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$begin if (select count(*) from public.orientai_shared_documents)<>0 or (select count(*) from public.orientai_shared_revisions)<>0 or (select count(*) from public.orientai_shared_comments)<>0 then raise exception 'uninvited user read'; end if; end$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
delete from public.orientai_shared_reviewers where reviewer_id='00000000-0000-0000-0000-000000000002';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$begin if (select count(*) from public.orientai_shared_revisions)<>0 then raise exception 'revoked access retained'; end if; end$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"is_anonymous":true}',false);
do $$begin if (select count(*) from public.orientai_shared_documents)<>0 then raise exception 'anonymous session read'; end if; end$$;
reset role;
set role anon;
do $$begin begin perform * from public.orientai_shared_documents; raise exception 'anonymous API read'; exception when insufficient_privilege then null; end; end$$;
reset role;
select 'Collaboration RLS isolation checks passed' as result;
