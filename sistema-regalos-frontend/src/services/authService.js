import { supabase } from '../lib/supabaseClient';

const MENSAJES_AUTH = {
  invalid_credentials: 'Credenciales inválidas. Revisa correo y contraseña.',
  email_not_confirmed: 'Debes confirmar tu correo antes de ingresar.',
  over_request_rate_limit: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
};

export const authService = {
  async login(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      throw new Error(MENSAJES_AUTH[error.code] || 'No se pudo iniciar sesión. Inténtalo nuevamente.');
    }
    return data;
  },

  async logout() {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  },

  // Perfil del usuario autenticado: rol, nombre y territorio asignado (si corresponde).
  async getUserProfile(userId) {
    if (!userId) return null;

    const { data, error } = await supabase
      .from('perfiles')
      .select('id, rol, nombre_completo, territorio_id, territorio:territorios(nombre_jjvv, numero_territorio)')
      .eq('id', userId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return data;
  }
};
