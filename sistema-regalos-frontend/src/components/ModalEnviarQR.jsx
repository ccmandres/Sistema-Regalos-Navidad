// Muestra el QR de retiro de un beneficiario validado y permite enviarlo al tutor
// por WhatsApp o correo (abre la aplicación con el mensaje listo para enviar).
import { useEffect, useId, useState } from 'react';
import { operadorService } from '../services/operadorService';
import { formatearCelular } from '../utils/contactoUtils';
import {
  ASUNTO_CORREO_QR, contenidoQr, enlaceCorreo, enlaceQr, enlaceWhatsApp, generarImagenQr, mensajeQr
} from '../utils/qrUtils';
import { CodigoQR } from './CodigoQR';

const BOTON = 'flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-sm transition-colors';

export function ModalEnviarQR({ beneficiario, onCerrar }) {
  const tituloId = useId();
  const [resultado, setResultado] = useState({ id: null, codigo: null, error: null });
  const [aviso, setAviso] = useState(null);

  useEffect(() => {
    let activo = true;
    operadorService.obtenerCodigoQr(beneficiario.id)
      .then((codigo) => {
        if (activo) setResultado({ id: beneficiario.id, codigo, error: null });
      })
      .catch((err) => {
        if (activo) setResultado({ id: beneficiario.id, codigo: null, error: err.message });
      });
    return () => {
      activo = false;
    };
  }, [beneficiario.id]);

  useEffect(() => {
    const cerrarConEscape = (e) => {
      if (e.key === 'Escape') onCerrar();
    };
    document.addEventListener('keydown', cerrarConEscape);
    return () => document.removeEventListener('keydown', cerrarConEscape);
  }, [onCerrar]);

  const cargando = resultado.id !== beneficiario.id;
  const { codigo, error } = resultado;
  const enlace = codigo ? enlaceQr(codigo) : '';
  const mensaje = codigo ? mensajeQr(beneficiario, enlace) : '';
  const correo = beneficiario.correo_adulto_responsable;
  const telefono = beneficiario.telefono_adulto_responsable;

  const descargar = async () => {
    const url = await generarImagenQr(contenidoQr(codigo), 600);
    const enlaceDescarga = document.createElement('a');
    enlaceDescarga.href = url;
    enlaceDescarga.download = `QR-${beneficiario.rut_menor}.png`;
    enlaceDescarga.click();
  };

  const copiarMensaje = async () => {
    try {
      await navigator.clipboard.writeText(mensaje);
      setAviso('Mensaje copiado. Puedes pegarlo en cualquier aplicación.');
    } catch {
      setAviso('No se pudo copiar automáticamente. Usa los botones de WhatsApp o correo.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onCerrar} role="presentation" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6"
      >
        <h3 id={tituloId} className="text-xl font-bold text-gray-900">Código QR de retiro</h3>
        <p className="text-sm text-gray-500 mt-1">
          {beneficiario.nombres} {beneficiario.apellidos} · {beneficiario.rut_menor}
        </p>

        {cargando && <p className="mt-6 text-gray-500">Generando código QR...</p>}
        {error && <p className="mt-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700" role="alert">{error}</p>}

        {codigo && (
          <>
            <div className="flex justify-center my-5">
              <CodigoQR valor={contenidoQr(codigo)} tamano={220} etiqueta={`Código QR de ${beneficiario.nombres}`} />
            </div>

            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 text-sm">
              <p className="text-xs font-bold text-gray-500 uppercase">Enviar a {beneficiario.nombre_adulto_responsable}</p>
              <p className="mt-1 text-gray-700">WhatsApp: {telefono ? formatearCelular(telefono) : <em>sin celular registrado</em>}</p>
              <p className="text-gray-700">Correo: {correo || <em>sin correo registrado</em>}</p>
              {(!telefono || !correo) && (
                <p className="mt-2 text-amber-700">Edita los datos del beneficiario para agregar el contacto que falta.</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
              {telefono ? (
                <a href={enlaceWhatsApp(telefono, mensaje)} target="_blank" rel="noopener noreferrer" className={`${BOTON} bg-green-600 hover:bg-green-700 text-white`}>
                  Enviar por WhatsApp
                </a>
              ) : (
                <span className={`${BOTON} bg-gray-100 text-gray-400`}>WhatsApp no disponible</span>
              )}
              {correo ? (
                <a href={enlaceCorreo(correo, ASUNTO_CORREO_QR, mensaje)} className={`${BOTON} bg-[#004A87] hover:bg-blue-800 text-white`}>
                  Enviar por correo
                </a>
              ) : (
                <span className={`${BOTON} bg-gray-100 text-gray-400`}>Correo no disponible</span>
              )}
              <button type="button" onClick={descargar} className={`${BOTON} bg-gray-100 hover:bg-gray-200 text-gray-800`}>
                Descargar imagen QR
              </button>
              <button type="button" onClick={copiarMensaje} className={`${BOTON} bg-gray-100 hover:bg-gray-200 text-gray-800`}>
                Copiar mensaje
              </button>
            </div>
            {aviso && <p className="mt-3 text-sm text-gray-600" role="status">{aviso}</p>}
            <p className="mt-4 text-xs text-gray-500">
              Los botones abren WhatsApp o el correo con el mensaje listo; revisa y pulsa enviar. El mensaje incluye un enlace que muestra este QR.
            </p>
          </>
        )}

        <button
          type="button"
          onClick={onCerrar}
          className="mt-6 w-full py-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}
