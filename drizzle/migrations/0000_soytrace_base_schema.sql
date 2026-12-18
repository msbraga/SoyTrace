-- ============ ENUMS ============
create type public.app_role as enum ('produtor','transportador','armazem','importador','admin');
create type public.account_status as enum ('pendente','aprovado','rejeitado');
create type public.qr_status as enum ('rascunho','ativo','encerrado');
create type public.lote_status as enum ('criado','em_transporte','armazenado','embarcado','entregue');
create type public.vinculo_status as enum ('ativo','encerrado');
create type public.aceite_status as enum ('pendente','aceito','recusado');
create type public.verificacao_resultado as enum ('conforme','nao_conforme','inconclusivo');

-- ============ TABLES ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nome text not null default '',
  empresa text not null default '',
  documento text,
  tipo_documento text check (tipo_documento in ('cpf','cnpj','tax_id')),
  pais text not null default 'BR',
  telefone text not null default '',
  idioma text not null default 'pt' check (idioma in ('pt','en')),
  status public.account_status not null default 'pendente',
  aprovado_por uuid,
  aprovado_em timestamptz,
  created_at timestamptz not null default now()
);
create unique index profiles_documento_key on public.profiles (upper(documento)) where documento is not null and documento <> '';
create index profiles_email_idx on public.profiles (lower(email));
create index profiles_status_idx on public.profiles (status, created_at desc);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now()
);

create table public.fazendas (
  id uuid primary key default gen_random_uuid(),
  produtor_id uuid not null references public.profiles(id),
  nome text not null check (char_length(nome) between 1 and 120),
  numero_car text not null check (char_length(numero_car) between 1 and 60),
  municipio text not null default '',
  uf text not null default '',
  created_at timestamptz not null default now()
);
create index fazendas_produtor_idx on public.fazendas (produtor_id, created_at desc);

create table public.talhoes (
  id uuid primary key default gen_random_uuid(),
  fazenda_id uuid not null references public.fazendas(id) on delete restrict,
  nome text not null check (char_length(nome) between 1 and 120),
  poligono jsonb,
  area_ha numeric(12,2) check (area_ha is null or area_ha > 0),
  documento_origem_path text,
  created_at timestamptz not null default now()
);
create index talhoes_fazenda_idx on public.talhoes (fazenda_id);

create sequence public.lote_codigo_seq;

create table public.lotes (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique default ('ST-' || to_char(nextval('public.lote_codigo_seq'), 'FM000000')),
  produtor_id uuid not null references public.profiles(id),
  talhao_id uuid not null references public.talhoes(id) on delete restrict,
  volume_t numeric(12,3) not null check (volume_t > 0),
  safra text not null check (char_length(safra) between 4 and 12),
  status_atual public.lote_status not null default 'criado',
  qr_status public.qr_status not null default 'rascunho',
  qr_token text not null unique default (replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','')),
  created_at timestamptz not null default now()
);
create index lotes_produtor_idx on public.lotes (produtor_id, created_at desc);
create index lotes_talhao_idx on public.lotes (talhao_id);

create table public.lote_vinculos (
  id uuid primary key default gen_random_uuid(),
  lote_id uuid not null references public.lotes(id) on delete restrict,
  user_id uuid not null references public.profiles(id),
  papel public.app_role not null check (papel in ('transportador','armazem','importador')),
  etapa text not null default '',
  status public.vinculo_status not null default 'ativo',
  aceite public.aceite_status not null default 'pendente',
  vinculado_por uuid not null,
  aceito_em timestamptz,
  encerrado_em timestamptz,
  encerrado_por uuid,
  created_at timestamptz not null default now()
);
create index lote_vinculos_lote_idx on public.lote_vinculos (lote_id);
create index lote_vinculos_user_idx on public.lote_vinculos (user_id, status, aceite);
create unique index lote_vinculos_ativo_key on public.lote_vinculos (lote_id, user_id, papel) where status = 'ativo';

create table public.documentos (
  id uuid primary key default gen_random_uuid(),
  lote_id uuid not null references public.lotes(id) on delete restrict,
  tipo text not null check (char_length(tipo) between 1 and 60),
  versao integer not null default 1 check (versao > 0),
  arquivo_path text not null,
  validade date,
  enviado_por uuid not null,
  enviado_em timestamptz not null default now(),
  excluido_em timestamptz,
  excluido_por uuid
);
create index documentos_lote_idx on public.documentos (lote_id, enviado_em desc);

create table public.eventos_rastreamento (
  id uuid primary key default gen_random_uuid(),
  lote_id uuid not null references public.lotes(id) on delete restrict,
  tipo_status public.lote_status not null,
  local_descricao text not null default '',
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  ocorrido_em timestamptz not null default now(),
  registrado_por uuid not null
);
create index eventos_lote_idx on public.eventos_rastreamento (lote_id, ocorrido_em desc);

create table public.viagens (
  id uuid primary key default gen_random_uuid(),
  lote_id uuid not null references public.lotes(id) on delete restrict,
  transportador_id uuid not null references public.profiles(id),
  vinculo_id uuid references public.lote_vinculos(id),
  inicio timestamptz not null default now(),
  fim timestamptz
);
create index viagens_lote_idx on public.viagens (lote_id, inicio desc);
create index viagens_transportador_idx on public.viagens (transportador_id);
create index viagens_vinculo_idx on public.viagens (vinculo_id);

create table public.posicoes (
  id bigint generated always as identity primary key,
  viagem_id uuid not null references public.viagens(id) on delete restrict,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  registrado_em timestamptz not null default now()
);
create index posicoes_viagem_idx on public.posicoes (viagem_id, registrado_em desc);

create table public.verificacoes_desmatamento (
  id uuid primary key default gen_random_uuid(),
  talhao_id uuid not null references public.talhoes(id) on delete restrict,
  documento_id uuid references public.documentos(id),
  verificado_em timestamptz not null default now(),
  resultado public.verificacao_resultado not null,
  pct_desmatamento numeric(6,3) check (pct_desmatamento is null or pct_desmatamento between 0 and 100),
  pct_sobreposicao numeric(6,3) check (pct_sobreposicao is null or pct_sobreposicao between 0 and 100),
  relatorio jsonb,
  relatorio_path text
);
create index verificacoes_talhao_idx on public.verificacoes_desmatamento (talhao_id, verificado_em desc);
create index verificacoes_documento_idx on public.verificacoes_desmatamento (documento_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid,
  acao text not null,
  tabela text not null,
  registro_id uuid,
  lote_id uuid,
  dados jsonb,
  criado_em timestamptz not null default now()
);
create index audit_log_lote_idx on public.audit_log (lote_id, criado_em desc);
create index audit_log_criado_idx on public.audit_log (criado_em desc);

-- ============ GRANTS ============
grant select on public.profiles to authenticated;
grant update (nome, empresa, telefone, idioma) on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select, insert, update, delete on public.fazendas, public.talhoes to authenticated;
grant select on public.lotes to authenticated;
grant update (volume_t, safra, qr_status) on public.lotes to authenticated;
grant select on public.lote_vinculos to authenticated;
grant select, insert on public.documentos to authenticated;
grant update (excluido_em, excluido_por) on public.documentos to authenticated;
grant select, insert on public.eventos_rastreamento to authenticated;
grant select, insert on public.viagens to authenticated;
grant update (fim) on public.viagens to authenticated;
grant select, insert on public.posicoes to authenticated;
grant select on public.verificacoes_desmatamento to authenticated;
grant select on public.audit_log to authenticated;
grant all on public.profiles, public.user_roles, public.fazendas, public.talhoes, public.lotes,
  public.lote_vinculos, public.documentos, public.eventos_rastreamento, public.viagens,
  public.posicoes, public.verificacoes_desmatamento, public.audit_log to service_role;
grant usage, select on sequence public.lote_codigo_seq to service_role;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.fazendas enable row level security;
alter table public.talhoes enable row level security;
alter table public.lotes enable row level security;
alter table public.lote_vinculos enable row level security;
alter table public.documentos enable row level security;
alter table public.eventos_rastreamento enable row level security;
alter table public.viagens enable row level security;
alter table public.posicoes enable row level security;
alter table public.verificacoes_desmatamento enable row level security;
alter table public.audit_log enable row level security;

-- ============ HELPER FUNCTIONS ============
create function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create function public.is_approved(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = _user_id and status = 'aprovado')
$$;

create function public.user_lote_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select l.id from public.lotes l
   where l.produtor_id = auth.uid() and public.is_approved(auth.uid())
  union
  select v.lote_id from public.lote_vinculos v
   where v.user_id = auth.uid() and v.status = 'ativo' and v.aceite = 'aceito'
     and public.is_approved(auth.uid())
$$;

create function public.user_talhao_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select l.talhao_id from public.lotes l where l.id in (select public.user_lote_ids())
$$;

create function public.user_fazenda_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select t.fazenda_id from public.talhoes t where t.id in (select public.user_talhao_ids())
$$;

-- ============ POLICIES ============
create policy "profiles_select" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "user_roles_select" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create policy "fazendas_select" on public.fazendas for select to authenticated
  using (
    (produtor_id = (select auth.uid()) and (select public.is_approved((select auth.uid()))))
    or id in (select public.user_fazenda_ids())
    or (select public.has_role((select auth.uid()), 'admin'))
  );
create policy "fazendas_insert" on public.fazendas for insert to authenticated
  with check (
    produtor_id = (select auth.uid())
    and (select public.is_approved((select auth.uid())))
    and (select public.has_role((select auth.uid()), 'produtor'))
  );
create policy "fazendas_update" on public.fazendas for update to authenticated
  using (produtor_id = (select auth.uid()) and (select public.is_approved((select auth.uid()))))
  with check (produtor_id = (select auth.uid()) and (select public.has_role((select auth.uid()), 'produtor')));
create policy "fazendas_delete" on public.fazendas for delete to authenticated
  using (produtor_id = (select auth.uid()) and (select public.is_approved((select auth.uid()))));

create policy "talhoes_select" on public.talhoes for select to authenticated
  using (
    fazenda_id in (select f.id from public.fazendas f where f.produtor_id = (select auth.uid()))
    or id in (select public.user_talhao_ids())
    or (select public.has_role((select auth.uid()), 'admin'))
  );
create policy "talhoes_insert" on public.talhoes for insert to authenticated
  with check (
    fazenda_id in (select f.id from public.fazendas f where f.produtor_id = (select auth.uid()))
    and (select public.has_role((select auth.uid()), 'produtor'))
  );
create policy "talhoes_update" on public.talhoes for update to authenticated
  using (fazenda_id in (select f.id from public.fazendas f where f.produtor_id = (select auth.uid())))
  with check (fazenda_id in (select f.id from public.fazendas f where f.produtor_id = (select auth.uid())));
create policy "talhoes_delete" on public.talhoes for delete to authenticated
  using (fazenda_id in (select f.id from public.fazendas f where f.produtor_id = (select auth.uid())));

create policy "lotes_select" on public.lotes for select to authenticated
  using (
    id in (select public.user_lote_ids())
    or (select public.has_role((select auth.uid()), 'admin'))
  );
create policy "lotes_update" on public.lotes for update to authenticated
  using (produtor_id = (select auth.uid()) and (select public.is_approved((select auth.uid()))))
  with check (produtor_id = (select auth.uid()));

create policy "lote_vinculos_select" on public.lote_vinculos for select to authenticated
  using (
    user_id = (select auth.uid())
    or lote_id in (select l.id from public.lotes l where l.produtor_id = (select auth.uid()))
    or (select public.has_role((select auth.uid()), 'admin'))
  );

create policy "documentos_select" on public.documentos for select to authenticated
  using (
    lote_id in (select public.user_lote_ids())
    or (select public.has_role((select auth.uid()), 'admin'))
  );
create policy "documentos_insert" on public.documentos for insert to authenticated
  with check (enviado_por = (select auth.uid()) and lote_id in (select public.user_lote_ids()));
create policy "documentos_soft_delete" on public.documentos for update to authenticated
  using (
    lote_id in (select public.user_lote_ids())
    and (enviado_por = (select auth.uid())
         or lote_id in (select l.id from public.lotes l where l.produtor_id = (select auth.uid())))
  )
  with check (excluido_por = (select auth.uid()) and excluido_em is not null);

create policy "eventos_select" on public.eventos_rastreamento for select to authenticated
  using (
    lote_id in (select public.user_lote_ids())
    or (select public.has_role((select auth.uid()), 'admin'))
  );
create policy "eventos_insert" on public.eventos_rastreamento for insert to authenticated
  with check (registrado_por = (select auth.uid()) and lote_id in (select public.user_lote_ids()));

create policy "viagens_select" on public.viagens for select to authenticated
  using (
    lote_id in (select public.user_lote_ids())
    or (select public.has_role((select auth.uid()), 'admin'))
  );
create policy "viagens_insert" on public.viagens for insert to authenticated
  with check (
    transportador_id = (select auth.uid())
    and (select public.has_role((select auth.uid()), 'transportador'))
    and lote_id in (select public.user_lote_ids())
  );
create policy "viagens_update" on public.viagens for update to authenticated
  using (transportador_id = (select auth.uid()) and lote_id in (select public.user_lote_ids()))
  with check (transportador_id = (select auth.uid()));

create policy "posicoes_select" on public.posicoes for select to authenticated
  using (viagem_id in (select v.id from public.viagens v));
create policy "posicoes_insert" on public.posicoes for insert to authenticated
  with check (
    viagem_id in (select v.id from public.viagens v
                   where v.transportador_id = (select auth.uid()) and v.fim is null)
  );

create policy "verificacoes_select" on public.verificacoes_desmatamento for select to authenticated
  using (talhao_id in (select t.id from public.talhoes t));

create policy "audit_log_select_admin" on public.audit_log for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- ============ SIGNUP TRIGGER ============
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  _meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  _role text := nullif(_meta->>'role', '');
  _doc text := nullif(upper(regexp_replace(coalesce(_meta->>'documento',''), '[^0-9A-Za-z]', '', 'g')), '');
  _tipo text := nullif(_meta->>'tipo_documento', '');
begin
  if _tipo is not null and _tipo not in ('cpf','cnpj','tax_id') then
    _tipo := null;
  end if;
  insert into public.profiles (id, email, nome, empresa, documento, tipo_documento, pais, telefone, idioma)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    left(coalesce(_meta->>'nome', ''), 120),
    left(coalesce(_meta->>'empresa', ''), 160),
    left(_doc, 30),
    _tipo,
    left(coalesce(nullif(_meta->>'pais',''), 'BR'), 60),
    left(coalesce(_meta->>'telefone', ''), 30),
    case when _meta->>'idioma' = 'en' then 'en' else 'pt' end
  );
  if _role is not null then
    if _role not in ('produtor','transportador','armazem','importador') then
      raise exception 'Papel inválido no cadastro';
    end if;
    insert into public.user_roles (user_id, role) values (new.id, _role::public.app_role);
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ BUSINESS FUNCTIONS ============
create function public._vincular(_lote_id uuid, _identificador text, _papel public.app_role, _etapa text, _por uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  _ident text := btrim(coalesce(_identificador, ''));
  _alvo uuid;
  _id uuid;
begin
  if _papel not in ('transportador','armazem','importador') then
    raise exception 'PAPEL_INVALIDO';
  end if;
  if _ident = '' or char_length(_ident) > 255 then
    raise exception 'IDENTIFICADOR_INVALIDO';
  end if;
  if position('@' in _ident) > 0 then
    select p.id into _alvo from public.profiles p
      join public.user_roles r on r.user_id = p.id
     where lower(p.email) = lower(_ident) and r.role = _papel and p.status = 'aprovado';
  else
    select p.id into _alvo from public.profiles p
      join public.user_roles r on r.user_id = p.id
     where upper(p.documento) = upper(regexp_replace(_ident, '[^0-9A-Za-z]', '', 'g'))
       and r.role = _papel and p.status = 'aprovado';
  end if;
  if _alvo is null then
    raise exception 'USUARIO_NAO_ENCONTRADO' using detail = _ident;
  end if;
  if exists (select 1 from public.lote_vinculos v
              where v.lote_id = _lote_id and v.user_id = _alvo and v.papel = _papel and v.status = 'ativo') then
    raise exception 'VINCULO_DUPLICADO' using detail = _ident;
  end if;
  if _papel = 'importador' and exists (select 1 from public.lote_vinculos v
              where v.lote_id = _lote_id and v.papel = 'importador' and v.status = 'ativo') then
    raise exception 'IMPORTADOR_JA_VINCULADO';
  end if;
  insert into public.lote_vinculos (lote_id, user_id, papel, etapa, aceite, aceito_em, vinculado_por)
  values (
    _lote_id, _alvo, _papel, left(coalesce(_etapa, ''), 80),
    case when _papel = 'importador' then 'pendente'::public.aceite_status else 'aceito'::public.aceite_status end,
    case when _papel = 'importador' then null else now() end,
    _por
  ) returning id into _id;
  return _id;
end $$;

create function public.criar_lote(_talhao_id uuid, _safra text, _volume_t numeric, _vinculos jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  _uid uuid := auth.uid();
  _lote uuid;
  _fazenda text;
  _v jsonb;
begin
  if _uid is null or not public.is_approved(_uid) or not public.has_role(_uid, 'produtor') then
    raise exception 'NAO_AUTORIZADO' using errcode = '42501';
  end if;
  select f.nome into _fazenda from public.talhoes t
    join public.fazendas f on f.id = t.fazenda_id
   where t.id = _talhao_id and f.produtor_id = _uid;
  if _fazenda is null then
    raise exception 'TALHAO_INVALIDO';
  end if;
  if _volume_t is null or _volume_t <= 0 or _volume_t > 10000000 then
    raise exception 'VOLUME_INVALIDO';
  end if;
  if _safra is null or char_length(btrim(_safra)) not between 4 and 12 then
    raise exception 'SAFRA_INVALIDA';
  end if;
  if jsonb_typeof(coalesce(_vinculos, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(_vinculos, '[]'::jsonb)) > 20 then
    raise exception 'VINCULOS_INVALIDOS';
  end if;
  insert into public.lotes (produtor_id, talhao_id, volume_t, safra)
  values (_uid, _talhao_id, _volume_t, btrim(_safra))
  returning id into _lote;
  insert into public.eventos_rastreamento (lote_id, tipo_status, local_descricao, registrado_por)
  values (_lote, 'criado', _fazenda, _uid);
  for _v in select * from jsonb_array_elements(coalesce(_vinculos, '[]'::jsonb)) loop
    perform public._vincular(_lote, _v->>'identificador', (_v->>'papel')::public.app_role, _v->>'etapa', _uid);
  end loop;
  return _lote;
end $$;

create function public.adicionar_vinculo(_lote_id uuid, _identificador text, _papel public.app_role, _etapa text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid();
begin
  if _uid is null or not public.is_approved(_uid)
     or not exists (select 1 from public.lotes l where l.id = _lote_id and l.produtor_id = _uid) then
    raise exception 'NAO_AUTORIZADO' using errcode = '42501';
  end if;
  return public._vincular(_lote_id, _identificador, _papel, _etapa, _uid);
end $$;

create function public.encerrar_vinculo(_vinculo_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid();
begin
  if _uid is null or not public.is_approved(_uid) then
    raise exception 'NAO_AUTORIZADO' using errcode = '42501';
  end if;
  update public.lote_vinculos v
     set status = 'encerrado', encerrado_em = now(), encerrado_por = _uid
   where v.id = _vinculo_id and v.status = 'ativo'
     and v.lote_id in (select l.id from public.lotes l where l.produtor_id = _uid);
  if not found then
    raise exception 'VINCULO_NAO_ENCONTRADO';
  end if;
end $$;

create function public.responder_convite(_vinculo_id uuid, _aceitar boolean)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid();
begin
  if _uid is null or not public.is_approved(_uid) then
    raise exception 'NAO_AUTORIZADO' using errcode = '42501';
  end if;
  if _aceitar then
    update public.lote_vinculos set aceite = 'aceito', aceito_em = now()
     where id = _vinculo_id and user_id = _uid and status = 'ativo' and aceite = 'pendente';
  else
    update public.lote_vinculos
       set aceite = 'recusado', status = 'encerrado', encerrado_em = now(), encerrado_por = _uid
     where id = _vinculo_id and user_id = _uid and status = 'ativo' and aceite = 'pendente';
  end if;
  if not found then
    raise exception 'CONVITE_NAO_ENCONTRADO';
  end if;
end $$;

create function public.meus_convites()
returns table (vinculo_id uuid, lote_id uuid, codigo text, safra text, volume_t numeric,
               produtor_nome text, produtor_empresa text, etapa text, criado_em timestamptz)
language sql stable security definer set search_path = public as $$
  select v.id, l.id, l.codigo, l.safra, l.volume_t, p.nome, p.empresa, v.etapa, v.created_at
    from public.lote_vinculos v
    join public.lotes l on l.id = v.lote_id
    join public.profiles p on p.id = l.produtor_id
   where v.user_id = auth.uid() and v.status = 'ativo' and v.aceite = 'pendente'
     and public.is_approved(auth.uid())
   order by v.created_at desc
$$;

create function public.lote_participantes(_lote_id uuid)
returns table (vinculo_id uuid, user_id uuid, papel public.app_role, etapa text,
               status public.vinculo_status, aceite public.aceite_status,
               nome text, empresa text, criado_em timestamptz, encerrado_em timestamptz)
language sql stable security definer set search_path = public as $$
  select null::uuid, p.id, 'produtor'::public.app_role, 'producao'::text,
         'ativo'::public.vinculo_status, 'aceito'::public.aceite_status,
         p.nome, p.empresa, l.created_at, null::timestamptz
    from public.lotes l join public.profiles p on p.id = l.produtor_id
   where l.id = _lote_id
     and (l.id in (select public.user_lote_ids()) or public.has_role(auth.uid(), 'admin'))
  union all
  select v.id, v.user_id, v.papel, v.etapa, v.status, v.aceite, p.nome, p.empresa, v.created_at, v.encerrado_em
    from public.lote_vinculos v join public.profiles p on p.id = v.user_id
   where v.lote_id = _lote_id
     and (
       public.has_role(auth.uid(), 'admin')
       or exists (select 1 from public.lotes l where l.id = _lote_id and l.produtor_id = auth.uid() and public.is_approved(auth.uid()))
       or (v.status = 'ativo' and _lote_id in (select public.user_lote_ids()))
     )
$$;

create function public.admin_definir_status(_user_id uuid, _status public.account_status)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid();
begin
  if _uid is null or not public.has_role(_uid, 'admin') then
    raise exception 'NAO_AUTORIZADO' using errcode = '42501';
  end if;
  if _user_id = _uid then
    raise exception 'PROPRIA_CONTA';
  end if;
  update public.profiles
     set status = _status,
         aprovado_por = case when _status = 'pendente' then null else _uid end,
         aprovado_em = case when _status = 'pendente' then null else now() end
   where id = _user_id;
  if not found then
    raise exception 'CONTA_NAO_ENCONTRADA';
  end if;
end $$;

-- ============ STATUS + AUDIT TRIGGERS ============
create function public.sync_lote_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.lotes set status_atual = new.tipo_status where id = new.lote_id;
  return new;
end $$;
create trigger eventos_sync_lote_status after insert on public.eventos_rastreamento
  for each row execute function public.sync_lote_status();

create function public.audit_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  _row jsonb;
  _lote uuid;
begin
  if tg_op = 'DELETE' then _row := to_jsonb(old); else _row := to_jsonb(new); end if;
  _row := _row - 'qr_token' - 'poligono';
  if tg_table_name = 'lotes' then
    _lote := (_row->>'id')::uuid;
  else
    _lote := nullif(_row->>'lote_id', '')::uuid;
  end if;
  insert into public.audit_log (user_id, acao, tabela, registro_id, lote_id, dados)
  values (auth.uid(), tg_op, tg_table_name, nullif(_row->>'id','')::uuid, _lote, _row);
  return null;
end $$;

create trigger audit_profiles after insert or update or delete on public.profiles for each row execute function public.audit_trigger();
create trigger audit_user_roles after insert or update or delete on public.user_roles for each row execute function public.audit_trigger();
create trigger audit_fazendas after insert or update or delete on public.fazendas for each row execute function public.audit_trigger();
create trigger audit_talhoes after insert or update or delete on public.talhoes for each row execute function public.audit_trigger();
create trigger audit_lotes after insert or update or delete on public.lotes for each row execute function public.audit_trigger();
create trigger audit_lote_vinculos after insert or update or delete on public.lote_vinculos for each row execute function public.audit_trigger();
create trigger audit_documentos after insert or update or delete on public.documentos for each row execute function public.audit_trigger();
create trigger audit_eventos after insert or update or delete on public.eventos_rastreamento for each row execute function public.audit_trigger();
create trigger audit_viagens after insert or update or delete on public.viagens for each row execute function public.audit_trigger();
create trigger audit_verificacoes after insert or update or delete on public.verificacoes_desmatamento for each row execute function public.audit_trigger();

create function public.audit_log_imutavel()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'audit_log é somente inserção';
end $$;
create trigger audit_log_no_change before update or delete on public.audit_log
  for each row execute function public.audit_log_imutavel();

-- ============ FUNCTION PRIVILEGES ============
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.is_approved(uuid) from public, anon;
revoke execute on function public.user_lote_ids() from public, anon;
revoke execute on function public.user_talhao_ids() from public, anon;
revoke execute on function public.user_fazenda_ids() from public, anon;
revoke execute on function public.criar_lote(uuid, text, numeric, jsonb) from public, anon;
revoke execute on function public.adicionar_vinculo(uuid, text, public.app_role, text) from public, anon;
revoke execute on function public.encerrar_vinculo(uuid) from public, anon;
revoke execute on function public.responder_convite(uuid, boolean) from public, anon;
revoke execute on function public.meus_convites() from public, anon;
revoke execute on function public.lote_participantes(uuid) from public, anon;
revoke execute on function public.admin_definir_status(uuid, public.account_status) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function public.is_approved(uuid) to authenticated, service_role;
grant execute on function public.user_lote_ids() to authenticated, service_role;
grant execute on function public.user_talhao_ids() to authenticated, service_role;
grant execute on function public.user_fazenda_ids() to authenticated, service_role;
grant execute on function public.criar_lote(uuid, text, numeric, jsonb) to authenticated;
grant execute on function public.adicionar_vinculo(uuid, text, public.app_role, text) to authenticated;
grant execute on function public.encerrar_vinculo(uuid) to authenticated;
grant execute on function public.responder_convite(uuid, boolean) to authenticated;
grant execute on function public.meus_convites() to authenticated;
grant execute on function public.lote_participantes(uuid) to authenticated;
grant execute on function public.admin_definir_status(uuid, public.account_status) to authenticated;
revoke execute on function public._vincular(uuid, text, public.app_role, text, uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.sync_lote_status() from public, anon, authenticated;
revoke execute on function public.audit_trigger() from public, anon, authenticated;
revoke execute on function public.audit_log_imutavel() from public, anon, authenticated;

-- ============ STORAGE POLICIES ============
create policy "documentos_bucket_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'documentos'
    and ((storage.foldername(name))[1] in (select x::text from public.user_lote_ids() x)
         or (select public.has_role((select auth.uid()), 'admin')))
  );
create policy "documentos_bucket_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] in (select x::text from public.user_lote_ids() x)
  );
create policy "origem_bucket_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'origem'
    and ((storage.foldername(name))[1] = (select auth.uid())::text
         or (select public.has_role((select auth.uid()), 'admin')))
  );
create policy "origem_bucket_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'origem'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_approved((select auth.uid())))
    and (select public.has_role((select auth.uid()), 'produtor'))
  );
