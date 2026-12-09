// Comparte la sesión, el usuario y su perfil con toda la aplicación.
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { authService } from '../services/authService';
import { AuthContext } from './AuthContext';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [sesionLista, setSesionLista] = useState(false);
  const [perfilCargadoPara, setPerfilCargadoPara] = useState(null);

  // onAuthStateChange entrega la sesión inicial (INITIAL_SESSION) y los cambios posteriores.
  // El callback no llama a Supabase directamente para evitar bloqueos internos del cliente.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_evento, session) => {
      setUser(session?.user ?? null);
      setSesionLista(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) return undefined;

    let activo = true;
    authService.getUserProfile(userId)
      .then((perfil) => {
        if (activo) setProfile(perfil);
      })
      .catch((error) => {
        console.error('Error al cargar perfil:', error.message);
        if (activo) setProfile(null);
      })
      .finally(() => {
        if (activo) setPerfilCargadoPara(userId);
      });

    return () => {
      activo = false;
    };
  }, [userId]);

  const loading = !sesionLista || (userId !== null && perfilCargadoPara !== userId);

  const login = (email, password) => authService.login(email, password);

  const logout = async () => {
    await authService.logout();
    setUser(null);
    setProfile(null);
    setPerfilCargadoPara(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile: userId ? profile : null, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
