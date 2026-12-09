const TAMANOS = {
  md: 'h-8 w-8',
  lg: 'h-12 w-12'
};

export const Spinner = ({ tamano = 'lg' }) => (
  <div
    className={`animate-spin rounded-full border-b-2 border-[#004A87] ${TAMANOS[tamano]}`}
    role="status"
    aria-label="Cargando"
  />
);

export const PantallaCarga = () => (
  <div className="flex justify-center items-center h-64">
    <Spinner />
  </div>
);
