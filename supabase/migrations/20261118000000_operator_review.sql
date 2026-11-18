drop policy if exists "operator_review_read_all_beneficiarios" on public.beneficiarios;
create policy "operator_review_read_all_beneficiarios"
  on public.beneficiarios
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.perfiles
      where id = auth.uid()
        and lower(trim(rol)) in ('operador', 'operador municipal', 'operador en terreno')
    )
  );

drop policy if exists "operator_review_read_territorios" on public.territorios;
create policy "operator_review_read_territorios"
  on public.territorios
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.perfiles
      where id = auth.uid()
        and lower(trim(rol)) in ('operador', 'operador municipal', 'operador en terreno')
    )
  );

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
  if auth.uid() is null then
    raise exception 'Se requiere una sesión activa.'
      using errcode = '42501';
  end if;

  if p_estado is null or p_estado not in ('Validado', 'Observado') then
    raise exception 'El estado solicitado no es válido.'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.perfiles
    where id = auth.uid()
      and lower(trim(rol)) in ('operador', 'operador municipal', 'operador en terreno')
  ) then
    raise exception 'Solo un operador puede revisar beneficiarios.'
      using errcode = '42501';
  end if;

  select estado
    into v_estado_actual
    from public.beneficiarios
   where id = p_beneficiario_id
   for update;

  if not found then
    raise exception 'No se encontró el beneficiario.'
      using errcode = 'P0002';
  end if;

  if v_estado_actual = 'Entregado' then
    raise exception 'No se puede modificar un registro ya entregado.'
      using errcode = '55000';
  end if;

  update public.beneficiarios
     set estado = p_estado
   where id = p_beneficiario_id;

  return p_estado;
end;
$function$;

revoke all on function public.operador_actualizar_estado_beneficiario(uuid, text) from public;
grant execute on function public.operador_actualizar_estado_beneficiario(uuid, text) to authenticated;

notify pgrst, 'reload schema';
