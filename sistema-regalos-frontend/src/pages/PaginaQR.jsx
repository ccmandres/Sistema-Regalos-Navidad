// Página pública que abre el tutor desde el enlace enviado por WhatsApp o correo.
// Solo muestra el QR; los datos del beneficiario se verifican en el punto de entrega.
import { CodigoQR } from '../components/CodigoQR';
import { contenidoQr } from '../utils/qrUtils';

export function PaginaQR({ codigo }) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-[#004A87] to-blue-900 flex items-center justify-center p-4">
      <section className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-8 text-center">
        <p className="text-xs font-bold uppercase tracking-wide text-[#004A87]">Municipalidad de San Joaquín</p>
        <h1 className="text-2xl font-extrabold text-gray-900 mt-1">Retiro de regalo navideño</h1>
        <p className="text-sm text-gray-600 mt-3">
          Muestra este código en el punto de entrega junto a tu <strong>cédula de identidad</strong>.
        </p>
        <div className="flex justify-center my-6">
          <CodigoQR valor={contenidoQr(codigo)} tamano={260} etiqueta="Código QR para retirar el regalo" />
        </div>
        <p className="text-xs text-gray-500">
          Sube el brillo de la pantalla para facilitar la lectura. No compartas este código: permite retirar el regalo.
        </p>
      </section>
    </main>
  );
}
