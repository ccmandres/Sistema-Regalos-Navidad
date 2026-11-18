alter table public.beneficiarios
  drop constraint if exists beneficiarios_estado_check;

alter table public.beneficiarios
  add constraint beneficiarios_estado_check
  check (
    estado is null
    or estado::text in ('Registrado', 'Validado', 'Observado', 'Entregado')
  );
