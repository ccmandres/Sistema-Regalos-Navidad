-- Edición de datos de beneficiarios y ajustes para el registro de entregas.
-- Requiere 20261208000000_security_hardening.sql.
--
-- * actualizar_beneficiario(): edita los datos personales de un beneficiario no entregado.
--   - Administrador Municipal y Operador Municipal: cualquier territorio; el estado se mantiene.
--   - Dirigente de Junta de Vecinos: solo su territorio; si el registro estaba Validado u
--     Observado vuelve a 'Registrado' para que el operador lo revise de nuevo.
-- * El trigger de normalización ahora también valida los datos en cada edición.
-- * Las observaciones de una entrega se limitan a 500 caracteres.

create or replace function public.preparar_beneficiario()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_hoy date := (now() at time zone 'America/Santiago')::date;
  v_cambia_fecha boolean;
  v_edad integer;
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

  if tg_op = 'INSERT' then
    v_cambia_fecha := true;
  else
    v_cambia_fecha := new.fecha_nacimiento is distinct from old.fecha_nacimiento;
  end if;

  -- La edad se recalcula solo al inscribir o al corregir la fecha de nacimiento, para que
  -- un niño que cumple 11 años después de inscrito no quede bloqueado en la entrega.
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

drop trigger if exists preparar_beneficiario_insert on public.beneficiarios;
drop trigger if exists preparar_beneficiario on public.beneficiarios;
create trigger preparar_beneficiario
  before insert or update of rut_menor, rut_adulto_responsable, fecha_nacimiento,
    nombres, apellidos, nombre_adulto_responsable
  on public.beneficiarios
  for each row execute function public.preparar_beneficiario();

create or replace function public.actualizar_beneficiario(
  p_beneficiario_id uuid,
  p_rut_menor text,
  p_nombres text,
  p_apellidos text,
  p_fecha_nacimiento date,
  p_sexo text,
  p_rut_adulto_responsable text,
  p_nombre_adulto_responsable text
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
         estado = case
           when v_rol = 'Dirigente de Junta de Vecinos' then 'Registrado'
           else estado
         end
   where id = p_beneficiario_id
  returning * into v_resultado;

  return v_resultado;
end;
$function$;

revoke all on function public.actualizar_beneficiario(uuid, text, text, text, date, text, text, text) from public, anon;
grant execute on function public.actualizar_beneficiario(uuid, text, text, text, date, text, text, text) to authenticated;

alter table public.entregas
  drop constraint if exists entregas_observaciones_largo_check;
alter table public.entregas
  add constraint entregas_observaciones_largo_check check (char_length(observaciones) <= 500);

notify pgrst, 'reload schema';
