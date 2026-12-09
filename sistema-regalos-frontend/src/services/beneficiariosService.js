import { supabase } from '../lib/supabaseClient';
import { formatearRut } from '../utils/rutUtils';

const TAMANO_PAGINA = 1000; // Límite máximo de filas por consulta en Supabase.

export const beneficiariosService = {
  // Obtiene los beneficiarios visibles según las políticas RLS (el dirigente solo ve su territorio),
  // paginando para superar el límite de filas por consulta.
  async getBeneficiarios({ columnas = '*', territorioId = null } = {}) {
    const beneficiarios = [];

    for (let desde = 0; ; desde += TAMANO_PAGINA) {
      let consulta = supabase
        .from('beneficiarios')
        .select(columnas)
        .order('id', { ascending: true })
        .range(desde, desde + TAMANO_PAGINA - 1);
      if (territorioId) consulta = consulta.eq('territorio_id', territorioId);

      const { data, error } = await consulta;
      if (error) {
        throw new Error(`Error al obtener la lista de beneficiarios: ${error.message}`);
      }

      beneficiarios.push(...data);
      if (data.length < TAMANO_PAGINA) break;
    }

    return beneficiarios;
  },

  // Inserta un beneficiario. La base de datos asigna estado, created_by, edad y rango etario,
  // y rechaza RUT duplicados aunque se escriban con otro formato.
  async crearBeneficiario(datos) {
    const rutMenor = formatearRut(datos.rut_menor);

    const { data, error } = await supabase
      .from('beneficiarios')
      .insert({
        rut_menor: rutMenor,
        nombres: datos.nombres.trim(),
        apellidos: datos.apellidos.trim(),
        fecha_nacimiento: datos.fecha_nacimiento,
        edad: datos.edad,
        rango_etario: datos.rango_etario,
        sexo: datos.sexo,
        rut_adulto_responsable: formatearRut(datos.rut_adulto_responsable),
        nombre_adulto_responsable: datos.nombre_adulto_responsable.trim(),
        correo_adulto_responsable: datos.correo_adulto_responsable,
        telefono_adulto_responsable: datos.telefono_adulto_responsable,
        territorio_id: datos.territorio_id
      })
      .select()
      .single();

    if (error) {
      if (error.code === '42501') {
        throw new Error('No tienes permisos para crear un beneficiario en este territorio.');
      }
      throw new Error(mensajeErrorDatos(error, rutMenor, 'No se pudo registrar al beneficiario'));
    }

    return data;
  },

  // Corrige los datos personales mediante la función segura de la base de datos, que valida
  // permisos por rol y territorio, y bloquea los registros ya entregados.
  async actualizarBeneficiario(beneficiarioId, datos) {
    const rutMenor = formatearRut(datos.rut_menor);

    const { data, error } = await supabase.rpc('actualizar_beneficiario', {
      p_beneficiario_id: beneficiarioId,
      p_rut_menor: rutMenor,
      p_nombres: datos.nombres.trim(),
      p_apellidos: datos.apellidos.trim(),
      p_fecha_nacimiento: datos.fecha_nacimiento,
      p_sexo: datos.sexo,
      p_rut_adulto_responsable: formatearRut(datos.rut_adulto_responsable),
      p_nombre_adulto_responsable: datos.nombre_adulto_responsable.trim(),
      p_correo_adulto_responsable: datos.correo_adulto_responsable,
      p_telefono_adulto_responsable: datos.telefono_adulto_responsable
    });

    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') {
        throw new Error('Falta aplicar la migración del código QR (20261209000000) en Supabase.');
      }
      if (error.code === '42501') throw new Error(error.message);
      if (error.code === 'P0002') {
        throw new Error('El registro ya no existe. Actualiza la lista e inténtalo nuevamente.');
      }
      if (error.code === '55000') {
        throw new Error('No se puede modificar un registro ya entregado.');
      }
      throw new Error(mensajeErrorDatos(error, rutMenor, 'No se pudo actualizar al beneficiario'));
    }

    return data;
  }
};

function mensajeErrorDatos(error, rutMenor, prefijo) {
  if (error.code === '23505') return `El RUT ${rutMenor} del menor ya está registrado.`;
  if (error.code === '22023') return error.message;
  if (error.code === '23514') {
    return 'Los datos no cumplen las reglas del beneficio (edad máxima 10 años y campos válidos).';
  }
  return `${prefijo}: ${error.message}`;
}
