const normalizarTexto = (valor) =>
  (valor || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

const contarPorClave = (registros, obtenerClave) => {
  const conteos = new Map();

  for (const registro of registros) {
    const clave = obtenerClave(registro);
    if (clave) conteos.set(clave, (conteos.get(clave) || 0) + 1);
  }

  return conteos;
};

export const normalizarEstado = (estado) => {
  const valor = (estado || 'Inscrito').trim();
  return valor.toLowerCase() === 'observados' ? 'Observado' : valor;
};

export const esObservado = (estado) =>
  normalizarEstado(estado).toLowerCase() === 'observado';

export const esPendiente = (estado) =>
  !['validado', 'observado', 'entregado'].includes(normalizarEstado(estado).toLowerCase());

export function detectarDuplicados(registros) {
  const conteosRut = contarPorClave(registros, (registro) =>
    (registro.rut_menor || '').replace(/[^0-9k]/gi, '').toUpperCase()
  );
  const conteosIdentidad = contarPorClave(registros, (registro) => {
    const nombre = normalizarTexto(`${registro.nombres || ''} ${registro.apellidos || ''}`);
    return nombre && registro.fecha_nacimiento ? `${nombre}|${registro.fecha_nacimiento}` : '';
  });
  const duplicados = new Map();

  for (const registro of registros) {
    const rut = (registro.rut_menor || '').replace(/[^0-9k]/gi, '').toUpperCase();
    const identidad = `${normalizarTexto(`${registro.nombres || ''} ${registro.apellidos || ''}`)}|${registro.fecha_nacimiento || ''}`;

    if (rut && conteosRut.get(rut) > 1) {
      duplicados.set(registro.id, 'RUT del menor repetido');
    } else if (conteosIdentidad.get(identidad) > 1) {
      duplicados.set(registro.id, 'Coinciden nombre y fecha de nacimiento');
    }
  }

  return duplicados;
}
