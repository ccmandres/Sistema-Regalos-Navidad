import { supabase } from '../lib/supabaseClient';
import { ESTADOS_REVISION } from '../constants/dominio';
import { adminService } from './adminService';
import { beneficiariosService } from './beneficiariosService';

const MENSAJE_FALTA_MIGRACION = 'Falta aplicar la migración del código QR (20261209000000) en Supabase.';

export const operadorService = {
  async obtenerBeneficiarios() {
    const [beneficiarios, territorios] = await Promise.all([
      beneficiariosService.getBeneficiarios(),
      adminService.obtenerTerritorios()
    ]);
    const territorioPorId = new Map(territorios.map((territorio) => [territorio.id, territorio]));

    return beneficiarios.map((beneficiario) => {
      const territorio = territorioPorId.get(beneficiario.territorio_id);
      return {
        ...beneficiario,
        territorio_nombre: territorio?.nombre_jjvv || 'Sin territorio asignado',
        territorio_numero: territorio?.numero_territorio ?? null
      };
    });
  },

  // Cambia el estado mediante la función segura de la base de datos, que valida el rol
  // y protege los registros ya entregados.
  async actualizarEstado(beneficiarioId, estado) {
    if (!ESTADOS_REVISION.includes(estado)) {
      throw new Error('El estado solicitado no es válido.');
    }

    const { data, error } = await supabase.rpc('operador_actualizar_estado_beneficiario', {
      p_beneficiario_id: beneficiarioId,
      p_estado: estado
    });

    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') {
        throw new Error('Falta aplicar la migración de permisos del operador en Supabase.');
      }
      if (error.code === '42501') {
        throw new Error('Tu cuenta no tiene permisos de operador para cambiar estados.');
      }
      if (error.code === 'P0002') {
        throw new Error('El registro ya no existe. Actualiza la lista e inténtalo nuevamente.');
      }
      if (error.code === '55000') {
        throw new Error('No se puede cambiar el estado de un registro ya entregado.');
      }
      throw new Error(`No se pudo actualizar el registro: ${error.message}`);
    }

    return data;
  },


  // Registra la entrega mediante la función segura de la base de datos: exige rol operador,
  // beneficiario Validado y, si el método es QR, que el código corresponda al beneficiario.
  // La base asigna quién entrega y la fecha, y deja al beneficiario en estado 'Entregado'.
  async registrarEntrega(beneficiarioId, { metodoValidacion, codigoQr = null, observaciones = '' }) {
    const { data, error } = await supabase.rpc('registrar_entrega', {
      p_beneficiario_id: beneficiarioId,
      p_metodo: metodoValidacion,
      p_codigo_qr: codigoQr,
      p_observaciones: observaciones.trim() || null
    });

    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') throw new Error(MENSAJE_FALTA_MIGRACION);
      if (error.code === '42501') {
        throw new Error('Solo una cuenta Operador Municipal puede registrar entregas.');
      }
      if (error.code === '55000' || error.code === '23505') {
        throw new Error('Este beneficiario no está Validado o su regalo ya fue entregado. Actualiza la lista.');
      }
      if (error.code === 'P0002') {
        throw new Error('El registro ya no existe. Actualiza la lista e inténtalo nuevamente.');
      }
      if (error.code === '22023') throw new Error(error.message);
      if (error.code === '23514') {
        throw new Error('Las observaciones no pueden superar los 500 caracteres.');
      }
      throw new Error(`No se pudo registrar la entrega: ${error.message}`);
    }

    return data;
  },

  async obtenerEntrega(beneficiarioId) {
    const { data, error } = await supabase
      .from('entregas')
      .select('id, fecha_entrega, metodo_validacion, observaciones')
      .eq('beneficiario_id', beneficiarioId)
      .maybeSingle();

    if (error) throw new Error(`No se pudo consultar la entrega: ${error.message}`);
    return data;
  },

  // Código secreto del QR de retiro. La base solo lo entrega para beneficiarios Validados.
  async obtenerCodigoQr(beneficiarioId) {
    const { data, error } = await supabase.rpc('obtener_codigo_qr', { p_beneficiario_id: beneficiarioId });

    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') throw new Error(MENSAJE_FALTA_MIGRACION);
      if (error.code === '55000') {
        throw new Error('El código QR solo está disponible para beneficiarios validados.');
      }
      if (error.code === '42501' || error.code === 'P0002') throw new Error(error.message);
      throw new Error(`No se pudo obtener el código QR: ${error.message}`);
    }

    return data;
  },

  // Identifica al beneficiario a partir del contenido leído en el QR.
  async buscarPorCodigoQr(contenido) {
    const { data, error } = await supabase.rpc('buscar_beneficiario_por_qr', { p_codigo: contenido });

    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') throw new Error(MENSAJE_FALTA_MIGRACION);
      if (error.code === 'P0002') {
        throw new Error('El código QR no corresponde a ningún beneficiario. Busca por RUT si el código no funciona.');
      }
      if (error.code === '42501') throw new Error(error.message);
      throw new Error(`No se pudo leer el código QR: ${error.message}`);
    }

    return data;
  }
};
