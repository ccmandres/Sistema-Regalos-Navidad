// Deja solo dígitos y K en mayúscula (Ej: "12.345.678-k" -> "12345678K").
export const limpiarRut = (rut) => (rut || '').replace(/[^0-9kK]/g, '').toUpperCase();

// Calcula el dígito verificador usando Módulo 11.
export function calcularDigitoVerificador(rutSinDv) {
  let suma = 0;
  let multiplicador = 2;

  for (let i = rutSinDv.length - 1; i >= 0; i--) {
    suma += Number(rutSinDv.charAt(i)) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }

  const resultado = 11 - (suma % 11);
  if (resultado === 11) return '0';
  if (resultado === 10) return 'K';
  return String(resultado);
}

// Da formato automático (Ej: "123456789" -> "12.345.678-9").
export function formatearRut(rut) {
  const limpio = limpiarRut(rut);
  if (limpio.length < 2) return limpio;

  const cuerpo = limpio.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${cuerpo}-${limpio.slice(-1)}`;
}

// Valida que el RUT tenga cuerpo numérico (6 a 8 dígitos) y un dígito verificador correcto.
export function validarRut(rut) {
  const limpio = limpiarRut(rut);
  const coincidencia = /^(\d{6,8})([0-9K])$/.exec(limpio);
  if (!coincidencia) return false;

  const [, cuerpo, dv] = coincidencia;
  return calcularDigitoVerificador(cuerpo) === dv;
}
