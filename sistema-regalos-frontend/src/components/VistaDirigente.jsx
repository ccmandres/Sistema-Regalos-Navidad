import { useEffect, useMemo, useState } from 'react';
import { beneficiariosService } from '../services/beneficiariosService';
import { filtrarPorBusqueda, puedeEditarse, reemplazarRegistro } from '../utils/beneficiarioUtils';
import { useAuth } from '../hooks/useAuth';
import { EstadoBadge } from './EstadoBadge';
import { FormularioBeneficiario } from './FormularioBeneficiario';
import { ModalEditarBeneficiario } from './ModalEditarBeneficiario';
import { BotonEditar } from './BotonEditar';
import { PantallaCarga } from './Spinner';

const ordenarPorApellido = (lista) =>
  [...lista].sort((a, b) => a.apellidos.localeCompare(b.apellidos, 'es'));

export default function VistaDirigente() {
  const { profile } = useAuth();
  const territorioId = profile?.territorio_id ?? null;
  const [beneficiarios, setBeneficiarios] = useState([]);
  const [loading, setLoading] = useState(Boolean(territorioId));
  const [error, setError] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [editando, setEditando] = useState(null);
  const [mensaje, setMensaje] = useState(null);

  useEffect(() => {
    if (!territorioId) return undefined;

    let activo = true;
    beneficiariosService.getBeneficiarios({ territorioId })
      .then((lista) => {
        if (activo) setBeneficiarios(ordenarPorApellido(lista));
      })
      .catch((err) => {
        if (activo) setError(err.message);
      })
      .finally(() => {
        if (activo) setLoading(false);
      });

    return () => {
      activo = false;
    };
  }, [territorioId]);

  const inscribir = async (datos) => {
    const nuevoRegistro = await beneficiariosService.crearBeneficiario({ ...datos, territorio_id: territorioId });
    setBeneficiarios((actuales) => ordenarPorApellido([nuevoRegistro, ...actuales]));
    setMostrarFormulario(false);
    setMensaje(`${nuevoRegistro.nombres} ${nuevoRegistro.apellidos} quedó inscrito.`);
  };

  const guardarEdicion = (actualizado) => {
    setBeneficiarios((actuales) => ordenarPorApellido(reemplazarRegistro(actuales, actualizado)));
    setEditando(null);
    setMensaje(`Se actualizaron los datos de ${actualizado.nombres} ${actualizado.apellidos}.`);
  };

  const beneficiariosFiltrados = useMemo(
    () => filtrarPorBusqueda(beneficiarios, busqueda),
    [beneficiarios, busqueda]
  );

  if (!territorioId) return (
    <div className="max-w-3xl mx-auto mt-8 bg-yellow-50 border-l-4 border-yellow-500 p-4 rounded-md text-yellow-800">
      Tu cuenta de dirigente no tiene un territorio asignado. Contacta al Administrador Municipal.
    </div>
  );

  if (loading) return <PantallaCarga />;

  if (error) return (
    <div className="max-w-3xl mx-auto mt-8 bg-red-50 border-l-4 border-red-500 p-4 rounded-md shadow-sm text-red-700 font-medium" role="alert">
      Error: {error}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-extrabold text-gray-900 tracking-tight">Gestión de Beneficiarios</h2>
          <p className="text-gray-500 mt-1 text-sm">Administra los registros de tu territorio para la campaña navideña.</p>
        </div>
        <div className="flex items-center bg-blue-50 border border-blue-100 px-4 py-2 rounded-xl">
          <span className="text-[#004A87] font-semibold">{beneficiarios.length} Inscritos</span>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            type="search"
            aria-label="Buscar beneficiarios"
            placeholder="Buscar por RUT o Nombre..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 shadow-sm focus:ring-2 focus:ring-[#004A87] focus:border-transparent outline-none transition-all"
          />
        </div>
        <button
          onClick={() => {
            setMostrarFormulario((visible) => !visible);
            setMensaje(null);
          }}
          className={`flex items-center justify-center px-6 py-3 rounded-xl font-bold text-white shadow-md transition-all duration-300 ${
            mostrarFormulario ? 'bg-red-500 hover:bg-red-600 shadow-red-200' : 'bg-[#004A87] hover:bg-blue-800 shadow-blue-200'
          }`}
        >
          {mostrarFormulario ? 'Cancelar Registro' : '+ Nuevo Beneficiario'}
        </button>
      </div>

      {mensaje && (
        <div className="p-4 rounded-xl border bg-green-50 border-green-200 text-green-800" role="status">{mensaje}</div>
      )}

      {mostrarFormulario && (
        <div className="bg-white p-8 rounded-2xl shadow-lg border border-gray-100">
          <div className="mb-6 border-b border-gray-100 pb-4">
            <h3 className="text-xl font-bold text-gray-800">Formulario de Inscripción</h3>
            <p className="text-sm text-gray-500">Complete cuidadosamente los datos del menor y su tutor.</p>
          </div>
          <FormularioBeneficiario onGuardar={inscribir} />
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Menor</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Edad</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Tutor Responsable</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">Estado</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {beneficiariosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-12 text-center text-gray-500">
                    {busqueda ? 'No se encontraron resultados.' : 'Aún no hay inscritos en este territorio.'}
                  </td>
                </tr>
              ) : (
                beneficiariosFiltrados.map((b) => (
                  <tr key={b.id} className="hover:bg-blue-50/40 transition-colors duration-150">
                    <td className="px-6 py-4">
                      <div className="font-bold text-gray-900">{b.nombres} {b.apellidos}</div>
                      <div className="text-sm text-gray-500 mt-0.5">{b.rut_menor}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-800">{b.edad} años</div>
                      <div className="text-xs text-gray-400 bg-gray-100 inline-block px-2 py-0.5 rounded mt-1">{b.rango_etario}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-700">{b.nombre_adulto_responsable}</div>
                      <div className="text-xs text-gray-400 mt-0.5">{b.rut_adulto_responsable}</div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <EstadoBadge estado={b.estado} />
                    </td>
                    <td className="px-6 py-4 text-center">
                      {puedeEditarse(b) ? (
                        <BotonEditar onClick={() => setEditando(b)} />
                      ) : (
                        <span className="text-xs text-gray-400">Entregado</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editando && (
        <ModalEditarBeneficiario
          beneficiario={editando}
          onGuardado={guardarEdicion}
          onCerrar={() => setEditando(null)}
        />
      )}
    </div>
  );
}
