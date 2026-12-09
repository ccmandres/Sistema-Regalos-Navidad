// Validación y formato de los datos de contacto del adulto responsable.
// La base de datos aplica las mismas reglas y guarda el celular como +569XXXXXXXX.

export const esCorreoValido = (correo) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test((correo || '').trim());

// Devuelve el celular chileno como +569XXXXXXXX, o null si no es válido.
export function normalizarCelular(telefono) {
  const digitos = (telefono || '').replace(/\D/g, '');
  if (/^9\d{8}$/.test(digitos)) return `+56${digitos}`;
  if (/^569\d{8}$/.test(digitos)) return `+${digitos}`;
  return null;
}

// +56912345678 → +56 9 1234 5678
export function formatearCelular(telefono) {
  const normalizado = normalizarCelular(telefono);
  if (!normalizado) return telefono || '';
  return `${normalizado.slice(0, 3)} ${normalizado.slice(3, 4)} ${normalizado.slice(4, 8)} ${normalizado.slice(8)}`;
}
