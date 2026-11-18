import { strToU8, zipSync } from 'fflate';

const MAX_CARACTERES_CELDA = 30000;
const MAX_FILAS_HOJA = 1048576;
const NAMESPACE_EXCEL = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NAMESPACE_RELACIONES = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const fragmentarTexto = (texto) => {
  const fragmentos = [];
  let actual = '';

  for (const caracter of texto) {
    if (actual.length + caracter.length > MAX_CARACTERES_CELDA) {
      fragmentos.push(actual);
      actual = '';
    }
    actual += caracter;
  }

  fragmentos.push(actual);
  return fragmentos;
};

const aJson = (valor) => JSON.stringify(valor === undefined ? null : valor);

const escaparXml = (valor) =>
  Array.from(String(valor ?? ''))
    .filter((caracter) => {
      const codigo = caracter.codePointAt(0);
      return codigo === 0x9 || codigo === 0xA || codigo === 0xD ||
        (codigo >= 0x20 && codigo <= 0xD7FF) ||
        (codigo >= 0xE000 && codigo <= 0xFFFD) ||
        (codigo >= 0x10000 && codigo <= 0x10FFFF);
    })
    .join('')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const nombreColumna = (numero) => {
  let resultado = '';
  let valor = numero;

  while (valor > 0) {
    const resto = (valor - 1) % 26;
    resultado = String.fromCharCode(65 + resto) + resultado;
    valor = Math.floor((valor - 1) / 26);
  }

  return resultado;
};

const crearCelda = (referencia, valor, esEncabezado = false) => {
  const estilo = esEncabezado ? ' s="1"' : '';
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return `<c r="${referencia}"${estilo}><v>${valor}</v></c>`;
  }

  return `<c r="${referencia}"${estilo} t="inlineStr"><is><t xml:space="preserve">${escaparXml(valor)}</t></is></c>`;
};

const crearHojaXml = ({ encabezados, anchos, filas }) => {
  const todasLasFilas = [encabezados, ...filas];
  const columnasXml = anchos.map((ancho, indice) =>
    `<col min="${indice + 1}" max="${indice + 1}" width="${ancho}" customWidth="1"/>`
  ).join('');
  const filasXml = todasLasFilas.map((fila, indiceFila) => {
    const numeroFila = indiceFila + 1;
    const celdas = encabezados.map((_, indiceColumna) =>
      crearCelda(`${nombreColumna(indiceColumna + 1)}${numeroFila}`, fila[indiceColumna], indiceFila === 0)
    ).join('');
    const altura = indiceFila === 0 ? ' ht="30" customHeight="1"' : '';
    return `<row r="${numeroFila}"${altura}>${celdas}</row>`;
  }).join('');
  const ultimaColumna = nombreColumna(encabezados.length);
  const ultimaFila = Math.max(1, todasLasFilas.length);

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="${NAMESPACE_EXCEL}" xmlns:r="${NAMESPACE_RELACIONES}">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>${columnasXml}</cols>
  <sheetData>${filasXml}</sheetData>
  <autoFilter ref="A1:${ultimaColumna}${ultimaFila}"/>
</worksheet>`;
};

const crearResumen = (registros, nombreAdministrador, fechaGeneracion) => ({
  nombre: 'Alcance',
  encabezados: ['Campo', 'Valor'],
  anchos: [38, 110],
  filas: [
    ['Sistema', 'Sistema de Regalos Navideños - Municipalidad de San Joaquín'],
    ['Generado el', fechaGeneracion.toISOString()],
    ['Generado por', nombreAdministrador || 'No disponible'],
    ['Eventos exportados', registros.length],
    ['Alcance', 'Incluye todos los registros devueltos por la tabla audit_logs al momento de la exportación.'],
    ['Datos JSON', 'Los datos previos y nuevos se encuentran en Datos JSON. Si tienen varias partes, unir los fragmentos por ID del evento, tipo y número de parte.'],
    ['Nombre de cuenta', 'Es el nombre actual del perfil asociado al usuario; no representa necesariamente el nombre que tenía al momento del evento.'],
    ['Uso y protección', 'El archivo puede incluir datos personales. Restringir su acceso, almacenamiento y envío a canales autorizados.'],
    ['Nota de alcance', 'Este archivo refleja únicamente los eventos existentes en audit_logs; no certifica que el sistema registre todas las acciones ni que cumpla por sí solo un formato o requisito oficial de Contraloría.']
  ]
});

const crearFilasEventos = (registros) => registros.map((registro) => [
  registro.id || '',
  registro.fecha_evento || '',
  registro.usuario_id || '',
  registro.usuario_nombre_actual || '',
  registro.accion || '',
  registro.tabla_afectada || ''
]);

const crearHojasEventos = (registros) => {
  const hojas = [];
  const cantidadPorHoja = MAX_FILAS_HOJA - 1;

  for (let inicio = 0, numeroHoja = 1; inicio < registros.length || (inicio === 0 && registros.length === 0); inicio += cantidadPorHoja, numeroHoja++) {
    const bloque = registros.slice(inicio, inicio + cantidadPorHoja);
    hojas.push({
      nombre: numeroHoja === 1 ? 'Eventos' : `Eventos ${numeroHoja}`,
      encabezados: ['ID del evento', 'Fecha y hora del evento', 'ID del usuario', 'Nombre de cuenta (actual)', 'Acción', 'Tabla afectada'],
      anchos: [38, 28, 38, 32, 24, 24],
      filas: crearFilasEventos(bloque)
    });
    if (registros.length === 0) break;
  }

  return hojas;
};

const crearHojasDetalles = (registros) => {
  const hojas = [];
  let numeroHoja = 1;
  let filas = [];

  const agregarHoja = () => {
    hojas.push({
      nombre: numeroHoja === 1 ? 'Datos JSON' : `Datos JSON ${numeroHoja}`,
      encabezados: ['ID del evento', 'Tipo de datos', 'Parte', 'Contenido JSON (fragmento)'],
      anchos: [38, 20, 12, 110],
      filas
    });
    numeroHoja += 1;
    filas = [];
  };

  for (const registro of registros) {
    for (const [tipo, valor] of [
      ['Datos previos', registro.datos_previos],
      ['Datos nuevos', registro.datos_nuevos]
    ]) {
      const fragmentos = fragmentarTexto(aJson(valor));
      fragmentos.forEach((contenido, indice) => {
        if (filas.length >= MAX_FILAS_HOJA - 1) agregarHoja();
        filas.push([registro.id || '', tipo, `${indice + 1}/${fragmentos.length}`, contenido]);
      });
    }
  }

  if (filas.length > 0 || hojas.length === 0) agregarHoja();
  return hojas;
};

const crearEstilosXml = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${NAMESPACE_EXCEL}">
  <fonts count="2">
    <font><name val="Calibri"/><sz val="11"/></font>
    <font><name val="Calibri"/><b/><color rgb="FFFFFFFF"/><sz val="11"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF004A87"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const crearArchivosXlsx = (hojas) => {
  const relacionesHojas = hojas.map((hoja, indice) =>
    `<Relationship Id="rId${indice + 1}" Type="${NAMESPACE_RELACIONES}/worksheet" Target="worksheets/sheet${indice + 1}.xml"/>`
  ).join('');
  const hojasLibro = hojas.map((hoja, indice) =>
    `<sheet name="${escaparXml(hoja.nombre)}" sheetId="${indice + 1}" r:id="rId${indice + 1}"/>`
  ).join('');
  const tiposHojas = hojas.map((_, indice) =>
    `<Override PartName="/xl/worksheets/sheet${indice + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('');
  const archivos = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${tiposHojas}
</Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="${NAMESPACE_RELACIONES}/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="${NAMESPACE_EXCEL}" xmlns:r="${NAMESPACE_RELACIONES}">
  <bookViews><workbookView/></bookViews>
  <sheets>${hojasLibro}</sheets>
</workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relacionesHojas}
  <Relationship Id="rId${hojas.length + 1}" Type="${NAMESPACE_RELACIONES}/styles" Target="styles.xml"/>
</Relationships>`),
    'xl/styles.xml': strToU8(crearEstilosXml())
  };

  hojas.forEach((hoja, indice) => {
    archivos[`xl/worksheets/sheet${indice + 1}.xml`] = strToU8(crearHojaXml(hoja));
  });

  return archivos;
};

export async function crearLibroAuditoria(registros, nombreAdministrador = '') {
  const fechaGeneracion = new Date();
  const hojas = [
    crearResumen(registros, nombreAdministrador, fechaGeneracion),
    ...crearHojasEventos(registros),
    ...crearHojasDetalles(registros)
  ];

  return zipSync(crearArchivosXlsx(hojas), { level: 6 });
}

export async function descargarAuditoriaExcel(registros, nombreAdministrador) {
  const contenido = await crearLibroAuditoria(registros, nombreAdministrador);
  const archivo = new Blob([contenido], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  const selloTiempo = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date()).replace(/[-: ]/g, '');

  enlace.href = url;
  enlace.download = `auditoria_regalos_navidad_${selloTiempo}.xlsx`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
