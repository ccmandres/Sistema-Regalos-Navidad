-- Código QR para la entrega de regalos y datos de contacto del adulto responsable.
--
-- * Cada beneficiario recibe un código secreto al inscribirse (tabla codigos_qr, sin acceso directo).
-- * El operador obtiene el código solo cuando el beneficiario está Validado, para enviarlo al tutor.
-- * La entrega se registra con registrar_entrega: por QR (el código debe coincidir) o por RUT
--   como respaldo cuando el QR no funciona.
-- * Correo y celular del adulto responsable son obligatorios al inscribir y al editar.

-- Contacto del adulto responsable ---------------------------------------------------------------

alter table public.beneficiarios
  add column if not exists correo_adulto_responsable text,
  add column if not exists telefono_adulto_responsable text;

alter table public.beneficiarios
  drop constraint if exists beneficiarios_correo_check,
  drop constraint if exists beneficiarios_telefono_check;
alter table public.beneficiarios
  add constraint beneficiarios_correo_check
    check (correo_adulto_responsable ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add constraint beneficiarios_telefono_check
    check (telefono_adulto_responsable ~ '^\+569[0-9]{8}$');

-- Normaliza un celular chileno a +569XXXXXXXX. Devuelve null si no es válido.
create or replace function public.normalizar_celular(p_telefono text)
returns text
language sql
immutable
set search_path = ''
as $function$
  select case
    when d ~ '^9[0-9]{8}$' then '+56' || d
    when d ~ '^569[0-9]{8}$' then '+' || d
    else null
  end
  from (select regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g') as d) as limpio;
$function$;

create or replace function public.preparar_beneficiario()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_hoy date := (now() at time zone 'America/Santiago')::date;
  v_cambia_fecha boolean;
  v_edad integer;
  v_telefono text;
begin
  if not public.rut_es_valido(new.rut_menor) then
    raise exception 'El RUT del menor no es válido.' using errcode = '22023';
  end if;
  if not public.rut_es_valido(new.rut_adulto_responsable) then
    raise exception 'El RUT del adulto responsable no es válido.' using errcode = '22023';
  end if;
  if coalesce(btrim(new.nombres), '') = ''
     or coalesce(btrim(new.apellidos), '') = ''
     or coalesce(btrim(new.nombre_adulto_responsable), '') = '' then
    raise exception 'Nombres, apellidos y nombre del adulto responsable son obligatorios.' using errcode = '22023';
  end if;

  new.correo_adulto_responsable := lower(btrim(coalesce(new.correo_adulto_responsable, '')));
  if new.correo_adulto_responsable !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'El correo del adulto responsable no es válido.' using errcode = '22023';
  end if;

  v_telefono := public.normalizar_celular(new.telefono_adulto_responsable);
  if v_telefono is null then
    raise exception 'El celular del adulto responsable no es válido (ej. +56 9 1234 5678).' using errcode = '22023';
  end if;
  new.telefono_adulto_responsable := v_telefono;

  if tg_op = 'INSERT' then
    v_cambia_fecha := true;
  else
    v_cambia_fecha := new.fecha_nacimiento is distinct from old.fecha_nacimiento;
  end if;

  if v_cambia_fecha then
    if new.fecha_nacimiento is null or new.fecha_nacimiento > v_hoy then
      raise exception 'La fecha de nacimiento no es válida.' using errcode = '22023';
    end if;

    v_edad := date_part('year', age(v_hoy, new.fecha_nacimiento))::integer;
    if v_edad > 10 then
      raise exception 'El beneficio es exclusivo para niños de hasta 10 años.' using errcode = '22023';
    end if;

    new.edad := v_edad;
    new.rango_etario := case when v_edad <= 3 then '0-3' when v_edad <= 7 then '4-7' else '8-10' end;
  end if;

  new.rut_menor := public.formatear_rut(new.rut_menor);
  new.rut_adulto_responsable := public.formatear_rut(new.rut_adulto_responsable);
  new.nombres := btrim(new.nombres);
  new.apellidos := btrim(new.apellidos);
  new.nombre_adulto_responsable := btrim(new.nombre_adulto_responsable);

  if tg_op = 'INSERT' then
    new.estado := 'Registrado';
    new.created_by := (select auth.uid());
    new.created_at := now();
  end if;

  return new;
end;
$function$;

drop trigger if exists preparar_beneficiario on public.beneficiarios;
create trigger preparar_beneficiario
  before insert or update of rut_menor, rut_adulto_responsable, fecha_nacimiento,
    nombres, apellidos, nombre_adulto_responsable,
    correo_adulto_responsable, telefono_adulto_responsable
  on public.beneficiarios
  for each row execute function public.preparar_beneficiario();

-- Códigos QR -------------------------------------------------------------------------------------

create table if not exists public.codigos_qr (
  beneficiario_id uuid primary key references public.beneficiarios (id) on delete cascade,
  codigo text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);

alter table public.codigos_qr enable row level security;
revoke all on table public.codigos_qr from public, anon, authenticated;

create or replace function public.crear_codigo_qr()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.codigos_qr (beneficiario_id) values (new.id)
  on conflict (beneficiario_id) do nothing;
  return new;
end;
$function$;

drop trigger if exists crear_codigo_qr on public.beneficiarios;
create trigger crear_codigo_qr
  after insert on public.beneficiarios
  for each row execute function public.crear_codigo_qr();

insert into public.codigos_qr (beneficiario_id)
select id from public.beneficiarios
on conflict (beneficiario_id) do nothing;

-- Acepta el contenido del QR con o sin el prefijo de la aplicación.
create or replace function public.limpiar_codigo_qr(p_contenido text)
returns text
language sql
immutable
set search_path = ''
as $function$
  select lower(regexp_replace(btrim(coalesce(p_contenido, '')), '^SJNAV:', '', 'i'));
$function$;

-- El operador obtiene el código para enviarlo al tutor, solo con el beneficiario Validado.
create or replace function public.obtener_codigo_qr(p_beneficiario_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_estado text;
  v_codigo text;
begin
  if public.rol_actual() is distinct from 'Operador Municipal' then
    raise exception 'Solo un operador puede obtener el código QR.' using errcode = '42501';
  end if;

  select b.estado, c.codigo into v_estado, v_codigo
    from public.beneficiarios b
    join public.codigos_qr c on c.beneficiario_id = b.id
   where b.id = p_beneficiario_id;

  if not found then
    raise exception 'No se encontró el beneficiario.' using errcode = 'P0002';
  end if;
  if v_estado is distinct from 'Validado' then
    raise exception 'El código QR solo se genera para beneficiarios validados.' using errcode = '55000';
  end if;

  return v_codigo;
end;
$function$;

-- Identifica al beneficiario a partir del QR escaneado.
create or replace function public.buscar_beneficiario_por_qr(p_codigo text)
returns public.beneficiarios
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_beneficiario public.beneficiarios;
begin
  if public.rol_actual() is distinct from 'Operador Municipal' then
    raise exception 'Solo un operador puede leer códigos QR.' using errcode = '42501';
  end if;

  select b.* into v_beneficiario
    from public.codigos_qr c
    join public.beneficiarios b on b.id = c.beneficiario_id
   where c.codigo = public.limpiar_codigo_qr(p_codigo);

  if not found then
    raise exception 'El código QR no corresponde a ningún beneficiario.' using errcode = 'P0002';
  end if;

  return v_beneficiario;
end;
$function$;

-- Registra la entrega. Con QR, el código debe corresponder al beneficiario.
create or replace function public.registrar_entrega(
  p_beneficiario_id uuid,
  p_metodo text,
  p_codigo_qr text default null,
  p_observaciones text default null
)
returns public.entregas
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entrega public.entregas;
begin
  if public.rol_actual() is distinct from 'Operador Municipal' then
    raise exception 'Solo una cuenta Operador Municipal puede registrar entregas.' using errcode = '42501';
  end if;
  if p_metodo is null or p_metodo not in ('QR', 'RUT_MANUAL') then
    raise exception 'El método de validación no es válido.' using errcode = '22023';
  end if;

  if p_metodo = 'QR' and not exists (
    select 1 from public.codigos_qr
     where beneficiario_id = p_beneficiario_id
       and codigo = public.limpiar_codigo_qr(p_codigo_qr)
  ) then
    raise exception 'El código QR no corresponde a este beneficiario.' using errcode = '22023';
  end if;

  insert into public.entregas (beneficiario_id, metodo_validacion, observaciones)
  values (p_beneficiario_id, p_metodo, nullif(btrim(coalesce(p_observaciones, '')), ''))
  returning * into v_entrega;

  return v_entrega;
end;
$function$;

-- Las entregas solo se registran mediante registrar_entrega.
drop policy if exists "entregas_insert" on public.entregas;
revoke insert on table public.entregas from authenticated;

-- Edición con datos de contacto -----------------------------------------------------------------

drop function if exists public.actualizar_beneficiario(uuid, text, text, text, date, text, text, text);

create or replace function public.actualizar_beneficiario(
  p_beneficiario_id uuid,
  p_rut_menor text,
  p_nombres text,
  p_apellidos text,
  p_fecha_nacimiento date,
  p_sexo text,
  p_rut_adulto_responsable text,
  p_nombre_adulto_responsable text,
  p_correo_adulto_responsable text,
  p_telefono_adulto_responsable text
)
returns public.beneficiarios
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_rol text := public.rol_actual();
  v_actual public.beneficiarios;
  v_resultado public.beneficiarios;
begin
  if (select auth.uid()) is null then
    raise exception 'Se requiere una sesión activa.' using errcode = '42501';
  end if;

  if v_rol is null or v_rol not in ('Administrador Municipal', 'Operador Municipal', 'Dirigente de Junta de Vecinos') then
    raise exception 'Tu cuenta no tiene permisos para editar beneficiarios.' using errcode = '42501';
  end if;

  select * into v_actual
    from public.beneficiarios
   where id = p_beneficiario_id
   for update;

  if not found then
    raise exception 'No se encontró el beneficiario.' using errcode = 'P0002';
  end if;

  if v_rol = 'Dirigente de Junta de Vecinos'
     and v_actual.territorio_id is distinct from public.territorio_actual() then
    raise exception 'Solo puedes editar beneficiarios de tu territorio.' using errcode = '42501';
  end if;

  if v_actual.estado = 'Entregado' then
    raise exception 'No se puede modificar un registro ya entregado.' using errcode = '55000';
  end if;

  update public.beneficiarios
     set rut_menor = p_rut_menor,
         nombres = p_nombres,
         apellidos = p_apellidos,
         fecha_nacimiento = p_fecha_nacimiento,
         sexo = p_sexo,
         rut_adulto_responsable = p_rut_adulto_responsable,
         nombre_adulto_responsable = p_nombre_adulto_responsable,
         correo_adulto_responsable = p_correo_adulto_responsable,
         telefono_adulto_responsable = p_telefono_adulto_responsable,
         estado = case
           when v_rol = 'Dirigente de Junta de Vecinos' then 'Registrado'
           else estado
         end
   where id = p_beneficiario_id
  returning * into v_resultado;

  -- Si cambia el adulto responsable, el QR enviado antes deja de servir.
  if v_resultado.rut_adulto_responsable is distinct from v_actual.rut_adulto_responsable then
    update public.codigos_qr
       set codigo = replace(gen_random_uuid()::text, '-', ''), created_at = now()
     where beneficiario_id = p_beneficiario_id;
  end if;

  return v_resultado;
end;
$function$;

-- Permisos -----------------------------------------------------------------------------------------

revoke all on function public.normalizar_celular(text) from public, anon;
revoke all on function public.limpiar_codigo_qr(text) from public, anon;
revoke all on function public.crear_codigo_qr() from public, anon, authenticated;
revoke all on function public.obtener_codigo_qr(uuid) from public, anon;
revoke all on function public.buscar_beneficiario_por_qr(text) from public, anon;
revoke all on function public.registrar_entrega(uuid, text, text, text) from public, anon;
revoke all on function public.actualizar_beneficiario(uuid, text, text, text, date, text, text, text, text, text) from public, anon;

grant execute on function public.normalizar_celular(text) to authenticated;
grant execute on function public.limpiar_codigo_qr(text) to authenticated;
grant execute on function public.obtener_codigo_qr(uuid) to authenticated;
grant execute on function public.buscar_beneficiario_por_qr(text) to authenticated;
grant execute on function public.registrar_entrega(uuid, text, text, text) to authenticated;
grant execute on function public.actualizar_beneficiario(uuid, text, text, text, date, text, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
