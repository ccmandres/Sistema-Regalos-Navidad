// Entrega de regalos en terreno: el operador busca por RUT del menor o del adulto responsable,
// verifica la identidad y registra la entrega.
import { useEffect, useId, useState } from 'react';
import { ESTADOS } from '../constants/dominio';
import { operadorService } from '../services/operadorService';
import { normalizarEstado } from '../utils/beneficiarioUtils';
import { formatearRut, limpiarRut, validarRut } from '../utils/rutUtils';
import { EstadoBadge } from './EstadoBadge';

const MAX_OBSERVACIONES = 500;

const formatearFechaHora = (fecha) =>
  new Date(fecha).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });

/**
 * @param {object} props
 * @param {object[]} props.beneficiarios Lista cargada por el panel de operador.
 * @param {(beneficiarioId: string) => void} props.onEntregado Marca el registro como entregado en la lista.
 */
export function PanelEntrega({ beneficiarios, onEntregado }) {
  const id = useId();
  const [rutBusqueda, setRutBusqueda] = useState('');
  const [rutConsultado, setRutConsultado] = useState(null);
  const [errorBusqueda, setErrorBusqueda] = useState(null);

  const buscar = (e) => {
    e.preventDefault();
    if (!validarRut(rutBusqueda)) {
      setErrorBusqueda('Ingresa un RUT válido del menor o del adulto responsable.');
      setRutConsultado(null);
      return;
    }
    setErrorBusqueda(null);
    setRutConsultado(limpiarRut(rutBusqueda));
  };

  const limpiar = () => {
    setRutBusqueda('');
    setRutConsultado(null);
    setErrorBusqueda(null);
  };

  // Un adulto puede retirar los regalos de varios menores a su cargo.
  const resultados = rutConsultado
    ? beneficiarios.filter((b) =>
      limpiarRut(b.rut_menor) === rutConsultado || limpiarRut(b.rut_adulto_responsable) === rutConsultado)
    : [];

  return (
    <div className="space-y-6">
      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <h3 className="text-xl font-bold text-gray-800">Entrega de regalos</h3>
        <p className="text-sm text-gray-500 mt-1">
          Busca por el RUT del menor o del adulto responsable. Solo se pueden entregar regalos a beneficiarios en estado <strong>Validado</strong>.
        </p>
        <form onSubmit={buscar} className="mt-4 flex flex-col sm:flex-row gap-3">
          <label htmlFor={`${id}-rut`} className="sr-only">RUT del menor o del adulto responsable</label>
          <input
            id={`${id}-rut`}
            type="text"
            inputMode="text"
            autoComplete="off"
            placeholder="12.345.678-9"
            value={rutBusqueda}
            onChange={(e) => setRutBusqueda(formatearRut(e.target.value))}
            className="flex-1 px-4 py-3 rounded-xl border border-gray-200 text-lg font-mono focus:ring-2 focus:ring-[#004A87] outline-none"
          />
          <button type="submit" className="px-6 py-3 rounded-xl bg-[#004A87] hover:bg-blue-800 text-white font-bold">
            Buscar
          </button>
          {rutConsultado && (
            <button type="button" onClick={limpiar} className="px-6 py-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold">
              Nueva búsqueda
            </button>
          )}
        </form>
        {errorBusqueda && <p className="mt-3 text-sm text-red-700" role="alert">{errorBusqueda}</p>}
      </section>

      {rutConsultado && resultados.length === 0 && (
        <div className="p-5 rounded-xl border bg-amber-50 border-amber-200 text-amber-800" role="status">
          No hay beneficiarios inscritos con el RUT {formatearRut(rutConsultado)}. Si fue inscrito recién, usa “Actualizar lista”.
        </div>
      )}

      {resultados.map((beneficiario) => (
        <TarjetaEntrega key={beneficiario.id} beneficiario={beneficiario} onEntregado={onEntregado} />
      ))}
    </div>
  );
}

function TarjetaEntrega({ beneficiario, onEntregado }) {
  const id = useId();
  const estado = normalizarEstado(beneficiario.estado);
  const [identidadVerificada, setIdentidadVerificada] = useState(false);
  const [observaciones, setObservaciones] = useState('');
  const [registrando, setRegistrando] = useState(false);
  const [error, setError] = useState(null);
  const [entrega, setEntrega] = useState(null);
  const [errorEntrega, setErrorEntrega] = useState(null);

  // Para registros ya entregados, muestra cuándo se entregó el regalo.
  useEffect(() => {
    if (estado !== ESTADOS.ENTREGADO || entrega) return undefined;

    let activo = true;
    operadorService.obtenerEntrega(beneficiario.id)
      .then((datos) => {
        if (activo) setEntrega(datos);
      })
      .catch((err) => {
        if (activo) setErrorEntrega(err.message);
      });
    return () => {
      activo = false;
    };
  }, [beneficiario.id, estado, entrega]);

  const registrar = async (e) => {
    e.preventDefault();
    setError(null);
    setRegistrando(true);
    try {
      const nuevaEntrega = await operadorService.registrarEntrega(beneficiario.id, { observaciones });
      setEntrega(nuevaEntrega);
      onEntregado(beneficiario.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setRegistrando(false);
    }
  };

  return (
    <article className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div>
          <h4 className="text-2xl font-extrabold text-gray-900">{beneficiario.nombres} {beneficiario.apellidos}</h4>
          <p className="font-mono text-gray-600">{beneficiario.rut_menor}</p>
          <p className="text-sm text-gray-600 mt-1">
            {beneficiario.edad} años · {beneficiario.sexo || 'Sexo no informado'} · Rango {beneficiario.rango_etario}
          </p>
          <p className="text-sm text-gray-600">{beneficiario.territorio_nombre}</p>
        </div>
        <EstadoBadge estado={estado} />
      </div>

      <div className="mt-4 p-4 rounded-xl bg-gray-50 border border-gray-100">
        <p className="text-xs font-bold text-gray-500 uppercase">Adulto responsable (debe presentar su cédula)</p>
        <p className="font-semibold text-gray-800 mt-1">{beneficiario.nombre_adulto_responsable}</p>
        <p className="font-mono text-gray-600">{beneficiario.rut_adulto_responsable}</p>
      </div>

      {estado === ESTADOS.ENTREGADO && (
        <div className="mt-4 p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-900" role="status">
          <p className="font-bold">Regalo ya entregado.</p>
          {entrega && (
            <p className="text-sm mt-1">
              Entregado el {formatearFechaHora(entrega.fecha_entrega)}
              {entrega.observaciones && <> · Observaciones: {entrega.observaciones}</>}
            </p>
          )}
          {errorEntrega && <p className="text-sm mt-1 text-red-700">{errorEntrega}</p>}
        </div>
      )}

      {(estado === ESTADOS.REGISTRADO || estado === ESTADOS.OBSERVADO) && (
        <div className="mt-4 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
          Este registro está <strong>{estado}</strong>. Debe ser validado en la pestaña “Revisión de inscripciones” antes de entregar el regalo.
        </div>
      )}

      {estado === ESTADOS.VALIDADO && (
        <form onSubmit={registrar} className="mt-4 space-y-4">
          <div>
            <label htmlFor={`${id}-obs`} className="block text-sm font-semibold text-gray-700 mb-1.5">
              Observaciones (opcional)
            </label>
            <textarea
              id={`${id}-obs`}
              rows={2}
              maxLength={MAX_OBSERVACIONES}
              placeholder="Ej. Retira la abuela con poder simple."
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#004A87] outline-none"
            />
            <p className="text-xs text-gray-400 text-right">{observaciones.length}/{MAX_OBSERVACIONES}</p>
          </div>
          <label className="flex items-start gap-3 text-sm text-gray-800">
            <input
              type="checkbox"
              checked={identidadVerificada}
              onChange={(e) => setIdentidadVerificada(e.target.checked)}
              className="mt-0.5 h-5 w-5"
            />
            Verifiqué la cédula de identidad de quien retira y coincide con el adulto responsable (o con lo indicado en observaciones).
          </label>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={!identidadVerificada || registrando}
            className="w-full py-3.5 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {registrando ? 'Registrando...' : 'Registrar entrega del regalo'}
          </button>
        </form>
      )}
    </article>
  );
}
