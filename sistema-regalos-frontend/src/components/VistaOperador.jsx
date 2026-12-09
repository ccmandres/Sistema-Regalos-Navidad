import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { operadorService } from '../services/operadorService';
import { detectarDuplicados, esPendiente, filtrarPorBusqueda, formatearFecha, normalizarEstado, reemplazarRegistro } from '../utils/beneficiarioUtils';
import { ESTADOS } from '../constants/dominio';
import { EstadoBadge } from './EstadoBadge';
import { BotonEditar } from './BotonEditar';
import { ModalEditarBeneficiario } from './ModalEditarBeneficiario';
import { ModalEnviarQR } from './ModalEnviarQR';
import { PanelEntrega } from './PanelEntrega';
import { PantallaCarga } from './Spinner';

const PESTANAS = [
  { id: 'revision', etiqueta: 'Revisión de inscripciones' },
  { id: 'entrega', etiqueta: 'Entrega de regalos' }
];

const filtros = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'pendientes', etiqueta: 'Pendientes' },
  { id: 'validados', etiqueta: 'Validados' },
  { id: 'observados', etiqueta: 'Observados' },
  { id: 'entregados', etiqueta: 'Entregados' },
  { id: 'duplicados', etiqueta: 'Posibles duplicados' }
];

const contarEstado = (registros, estado) =>
  registros.filter((registro) => normalizarEstado(registro.estado) === estado).length;

export default function VistaOperador() {
  const { profile } = useAuth();
  const [beneficiarios, setBeneficiarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);
  const [errorAccion, setErrorAccion] = useState(null);
  const [mensajeExito, setMensajeExito] = useState(null);
  const [registroActualizando, setRegistroActualizando] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('pendientes');
  const [filtroTerritorio, setFiltroTerritorio] = useState('todos');
  const [pestana, setPestana] = useState('revision');
  const [editando, setEditando] = useState(null);
  const [enviandoQr, setEnviandoQr] = useState(null);

  useEffect(() => {
    let activo = true;
    operadorService.obtenerBeneficiarios()
      .then((datos) => {
        if (activo) {
          setBeneficiarios(datos);
          setErrorCarga(null);
        }
      })
      .catch((err) => {
        if (activo) setErrorCarga(err.message);
      })
      .finally(() => {
        if (activo) setLoading(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  const recargarBeneficiarios = async () => {
    setLoading(true);
    setErrorCarga(null);

    try {
      const datos = await operadorService.obtenerBeneficiarios();
      setBeneficiarios(datos);
    } catch (err) {
      setErrorCarga(err.message);
    } finally {
      setLoading(false);
    }
  };

  const duplicados = useMemo(() => detectarDuplicados(beneficiarios), [beneficiarios]);
  const territorios = useMemo(() => {
    const unicos = new Map();
    beneficiarios.forEach((beneficiario) => {
      if (beneficiario.territorio_id) {
        unicos.set(beneficiario.territorio_id, {
          id: beneficiario.territorio_id,
          nombre: beneficiario.territorio_nombre,
          numero: beneficiario.territorio_numero
        });
      }
    });
    return [...unicos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [beneficiarios]);

  const resumen = useMemo(() => ({
    total: beneficiarios.length,
    pendientes: contarEstado(beneficiarios, ESTADOS.REGISTRADO),
    validados: contarEstado(beneficiarios, ESTADOS.VALIDADO),
    observados: contarEstado(beneficiarios, ESTADOS.OBSERVADO),
    entregados: contarEstado(beneficiarios, ESTADOS.ENTREGADO),
    duplicados: duplicados.size
  }), [beneficiarios, duplicados]);

  const beneficiariosFiltrados = useMemo(() => {
    const porEstadoYTerritorio = beneficiarios.filter((beneficiario) => {
      const estado = normalizarEstado(beneficiario.estado);
      const coincideEstado =
        filtroEstado === 'todos' ||
        (filtroEstado === 'pendientes' && esPendiente(estado)) ||
        (filtroEstado === 'validados' && estado === ESTADOS.VALIDADO) ||
        (filtroEstado === 'observados' && estado === ESTADOS.OBSERVADO) ||
        (filtroEstado === 'entregados' && estado === ESTADOS.ENTREGADO) ||
        (filtroEstado === 'duplicados' && duplicados.has(beneficiario.id));
      const coincideTerritorio =
        filtroTerritorio === 'todos' || beneficiario.territorio_id === filtroTerritorio;
      return coincideEstado && coincideTerritorio;
    });

    return filtrarPorBusqueda(porEstadoYTerritorio, busqueda, ['territorio_nombre']);
  }, [beneficiarios, busqueda, duplicados, filtroEstado, filtroTerritorio]);

  const actualizarEstado = async (beneficiario, nuevoEstado) => {
    setErrorAccion(null);
    setMensajeExito(null);
    setRegistroActualizando(beneficiario.id);

    try {
      await operadorService.actualizarEstado(beneficiario.id, nuevoEstado);
      setBeneficiarios((actuales) => actuales.map((registro) =>
        registro.id === beneficiario.id ? { ...registro, estado: nuevoEstado } : registro
      ));
      setMensajeExito(`${beneficiario.nombres} ${beneficiario.apellidos}: estado actualizado a ${nuevoEstado}.`);
      // Al validar se genera el QR de retiro para enviarlo al tutor.
      if (nuevoEstado === ESTADOS.VALIDADO) setEnviandoQr({ ...beneficiario, estado: nuevoEstado });
    } catch (err) {
      setErrorAccion(err.message);
    } finally {
      setRegistroActualizando(null);
    }
  };

  const guardarEdicion = (actualizado) => {
    setBeneficiarios((actuales) => reemplazarRegistro(actuales, actualizado));
    setEditando(null);
    setErrorAccion(null);
    setMensajeExito(`Se actualizaron los datos de ${actualizado.nombres} ${actualizado.apellidos}.`);
  };

  const marcarEntregado = (beneficiarioId) => {
    setBeneficiarios((actuales) => actuales.map((registro) =>
      registro.id === beneficiarioId ? { ...registro, estado: ESTADOS.ENTREGADO } : registro
    ));
  };

  if (loading) return <PantallaCarga />;

  if (errorCarga) {
    return (
      <div className="max-w-3xl mx-auto mt-8 bg-red-50 border-l-4 border-red-500 p-5 rounded-md shadow-sm" role="alert">
        <p className="font-semibold text-red-800">No se pudieron cargar los registros.</p>
        <p className="mt-1 text-sm text-red-700">{errorCarga}</p>
        <button onClick={recargarBeneficiarios} className="mt-4 px-4 py-2 bg-red-700 text-white rounded-lg font-semibold">
          Reintentar
        </button>
      </div>
    );
  }

  const tarjetasResumen = [
    { etiqueta: 'Inscripciones', valor: resumen.total, color: 'text-[#004A87]' },
    { etiqueta: 'Pendientes', valor: resumen.pendientes, color: 'text-amber-600' },
    { etiqueta: 'Validados', valor: resumen.validados, color: 'text-green-600' },
    { etiqueta: 'Observados', valor: resumen.observados, color: 'text-red-600' },
    { etiqueta: 'Entregados', valor: resumen.entregados, color: 'text-blue-600' },
    { etiqueta: 'Posibles duplicados', valor: resumen.duplicados, color: 'text-orange-600' }
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col md:flex-row justify-between gap-4">
        <div>
          <h2 className="text-3xl font-extrabold text-gray-900">Panel de Operador en Terreno</h2>
          <p className="text-gray-500 mt-1">Revisa inscripciones, valida registros y entrega los regalos.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-gray-700">{profile?.nombre_completo || 'Operador'}</span>
          <button
            onClick={recargarBeneficiarios}
            disabled={registroActualizando !== null}
            className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 font-semibold"
          >
            Actualizar lista
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4" aria-label="Resumen del proceso">
        {tarjetasResumen.map((tarjeta) => (
          <div key={tarjeta.etiqueta} className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <p className="text-xs font-bold text-gray-500 uppercase">{tarjeta.etiqueta}</p>
            <p className={`text-3xl font-black mt-2 ${tarjeta.color}`}>{tarjeta.valor}</p>
          </div>
        ))}
      </section>

      <nav className="flex gap-2 border-b border-gray-200" aria-label="Secciones del panel de operador">
        {PESTANAS.map((opcion) => (
          <button
            key={opcion.id}
            type="button"
            onClick={() => setPestana(opcion.id)}
            aria-current={pestana === opcion.id ? 'page' : undefined}
            className={`px-5 py-3 -mb-px border-b-2 font-bold text-sm transition-colors ${
              pestana === opcion.id
                ? 'border-[#004A87] text-[#004A87]'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {opcion.etiqueta}
          </button>
        ))}
      </nav>

      {pestana === 'entrega' ? (
        <PanelEntrega beneficiarios={beneficiarios} onEntregado={marcarEntregado} />
      ) : (
      <>
      <section className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_260px] gap-3">
          <label className="sr-only" htmlFor="buscar-beneficiario">Buscar registros</label>
          <input
            id="buscar-beneficiario"
            type="search"
            placeholder="Buscar por menor, RUT, tutor o territorio..."
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-[#004A87] outline-none"
          />
          <label className="sr-only" htmlFor="filtro-territorio">Filtrar por territorio</label>
          <select
            id="filtro-territorio"
            value={filtroTerritorio}
            onChange={(event) => setFiltroTerritorio(event.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white focus:ring-2 focus:ring-[#004A87] outline-none"
          >
            <option value="todos">Todos los territorios</option>
            {territorios.map((territorio) => (
              <option key={territorio.id} value={territorio.id}>
                {territorio.numero ? `Territorio ${territorio.numero} — ` : ''}{territorio.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {filtros.map((filtro) => (
            <button
              key={filtro.id}
              onClick={() => setFiltroEstado(filtro.id)}
              aria-pressed={filtroEstado === filtro.id}
              className={`px-4 py-2 rounded-full whitespace-nowrap text-sm font-semibold transition-colors ${
                filtroEstado === filtro.id
                  ? 'bg-[#004A87] text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {filtro.etiqueta}
              {filtro.id === 'duplicados' && ` (${resumen.duplicados})`}
              {filtro.id === 'pendientes' && ` (${resumen.pendientes})`}
              {filtro.id === 'observados' && ` (${resumen.observados})`}
            </button>
          ))}
        </div>
      </section>

      {(errorAccion || mensajeExito) && (
        <div
          className={`p-4 rounded-xl border ${errorAccion ? 'bg-red-50 border-red-200 text-red-800' : 'bg-green-50 border-green-200 text-green-800'}`}
          role={errorAccion ? 'alert' : 'status'}
        >
          {errorAccion || mensajeExito}
        </div>
      )}

      <section className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex justify-between items-center">
          <h3 className="text-lg font-bold text-gray-800">Registros para revisión</h3>
          <span className="text-sm text-gray-500">{beneficiariosFiltrados.length} resultados</span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">Menor</th>
                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">Tutor responsable</th>
                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">Territorio</th>
                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">Ingreso</th>
                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">Estado</th>
                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {beneficiariosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-5 py-12 text-center text-gray-500">
                    No hay registros que coincidan con estos filtros.
                  </td>
                </tr>
              ) : beneficiariosFiltrados.map((beneficiario) => {
                const estado = normalizarEstado(beneficiario.estado);
                const esEntregado = estado === ESTADOS.ENTREGADO;
                const esObservado = estado === ESTADOS.OBSERVADO;
                const estaActualizando = registroActualizando === beneficiario.id;
                const duplicado = duplicados.get(beneficiario.id);

                return (
                  <tr key={beneficiario.id} className="align-top hover:bg-gray-50/70">
                    <td className="px-5 py-4">
                      <p className="font-bold text-gray-900">{beneficiario.nombres} {beneficiario.apellidos}</p>
                      <p className="text-sm text-gray-500 font-mono">{beneficiario.rut_menor}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {beneficiario.edad} años · Nacimiento {formatearFecha(beneficiario.fecha_nacimiento)}
                      </p>
                      {duplicado && (
                        <p className="mt-2 text-xs font-semibold text-orange-700">⚠ {duplicado}</p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-gray-800">{beneficiario.nombre_adulto_responsable}</p>
                      <p className="text-sm text-gray-500 font-mono">{beneficiario.rut_adulto_responsable}</p>
                    </td>
                    <td className="px-5 py-4 text-sm text-gray-700">
                      {beneficiario.territorio_nombre}
                      {beneficiario.territorio_numero && (
                        <p className="text-xs text-gray-500">Territorio #{beneficiario.territorio_numero}</p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-sm text-gray-600">{formatearFecha(beneficiario.created_at)}</td>
                    <td className="px-5 py-4">
                      <EstadoBadge estado={estado} />
                    </td>
                    <td className="px-5 py-4">
                      {esEntregado ? (
                        <span className="text-xs text-gray-500">Registro cerrado</span>
                      ) : (
                        <div className="flex flex-col gap-2 min-w-32">
                          {estado !== ESTADOS.VALIDADO && (
                            <button
                              onClick={() => actualizarEstado(beneficiario, ESTADOS.VALIDADO)}
                              disabled={registroActualizando !== null}
                              className="px-3 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold disabled:opacity-50"
                            >
                              {estaActualizando ? 'Guardando...' : esObservado ? 'Validar revisión' : 'Validar'}
                            </button>
                          )}
                          {!esObservado && (
                            <button
                              onClick={() => actualizarEstado(beneficiario, ESTADOS.OBSERVADO)}
                              disabled={registroActualizando !== null}
                              className="px-3 py-2 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 text-xs font-bold disabled:opacity-50"
                            >
                              {estaActualizando ? 'Guardando...' : 'Marcar observado'}
                            </button>
                          )}
                          {estado === ESTADOS.VALIDADO && (
                            <>
                              <span className="text-xs text-green-700 font-semibold">Revisión completada</span>
                              <button
                                type="button"
                                onClick={() => setEnviandoQr(beneficiario)}
                                disabled={registroActualizando !== null}
                                className="px-3 py-2 rounded-lg bg-[#004A87] hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-50"
                              >
                                Enviar QR
                              </button>
                            </>
                          )}
                          <BotonEditar onClick={() => setEditando(beneficiario)} disabled={registroActualizando !== null} />
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      </>
      )}

      {editando && (
        <ModalEditarBeneficiario
          beneficiario={editando}
          onGuardado={guardarEdicion}
          onCerrar={() => setEditando(null)}
        />
      )}

      {enviandoQr && <ModalEnviarQR beneficiario={enviandoQr} onCerrar={() => setEnviandoQr(null)} />}
    </div>
  );
}
