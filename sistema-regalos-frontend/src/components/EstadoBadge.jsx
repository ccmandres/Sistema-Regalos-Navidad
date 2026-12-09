import { ESTADOS } from '../constants/dominio';
import { normalizarEstado } from '../utils/beneficiarioUtils';

const CLASES_ESTADO = {
  [ESTADOS.VALIDADO]: 'bg-green-100 text-green-800 border-green-200',
  [ESTADOS.OBSERVADO]: 'bg-red-100 text-red-800 border-red-200',
  [ESTADOS.ENTREGADO]: 'bg-blue-100 text-blue-800 border-blue-200',
  [ESTADOS.REGISTRADO]: 'bg-amber-100 text-amber-800 border-amber-200'
};

export const EstadoBadge = ({ estado }) => {
  const valor = normalizarEstado(estado);
  return (
    <span className={`inline-flex px-3 py-1 rounded-full border text-xs font-bold ${CLASES_ESTADO[valor] ?? CLASES_ESTADO[ESTADOS.REGISTRADO]}`}>
      {valor}
    </span>
  );
};
