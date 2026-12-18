create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles
     where user_id = _user_id and role = _role
       and (auth.uid() is null or _user_id = auth.uid())
  )
$$;

create or replace function public.is_approved(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
     where id = _user_id and status = 'aprovado'
       and (auth.uid() is null or _user_id = auth.uid())
  )
$$;

create function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'admin') and public.is_approved(auth.uid())
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

alter policy "profiles_select" on public.profiles
  using (id = (select auth.uid()) or (select public.is_admin()));

alter policy "user_roles_select" on public.user_roles
  using (user_id = (select auth.uid()) or (select public.is_admin()));

alter policy "fazendas_select" on public.fazendas
  using (
    (produtor_id = (select auth.uid()) and (select public.is_approved((select auth.uid()))))
    or id in (select public.user_fazenda_ids())
    or (select public.is_admin())
  );

alter policy "talhoes_select" on public.talhoes
  using (
    fazenda_id in (select f.id from public.fazendas f where f.produtor_id = (select auth.uid()))
    or id in (select public.user_talhao_ids())
    or (select public.is_admin())
  );

alter policy "lotes_select" on public.lotes
  using (id in (select public.user_lote_ids()) or (select public.is_admin()));

alter policy "lote_vinculos_select" on public.lote_vinculos
  using (
    (user_id = (select auth.uid()) and status = 'ativo' and (select public.is_approved((select auth.uid()))))
    or lote_id in (select l.id from public.lotes l where l.produtor_id = (select auth.uid()))
    or (select public.is_admin())
  );

alter policy "documentos_select" on public.documentos
  using (lote_id in (select public.user_lote_ids()) or (select public.is_admin()));

alter policy "eventos_select" on public.eventos_rastreamento
  using (lote_id in (select public.user_lote_ids()) or (select public.is_admin()));

alter policy "viagens_select" on public.viagens
  using (lote_id in (select public.user_lote_ids()) or (select public.is_admin()));

alter policy "audit_log_select_admin" on public.audit_log
  using ((select public.is_admin()));

alter policy "documentos_bucket_select" on storage.objects
  using (
    bucket_id = 'documentos'
    and ((storage.foldername(name))[1] in (select x::text from public.user_lote_ids() x)
         or (select public.is_admin()))
  );

alter policy "origem_bucket_select" on storage.objects
  using (
    bucket_id = 'origem'
    and ((storage.foldername(name))[1] = (select auth.uid())::text
         or (select public.is_admin()))
  );

create or replace function public.lote_participantes(_lote_id uuid)
returns table (vinculo_id uuid, user_id uuid, papel public.app_role, etapa text,
               status public.vinculo_status, aceite public.aceite_status,
               nome text, empresa text, criado_em timestamptz, encerrado_em timestamptz)
language sql stable security definer set search_path = public as $$
  select null::uuid, p.id, 'produtor'::public.app_role, 'producao'::text,
         'ativo'::public.vinculo_status, 'aceito'::public.aceite_status,
         p.nome, p.empresa, l.created_at, null::timestamptz
    from public.lotes l join public.profiles p on p.id = l.produtor_id
   where l.id = _lote_id
     and (l.id in (select public.user_lote_ids()) or public.is_admin())
  union all
  select v.id, v.user_id, v.papel, v.etapa, v.status, v.aceite, p.nome, p.empresa, v.created_at, v.encerrado_em
    from public.lote_vinculos v join public.profiles p on p.id = v.user_id
   where v.lote_id = _lote_id
     and (
       public.is_admin()
       or exists (select 1 from public.lotes l where l.id = _lote_id and l.produtor_id = auth.uid() and public.is_approved(auth.uid()))
       or (v.status = 'ativo' and _lote_id in (select public.user_lote_ids()))
     )
$$;

create or replace function public.admin_definir_status(_user_id uuid, _status public.account_status)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid();
begin
  if _uid is null or not public.is_admin() then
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