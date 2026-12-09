import { supabase } from '../lib/supabaseClient';
import { ESTADOS } from '../constants/dominio';
import { beneficiariosService } from './beneficiariosService';

const TAMANO_PAGINA = 1000;

export const adminService = {
  // Descarga todos los eventos de auditoría mediante la función segura de exportación.
  async obtenerAuditoria() {
    const registros = [];

    for (let offset = 0; ; offset += TAMANO_PAGINA) {
      const { data, error } = await supabase.rpc('admin_exportar_auditoria', {
        p_limit: TAMANO_PAGINA,
        p_offset: offset
      });

      if (error) {
        if (error.code === 'PGRST202' || error.code === '42883') {
          throw new Error('La función de exportación aún no está instalada. Aplica la migración de auditoría en Supabase.');
        }
        if (error.code === '42501') {
          throw new Error('Solo una cuenta Administrador Municipal puede descargar la auditoría.');
        }
        throw new Error(`No se pudo consultar la auditoría: ${error.message}`);
      }

      registros.push(...(data || []));
      if (!data || data.length < TAMANO_PAGINA) break;
    }

    return registros;
  },

  async obtenerTerritorios() {
    const { data, error } = await supabase
      .from('territorios')
      .select('id, nombre_jjvv, numero_territorio')
      .order('numero_territorio', { ascending: true });

    if (error) throw new Error(`No se pudieron obtener los territorios: ${error.message}`);
    return data;
  },

  // Resumen por territorio: total de inscritos y de entregados.
  async obtenerResumenGeneral() {
    const [territorios, beneficiarios] = await Promise.all([
      this.obtenerTerritorios(),
      beneficiariosService.getBeneficiarios({ columnas: 'territorio_id, estado' })
    ]);

    const conteos = new Map();
    for (const { territorio_id: territorioId, estado } of beneficiarios) {
      const actual = conteos.get(territorioId) ?? { totalInscritos: 0, totalEntregados: 0 };
      actual.totalInscritos += 1;
      if (estado === ESTADOS.ENTREGADO) actual.totalEntregados += 1;
      conteos.set(territorioId, actual);
    }

    return territorios.map((territorio) => ({
      ...territorio,
      nombre: territorio.nombre_jjvv,
      ...(conteos.get(territorio.id) ?? { totalInscritos: 0, totalEntregados: 0 })
    }));
  },

  async obtenerBeneficiariosPorTerritorio(territorioId) {
    const lista = await beneficiariosService.getBeneficiarios({ territorioId });
    return lista.sort((a, b) => a.apellidos.localeCompare(b.apellidos, 'es'));
  }
};
