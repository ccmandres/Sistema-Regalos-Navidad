create or replace function public.admin_exportar_auditoria(
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  fecha_evento timestamp with time zone,
  usuario_id uuid,
  usuario_nombre_actual text,
  tabla_afectada text,
  accion text,
  datos_previos jsonb,
  datos_nuevos jsonb
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión activa.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.perfiles as perfil_actual
    where perfil_actual.id = auth.uid()
      and lower(trim(coalesce(perfil_actual.rol, ''))) = 'administrador municipal'
  ) then
    raise exception 'Solo el Administrador Municipal puede exportar la auditoría.'
      using errcode = '42501';
  end if;

  return query
  select
    registro.id::uuid,
    registro.timestamp::timestamp with time zone,
    registro.usuario_id::uuid,
    perfil.nombre_completo::text,
    registro.tabla_afectada::text,
    registro.accion::text,
    registro.datos_previos::jsonb,
    registro.datos_nuevos::jsonb
  from public.audit_logs as registro
  left join public.perfiles as perfil
    on perfil.id = registro.usuario_id
  order by registro.timestamp asc nulls first, registro.id asc
  limit least(greatest(coalesce(p_limit, 1000), 1), 1000)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;

revoke all on function public.admin_exportar_auditoria(integer, integer) from public;
grant execute on function public.admin_exportar_auditoria(integer, integer) to authenticated;

notify pgrst, 'reload schema';
