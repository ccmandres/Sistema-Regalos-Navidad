import { useEffect } from 'react';
import { ESTADOS, ROLES } from '../constants/dominio';
import { useAuth } from '../hooks/useAuth';
import { beneficiariosService } from '../services/beneficiariosService';
import { datosFormulario, normalizarEstado } from '../utils/beneficiarioUtils';
import { FormularioBeneficiario } from './FormularioBeneficiario';

/**
 * Ventana para corregir los datos de un beneficiario no entregado.
 * @param {object} props
 * @param {object} props.beneficiario Registro a editar.
 * @param {(actualizado: object) => void} props.onGuardado Recibe el registro tal como quedó en la base de datos.
 * @param {() => void} props.onCerrar
 */
export function ModalEditarBeneficiario({ beneficiario, onGuardado, onCerrar }) {
  const { profile } = useAuth();
  const estado = normalizarEstado(beneficiario.estado);
  const vuelveARevision = profile?.rol === ROLES.DIRIGENTE &&
    [ESTADOS.VALIDADO, ESTADOS.OBSERVADO].includes(estado);

  useEffect(() => {
    const cerrarConEscape = (e) => {
      if (e.key === 'Escape') onCerrar();
    };
    document.addEventListener('keydown', cerrarConEscape);
    return () => document.removeEventListener('keydown', cerrarConEscape);
  }, [onCerrar]);

  const guardar = async (datos) => {
    const actualizado = await beneficiariosService.actualizarBeneficiario(beneficiario.id, datos);
    onGuardado(actualizado);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="presentation">
      <div
        className="bg-white w-full max-w-5xl mt-10 p-8 rounded-2xl shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-editar-beneficiario"
      >
        <div className="mb-6 border-b border-gray-100 pb-4">
          <h3 id="titulo-editar-beneficiario" className="text-xl font-bold text-gray-800">
            Editar beneficiario: {beneficiario.nombres} {beneficiario.apellidos}
          </h3>
          <p className="text-sm text-gray-500">Corrige los datos del menor o de su tutor. Los cambios quedan registrados en la auditoría.</p>
          {vuelveARevision && (
            <p className="mt-3 text-sm bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-lg">
              Este registro está <strong>{estado}</strong>. Al guardar los cambios volverá a estado <strong>Registrado</strong> para que un operador lo revise nuevamente.
            </p>
          )}
        </div>
        <FormularioBeneficiario
          valoresIniciales={datosFormulario(beneficiario)}
          onGuardar={guardar}
          onCancelar={onCerrar}
          textoBoton="Guardar cambios"
        />
      </div>
    </div>
  );
}
