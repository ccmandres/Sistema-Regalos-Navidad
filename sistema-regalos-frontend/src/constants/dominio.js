// Valores de dominio compartidos. Deben coincidir con las restricciones CHECK de Supabase.

export const ROLES = Object.freeze({
  ADMIN: 'Administrador Municipal',
  OPERADOR: 'Operador Municipal',
  DIRIGENTE: 'Dirigente de Junta de Vecinos'
});

export const ESTADOS = Object.freeze({
  REGISTRADO: 'Registrado',
  VALIDADO: 'Validado',
  OBSERVADO: 'Observado',
  ENTREGADO: 'Entregado'
});

// Estados que un operador puede asignar desde su panel.
export const ESTADOS_REVISION = Object.freeze([ESTADOS.VALIDADO, ESTADOS.OBSERVADO]);

export const EDAD_MAXIMA_BENEFICIO = 10;
