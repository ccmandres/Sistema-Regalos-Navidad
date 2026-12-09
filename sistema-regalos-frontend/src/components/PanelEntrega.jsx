// Entrega de regalos en terreno. El método principal es escanear el QR que recibió el adulto
// responsable; si el QR no funciona, se busca por RUT del menor o del adulto.
import { useEffect, useId, useState } from 'react';
import { ESTADOS } from '../constants/dominio';
import { operadorService } from '../services/operadorService';
import { normalizarEstado } from '../utils/beneficiarioUtils';
import { formatearRut, limpiarRut, validarRut } from '../utils/rutUtils';
import { EscanerQR } from './EscanerQR';
import { EstadoBadge } from './EstadoBadge';

const MAX_OBSERVACIONES = 500;
const METODO_QR = 'QR';
const METODO_RUT = 'RUT_MANUAL';

const ETIQUETA_METODO = { [METODO_QR]: 'código QR', [METODO_RUT]: 'RUT (sin QR)' };

const formatearFechaHora = (fecha) =>
  new Date(fecha).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });

/**
 * @param {object} props
 * @param {object[]} props.beneficiarios Lista cargada por el panel de operador.
 * @param {(beneficiarioId: string) => void} props.onEntregado Marca el registro como entregado en la lista.
 */
export function PanelEntrega({ beneficiarios, onEntregado }) {
  const [modo, setModo] = useState(METODO_QR);

  return (
    <div className="space-y-6">
      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <h3 className="text-xl font-bold text-gray-800">Entrega de regalos</h3>
        <p className="text-sm text-gray-500 mt-1">
          Escanea el código QR que recibió el adulto responsable. Si el QR no funciona, busca por RUT. Solo se entregan regalos a beneficiarios <strong>Validados</strong>.
        </p>
        <div className="mt-4 flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1 w-fit" role="group" aria-label="Método de verificación">
          {[[METODO_QR, 'Escanear QR'], [METODO_RUT, 'El QR no funciona: buscar por RUT']].map(([valor, etiqueta]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={modo === valor}
              onClick={() => setModo(valor)}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
                modo === valor ? 'bg-white text-[#004A87] shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
      </section>

      {modo === METODO_QR
        ? <EntregaPorQr beneficiarios={beneficiarios} onEntregado={onEntregado} />
        : <EntregaPorRut beneficiarios={beneficiarios} onEntregado={onEntregado} />}
    </div>
  );
}

function EntregaPorQr({ beneficiarios, onEntregado }) {
  const [lectura, setLectura] = useState(null); // { codigo, beneficiario } o { error }
  const [buscando, setBuscando] = useState(false);

  const procesarLectura = async (contenido) => {
    setBuscando(true);
    try {
      const encontrado = await operadorService.buscarPorCodigoQr(contenido);
      // Completa con datos calculados de la lista cargada (ej. nombre del territorio).
      const enLista = beneficiarios.find((b) => b.id === encontrado.id);
      setLectura({ codigo: contenido, beneficiario: { ...enLista, ...encontrado, territorio_nombre: enLista?.territorio_nombre } });
    } catch (err) {
      setLectura({ error: err.message });
    } finally {
      setBuscando(false);
    }
  };

  if (!lectura) {
    return (
      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        {buscando
          ? <p className="text-center text-gray-500 py-10">Verificando código...</p>
          : <EscanerQR onLeido={procesarLectura} />}
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {lectura.error ? (
        <div className="p-5 rounded-xl border bg-red-50 border-red-200 text-red-800" role="alert">{lectura.error}</div>
      ) : (
        <TarjetaEntrega beneficiario={lectura.beneficiario} metodo={METODO_QR} codigoQr={lectura.codigo} onEntregado={onEntregado} />
      )}
      <button
        type="button"
        onClick={() => setLectura(null)}
        className="w-full py-3 rounded-xl bg-[#004A87] hover:bg-blue-800 text-white font-bold"
      >
        Escanear otro código
      </button>
    </div>
  );
}

function EntregaPorRut({ beneficiarios, onEntregado }) {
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
        <form onSubmit={buscar} className="flex flex-col sm:flex-row gap-3">
          <label htmlFor={`${id}-rut`} className="sr-only">RUT del menor o del adulto responsable</label>
          <input
            id={`${id}-rut`}
            type="text"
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
        <TarjetaEntrega key={beneficiario.id} beneficiario={beneficiario} metodo={METODO_RUT} onEntregado={onEntregado} />
      ))}
    </div>
  );
}

function TarjetaEntrega({ beneficiario, metodo, codigoQr = null, onEntregado }) {
  const id = useId();
  const sinQr = metodo === METODO_RUT;
  const [estado, setEstado] = useState(() => normalizarEstado(beneficiario.estado));
  const [identidadVerificada, setIdentidadVerificada] = useState(false);
  const [observaciones, setObservaciones] = useState('');
  const [registrando, setRegistrando] = useState(false);
  const [error, setError] = useState(null);
  const [entrega, setEntrega] = useState(null);
  const [errorEntrega, setErrorEntrega] = useState(null);

  // Para registros ya entregados, muestra cuándo y cómo se entregó el regalo.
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
      const nuevaEntrega = await operadorService.registrarEntrega(beneficiario.id, {
        metodoValidacion: metodo,
        codigoQr,
        observaciones
      });
      setEntrega(nuevaEntrega);
      setEstado(ESTADOS.ENTREGADO);
      onEntregado(beneficiario.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setRegistrando(false);
    }
  };

  return (
    <article className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
      {!sinQr && estado === ESTADOS.VALIDADO && (
        <p className="mb-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-green-50 border border-green-200 text-green-800 text-xs font-bold">
          ✓ Código QR reconocido
        </p>
      )}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div>
          <h4 className="text-2xl font-extrabold text-gray-900">{beneficiario.nombres} {beneficiario.apellidos}</h4>
          <p className="font-mono text-gray-600">{beneficiario.rut_menor}</p>
          <p className="text-sm text-gray-600 mt-1">
            {beneficiario.edad} años · {beneficiario.sexo || 'Sexo no informado'} · Rango {beneficiario.rango_etario}
          </p>
          {beneficiario.territorio_nombre && <p className="text-sm text-gray-600">{beneficiario.territorio_nombre}</p>}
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
          <p className="font-bold">Regalo entregado.</p>
          {entrega && (
            <p className="text-sm mt-1">
              {formatearFechaHora(entrega.fecha_entrega)} · verificado con {ETIQUETA_METODO[entrega.metodo_validacion] || entrega.metodo_validacion}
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
          {sinQr && (
            <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900">
              Entrega sin código QR: revisa con especial cuidado la cédula del adulto responsable e indica por qué no se usó el QR.
            </p>
          )}
          <div>
            <label htmlFor={`${id}-obs`} className="block text-sm font-semibold text-gray-700 mb-1.5">
              {sinQr ? 'Motivo por el que no se usó el QR' : 'Observaciones (opcional)'}
            </label>
            <textarea
              id={`${id}-obs`}
              rows={2}
              required={sinQr}
              maxLength={MAX_OBSERVACIONES}
              placeholder={sinQr ? 'Ej. El tutor no recibió el QR o su teléfono no tiene batería.' : 'Ej. Retira la abuela con poder simple.'}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#004A87] outline-none"
            />
            <p className="text-xs text-gray-400 text-right">{observaciones.length}/{MAX_OBSERVACIONES}</p>
          </div>
          <label htmlFor={`${id}-cedula`} className="flex items-start gap-3 text-sm text-gray-800">
            <input
              id={`${id}-cedula`}
              type="checkbox"
              checked={identidadVerificada}
              onChange={(e) => setIdentidadVerificada(e.target.checked)}
              className="mt-0.5 h-5 w-5"
            />
            <span>Verifiqué la cédula de identidad de quien retira y coincide con el adulto responsable (o con lo indicado en observaciones).</span>
          </label>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={!identidadVerificada || registrando || (sinQr && !observaciones.trim())}
            className="w-full py-3.5 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {registrando ? 'Registrando...' : 'Registrar entrega del regalo'}
          </button>
        </form>
      )}
    </article>
  );
}
