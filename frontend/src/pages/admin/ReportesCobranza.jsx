import { useEffect, useState } from 'react';
import api from '../../hooks/useApi';
import { dinero, fecha } from '../../utils/presentacionSiga';

const vistas = { resumen: 'Resumen', conceptos: 'Conceptos', areas: 'Áreas', cortes: 'Cortes de caja',
  cancelaciones: 'Cancelaciones y devoluciones', beneficios: 'Becas y descuentos' };
const reglasFecha = { hoy: 'Hoy', semana: 'Esta semana', mes: 'Este mes',
  cuatrimestre: 'Cuatrimestre seleccionado', personalizado: 'Intervalo personalizado' };
const metodos = { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia', EXENTO: 'Servicio cubierto', TARJETA: 'Tarjeta' };
const iniciales = { rango: 'mes', desde: '', hasta: '', periodo: '', concepto_id: '', area: '', categoria: '',
  medio: '', cajero: '', titular: '' };
const panel = 'space-y-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-4';
const boton = 'rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold disabled:opacity-50';
const nota = 'text-sm text-[color:var(--text-secondary)]';
const lote = 20;

function valorCelda(clave, valor) {
  if (valor == null) return '—';
  if (clave.endsWith('_centavos')) return dinero(valor);
  if (['fecha', 'apertura', 'cierre'].includes(clave) && String(valor).includes('T')) return fecha(valor);
  return valor;
}

function Selector({ titulo, valor, opciones, actualizar, nombre, vacio = 'Todos' }) {
  return <label className="min-w-0 text-sm">{titulo}
    <select className="input-dark mt-1 w-full" name={nombre} value={valor} onChange={e => actualizar(e.target.value)}>
      {vacio && <option value="">{vacio}</option>}
      {opciones.map(([id, etiqueta]) => <option key={id + ':' + etiqueta} value={id}>{etiqueta}</option>)}
    </select>
  </label>;
}

function Tabla({ columnas, datos, acciones }) {
  const celdas = Object.entries(columnas);
  return <>
    <ul className="divide-y divide-[var(--surface-border)] sm:hidden" aria-label="Resultados del reporte">
      {datos.map((fila, indice) => <li key={indice} className="space-y-2 py-3">
        <dl className="grid grid-cols-2 gap-2 text-sm">
          {celdas.map(([clave, etiqueta]) => <div className="min-w-0 break-words" key={clave}>
            <dt className={nota}>{etiqueta}</dt><dd>{valorCelda(clave, fila[clave])}</dd>
          </div>)}
        </dl>
        {acciones?.(fila)}
      </li>)}
    </ul>
    <div className="hidden overflow-x-auto sm:block" role="region" aria-label="Resultados del reporte" tabIndex={0}>
    <table className="w-full text-left text-sm">
      <thead><tr>{celdas.map(([clave, etiqueta]) => <th key={clave} scope="col" className="p-2 align-bottom">{etiqueta}</th>)}
        {acciones && <th scope="col" className="p-2">Acciones</th>}</tr></thead>
      <tbody>{datos.map((fila, indice) => <tr key={indice} className="border-t border-[var(--surface-border)]">
        {celdas.map(([clave]) => <td key={clave} className={'p-2 align-top ' + (clave.endsWith('_centavos') ? 'whitespace-nowrap tabular-nums' : '')}>
          {valorCelda(clave, fila[clave])}</td>)}
        {acciones && <td className="p-2">{acciones(fila)}</td>}
      </tr>)}</tbody>
    </table>
    </div>
  </>;
}

function Distribucion({ titulo, datos, dimension }) {
  if (!datos?.length) return null;
  const maximo = datos.reduce((max, fila) => Math.max(max, Math.abs(fila.bruto_centavos)), 1);
  return <section className={panel}>
    <h3 className="font-semibold">{titulo}</h3>
    <ul className="max-h-72 space-y-2 overflow-y-auto" aria-label={titulo}>
      {datos.map(fila => <li key={fila[dimension]} className="space-y-1">
        <p className="flex flex-wrap justify-between gap-1 text-sm"><strong>{fila[dimension]}</strong>
          <span>Recibido {dinero(fila.bruto_centavos)} · Devuelto {dinero(fila.devuelto_centavos)} · Neto {dinero(fila.neto_centavos)}</span></p>
        <div className="h-1.5 rounded bg-emerald-500/10" aria-hidden="true">
          <div className="h-full rounded bg-emerald-600" style={{ width: 100 * fila.bruto_centavos / maximo + '%' }} />
        </div>
      </li>)}
    </ul>
  </section>;
}

export default function ReportesCobranza({ base, periodos, periodoSeleccionado }) {
  const [consulta, setConsulta] = useState({ vista: 'resumen', rango: 'mes' });
  const vista = consulta.vista;
  const [filtros, setFiltros] = useState(iniciales);
  const [reporte, setReporte] = useState(null);
  const [opciones, setOpciones] = useState({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [movimientos, setMovimientos] = useState(null);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setReporte(null);
    setError('');
    setErrorAccion('');
    setPagina(0);
    setMovimientos(null);
    api.get(base + '/reportes', { params: consulta }).then(({ data }) => {
      if (vigente) {
        setReporte(data);
        setOpciones(data.opciones);
      }
    }).catch(e => {
      if (!vigente) return;
      const mensaje = e.response?.data?.detail;
      setError(typeof mensaje === 'string' ? mensaje : 'No se pudo cargar el reporte. Intenta de nuevo.');
    }).finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [base, consulta]);

  function mostrar(vistaNueva) {
    setFiltros(iniciales);
    setOpciones({});
    setConsulta({ vista: vistaNueva, rango: 'mes' });
  }

  function elegir(nombre, valor) {
    setFiltros(actual => ({ ...actual, [nombre]: valor }));
  }

  function aplicar(e) {
    e.preventDefault();
    const criterios = Object.fromEntries(Object.entries(filtros).filter(([, valor]) => valor !== ''));
    if (criterios.rango !== 'personalizado') {
      delete criterios.desde;
      delete criterios.hasta;
    }
    if (criterios.rango === 'cuatrimestre' && !criterios.periodo && periodoSeleccionado) {
      criterios.periodo = periodoSeleccionado;
    }
    setConsulta({ vista, ...criterios });
  }

  async function ejecutar(accion) {
    setOcupado(true);
    setErrorAccion('');
    try {
      await accion();
    } catch (e) {
      setErrorAccion(e.response?.status === 409 ? 'Cambió el resultado. Consulta el reporte nuevamente antes de exportar.'
        : 'No se pudo completar la consulta o descarga. Intenta de nuevo.');
    } finally {
      setOcupado(false);
    }
  }

  function guardar(ruta, nombre, params) {
    return ejecutar(async () => {
      const { data } = await api.get(ruta, { params, responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = nombre;
      document.body.append(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  function consultarCorte(corte, antes) {
    return ejecutar(async () => {
      const { data } = await api.get(base + '/caja/' + corte.id + '/movimientos', {
        params: { al_cierre: true, ...(antes ? { antes } : {}) },
      });
      setMovimientos(actual => ({ ...data, corte, recibos: antes ? [...actual.recibos, ...data.recibos] : data.recibos }));
    });
  }

  const seleccionar = (nombre, titulo, lista) => <Selector nombre={nombre} titulo={titulo} valor={filtros[nombre]} opciones={lista}
    actualizar={valor => elegir(nombre, valor)} />;
  const lista = nombre => (opciones[nombre] || []).map(valor => [valor, valor]);
  const esCorte = vista === 'cortes';
  const periodoFiltro = filtros.rango === 'cuatrimestre' ? filtros.periodo || periodoSeleccionado || '' : filtros.periodo;
  return <div className="space-y-3" aria-label="Centro de reportes financieros">
    <nav className="flex flex-wrap gap-2" aria-label="Tipos de reporte">
      {Object.entries(vistas).map(([key, etiqueta]) => <button key={key} type="button" aria-pressed={vista === key}
        disabled={ocupado} onClick={() => mostrar(key)} className={boton + (vista === key ? ' bg-emerald-500/10' : '')}>{etiqueta}</button>)}
    </nav>
    <form className={panel} onSubmit={aplicar}>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Selector nombre="rangoReporte" titulo={esCorte ? 'Fecha de cierre' : 'Intervalo de fechas'} valor={filtros.rango}
          opciones={Object.entries(reglasFecha).filter(([k]) => !esCorte || k !== 'cuatrimestre')}
          actualizar={valor => elegir('rango', valor)} vacio="" />
        {filtros.rango === 'personalizado' && [['desde', 'Desde'], ['hasta', 'Hasta']].map(([nombre, etiqueta]) =>
          <label key={nombre} className="text-sm">{etiqueta}<input required type="date" name={nombre}
            className="input-dark mt-1 w-full" value={filtros[nombre]} onChange={e => elegir(nombre, e.target.value)} /></label>)}
        {esCorte ? seleccionar('titular', 'Titular', lista('titular')) : <>
          <Selector nombre="periodoReporte" titulo="Periodo escolar del recibo" valor={periodoFiltro}
            opciones={periodos.map(p => [p.clave, p.clave])} actualizar={valor => elegir('periodo', valor)} />
          {seleccionar('concepto_id', 'Concepto', (opciones.concepto_id || []).map(o => [o.valor, o.nombre]))}
          {seleccionar('area', 'Área responsable registrada', lista('area'))}
          {seleccionar('categoria', 'Categoría actual del catálogo', lista('categoria'))}
          {seleccionar('medio', 'Medio del recibo', Object.entries(metodos))}
          {opciones.cajero?.length > 1 && seleccionar('cajero', 'Usuario que registró el cobro', lista('cajero'))}
        </>}
      </div>
      <button type="submit" className={boton} disabled={cargando || ocupado}>Consultar reporte</button>
    </form>
    {cargando && <p role="status">Consultando reporte…</p>}
    {error && <div role="alert" className={panel}><p>{error}</p>
      <button type="button" className={boton} onClick={() => setConsulta({ ...consulta })}>Volver a consultar</button></div>}
    {errorAccion && <p role="alert">{errorAccion}</p>}
    {reporte && <>
      <section className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h2 className="text-lg font-semibold">{reporte.titulo}</h2>
            <p className={nota}>{reporte.departamento} · Alcance {reporte.alcance.toLowerCase()}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={boton} disabled={ocupado}
              onClick={() => guardar(base + '/reportes', 'Cobranza_' + vista + '.xlsx', { ...consulta, version: reporte.version, formato: 'excel' })}>Exportar Excel</button>
            <button type="button" className={boton} disabled={ocupado}
              onClick={() => guardar(base + '/reportes', 'Cobranza_' + vista + '.pdf', { ...consulta, version: reporte.version, formato: 'pdf' })}>Exportar PDF</button>
          </div>
        </div>
        <p className={nota}>{Object.entries(reporte.filtros).map(([k, v]) => k + ' · ' + v).join('  |  ')}</p>
        {reporte.notas.map(texto => <p key={texto} className={nota}>{texto}</p>)}
        {!!reporte.indicadores.length && <dl className="grid gap-x-4 gap-y-3 border-t border-[var(--surface-border)] pt-3 sm:grid-cols-2 lg:grid-cols-4">
          {reporte.indicadores.map(i => <div key={i.etiqueta}><dt className={nota}>{i.etiqueta}</dt>
            <dd className="font-semibold tabular-nums">{i.moneda ? dinero(i.valor) : i.valor}</dd></div>)}
        </dl>}
      </section>
      {vista === 'resumen' && <div className="grid gap-3 lg:grid-cols-2">
        <Distribucion titulo="Distribución por medio" datos={reporte.medios} dimension="medio" />
        <Distribucion titulo="Flujo por fecha" datos={reporte.serie} dimension="fecha" />
      </div>}
      <section className={panel}>
        <h3 className="font-semibold">Detalle del reporte</h3>
        {reporte.filas.length ? <Tabla columnas={reporte.columnas} datos={reporte.filas.slice(pagina * lote, (pagina + 1) * lote)}
          acciones={!esCorte ? null : corte => <div className="flex gap-2">
            <button type="button" className={boton} disabled={ocupado} onClick={() => consultarCorte(corte)}>Detalle</button>
            <button type="button" className={boton} disabled={ocupado}
              onClick={() => guardar(base + '/caja/' + corte.id + '/corte.pdf', 'Corte_' + corte.folio + '.pdf')}>PDF</button>
          </div>} /> : <p>Sin operaciones para los filtros aplicados.</p>}
        {reporte.filas.length > lote && <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={boton} disabled={!pagina} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <span className={nota}>Página {pagina + 1} de {Math.ceil(reporte.filas.length / lote)}</span>
          <button type="button" className={boton} disabled={(pagina + 1) * lote >= reporte.filas.length} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
        </div>}
      </section>
    </>}
    {movimientos && <section className={panel}>
      <div className="flex flex-wrap justify-between gap-2">
        <h3 className="font-semibold">Movimientos de {movimientos.corte.folio}</h3>
        <button type="button" className={boton} onClick={() => setMovimientos(null)}>Cerrar detalle</button>
      </div>
      <Tabla columnas={{ folio: 'Folio', fecha: 'Fecha', concepto: 'Concepto', medio: 'Medio', importe_centavos: 'Importe' }}
        datos={movimientos.recibos} />
      {!movimientos.recibos.length && <p className={nota}>Sin recibos vinculados.</p>}
      {[['devoluciones', 'Devoluciones en efectivo'], ['rectificaciones', 'Rectificaciones']].map(([clave, titulo]) =>
        !!movimientos[clave]?.length && <div key={clave}><h4 className="font-semibold">{titulo}</h4>
          <Tabla columnas={{ folio: 'Folio', fecha: 'Fecha', usuario: 'Usuario', importe_centavos: 'Importe' }} datos={movimientos[clave]} /></div>)}
      {movimientos.siguiente && <button type="button" className={boton} disabled={ocupado}
        onClick={() => consultarCorte(movimientos.corte, movimientos.siguiente)}>Más recibos</button>}
    </section>}
  </div>;
}
