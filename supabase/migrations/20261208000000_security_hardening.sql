-- Endurecimiento de seguridad e integridad de datos.
--
-- 1. Entregas: solo el Operador Municipal registra entregas, y solo de beneficiarios Validados.
--    Al registrar una entrega, el beneficiario pasa automáticamente a 'Entregado'.
-- 2. Beneficiarios: ya no se permiten UPDATE directos. Los cambios de estado pasan por
--    operador_actualizar_estado_beneficiario(); los registros entregados quedan bloqueados.
-- 3. Al inscribir, la base de datos fija estado, created_by, edad y rango etario, y valida
--    y normaliza los RUT, sin depender de lo que envíe el navegador.
-- 4. Roles unificados con los valores admitidos por perfiles_rol_check.
-- 5. Permisos mínimos para anon/authenticated, índices en claves foráneas y políticas RLS
--    que evalúan auth.uid() una sola vez por consulta.

-- ---------------------------------------------------------------------------
-- Funciones auxiliares
-- ---------------------------------------------------------------------------

create or replace function public.rol_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select rol::text from public.perfiles where id = (select auth.uid());
$function$;

create or replace function public.territorio_actual()
returns uuid
language sql
stable
security definer
set search_path = ''
as $function$
  select territorio_id from public.perfiles where id = (select auth.uid());
$function$;

-- Valida un RUT chileno (cuerpo de 6 a 8 dígitos y dígito verificador módulo 11).
create or replace function public.rut_es_valido(p_rut text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $function$
declare
  v_limpio text := upper(regexp_replace(coalesce(p_rut, ''), '[^0-9kK]', '', 'g'));
  v_cuerpo text;
  v_suma integer := 0;
  v_multiplicador integer := 2;
  v_resto integer;
  v_dv text;
begin
  if v_limpio !~ '^[0-9]{6,8}[0-9K]$' then
    return false;
  end if;

  v_cuerpo := left(v_limpio, -1);
  for i in reverse length(v_cuerpo)..1 loop
    v_suma := v_suma + substr(v_cuerpo, i, 1)::integer * v_multiplicador;
    v_multiplicador := case when v_multiplicador = 7 then 2 else v_multiplicador + 1 end;
  end loop;

  v_resto := 11 - (v_suma % 11);
  v_dv := case v_resto when 11 then '0' when 10 then 'K' else v_resto::text end;
  return v_dv = right(v_limpio, 1);
end;
$function$;

-- Formato canónico "12.345.678-9". Supone un RUT ya validado.
create or replace function public.formatear_rut(p_rut text)
returns text
language sql
immutable
set search_path = ''
as $function$
  select replace(to_char(left(v, -1)::bigint, 'FM999,999,999'), ',', '.') || '-' || right(v, 1)
  from (select upper(regexp_replace(p_rut, '[^0-9kK]', '', 'g')) as v) as limpio;
$function$;

-- Se reemplaza por rol_actual(); no la usa la aplicación.
drop function if exists public.obtener_rol_actual();

-- ---------------------------------------------------------------------------
-- Beneficiarios
-- ---------------------------------------------------------------------------

create or replace function public.preparar_beneficiario()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_hoy date := (now() at time zone 'America/Santiago')::date;
  v_edad integer;
begin
  if not public.rut_es_valido(new.rut_menor) then
    raise exception 'El RUT del menor no es válido.' using errcode = '22023';
  end if;
  if not public.rut_es_valido(new.rut_adulto_responsable) then
    raise exception 'El RUT del adulto responsable no es válido.' using errcode = '22023';
  end if;
  if new.fecha_nacimiento is null or new.fecha_nacimiento > v_hoy then
    raise exception 'La fecha de nacimiento no es válida.' using errcode = '22023';
  end if;

  v_edad := date_part('year', age(v_hoy, new.fecha_nacimiento))::integer;
  if v_edad > 10 then
    raise exception 'El beneficio es exclusivo para niños de hasta 10 años.' using errcode = '22023';
  end if;

  new.rut_menor := public.formatear_rut(new.rut_menor);
  new.rut_adulto_responsable := public.formatear_rut(new.rut_adulto_responsable);
  new.nombres := btrim(new.nombres);
  new.apellidos := btrim(new.apellidos);
  new.nombre_adulto_responsable := btrim(new.nombre_adulto_responsable);
  new.edad := v_edad;
  new.rango_etario := case when v_edad <= 3 then '0-3' when v_edad <= 7 then '4-7' else '8-10' end;
  new.estado := 'Registrado';
  new.created_by := (select auth.uid());
  new.created_at := now();
  return new;
end;
$function$;

drop trigger if exists preparar_beneficiario_insert on public.beneficiarios;
create trigger preparar_beneficiario_insert
  before insert on public.beneficiarios
  for each row execute function public.preparar_beneficiario();

-- Un registro entregado no puede modificarse (aplica también a funciones privilegiadas).
create or replace function public.proteger_beneficiario_entregado()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if old.estado = 'Entregado' then
    raise exception 'No se puede modificar un registro ya entregado.' using errcode = '55000';
  end if;
  return coalesce(new, old);
end;
$function$;

drop trigger if exists proteger_beneficiario_entregado on public.beneficiarios;
create trigger proteger_beneficiario_entregado
  before update or delete on public.beneficiarios
  for each row execute function public.proteger_beneficiario_entregado();

alter table public.beneficiarios
  drop constraint if exists beneficiarios_edad_check;
alter table public.beneficiarios
  add constraint beneficiarios_edad_check check (edad between 0 and 10);

drop policy if exists "Filtrar beneficiarios por territorio" on public.beneficiarios;
drop policy if exists "Lectura de beneficiarios por rol" on public.beneficiarios;
drop policy if exists "operator_review_read_all_beneficiarios" on public.beneficiarios;
drop policy if exists "Inserción de beneficiarios por rol" on public.beneficiarios;
drop policy if exists "Edición de beneficiarios por rol" on public.beneficiarios;
drop policy if exists "beneficiarios_select" on public.beneficiarios;
drop policy if exists "beneficiarios_insert" on public.beneficiarios;

create policy "beneficiarios_select"
  on public.beneficiarios
  for select
  to authenticated
  using (
    (select public.rol_actual()) in ('Administrador Municipal', 'Operador Municipal')
    or (
      (select public.rol_actual()) = 'Dirigente de Junta de Vecinos'
      and territorio_id = (select public.territorio_actual())
    )
  );

create policy "beneficiarios_insert"
  on public.beneficiarios
  for insert
  to authenticated
  with check (
    (select public.rol_actual()) in ('Administrador Municipal', 'Operador Municipal')
    or (
      (select public.rol_actual()) = 'Dirigente de Junta de Vecinos'
      and territorio_id = (select public.territorio_actual())
    )
  );

-- Sin políticas UPDATE/DELETE: los cambios de estado pasan por funciones SECURITY DEFINER.

create or replace function public.operador_actualizar_estado_beneficiario(
  p_beneficiario_id uuid,
  p_estado text
)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_estado_actual text;
begin
  if (select auth.uid()) is null then
    raise exception 'Se requiere una sesión activa.' using errcode = '42501';
  end if;

  if p_estado is null or p_estado not in ('Validado', 'Observado') then
    raise exception 'El estado solicitado no es válido.' using errcode = '22023';
  end if;

  if public.rol_actual() is distinct from 'Operador Municipal' then
    raise exception 'Solo un operador puede revisar beneficiarios.' using errcode = '42501';
  end if;

  select estado into v_estado_actual
    from public.beneficiarios
   where id = p_beneficiario_id
   for update;

  if not found then
    raise exception 'No se encontró el beneficiario.' using errcode = 'P0002';
  end if;

  if v_estado_actual = 'Entregado' then
    raise exception 'No se puede modificar un registro ya entregado.' using errcode = '55000';
  end if;

  update public.beneficiarios set estado = p_estado where id = p_beneficiario_id;
  return p_estado;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Entregas
-- ---------------------------------------------------------------------------

-- SECURITY DEFINER: bloquear la fila con FOR UPDATE requiere permisos que el operador no tiene.
create or replace function public.validar_entrega()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_estado text;
begin
  select estado into v_estado
    from public.beneficiarios
   where id = new.beneficiario_id
   for update;

  if not found then
    raise exception 'No se encontró el beneficiario.' using errcode = 'P0002';
  end if;
  if v_estado is distinct from 'Validado' then
    raise exception 'Solo se puede entregar a beneficiarios en estado Validado.' using errcode = '55000';
  end if;

  new.entregado_por := (select auth.uid());
  new.fecha_entrega := now();
  return new;
end;
$function$;

-- SECURITY DEFINER: el operador no tiene permiso UPDATE sobre beneficiarios.
create or replace function public.marcar_beneficiario_entregado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update public.beneficiarios set estado = 'Entregado' where id = new.beneficiario_id;
  return new;
end;
$function$;

drop trigger if exists validar_entrega_insert on public.entregas;
create trigger validar_entrega_insert
  before insert on public.entregas
  for each row execute function public.validar_entrega();

drop trigger if exists marcar_beneficiario_entregado on public.entregas;
create trigger marcar_beneficiario_entregado
  after insert on public.entregas
  for each row execute function public.marcar_beneficiario_entregado();

alter table public.entregas
  alter column beneficiario_id set not null;

drop policy if exists "Gestion de entregas para autenticados" on public.entregas;
drop policy if exists "entregas_select" on public.entregas;
drop policy if exists "entregas_insert" on public.entregas;

create policy "entregas_select"
  on public.entregas
  for select
  to authenticated
  using (
    (select public.rol_actual()) in ('Administrador Municipal', 'Operador Municipal')
    or (
      (select public.rol_actual()) = 'Dirigente de Junta de Vecinos'
      and exists (
        select 1 from public.beneficiarios b
        where b.id = entregas.beneficiario_id
          and b.territorio_id = (select public.territorio_actual())
      )
    )
  );

create policy "entregas_insert"
  on public.entregas
  for insert
  to authenticated
  with check ((select public.rol_actual()) = 'Operador Municipal');

-- Sin políticas UPDATE/DELETE: una entrega registrada es definitiva.

-- ---------------------------------------------------------------------------
-- Perfiles, territorios y auditoría
-- ---------------------------------------------------------------------------

drop policy if exists "Usuarios ven su propio perfil" on public.perfiles;
create policy "Usuarios ven su propio perfil"
  on public.perfiles
  for select
  to authenticated
  using (id = (select auth.uid()));

-- "Lectura de territorios" ya permite a todo usuario autenticado leer territorios.
drop policy if exists "operator_review_read_territorios" on public.territorios;

-- audit_logs solo se consulta mediante admin_exportar_auditoria(); sin acceso directo.
drop policy if exists "Solo Admins leen auditoria" on public.audit_logs;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on table public.beneficiarios, public.entregas, public.perfiles, public.territorios from anon;
revoke all on table public.beneficiarios, public.entregas, public.perfiles, public.territorios from authenticated;
grant select, insert on table public.beneficiarios to authenticated;
grant select, insert on table public.entregas to authenticated;
grant select on table public.perfiles to authenticated;
grant select on table public.territorios to authenticated;

revoke all on function public.rol_actual() from public, anon;
revoke all on function public.territorio_actual() from public, anon;
revoke all on function public.rut_es_valido(text) from public, anon;
revoke all on function public.formatear_rut(text) from public, anon;
revoke all on function public.operador_actualizar_estado_beneficiario(uuid, text) from public, anon;
revoke all on function public.admin_exportar_auditoria(integer, integer) from public, anon;
grant execute on function public.rol_actual() to authenticated;
grant execute on function public.territorio_actual() to authenticated;
grant execute on function public.rut_es_valido(text) to authenticated;
grant execute on function public.formatear_rut(text) to authenticated;
grant execute on function public.operador_actualizar_estado_beneficiario(uuid, text) to authenticated;
grant execute on function public.admin_exportar_auditoria(integer, integer) to authenticated;

-- Funciones de trigger: no deben invocarse desde la API.
revoke all on function public.registrar_evento_auditoria() from public, anon, authenticated;
revoke all on function public.preparar_beneficiario() from public, anon, authenticated;
revoke all on function public.proteger_beneficiario_entregado() from public, anon, authenticated;
revoke all on function public.validar_entrega() from public, anon, authenticated;
revoke all on function public.marcar_beneficiario_entregado() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Índices en claves foráneas
-- ---------------------------------------------------------------------------

create index if not exists beneficiarios_territorio_id_idx on public.beneficiarios (territorio_id);
create index if not exists beneficiarios_created_by_idx on public.beneficiarios (created_by);
create index if not exists perfiles_territorio_id_idx on public.perfiles (territorio_id);
create index if not exists entregas_entregado_por_idx on public.entregas (entregado_por);
create index if not exists audit_logs_usuario_id_idx on public.audit_logs (usuario_id);
create index if not exists audit_logs_timestamp_idx on public.audit_logs (timestamp, id);

notify pgrst, 'reload schema';
