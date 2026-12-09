export const BotonEditar = ({ onClick, disabled = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="px-3 py-2 rounded-lg border border-[#004A87] text-[#004A87] hover:bg-blue-50 text-xs font-bold disabled:opacity-50"
  >
    Editar datos
  </button>
);
