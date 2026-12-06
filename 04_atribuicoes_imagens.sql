-- =====================================================================
-- FIAMS · Atribuição de fichas aos alunos e imagens do portal
-- Execute DEPOIS de 03_plataforma.sql. Pode ser executado de novo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Atribuições: a supervisão distribui imóveis (fichas a preencher) aos alunos.
--    O aluno vê as atribuições no início do app e abre a ficha quando quiser;
--    a ficha continua sendo criada pelo próprio aluno (com o pré-preenchimento).
-- ---------------------------------------------------------------------
create table if not exists public.atribuicoes (
  id uuid primary key default gen_random_uuid(),
  imovel_id text not null references public.imoveis(id) on update cascade on delete cascade,
  aluno_id uuid not null references public.profiles(id) on delete cascade,
  atribuida_por uuid default auth.uid() references public.profiles(id) on delete set null,
  prazo date,
  observacao text not null default '',
  created_at timestamptz not null default now(),
  unique (imovel_id, aluno_id)
);
create index if not exists atribuicoes_aluno_idx on public.atribuicoes(aluno_id);

alter table public.atribuicoes enable row level security;
drop policy if exists at_read on public.atribuicoes;
create policy at_read on public.atribuicoes for select to authenticated
  using (aluno_id = auth.uid() or public.is_equipe());
drop policy if exists at_write on public.atribuicoes;
create policy at_write on public.atribuicoes for all to authenticated
  using (public.is_supervisor()) with check (public.is_supervisor());
revoke all on public.atribuicoes from anon;

-- ---------------------------------------------------------------------
-- 2. Imagens do portal: a administração escolhe as imagens de cada seção
--    (herói da capa, abertura de "O projeto" e seus blocos...).
--    origem 'upload' = arquivo no bucket público "portal";
--    origem 'ficha'  = foto de uma ficha publicada (bucket "fotos"; some se a ficha sair do portal).
-- ---------------------------------------------------------------------
create table if not exists public.portal_imagens (
  id uuid primary key default gen_random_uuid(),
  secao text not null check (secao in ('hero','apresentacao','projeto','sobre','metodologia','creditos')),
  origem text not null default 'upload' check (origem in ('upload','ficha')),
  path text not null,
  alt text not null default '',
  legenda text not null default '',
  ordem integer not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references public.profiles(id) on delete set null
);
create index if not exists portal_imagens_secao_idx on public.portal_imagens(secao, ordem);
drop trigger if exists portal_imagens_touch on public.portal_imagens;
create trigger portal_imagens_touch before update on public.portal_imagens
  for each row execute function public.touch_updated_at();

alter table public.portal_imagens enable row level security;
drop policy if exists pi_read_anon on public.portal_imagens;
create policy pi_read_anon on public.portal_imagens for select to anon using (ativo);
drop policy if exists pi_read on public.portal_imagens;
create policy pi_read on public.portal_imagens for select to authenticated using (ativo or public.is_admin());
drop policy if exists pi_write on public.portal_imagens;
create policy pi_write on public.portal_imagens for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.portal_imagens from anon;
grant select (id, secao, origem, path, alt, legenda, ordem, ativo) on public.portal_imagens to anon;

-- bucket público só para as imagens do portal (as fotos das fichas continuam no bucket privado "fotos")
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portal', 'portal', true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- leitura pública vem do bucket ser público (URL direta); a API (listar/remover) fica com a administração
drop policy if exists portal_admin_select on storage.objects;
create policy portal_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'portal' and public.is_admin());
drop policy if exists portal_admin_insert on storage.objects;
create policy portal_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'portal' and public.is_admin());
drop policy if exists portal_admin_update on storage.objects;
create policy portal_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'portal' and public.is_admin()) with check (bucket_id = 'portal' and public.is_admin());
drop policy if exists portal_admin_delete on storage.objects;
create policy portal_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'portal' and public.is_admin());
