// Contenido del código QR de retiro, enlace público para mostrarlo y mensajes de envío.
import QRCode from 'qrcode';

const PREFIJO_QR = 'SJNAV:';
const PARAMETRO_HASH = 'qr';

export const contenidoQr = (codigo) => `${PREFIJO_QR}${codigo}`;

// El código va en el fragmento (#) de la URL: el navegador no lo envía al servidor.
export const enlaceQr = (codigo, origen = window.location.origin) => `${origen}/#${PARAMETRO_HASH}=${codigo}`;

export function codigoDesdeHash(hash = window.location.hash) {
  const valor = new URLSearchParams(hash.replace(/^#/, '')).get(PARAMETRO_HASH);
  return valor && /^[0-9a-f]{32}$/i.test(valor) ? valor.toLowerCase() : null;
}

export function mensajeQr(beneficiario, enlace) {
  return [
    `Hola ${beneficiario.nombre_adulto_responsable}:`,
    '',
    `La inscripción de ${beneficiario.nombres} ${beneficiario.apellidos} en la campaña de regalos navideños de la Municipalidad de San Joaquín fue validada.`,
    '',
    'Para retirar el regalo, presenta este código QR junto a tu cédula de identidad:',
    enlace,
    '',
    'No compartas este código. Si no puedes abrirlo, también puedes retirar presentando tu cédula.'
  ].join('\n');
}

export const ASUNTO_CORREO_QR = 'Código QR para retirar el regalo navideño — Municipalidad de San Joaquín';

// wa.me requiere el número solo con dígitos y código de país.
export const enlaceWhatsApp = (telefono, mensaje) =>
  `https://wa.me/${(telefono || '').replace(/\D/g, '')}?text=${encodeURIComponent(mensaje)}`;

export const enlaceCorreo = (correo, asunto, cuerpo) =>
  `mailto:${(correo || '').trim()}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;

// Imagen PNG (data URL) del QR.
export const generarImagenQr = (valor, tamano = 320) =>
  QRCode.toDataURL(valor, { width: tamano, margin: 2, errorCorrectionLevel: 'M' });
