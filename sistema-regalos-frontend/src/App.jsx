import { MainLayout } from './components/MainLayout';
import { useAuth } from './hooks/useAuth';
import { Login } from './pages/Login';
import VistaDirigente from './components/VistaDirigente';
import VistaAdmin from './components/VistaAdmin';
import VistaOperador from './components/VistaOperador';
import { Spinner } from './components/Spinner';
import { ROLES } from './constants/dominio';
import { PaginaQR } from './pages/PaginaQR';
import { codigoDesdeHash } from './utils/qrUtils';

const VISTAS_POR_ROL = {
  [ROLES.DIRIGENTE]: VistaDirigente,
  [ROLES.ADMIN]: VistaAdmin,
  [ROLES.OPERADOR]: VistaOperador
};

export default function App() {
  const { user, profile, loading } = useAuth();

  // Enlace público enviado al tutor: muestra el QR sin iniciar sesión.
  const codigoQr = codigoDesdeHash();
  if (codigoQr) return <PaginaQR codigo={codigoQr} />;

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-gray-50">
        <Spinner />
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  // El rol proviene de la tabla 'perfiles'; la base de datos solo admite los valores de ROLES.
  const Vista = VISTAS_POR_ROL[profile?.rol];

  return (
    <MainLayout>
      {Vista ? (
        <Vista />
      ) : (
        <div className="bg-red-50 border border-red-200 p-6 rounded-xl text-red-700 max-w-lg mx-auto mt-10">
          <h3 className="font-bold text-lg">Acceso Restringido</h3>
          <p className="mt-1 text-sm">Tu cuenta no tiene un rol asignado válido en el sistema. Contacta al Administrador Municipal.</p>
        </div>
      )}
    </MainLayout>
  );
}
