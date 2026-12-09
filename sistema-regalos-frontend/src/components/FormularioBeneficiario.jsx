// Formulario de datos del menor y su tutor. Se usa para inscribir y para editar beneficiarios.
import { useId, useState } from 'react';
import { EDAD_MAXIMA_BENEFICIO } from '../constants/dominio';
import { FORMULARIO_VACIO, calcularEdadYRango, esNombreValido } from '../utils/beneficiarioUtils';
import { formatearRut, validarRut } from '../utils/rutUtils';
import { esCorreoValido, formatearCelular, normalizarCelular } from '../utils/contactoUtils';

const CAMPOS_NOMBRE = [
  { campo: 'nombres', etiqueta: 'Nombres del menor' },
  { campo: 'apellidos', etiqueta: 'Apellidos del menor' },
  { campo: 'nombre_adulto_responsable', etiqueta: 'Nombre del tutor o responsable' }
];

const MENSAJE_ERROR_NOMBRE = 'No incluyas números; usa solo letras, espacios, guiones o apóstrofes.';
const INPUT_CLASS = 'w-full px-4 py-2.5 rounded-lg border border-gray-300 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-[#004A87] focus:border-transparent transition-all duration-200 outline-none';
const LABEL_CLASS = 'block text-sm font-semibold text-gray-700 mb-1.5';

const hoyIso = () => {
  const hoy = new Date();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${hoy.getFullYear()}-${mes}-${dia}`;
};

/**
 * @param {object} props
 * @param {object} [props.valoresIniciales] Datos con los que parte el formulario.
 * @param {(datos: object) => Promise<void>} props.onGuardar Recibe los datos validados con edad y rango etario.
 * @param {() => void} [props.onCancelar]
 * @param {string} [props.textoBoton]
 */
export function FormularioBeneficiario({ valoresIniciales = FORMULARIO_VACIO, onGuardar, onCancelar, textoBoton = 'Guardar Registro' }) {
  const id = useId();
  const [formData, setFormData] = useState(() => ({
    ...valoresIniciales,
    telefono_adulto_responsable: formatearCelular(valoresIniciales.telefono_adulto_responsable)
  }));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);

  const actualizarCampo = (campo, valor) => setFormData((actual) => ({ ...actual, [campo]: valor }));
  const tieneErrorNombre = (campo) => Boolean(formData[campo]) && !esNombreValido(formData[campo]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const nombreInvalido = CAMPOS_NOMBRE.find(({ campo }) => !esNombreValido(formData[campo]));
    if (nombreInvalido) {
      return setError(`${nombreInvalido.etiqueta}: usa solo letras, espacios, guiones o apóstrofes.`);
    }
    if (!validarRut(formData.rut_menor)) return setError('El RUT del menor es inválido.');
    if (!validarRut(formData.rut_adulto_responsable)) return setError('El RUT del adulto responsable es inválido.');
    if (!esCorreoValido(formData.correo_adulto_responsable)) {
      return setError('El correo del adulto responsable es inválido.');
    }
    const celular = normalizarCelular(formData.telefono_adulto_responsable);
    if (!celular) return setError('El celular del adulto responsable es inválido. Usa el formato +56 9 1234 5678.');

    const edadYRango = calcularEdadYRango(formData.fecha_nacimiento);
    if (!edadYRango) {
      return setError(`Fecha de nacimiento inválida: el beneficio es exclusivo para niños de hasta ${EDAD_MAXIMA_BENEFICIO} años.`);
    }

    setGuardando(true);
    try {
      await onGuardar({
        ...formData,
        correo_adulto_responsable: formData.correo_adulto_responsable.trim().toLowerCase(),
        telefono_adulto_responsable: celular,
        edad: edadYRango.edad,
        rango_etario: edadYRango.rango
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const inputNombre = (campo, placeholder) => (
    <>
      <input
        id={`${id}-${campo}`}
        type="text"
        required
        placeholder={placeholder}
        value={formData[campo]}
        onChange={(e) => actualizarCampo(campo, e.target.value)}
        aria-invalid={tieneErrorNombre(campo)}
        className={`${INPUT_CLASS} ${tieneErrorNombre(campo) ? 'border-red-500 focus:ring-red-500' : ''}`}
      />
      {tieneErrorNombre(campo) && <p className="mt-1 text-sm text-red-600">{MENSAJE_ERROR_NOMBRE}</p>}
    </>
  );

  return (
    <>
      {error && (
        <div className="mb-6 bg-red-50 text-red-700 p-4 rounded-lg flex items-center border border-red-100" role="alert">
          <svg className="w-5 h-5 mr-2 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-blue-50/50 p-6 rounded-xl border border-blue-50">
          <h4 className="flex items-center font-bold text-[#004A87] mb-5 text-lg">
            <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
            Información del Menor
          </h4>
          <div className="space-y-4">
            <div>
              <label htmlFor={`${id}-rut_menor`} className={LABEL_CLASS}>RUT (con guion)</label>
              <input id={`${id}-rut_menor`} type="text" required placeholder="12.345.678-9" value={formData.rut_menor} onChange={(e) => actualizarCampo('rut_menor', formatearRut(e.target.value))} className={INPUT_CLASS} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${id}-nombres`} className={LABEL_CLASS}>Nombres</label>
                {inputNombre('nombres', 'Ej. Juan Andrés')}
              </div>
              <div>
                <label htmlFor={`${id}-apellidos`} className={LABEL_CLASS}>Apellidos</label>
                {inputNombre('apellidos', 'Ej. Pérez Soto')}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${id}-fecha`} className={LABEL_CLASS}>Fecha Nacimiento</label>
                <input id={`${id}-fecha`} type="date" required max={hoyIso()} value={formData.fecha_nacimiento} onChange={(e) => actualizarCampo('fecha_nacimiento', e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label htmlFor={`${id}-sexo`} className={LABEL_CLASS}>Sexo</label>
                <select id={`${id}-sexo`} required value={formData.sexo} onChange={(e) => actualizarCampo('sexo', e.target.value)} className={INPUT_CLASS}>
                  <option value="">Seleccione...</option>
                  <option value="Niña">Femenino (Niña)</option>
                  <option value="Niño">Masculino (Niño)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-gray-50/80 p-6 rounded-xl border border-gray-100 flex flex-col justify-between">
          <div>
            <h4 className="flex items-center font-bold text-gray-700 mb-5 text-lg">
              <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
              Tutor o Responsable
            </h4>
            <div className="space-y-4">
              <div>
                <label htmlFor={`${id}-rut_adulto`} className={LABEL_CLASS}>RUT Adulto</label>
                <input id={`${id}-rut_adulto`} type="text" required placeholder="12.345.678-9" value={formData.rut_adulto_responsable} onChange={(e) => actualizarCampo('rut_adulto_responsable', formatearRut(e.target.value))} className={INPUT_CLASS} />
              </div>
              <div>
                <label htmlFor={`${id}-nombre_adulto_responsable`} className={LABEL_CLASS}>Nombre Completo</label>
                {inputNombre('nombre_adulto_responsable', 'Ej. María Soto González')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`${id}-correo`} className={LABEL_CLASS}>Correo electrónico</label>
                  <input id={`${id}-correo`} type="email" required autoComplete="off" placeholder="nombre@correo.cl" value={formData.correo_adulto_responsable} onChange={(e) => actualizarCampo('correo_adulto_responsable', e.target.value)} className={INPUT_CLASS} />
                </div>
                <div>
                  <label htmlFor={`${id}-celular`} className={LABEL_CLASS}>Celular (WhatsApp)</label>
                  <input id={`${id}-celular`} type="tel" required autoComplete="off" inputMode="tel" placeholder="+56 9 1234 5678" value={formData.telefono_adulto_responsable} onChange={(e) => actualizarCampo('telefono_adulto_responsable', e.target.value)} className={INPUT_CLASS} />
                </div>
              </div>
              <p className="text-xs text-gray-500">Al validar la inscripción, el código QR para retirar el regalo se envía a este correo o WhatsApp.</p>
            </div>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            {onCancelar && (
              <button
                type="button"
                onClick={onCancelar}
                disabled={guardando}
                className="sm:w-1/3 p-3.5 rounded-xl font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 disabled:opacity-70"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={guardando}
              className="flex-1 flex justify-center items-center bg-green-500 text-white p-3.5 rounded-xl font-bold text-lg hover:bg-green-600 focus:ring-4 focus:ring-green-200 transition-all shadow-lg shadow-green-100 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {guardando ? 'Procesando...' : textoBoton}
            </button>
          </div>
        </div>
      </form>
    </>
  );
}
