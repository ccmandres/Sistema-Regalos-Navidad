import { EDAD_MAXIMA_BENEFICIO, ESTADOS } from '../constants/dominio';
import { limpiarRut } from './rutUtils';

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

// Campos editables de un beneficiario (formulario de inscripción y edición).
export const FORMULARIO_VACIO = Object.freeze({
  rut_menor: '', nombres: '', apellidos: '', fecha_nacimiento: '',
  sexo: '', rut_adulto_responsable: '', nombre_adulto_responsable: '',
  correo_adulto_responsable: '', telefono_adulto_responsable: ''
});

export const datosFormulario = (beneficiario) =>
  Object.fromEntries(Object.keys(FORMULARIO_VACIO).map((campo) => [campo, beneficiario?.[campo] ?? '']));

// Un registro sin estado se considera recién registrado (valor por defecto en la base de datos).
export const normalizarEstado = (estado) => (estado || '').trim() || ESTADOS.REGISTRADO;

export const esPendiente = (estado) => normalizarEstado(estado) === ESTADOS.REGISTRADO;

// Un registro entregado queda cerrado; la base de datos rechaza cualquier cambio.
export const puedeEditarse = (beneficiario) => normalizarEstado(beneficiario.estado) !== ESTADOS.ENTREGADO;

// Reemplaza en la lista el registro con el mismo id, conservando campos calculados (ej. territorio_nombre).
export const reemplazarRegistro = (lista, actualizado) =>
  lista.map((registro) => (registro.id === actualizado.id ? { ...registro, ...actualizado } : registro));

export const esNombreValido = (nombre) =>
  /\p{L}/u.test(nombre) && /^[\p{L}\s'’-]+$/u.test(nombre.trim());

// Interpreta "AAAA-MM-DD" como fecha local. new Date("AAAA-MM-DD") usa UTC y en Chile
// retrocede un día, lo que puede alterar la edad calculada el día del cumpleaños.
const parsearFechaLocal = (fechaIso) => {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaIso || '');
  if (!coincidencia) return null;
  const [, anio, mes, dia] = coincidencia.map(Number);
  const fecha = new Date(anio, mes - 1, dia);
  return fecha.getMonth() === mes - 1 ? fecha : null;
};

// Formatea fechas para mostrar. Las fechas sin hora ("AAAA-MM-DD") se leen como locales.
export const formatearFecha = (fecha) => {
  if (!fecha) return 'Sin fecha';
  const valor = parsearFechaLocal(fecha) ?? new Date(fecha);
  return Number.isNaN(valor.getTime()) ? 'Sin fecha' : valor.toLocaleDateString('es-CL');
};

export const rangoEtarioPorEdad = (edad) => {
  if (edad <= 3) return '0-3';
  if (edad <= 7) return '4-7';
  return '8-10';
};

// Devuelve { edad, rango } o null si la fecha es inválida, futura o excede la edad del beneficio.
export function calcularEdadYRango(fechaNacimiento, hoy = new Date()) {
  const nacimiento = parsearFechaLocal(fechaNacimiento);
  if (!nacimiento || nacimiento > hoy) return null;

  let edad = hoy.getFullYear() - nacimiento.getFullYear();
  const cumpleEsteAnio = new Date(hoy.getFullYear(), nacimiento.getMonth(), nacimiento.getDate());
  if (hoy < cumpleEsteAnio) edad--;

  if (edad > EDAD_MAXIMA_BENEFICIO) return null;
  return { edad, rango: rangoEtarioPorEdad(edad) };
}

// Búsqueda local por nombre o RUT (con o sin puntos y guion) del menor o del tutor.
export function filtrarPorBusqueda(registros, busqueda, camposExtra = []) {
  const termino = normalizarTexto(busqueda);
  if (!termino) return registros;
  const terminoRut = limpiarRut(busqueda);

  return registros.filter((registro) => {
    const texto = normalizarTexto([
      registro.nombres,
      registro.apellidos,
      registro.nombre_adulto_responsable,
      ...camposExtra.map((campo) => registro[campo])
    ].join(' '));
    if (texto.includes(termino)) return true;

    return terminoRut.length > 0 && (
      limpiarRut(registro.rut_menor).includes(terminoRut) ||
      limpiarRut(registro.rut_adulto_responsable).includes(terminoRut)
    );
  });
}

export function detectarDuplicados(registros) {
  const claveIdentidad = (registro) => {
    const nombre = normalizarTexto(`${registro.nombres || ''} ${registro.apellidos || ''}`);
    return nombre && registro.fecha_nacimiento ? `${nombre}|${registro.fecha_nacimiento}` : '';
  };
  const conteosRut = contarPorClave(registros, (registro) => limpiarRut(registro.rut_menor));
  const conteosIdentidad = contarPorClave(registros, claveIdentidad);
  const duplicados = new Map();

  for (const registro of registros) {
    const rut = limpiarRut(registro.rut_menor);
    const identidad = claveIdentidad(registro);

    if (rut && conteosRut.get(rut) > 1) {
      duplicados.set(registro.id, 'RUT del menor repetido');
    } else if (identidad && conteosIdentidad.get(identidad) > 1) {
      duplicados.set(registro.id, 'Coinciden nombre y fecha de nacimiento');
    }
  }

  return duplicados;
}
