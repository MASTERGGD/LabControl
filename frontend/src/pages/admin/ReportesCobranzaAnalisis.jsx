import { dinero, fechaCorta } from '../../utils/presentacionSiga';
import { EstadoSiga } from '../../components/ControlesSiga';

export const panelReporte = 'min-w-0 space-y-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-3 sm:p-4';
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
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {datos.map(({ etiqueta, valor, moneda }) => <div key={etiqueta} className="min-w-0 rounded-lg bg-[var(--surface-panel-soft)] p-2.5">
        <dt className={notaReporte}>{etiqueta}</dt>
        <dd className="break-words text-lg font-semibold tabular-nums">{valor == null ? '—' : moneda ? dinero(valor) : valor}</dd>
      </div>)}
    </dl>
  </section>;
}

function Flujo({ datos }) {
  if (!datos.length) return null;
  const fechas = datos.map(d => Date.parse(d.fecha));
  const intervalo = fechas.at(-1) - fechas[0] || 1;
  const importes = datos.flatMap(d => series.map(([clave]) => d[clave]));
  const menor = importes.reduce((a, b) => Math.min(a, b), 0);
  const mayor = importes.reduce((a, b) => Math.max(a, b), 0);
  const x = i => 6 + 588 * (fechas[i] - fechas[0]) / intervalo;
  const y = v => 142 - 130 * (v - menor) / (mayor - menor || 1);
  return <section className={panelReporte}>
    <h3 className="font-semibold">Flujo de ingresos por fecha</h3>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {series.map(([clave, etiqueta, color]) => <span key={clave} className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full" style={{ backgroundColor: color }} />{etiqueta}
      </span>)}
    </div>
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-stretch gap-2">
      <div className="flex flex-col justify-between py-1 text-xs tabular-nums" aria-hidden="true">
        <span>{dinero(mayor)}</span><span>{dinero(menor)}</span>
      </div>
      <svg viewBox="0 0 600 154" preserveAspectRatio="none" className="h-36 w-full" role="img"
        aria-label="Ingresos recibidos, devoluciones y neto, con referencia de cero">
        <line x1="0" x2="600" y1={y(0)} y2={y(0)} stroke="var(--text-secondary)" strokeDasharray="4 5" opacity=".45" />
        {series.map(([clave, , color], indice) => datos.length === 1
          ? <circle key={clave} cx={288 + indice * 12} cy={y(datos[0][clave])} r="4" fill={color} />
          : <polyline key={clave} data-serie={clave} points={datos.map((d, i) => `${x(i)},${y(d[clave])}`).join(' ')}
            fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />)}
      </svg>
    </div>
    <div className="flex justify-between gap-2 text-xs"><span>{fechaCorta(datos[0].fecha)}</span>
      {datos.length > 1 && <span>{fechaCorta(datos.at(-1).fecha)}</span>}</div>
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
  if (!datos.length) return null;
  const bruto = suma(datos, 'bruto_centavos');
  return <section className={panelReporte}>
    <h3 className="font-semibold">Distribución por medio de pago</h3>
    <p className={notaReporte}>Porcentaje sobre el total de ingresos brutos recibidos ({dinero(bruto)}).</p>
    <ul className="space-y-3">{datos.map(d => {
      const proporcion = bruto > 0 ? d.bruto_centavos * 100 / bruto : null;
      return <li key={d.medio} className="space-y-1">
        <div className="flex flex-wrap justify-between gap-x-2 text-sm"><strong>{d.medio}</strong>
          <span className="tabular-nums">{dinero(d.bruto_centavos)} · {proporcion == null ? '—' : proporcion.toLocaleString('es-MX', { maximumFractionDigits: 1 }) + ' %'}</span></div>
        <div className="h-1.5 rounded bg-[var(--surface-panel-soft)]" aria-hidden="true">
          <div className="h-full rounded bg-emerald-600" style={{ width: Math.max(0, proporcion ?? 0) + '%' }} /></div>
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
  const maximo = orden.reduce((max, [, valor]) => Math.max(max, Math.abs(valor)), 1);
  if (!orden.length) return null;
  return <section className={panelReporte}>
    <h3 className="font-semibold">{titulo}</h3>
    {orden.length > 8 && <p className={notaReporte}>Primeros 8 de {orden.length}. La tabla conserva el desglose completo.</p>}
    <ul className="space-y-2">{orden.slice(0, 8).map(([etiqueta, valor]) => <li key={etiqueta}>
      <div className="flex flex-wrap justify-between gap-x-3 text-sm"><span>{etiqueta}</span><strong className="tabular-nums">{dinero(valor)}</strong></div>
      <div className="relative mt-1 h-2 rounded bg-[var(--surface-panel-soft)]" aria-hidden="true">
        <span className="absolute inset-y-0 left-1/2 border-l border-[var(--surface-border)]" />
        <span className={'absolute inset-y-0 rounded ' + (valor < 0 ? 'bg-rose-600' : 'bg-emerald-600')}
          style={{ left: 50 + Math.min(0, valor * 50 / maximo) + '%', width: Math.abs(valor) * 50 / maximo + '%' }} />
      </div>
    </li>)}</ul>
  </section>;
}

export function EtiquetaReporte({ valor }) {
  const clave = valor.toLowerCase();
  const tono = /sin resumen|no registrado/.test(clave) ? 'neutro'
    : /rechaz|faltante|cancelado/.test(clave) ? 'error'
      : /solicitud|pendiente|rectific/.test(clave) ? 'pendiente' : 'ok';
  const etiqueta = valor.includes('_') || valor === valor.toUpperCase() ? valor.toLowerCase().replaceAll('_', ' ') : valor;
  return tono === 'error'
    ? <span className="inline-block rounded-full bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-[color:var(--accent-danger-ui,var(--text-primary))]">{etiqueta}</span>
    : <EstadoSiga tono={tono}>{etiqueta}</EstadoSiga>;
}

export default function AnalisisReporte({ reporte, vista }) {
  const { indicadores, filas, serie = [], medios = [] } = reporte;
  const encontrar = etiqueta => indicadores.find(i => i.etiqueta === etiqueta);
  const tomar = (...etiquetas) => etiquetas.map(encontrar).filter(Boolean);
  if (vista === 'resumen') {
    const neto = encontrar('Ingresos netos');
    return <>
      {neto && <section className="rounded-xl bg-[#007a53] p-4 text-white sm:p-5">
        <h3 className="text-sm font-semibold">Ingresos netos del intervalo</h3>
        <p className="mt-1 break-words text-3xl font-semibold tabular-nums sm:text-4xl">{dinero(neto.valor)}</p>
        <p className="mt-1 text-sm text-white/90">Ingresos recibidos menos devoluciones ejecutadas. Indicador del intervalo, separado del efectivo en caja y del saldo bancario.</p>
      </section>}
      <Indicadores titulo="Ingresos y devoluciones" datos={indicadores.filter(i => i.moneda && i !== neto &&
        (i.etiqueta !== 'Tarjeta recibida' || i.valor || medios.some(m => m.medio === 'Tarjeta')))} />
      <Indicadores titulo="Recibos" datos={indicadores.filter(i => !i.moneda)} />
      <div className="grid min-w-0 gap-3 xl:grid-cols-2"><Flujo datos={serie} /><Medios datos={medios} /></div>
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
      ...['Caja cuadrada', 'Sobrante', 'Faltante'].map(resultado =>
        inventario(resultado, oficiales.filter(f => f.resultado === resultado).length)),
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
      ...tomar('Aplicaciones', 'Estudiantes distintos', 'Servicios cubiertos'),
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
