// Lector de códigos QR con la cámara del dispositivo (requiere HTTPS o localhost).
import { useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';

/**
 * @param {object} props
 * @param {(contenido: string) => void} props.onLeido Se llama una vez por lectura; luego la cámara se detiene.
 */
export function EscanerQR({ onLeido }) {
  const videoRef = useRef(null);
  const onLeidoRef = useRef(onLeido);
  const [error, setError] = useState(null);

  useEffect(() => {
    onLeidoRef.current = onLeido;
  }, [onLeido]);

  useEffect(() => {
    const escaner = new QrScanner(
      videoRef.current,
      (resultado) => {
        escaner.stop();
        onLeidoRef.current(resultado.data);
      },
      { preferredCamera: 'environment', highlightScanRegion: true, highlightCodeOutline: true, returnDetailedScanResult: true }
    );

    escaner.start().catch((err) => {
      const mensaje = String(err?.message || err);
      setError(/permission|denied|notallowed/i.test(mensaje)
        ? 'No hay permiso para usar la cámara. Autorízala en el navegador o busca por RUT.'
        : 'No se encontró una cámara disponible. Busca por RUT del menor o del adulto.');
    });

    return () => {
      escaner.stop();
      escaner.destroy();
    };
  }, []);

  return (
    <div>
      <div className="relative mx-auto max-w-sm aspect-square overflow-hidden rounded-2xl bg-black">
        <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
      </div>
      {error ? (
        <p className="mt-3 text-sm text-red-700 text-center" role="alert">{error}</p>
      ) : (
        <p className="mt-3 text-sm text-gray-500 text-center">Apunta la cámara al código QR del adulto responsable.</p>
      )}
    </div>
  );
}
