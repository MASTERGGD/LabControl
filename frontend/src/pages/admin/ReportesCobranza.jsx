import { useEffect, useId, useState } from 'react';
import api from '../../hooks/useApi';
import { dinero, fecha, fechaCorta } from '../../utils/presentacionSiga';
import { IconoSiga } from '../../components/IconoSiga';
import AnalisisReporte, { EtiquetaReporte, notaReporte as nota, panelReporte as panel } from './ReportesCobranzaAnalisis';
import './ReportesCobranza.css';
import ExportarConsultaCobranza, { descargarConsulta } from './ExportarConsultaCobranza';

const vistas = { resumen: 'Resumen', conceptos: 'Conceptos', areas: 'Áreas', cortes: 'Cortes de caja',
  cancelaciones: 'Cancelaciones y devoluciones', beneficios: 'Becas y descuentos' };
const reglasFecha = { hoy: 'Hoy', semana: 'Esta semana', mes: 'Este mes',
  cuatrimestre: 'Cuatrimestre seleccionado', personalizado: 'Intervalo personalizado' };
const metodos = { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia', EXENTO: 'Servicio cubierto', TARJETA: 'Tarjeta' };
const iniciales = { rango: 'mes', desde: '', hasta: '', periodo: '', concepto_id: '', area: '', categoria: '',
  medio: '', cajero: '', titular: '' };
const boton = 'rounded-lg border border-[var(--surface-border)] px-3 py-1.5 text-sm font-semibold disabled:opacity-50';
const lote = 20;
const fechas = ['fecha', 'apertura', 'cierre'];
const avanzados = ['concepto_id', 'area', 'categoria', 'medio', 'cajero'];

function valorCelda(clave, valor) {
  if (valor == null) return '—';
  if (clave.endsWith('_centavos')) return dinero(valor);
  if (fechas.includes(clave)) return String(valor).includes('T') ? fecha(valor) : fechaCorta(valor);
  if (['estado', 'tipo', 'resultado'].includes(clave) && typeof valor === 'string') return <EtiquetaReporte valor={valor} />;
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
  const clases = clave => clave.endsWith('_centavos') ? 'whitespace-nowrap text-right tabular-nums'
    : fechas.includes(clave) || clave === 'folio' ? 'whitespace-nowrap' : 'min-w-20';
  return <div className="max-h-[34rem] overflow-auto rounded-lg border border-[var(--surface-border)]"
    role="region" aria-label="Resultados del reporte" tabIndex={0}>
    <table className="w-full text-left text-sm">
      <thead className="sticky top-0 z-10 bg-[var(--surface-panel-soft)] backdrop-blur-md">
        <tr>{celdas.map(([clave, etiqueta]) => <th key={clave} scope="col" className={'p-2.5 align-bottom ' + clases(clave)}>{etiqueta}</th>)}
        {acciones && <th scope="col" className="p-2">Acciones</th>}</tr></thead>
      <tbody>{datos.map((fila, indice) => <tr key={indice} className="border-t border-[var(--surface-border)] even:bg-[var(--surface-panel-soft)]">
        {celdas.map(([clave]) => <td key={clave} className={'p-2.5 align-top ' + clases(clave)}>
          {valorCelda(clave, fila[clave])}</td>)}
        {acciones && <td className="p-2">{acciones(fila)}</td>}
      </tr>)}</tbody>
    </table>
    </div>;
}

function criteriosReporte(filtros, vista, periodoSeleccionado) {
  const corte = vista === 'cortes';
  const rango = corte && filtros.rango === 'cuatrimestre' ? 'mes' : filtros.rango;
  const claves = [
    ...(rango === 'personalizado' ? ['desde', 'hasta'] : []),
    ...(corte ? ['titular'] : ['periodo', ...avanzados]),
  ];
  const criterios = Object.fromEntries(claves.filter(clave => filtros[clave]).map(clave => [clave, filtros[clave]]));
  if (rango === 'cuatrimestre' && !criterios.periodo && periodoSeleccionado) criterios.periodo = periodoSeleccionado;
  return { vista, rango, ...criterios, sin_contexto_periodo: true };
}

function EncabezadoResultados({ reporte, consulta, base, ocupado }) {
  const { Fechas: intervalo, 'Periodo escolar del recibo': periodo, ...resto } = reporte.filtros;
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-lg font-semibold leading-tight">{reporte.titulo}</h2>
        <p className={nota}>Resultados · Alcance {reporte.alcance.toLowerCase()}</p>
      </div>
      <ExportarConsultaCobranza ruta={base + '/reportes'} nombre={'Cobranza_' + consulta.vista}
        filtros={consulta} version={reporte.version} deshabilitado={ocupado} iconos />
    </div>
    <dl className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {[[consulta.vista === 'cortes' ? 'Fecha de cierre' : 'Intervalo', intervalo?.replace(/\d{4}-\d{2}-\d{2}/g, fechaCorta) || '—'],
        ...(consulta.vista === 'cortes' ? [] : [['Periodo escolar', periodo || consulta.periodo || 'Todos']]),
        ...Object.entries(resto)].map(([etiqueta, valor]) => <div key={etiqueta}
        className="flex flex-wrap gap-x-1.5 rounded-lg bg-[var(--surface-panel-soft)] px-2 py-0.5">
        <dt className={nota}>{etiqueta}</dt><dd className="font-medium">{valor}</dd>
      </div>)}
    </dl>
    {!!reporte.notas.length && <details className="border-t border-[var(--surface-border)] pt-1">
      <summary className="cursor-pointer text-sm font-semibold">Cómo interpretar este reporte</summary>
      <ul className={'mt-2 list-disc space-y-1 pl-5 ' + nota}>{reporte.notas.map(n => <li key={n}>{n}</li>)}</ul>
    </details>}
  </section>;
}

export default function ReportesCobranza({ base, periodos, periodoSeleccionado }) {
  const porDefecto = { ...iniciales, periodo: periodoSeleccionado || '' };
  const [consulta, setConsulta] = useState(() => criteriosReporte(porDefecto, 'resumen', periodoSeleccionado));
  const vista = consulta.vista;
  const [filtros, setFiltros] = useState(porDefecto);
  const [resultado, setResultado] = useState(null);
  const reporte = resultado?.consulta === consulta && resultado.base === base ? resultado.data : null;
  const [opciones, setOpciones] = useState({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [movimientos, setMovimientos] = useState(null);
  const [folioConsultado, setFolioConsultado] = useState(null);
  const [avanzadosVisibles, setAvanzadosVisibles] = useState(false);
  const idAvanzados = useId();

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setResultado(null);
    setError('');
    setErrorAccion('');
    setPagina(0);
    setMovimientos(null);
    setFolioConsultado(null);
    api.get(base + '/reportes', { params: consulta }).then(({ data }) => {
      if (vigente) {
        setResultado({ data, consulta, base });
        setOpciones(data.opciones);
      }
    }).catch(e => {
      if (!vigente) return;
      const mensaje = e.response?.data?.detail;
      setError(e.response?.status === 401 ? 'La sesión expiró. Inicia sesión para continuar.'
        : typeof mensaje === 'string' ? mensaje : 'No se pudo cargar el reporte. Intenta de nuevo.');
    }).finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [base, consulta]);

  function mostrar(vistaNueva) {
    if (vistaNueva === vista) return;
    const compatibles = datos => {
      const { vista: _vista, sin_contexto_periodo: _contexto, ...criterios } = criteriosReporte(datos, vistaNueva, periodoSeleccionado);
      return criterios;
    };
    const periodoRestaurado = vista === 'cortes' && vistaNueva !== 'cortes' ? porDefecto.periodo : '';
    setFiltros(actual => ({ ...iniciales, periodo: periodoRestaurado, ...compatibles(actual) }));
    setOpciones({});
    setConsulta(criteriosReporte({ periodo: periodoRestaurado, ...consulta }, vistaNueva, periodoSeleccionado));
  }

  function elegir(nombre, valor) {
    setFiltros(actual => ({ ...actual, [nombre]: valor }));
  }

  function aplicar(e) {
    e.preventDefault();
    setConsulta(criteriosReporte(filtros, vista, periodoSeleccionado));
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
    return ejecutar(() => descargarConsulta(ruta, nombre, params));
  }

  function consultarCorte(corte, antes) {
    return ejecutar(async () => {
      const { data } = await api.get(base + '/caja/' + corte.id + '/movimientos', {
        params: { al_cierre: true, ...(antes ? { antes } : {}) },
      });
      setMovimientos(actual => ({ ...data, corte, recibos: antes ? [...actual.recibos, ...data.recibos] : data.recibos }));
    });
  }

  function consultarFolio(folio) {
    return ejecutar(async () => {
      const { data } = await api.get(base + '/pagos/' + Number(folio.slice(3)) + '/detalle');
      setFolioConsultado({ folio, datos: data });
    });
  }

  const seleccionar = (nombre, titulo, lista) => <Selector nombre={nombre} titulo={titulo} valor={filtros[nombre]} opciones={lista}
    actualizar={valor => elegir(nombre, valor)} />;
  const lista = nombre => (opciones[nombre] || []).map(valor => [valor, valor]);
  const esCorte = vista === 'cortes';
  const periodoFiltro = filtros.rango === 'cuatrimestre' ? filtros.periodo || periodoSeleccionado || '' : filtros.periodo;
  const criterios = criteriosReporte(filtros, vista, periodoSeleccionado);
  const pendientes = JSON.stringify(criterios) !== JSON.stringify(consulta);
  const cantidadAvanzados = (esCorte ? ['titular'] : avanzados).filter(k => consulta[k]).length;
  const filtrosOpciones = nombre => filtros[nombre] && !lista(nombre).some(([id]) => id === filtros[nombre])
    ? [[filtros[nombre], filtros[nombre]], ...lista(nombre)] : lista(nombre);
  return <div className="cobranza-reportes min-w-0 space-y-2 text-[color:var(--text-primary)]" aria-label="Centro de reportes financieros">
    <nav className="flex flex-wrap gap-2" aria-label="Tipos de reporte">
      {Object.entries(vistas).map(([key, etiqueta]) => <button key={key} type="button" aria-pressed={vista === key}
        disabled={ocupado} onClick={() => mostrar(key)} className={boton + (vista === key
          ? ' bg-emerald-500/15 text-[color:var(--accent-success-ui)]' : '')}>{etiqueta}</button>)}
    </nav>
    <form className={panel} onSubmit={aplicar}>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid grow basis-full gap-2 sm:grid-cols-2 lg:basis-80 xl:[grid-template-columns:repeat(auto-fit,minmax(8rem,1fr))]">
        <Selector nombre="rangoReporte" titulo={esCorte ? 'Fecha de cierre' : 'Intervalo de fechas'} valor={filtros.rango}
          opciones={Object.entries(reglasFecha).filter(([k]) => !esCorte || k !== 'cuatrimestre')}
          actualizar={valor => elegir('rango', valor)} vacio="" />
        {filtros.rango === 'personalizado' && [['desde', 'Desde'], ['hasta', 'Hasta']].map(([nombre, etiqueta]) =>
          <label key={nombre} className="text-sm">{etiqueta}<input required type="date" name={nombre}
            className="input-dark mt-1 w-full" value={filtros[nombre]} onChange={e => elegir(nombre, e.target.value)} /></label>)}
        {!esCorte &&
          <Selector nombre="periodoReporte" titulo="Periodo escolar del recibo" valor={periodoFiltro}
            opciones={periodos.map(p => [p.clave, p.clave])} actualizar={valor => elegir('periodo', valor === '' && filtros.rango === 'cuatrimestre'
              ? periodoSeleccionado || '' : valor)} vacio={filtros.rango === 'cuatrimestre' && periodoFiltro ? '' : 'Todos'} />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={boton + ' reporte-primario inline-flex items-center gap-2'} disabled={cargando || ocupado}>
          <IconoSiga tipo="total" />Consultar reporte
        </button>
        <button type="button" className={boton} aria-expanded={avanzadosVisibles} aria-controls={idAvanzados}
          onClick={() => setAvanzadosVisibles(v => !v)}>Filtros avanzados{cantidadAvanzados
            ? ` (${cantidadAvanzados} ${cantidadAvanzados === 1 ? 'aplicado' : 'aplicados'})` : ''}</button>
        <button type="button" className={boton} disabled={cargando || ocupado}
          onClick={() => { setFiltros(porDefecto); setConsulta(criteriosReporte(porDefecto, vista, periodoSeleccionado)); }}>
          Limpiar filtros
        </button>
        </div>
      </div>
      {pendientes && <p className={nota} role="status">Cambios pendientes. Consulta el reporte para aplicarlos.</p>}
      <div id={idAvanzados} hidden={!avanzadosVisibles}>
        <div className="grid gap-2 border-t border-[var(--surface-border)] pt-3 sm:grid-cols-2 lg:grid-cols-3">
          {esCorte ? seleccionar('titular', 'Titular', filtrosOpciones('titular')) : <>
          {seleccionar('concepto_id', 'Concepto', (opciones.concepto_id || []).some(o => String(o.valor) === filtros.concepto_id) || !filtros.concepto_id
            ? (opciones.concepto_id || []).map(o => [o.valor, o.nombre]) : [[filtros.concepto_id, 'Concepto seleccionado'], ...(opciones.concepto_id || []).map(o => [o.valor, o.nombre])])}
          {seleccionar('area', 'Área responsable registrada', filtrosOpciones('area'))}
          {seleccionar('categoria', 'Categoría actual del catálogo', filtrosOpciones('categoria'))}
          {seleccionar('medio', 'Medio del recibo', Object.entries(metodos))}
          {seleccionar('cajero', 'Usuario que registró el cobro', filtrosOpciones('cajero'))}
          </>}
        </div>
      </div>
    </form>
    {cargando && <p role="status">Consultando reporte…</p>}
    {error && <div role="alert" className={panel}><p>{error}</p>
      <button type="button" className={boton} onClick={() => setConsulta({ ...consulta })}>Volver a consultar</button></div>}
    {errorAccion && <p role="alert">{errorAccion}</p>}
    {reporte && <>
      <EncabezadoResultados reporte={reporte} consulta={consulta} base={base} ocupado={ocupado} />
      <AnalisisReporte reporte={reporte} vista={vista} />
      <section className={panel}>
        <h3 className="font-semibold">Detalle del reporte</h3>
        {reporte.filas.length ? <Tabla columnas={reporte.columnas} datos={reporte.filas.slice(pagina * lote, (pagina + 1) * lote)}
          acciones={esCorte ? corte => <div className="flex gap-2">
            <button type="button" className={boton} disabled={ocupado} onClick={() => consultarCorte(corte)}>Detalle</button>
            <button type="button" className={boton} disabled={ocupado}
              onClick={() => guardar(base + '/caja/' + corte.id + '/corte.pdf', 'Corte_' + corte.folio + '.pdf')}>PDF</button>
          </div> : vista === 'cancelaciones' ? fila => /^CJ-\d+$/.test(fila.folio) && <button type="button"
            className={boton} disabled={ocupado} onClick={() => consultarFolio(fila.folio)}>Consultar folio</button> : null}
          /> : <p>Sin operaciones para los filtros aplicados.</p>}
        {reporte.filas.length > lote && <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={boton} disabled={!pagina} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <span className={nota}>Página {pagina + 1} de {Math.ceil(reporte.filas.length / lote)}</span>
          <button type="button" className={boton} disabled={(pagina + 1) * lote >= reporte.filas.length} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
        </div>}
      </section>
    </>}
    {folioConsultado && <section className={panel} aria-live="polite">
      <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{folioConsultado.folio}</h3>
        <button type="button" className={boton} onClick={() => setFolioConsultado(null)}>Cerrar folio</button></div>
      <p>{folioConsultado.datos.concepto} · {dinero(folioConsultado.datos.importe_centavos)}</p>
      <p className={nota}>{folioConsultado.datos.estado && <EtiquetaReporte valor={folioConsultado.datos.estado} />}</p>
    </section>}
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
