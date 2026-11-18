create or replace function public.registrar_evento_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_datos_previos jsonb;
  v_datos_nuevos jsonb;
begin
  if tg_op = 'INSERT' then
    v_datos_previos := null;
    v_datos_nuevos := to_jsonb(new);
  elsif tg_op = 'UPDATE' then
    v_datos_previos := to_jsonb(old);
    v_datos_nuevos := to_jsonb(new);

    if v_datos_previos is not distinct from v_datos_nuevos then
      return new;
    end if;
  else
    v_datos_previos := to_jsonb(old);
    v_datos_nuevos := null;
  end if;

  insert into public.audit_logs (
    usuario_id,
    tabla_afectada,
    accion,
    datos_previos,
    datos_nuevos,
    timestamp
  )
  values (
    auth.uid(),
    tg_table_name,
    tg_op,
    v_datos_previos,
    v_datos_nuevos,
    clock_timestamp()
  );

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$function$;

revoke all on function public.registrar_evento_auditoria() from public;

drop trigger if exists audit_beneficiarios_row on public.beneficiarios;
create trigger audit_beneficiarios_row
  after insert or update or delete on public.beneficiarios
  for each row execute function public.registrar_evento_auditoria();

drop trigger if exists audit_entregas_row on public.entregas;
create trigger audit_entregas_row
  after insert or update or delete on public.entregas
  for each row execute function public.registrar_evento_auditoria();

alter table public.audit_logs enable row level security;
revoke all on table public.audit_logs from public, anon, authenticated;

notify pgrst, 'reload schema';
