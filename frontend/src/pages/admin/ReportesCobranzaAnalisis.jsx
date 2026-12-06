import { dinero, fechaCorta } from '../../utils/presentacionSiga';
import { EstadoSiga } from '../../components/ControlesSiga';

export const panelReporte = 'min-w-0 space-y-2 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-3';
export const notaReporte = 'text-sm text-[color:var(--text-secondary)]';

const series = [
  ['bruto_centavos', 'Recibido', '#059669'],
  ['devuelto_centavos', 'Devuelto', '#d78a13'],
  ['neto_centavos', 'Neto', '#5684d8'],
];
const suma = (filas, clave) => filas.reduce((total, fila) => total + (fila[clave] ?? 0), 0);
const cantidad = (filas, clave) => new Set(filas.map(fila => fila[clave])).size;
const inventario = (etiqueta, valor, moneda = false) => ({ etiqueta, valor, moneda });

function Indicadores({ titulo, datos }) {
  if (!datos.length) return null;
  return <section className={panelReporte}>
    <h3 className="text-sm font-semibold">{titulo}</h3>
    <dl className="flex flex-wrap gap-1.5">
      {datos.map(({ etiqueta, valor, moneda }) => <div key={etiqueta} className="min-w-0 flex-[1_1_8rem] rounded-lg bg-[var(--surface-panel-soft)] px-2.5 py-1.5">
        <dt className="text-xs leading-snug text-[color:var(--text-secondary)]">{etiqueta}</dt>
        <dd className="break-words text-base font-semibold tabular-nums">{valor == null ? '—' : moneda ? dinero(valor) : valor}</dd>
      </div>)}
    </dl>
  </section>;
}

const DIA = 86400000;

function Flujo({ datos, fechasAplicadas }) {
  const visibles = datos.filter(d => series.some(([clave]) => d[clave] !== 0));
  if (!visibles.length) return null;
  const limites = fechasAplicadas?.match(/^\d{4}-\d{2}-\d{2} a \d{4}-\d{2}-\d{2}$/)
    ? fechasAplicadas.split(' a ') : [datos[0].fecha, datos.at(-1).fecha];
  const inicio = Date.parse(limites[0]);
  const dias = Math.round((Date.parse(limites[1]) - inicio) / DIA) + 1;
  const importes = visibles.flatMap(d => series.map(([clave]) => d[clave]));
  const menor = importes.reduce((min, valor) => Math.min(min, valor), 0);
  const mayor = importes.reduce((max, valor) => Math.max(max, valor), 0);
  const ancho = Math.min(16000, Math.max(240, dias * 25));
  const paso = ancho / dias;
  const barra = Math.min(16, paso / 4);
  const y = v => 105 - 100 * (v - menor) / (mayor - menor);
  const cero = y(0);
  return <section className={panelReporte}>
    <h3 className="font-semibold">Flujo de ingresos por fecha</h3>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {series.map(([clave, etiqueta, color]) => <span key={clave} className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full" style={{ backgroundColor: color }} />{etiqueta}
      </span>)}
    </div>
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
      <div className="flex flex-col justify-between py-1 text-xs tabular-nums" aria-hidden="true">
        <span>{dinero(mayor)}</span><span>{dinero(menor)}</span>
      </div>
      <div className="min-w-0 overflow-x-auto" role="region" aria-label="Gráfica por fecha" tabIndex={0}>
        <svg viewBox={`0 0 ${ancho} 110`} preserveAspectRatio="none" style={{ minWidth: ancho }}
          className="h-28 w-full" role="img" aria-label="Barras diarias con línea de cero. El neto negativo aparece debajo.">
          <line x1="0" x2={ancho} y1={cero} y2={cero} stroke="var(--text-secondary)" strokeDasharray="4 5" opacity=".55" />
          {visibles.map(d => {
            const centro = ((Date.parse(d.fecha) - inicio) / DIA + .5) * paso;
            return <g key={d.fecha} data-fecha={d.fecha}>{series.map(([clave, etiqueta, color], i) => d[clave] !== 0 &&
              <rect key={clave} data-serie={clave} x={centro + (i - 1.5) * barra} y={Math.min(cero, y(d[clave]))}
                width={barra * .9} height={Math.abs(y(d[clave]) - cero)} fill={color}>
                <title>{fechaCorta(d.fecha)} · {etiqueta} {dinero(d[clave])}</title>
              </rect>)}</g>;
          })}
        </svg>
        <div style={{ minWidth: ancho }} className="flex justify-between gap-2 text-xs">
          <span>{fechaCorta(limites[0])}</span>{dias > 1 && <span>{fechaCorta(limites[1])}</span>}
        </div>
      </div>
    </div>
    <p className="text-xs text-[color:var(--text-secondary)]">Sin barras en los días sin importe registrado.</p>
    <details>
      <summary className="cursor-pointer text-sm font-medium">Consultar valores por fecha</summary>
      <div className="mt-2 max-h-56 overflow-auto" role="region" aria-label="Valores del flujo por fecha" tabIndex={0}>
        <table className="w-full text-sm tabular-nums"><thead><tr><th scope="col" className="text-left">Fecha</th>
          {series.map(([clave, etiqueta]) => <th scope="col" key={clave} className="px-1 text-right">{etiqueta}</th>)}</tr></thead>
          <tbody>{datos.map(d => <tr key={d.fecha} className="border-t border-[var(--surface-border)]">
            <th scope="row" className="text-left font-normal">{fechaCorta(d.fecha)}</th>
            {series.map(([clave]) => <td key={clave} className="whitespace-nowrap px-1 py-1 text-right">{dinero(d[clave])}</td>)}
          </tr>)}</tbody></table>
      </div>
    </details>
  </section>;
}

function Medios({ datos }) {
  if (!datos.some(d => d.bruto_centavos || d.devuelto_centavos)) return null;
  const bruto = suma(datos, 'bruto_centavos');
  return <section className={panelReporte}>
    <h3 className="font-semibold">Distribución por medio de pago</h3>
    <p className={notaReporte}>Porcentaje sobre el total de ingresos brutos recibidos ({dinero(bruto)}).</p>
    <ul className="space-y-3">{datos.map(d => {
      const proporcion = bruto > 0 ? d.bruto_centavos * 100 / bruto : null;
      return <li key={d.medio} className="space-y-1">
        <div className="flex flex-wrap justify-between gap-x-2 text-sm"><strong>{d.medio}</strong>
          <span className="tabular-nums">{dinero(d.bruto_centavos)} · {proporcion == null ? '—' : proporcion.toLocaleString('es-MX', { maximumFractionDigits: 1 }) + ' %'}</span></div>
        {proporcion > 0 && <div className="h-1.5 rounded bg-[var(--surface-panel-soft)]" aria-hidden="true">
          <div className="h-full rounded bg-emerald-600" style={{ width: proporcion + '%' }} /></div>}
        <p className={notaReporte}>Devuelto {dinero(d.devuelto_centavos)} · Neto {dinero(d.neto_centavos)}</p>
      </li>;
    })}</ul>
  </section>;
}

function Ranking({ titulo, filas, dimension, importe }) {
  const grupos = new Map();
  for (const fila of filas) {
    const etiqueta = fila[dimension];
    grupos.set(etiqueta, (grupos.get(etiqueta) ?? 0) + (fila[importe] ?? 0));
  }
  const orden = [...grupos].sort((a, b) => b[1] - a[1]);
  const menor = orden.reduce((min, [, valor]) => Math.min(min, valor), 0);
  const mayor = orden.reduce((max, [, valor]) => Math.max(max, valor), 0);
  if (orden.length < 2 || menor === mayor) return null;
  const escala = 100 / (mayor - menor);
  const cero = -menor * escala;
  return <section className={panelReporte}>
    <h3 className="font-semibold">{titulo}</h3>
    {orden.length > 8 && <p className={notaReporte}>Primeros 8 de {orden.length}. La tabla conserva el desglose completo.</p>}
    <ul className="space-y-2">{orden.slice(0, 8).map(([etiqueta, valor]) => <li key={etiqueta}>
      <div className="flex flex-wrap justify-between gap-x-3 text-sm"><span>{etiqueta}</span><strong className="tabular-nums">{dinero(valor)}</strong></div>
      <div className="relative mt-1 h-2 rounded bg-[var(--surface-panel-soft)]" aria-hidden="true">
        <span className="absolute inset-y-0 border-l border-[var(--text-secondary)]" data-origen style={{ left: cero + '%' }} />
        <span className={'absolute inset-y-0 rounded ' + (valor < 0 ? 'bg-rose-600' : 'bg-emerald-600')}
          style={{ left: (cero + Math.min(0, valor) * escala) + '%', width: Math.abs(valor) * escala + '%' }} />
      </div>
    </li>)}</ul>
  </section>;
}

export function EtiquetaReporte({ valor }) {
  const clave = valor.toLowerCase();
  const tono = /sin resumen|no registrado/.test(clave) ? 'neutro'
    : /rechaz|faltante|cancelado/.test(clave) ? 'error'
      : /solicitud|pendiente|rectific/.test(clave) ? 'pendiente' : 'ok';
  const frase = clave === 'cancelacion_pendiente' ? 'Cancelación pendiente'
    : valor.includes('_') || valor === valor.toUpperCase() ? clave.replaceAll('_', ' ') : valor;
  const etiqueta = frase.charAt(0).toUpperCase() + frase.slice(1);
  return tono === 'error'
    ? <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-[color:var(--reportes-danger)]">
      <span aria-hidden="true">!</span>{etiqueta}</span>
    : <EstadoSiga tono={tono}>{etiqueta}</EstadoSiga>;
}

export default function AnalisisReporte({ reporte, vista }) {
  const { indicadores, filas, serie = [], medios = [] } = reporte;
  const encontrar = etiqueta => indicadores.find(i => i.etiqueta === etiqueta);
  const tomar = (...etiquetas) => etiquetas.map(encontrar).filter(Boolean);
  if (vista === 'resumen') {
    const neto = encontrar('Ingresos netos');
    return <>
      {neto && <section className="reporte-primario flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl px-3 py-2">
        <h3 className="text-sm font-semibold">Ingresos netos del intervalo</h3>
        <p className="break-words text-2xl font-semibold tabular-nums sm:text-3xl">{dinero(neto.valor)}</p>
        <p className="text-xs">Ingresos recibidos menos devoluciones ejecutadas. Indicador del intervalo, separado del efectivo en caja y del saldo bancario.</p>
      </section>}
      <div className="grid min-w-0 gap-2 xl:grid-cols-[3fr_2fr]">
      <Indicadores titulo="Ingresos y devoluciones" datos={indicadores.filter(i => i.moneda && i !== neto &&
        (i.etiqueta !== 'Tarjeta recibida' || i.valor || medios.some(m => m.medio === 'Tarjeta')))} />
      <Indicadores titulo="Recibos" datos={indicadores.filter(i => !i.moneda)} />
      </div>
      {filas.length > 0 && <div className="grid min-w-0 gap-2 xl:grid-cols-[repeat(auto-fit,minmax(28rem,1fr))]">
        <Flujo datos={serie} fechasAplicadas={reporte.filtros.Fechas} /><Medios datos={medios} />
      </div>}
    </>;
  }
  if (vista === 'conceptos' || vista === 'areas') {
    const concepto = vista === 'conceptos';
    const dimension = concepto ? 'concepto' : 'area';
    const datos = [...tomar('Ingresos netos', 'Recibos emitidos'),
      inventario(concepto ? 'Conceptos históricos con operaciones' : 'Áreas históricas con operaciones', cantidad(filas, dimension))];
    if (concepto) datos.push(inventario('Descuentos registrados', suma(filas, 'descuento_centavos'), true));
    return <><Indicadores titulo="Indicadores del intervalo" datos={datos} />
      <Ranking titulo={concepto ? 'Ingresos netos por concepto histórico' : 'Ingresos netos por área histórica'}
        filas={filas} dimension={dimension} importe="neto_centavos" /></>;
  }
  if (vista === 'cortes') {
    const oficiales = filas.filter(f => f.esperado_centavos != null);
    const historicos = filas.length - oficiales.length;
    return <><Indicadores titulo="Supervisión de cortes" datos={[
      ...tomar('Cortes'),
      inventario('Efectivo esperado en cortes con resumen', oficiales.length ? suma(oficiales, 'esperado_centavos') : null, true),
      inventario('Efectivo contado en cortes con resumen', oficiales.length ? suma(oficiales, 'contado_centavos') : null, true),
      ...[['Caja cuadrada', 'Cortes sin diferencias'], ['Sobrante', 'Cortes con sobrante'], ['Faltante', 'Cortes con faltante']]
        .map(([resultado, etiqueta]) => inventario(etiqueta, oficiales.filter(f => f.resultado === resultado).length)),
      ...tomar('Sobrante', 'Faltante').map(i => ({ ...i, etiqueta: 'Importe total con ' + i.etiqueta.toLowerCase() })),
    ]} />{historicos > 0 && <p className={notaReporte}>{historicos} cortes históricos sin resumen congelado. El detalle conserva el efectivo contado disponible.</p>}</>;
  }
  if (vista === 'cancelaciones') {
    const documentales = ['Solicitud de cancelación', 'Cancelación autorizada', 'Cancelación rechazada'];
    return <><Indicadores titulo="Seguimiento documental" datos={tomar(...documentales)} />
      <Indicadores titulo="Resoluciones financieras" datos={indicadores.filter(i => !documentales.includes(i.etiqueta))} /></>;
  }
  const cancelados = filas.filter(f => f.estado === 'CANCELADO');
  const otros = filas.filter(f => f.estado && f.estado !== 'CANCELADO');
  return <>
    <Indicadores titulo="Beneficios documentados" datos={[
      ...tomar('Aplicaciones', 'Estudiantes distintos'),
      ...tomar('Servicios cubiertos').map(i => ({ ...i, etiqueta: 'Servicios con exención del 100 %' })),
      inventario('Aplicaciones en recibos no cancelados', suma(otros, 'recibos')),
      inventario('Aplicaciones en recibos cancelados', suma(cancelados, 'recibos')),
    ]} />
    <Indicadores titulo="Importes de los beneficios" datos={[
      ...tomar('Descuento').map(i => ({ ...i, etiqueta: 'Descuentos históricos registrados' })),
      inventario('Descuentos en recibos no cancelados', suma(otros, 'descuento_centavos'), true),
      ...tomar('Efectivamente recibido'),
    ]} />
    {cantidad(filas, 'beneficio') > 1 && <Ranking titulo="Descuentos históricos por beneficio" filas={filas}
      dimension="beneficio" importe="descuento_centavos" />}
  </>;
}
