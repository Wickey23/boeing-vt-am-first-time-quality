-- Deployment candidate. Apply only to a dedicated approved ORIENTAI test project.
begin;
create table public.orientai_shared_documents (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id),
 title text not null check (length(btrim(title)) between 1 and 80),
 created_at timestamptz not null default now(),
 unique(id,owner_id)
);
create table public.orientai_shared_reviewers (
 document_id uuid not null,
 owner_id uuid not null,
 reviewer_id uuid not null references auth.users(id),
 primary key(document_id,reviewer_id),
 foreign key(document_id,owner_id) references public.orientai_shared_documents(id,owner_id) on delete cascade,
 check(owner_id<>reviewer_id)
);
create table public.orientai_shared_revisions (
 document_id uuid not null references public.orientai_shared_documents(id),
 revision integer not null check(revision between 1 and 10000),
 previous_revision integer,
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=1048576),
 created_at timestamptz not null default now(),
 primary key(document_id,revision),
 foreign key(document_id,previous_revision) references public.orientai_shared_revisions(document_id,revision),
 check((revision=1 and previous_revision is null) or (revision>1 and previous_revision is not null and previous_revision=revision-1))
);
create table public.orientai_shared_comments (
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null,
 revision integer not null,
 author_id uuid not null references auth.users(id),
 body text not null check(length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now(),
 foreign key(document_id,revision) references public.orientai_shared_revisions(document_id,revision)
);
alter table public.orientai_shared_documents enable row level security;
alter table public.orientai_shared_reviewers enable row level security;
alter table public.orientai_shared_revisions enable row level security;
alter table public.orientai_shared_comments enable row level security;
revoke all on public.orientai_shared_documents,public.orientai_shared_reviewers,public.orientai_shared_revisions,public.orientai_shared_comments from public,anon,authenticated;
grant select,insert on public.orientai_shared_documents,public.orientai_shared_revisions,public.orientai_shared_comments to authenticated;
grant select,insert,delete on public.orientai_shared_reviewers to authenticated;
create policy documents_read on public.orientai_shared_documents for select to authenticated using (
 (select auth.uid())=owner_id or exists(select 1 from public.orientai_shared_reviewers m where m.document_id=id and m.reviewer_id=(select auth.uid()))
);
create policy documents_create on public.orientai_shared_documents for insert to authenticated with check(owner_id=(select auth.uid()));
create policy reviewers_read on public.orientai_shared_reviewers for select to authenticated using(owner_id=(select auth.uid()) or reviewer_id=(select auth.uid()));
create policy reviewers_create on public.orientai_shared_reviewers for insert to authenticated with check(owner_id=(select auth.uid()));
create policy reviewers_revoke on public.orientai_shared_reviewers for delete to authenticated using(owner_id=(select auth.uid()));
create policy revisions_read on public.orientai_shared_revisions for select to authenticated using(exists(select 1 from public.orientai_shared_documents d where d.id=document_id));
create policy revisions_publish on public.orientai_shared_revisions for insert to authenticated with check(exists(select 1 from public.orientai_shared_documents d where d.id=document_id and d.owner_id=(select auth.uid())));
create policy comments_read on public.orientai_shared_comments for select to authenticated using(exists(select 1 from public.orientai_shared_documents d where d.id=document_id));
create policy comments_create on public.orientai_shared_comments for insert to authenticated with check(author_id=(select auth.uid()) and exists(select 1 from public.orientai_shared_documents d where d.id=document_id));
-- Anonymous sign-ins also have the authenticated role; reject them explicitly.
create policy documents_nonanonymous on public.orientai_shared_documents as restrictive for all to authenticated using(coalesce((select auth.jwt())->>'is_anonymous','false')<>'true') with check(coalesce((select auth.jwt())->>'is_anonymous','false')<>'true');
create policy reviewers_nonanonymous on public.orientai_shared_reviewers as restrictive for all to authenticated using(coalesce((select auth.jwt())->>'is_anonymous','false')<>'true') with check(coalesce((select auth.jwt())->>'is_anonymous','false')<>'true');
create policy revisions_nonanonymous on public.orientai_shared_revisions as restrictive for all to authenticated using(coalesce((select auth.jwt())->>'is_anonymous','false')<>'true') with check(coalesce((select auth.jwt())->>'is_anonymous','false')<>'true');
create policy comments_nonanonymous on public.orientai_shared_comments as restrictive for all to authenticated using(coalesce((select auth.jwt())->>'is_anonymous','false')<>'true') with check(coalesce((select auth.jwt())->>'is_anonymous','false')<>'true');
create index orientai_reviewer_lookup on public.orientai_shared_reviewers(reviewer_id,document_id);
create index orientai_document_owner on public.orientai_shared_documents(owner_id);
create index orientai_comment_revision on public.orientai_shared_comments(document_id,revision);
commit;
