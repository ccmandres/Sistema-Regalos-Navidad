import { MainLayout } from './components/MainLayout';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { Login } from './pages/Login';
import VistaDirigente from './components/VistaDirigente';
import VistaAdmin from './components/VistaAdmin';
import VistaOperador from './components/VistaOperador';

function AppContent() {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#004A87]"></div>
      </div>
    );
  }

  // Si no hay sesión activa, redirige o muestra el Login obligatoriamente
  if (!user) {
    return <Login />;
  }

  // Guardián basado en el rol obtenido de la tabla 'perfiles' de Supabase
  const renderizarVistaPorRol = () => {
    const rol = profile?.rol?.trim().toLowerCase();

    switch (rol) {
      case 'dirigente de junta de vecinos':
        return <VistaDirigente />;
        
      case 'administrador municipal':
        return <VistaAdmin />;
        
      case 'operador':
      case 'operador municipal':
      case 'operador en terreno':
        return <VistaOperador />;
        
      default:
        return (
          <div className="bg-red-50 border border-red-200 p-6 rounded-xl text-red-700 max-w-lg mx-auto mt-10">
            <h3 className="font-bold text-lg">Acceso Restringido</h3>
            <p className="mt-1 text-sm">Tu cuenta no tiene un rol asignado válido en el sistema. Contacta al Administrador Municipal.</p>
          </div>
        );
    }
  };

  return (
    <MainLayout>
      {renderizarVistaPorRol()}
    </MainLayout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}