import { supabase } from '../lib/supabaseClient';
import { adminService } from './adminService';
import { beneficiariosService } from './beneficiariosService';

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

  async actualizarEstado(beneficiarioId, estado) {
    if (!['Validado', 'Observado'].includes(estado)) {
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
  }
};
