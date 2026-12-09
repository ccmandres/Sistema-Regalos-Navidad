// Dibuja un código QR como imagen a partir de un texto.
import { useEffect, useState } from 'react';
import { generarImagenQr } from '../utils/qrUtils';

export function CodigoQR({ valor, tamano = 240, etiqueta = 'Código QR' }) {
  const [imagen, setImagen] = useState({ valor: null, url: null, error: null });

  useEffect(() => {
    let activo = true;
    generarImagenQr(valor, tamano * 2)
      .then((url) => {
        if (activo) setImagen({ valor, url, error: null });
      })
      .catch((err) => {
        if (activo) setImagen({ valor, url: null, error: err.message });
      });
    return () => {
      activo = false;
    };
  }, [valor, tamano]);

  if (imagen.error) return <p className="text-sm text-red-700" role="alert">No se pudo dibujar el código QR.</p>;
  if (imagen.valor !== valor || !imagen.url) {
    return <div className="bg-gray-100 rounded-xl animate-pulse" style={{ width: tamano, height: tamano }} aria-label="Generando código QR" />;
  }
  return <img src={imagen.url} width={tamano} height={tamano} alt={etiqueta} className="rounded-xl border border-gray-200 bg-white" />;
}
