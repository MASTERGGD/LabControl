import useCategoriaLaboratorio from '../hooks/useCategoriaLaboratorio';
import PanelOperacionLaboratorio from '../components/PanelOperacionLaboratorio';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AdminLayout from '../components/AdminLayout';
import api from '../hooks/useApi';
import SelectDark from '../components/SelectDark';
import { IconoSiga } from '../components/IconoSiga';
import { EstadoSiga } from '../components/ControlesSiga';
import { formatDateInMexico, formatDateTimeInMexico, MEXICO_TIME_ZONE, todayISOInMexico } from '../utils/timezone';

const superficie = 'min-w-0 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-4';
const secundario = 'text-xs text-[color:var(--text-secondary)]';
const interactivo = 'rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)] active:bg-emerald-500/15 disabled:opacity-50';
const enlace = interactivo + ' inline-flex min-h-9 items-center gap-1.5 px-2 text-sm font-semibold text-[color:var(--accent-success-ui)] hover:bg-emerald-500/10';
const verde = 'text-[color:var(--accent-success-ui)]';
const ambar = 'text-[color:var(--accent-warning-ui)]';
const rojo = 'text-red-400 [body.theme-day_&]:text-red-700';
const rutasModulo = [
  ['Laboratorios', 'pc', '/admin/laboratorios'],
  ['Usuarios', 'alumno', '/admin/usuarios', true],
  ['Horarios', 'calendario', '/admin/horarios'],
  ['Reservaciones', 'calendario', '/admin/reservaciones'],
  ['Inventario', 'servicio', '/admin/inventario'],
  ['Préstamos', 'prestamo', '/admin/prestamos'],
  ['Mantenimiento', 'incidente', '/admin/mantenimiento'],
  ['Catálogos', 'servicio', '/admin/catalogo'],
  ['Reportes', 'total', '/admin/reportes'],
];

function abrirUsoLibre() {
  window.dispatchEvent(new Event('labcontrol:abrir-uso-libre'));
}

function useTiempoRestante(finEstimado) {
  const [segundos, setSegundos] = useState(null);
  useEffect(() => {
    if (!finEstimado) { setSegundos(null); return; }
    const fin = Date.parse(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(finEstimado) ? finEstimado : finEstimado + 'Z');
    const actualizar = () => setSegundos(Number.isFinite(fin) ? Math.floor((fin - Date.now()) / 1000) : null);
    actualizar();
    const intervalo = setInterval(actualizar, 1000);
    return () => clearInterval(intervalo);
  }, [finEstimado]);
  return segundos;
}

function KpiRow({ stats, sesiones, estadoSesiones, navigate }) {
  if (!stats) return null;
  const pcs = stats.pcs ?? {};
  const incidentes = stats.incidentes_abiertos ?? stats.alertas?.incidentes_total ?? 0;
  const vencidos = stats.prestamos?.vencidos ?? 0;
  const filas = [
    ['sesion', 'Sesiones activas', estadoSesiones === 'listo' ? sesiones.length : '—',
      estadoSesiones !== 'listo' ? 'Estado sin confirmar' : sesiones.length ? 'En curso' : 'Sin sesiones abiertas', '/admin/sesiones', verde],
    ['pc', 'Equipos operativos', (pcs.operativas ?? 0) + '/' + (pcs.total ?? 0),
      (pcs.mantenimiento ?? 0) + ' en mantenimiento', '/admin/laboratorios', verde],
    ['prestamo', 'Préstamos activos', stats.prestamos?.activos ?? 0,
      vencidos ? vencidos + ' vencidos' : 'Sin préstamos vencidos', '/admin/prestamos', vencidos ? ambar : ''],
    ['incidente', 'Incidentes abiertos', incidentes, incidentes ? 'Requieren atención' : 'Sin incidentes',
      incidentes ? '/admin/mantenimiento' : null, incidentes ? ambar : ''],
  ];
  return <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores del laboratorio">
    {filas.map(([icono, etiqueta, valor, detalle, ruta, tono]) => {
      const Tag = ruta ? 'button' : 'div';
      return <Tag key={etiqueta} type={ruta ? 'button' : undefined} onClick={ruta ? () => navigate(ruta) : undefined}
        className={superficie + ' !rounded-xl !px-3 !py-2.5 text-left ' +
          (icono === 'sesion' ? '!bg-emerald-500/10 ' : '') +
          (ruta ? interactivo + ' hover:border-emerald-500/50' : '')}>
        <span className={'flex items-center gap-2 text-sm font-semibold ' + tono}><IconoSiga tipo={icono} />{etiqueta}</span>
        <strong className="block text-2xl leading-tight tabular-nums">{valor}</strong>
        <span className={secundario}>{detalle}</span>
      </Tag>;
    })}
  </div>;
}

function DashboardLaboratorioNoComputo(props) {
  return <PanelOperacionLaboratorio {...props} agenda={props.stats?.proximas_reservaciones?.length ?
    <WidgetProximas integrado reservaciones={props.stats.proximas_reservaciones} navigate={props.navigate} /> : null} />;
}

function TarjetaSesion({ sesion, onIr }) {
  const segundos = useTiempoRestante(sesion.fin_estimado);
  const extra = segundos !== null && segundos < 0;
  const minutos = segundos === null ? null : Math.ceil(Math.abs(segundos) / 60);
  const formatoHora = valor => formatDateTimeInMexico(valor, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const horario = [sesion.inicio, sesion.fin_estimado].filter(Boolean).map(formatoHora).join('–');
  return <button type="button" onClick={() => onIr(sesion)}
    className={interactivo + ' w-full border border-[var(--surface-border)] bg-[var(--surface-panel-soft)] p-3 text-left hover:border-emerald-500/50'}>
    <span className="flex flex-wrap justify-between gap-x-3 gap-y-1">
      <strong className="break-words text-sm">{sesion.tipo_sesion === 'LIBRE' ? 'Sesión de uso libre' : sesion.materia || 'Sesión de laboratorio'}</strong>
      <EstadoSiga tono={extra ? 'pendiente' : 'ok'}>{extra ? 'Tiempo extra' : 'Activa'}</EstadoSiga>
    </span>
    <span className={'mt-0.5 block ' + secundario}>
      {[sesion.docente_nombre === 'Sistema' ? null : sesion.docente_nombre, sesion.grupo, sesion.laboratorio_nombre].filter(Boolean).join(' · ')}
    </span>
    <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium">
      {horario && <span>{horario} h</span>}
      {sesion.total_alumnos != null && <span>{sesion.total_alumnos} alumnos</span>}
      {sesion.pcs_ocupadas != null && <span>{sesion.pcs_ocupadas} equipos en uso</span>}
      {minutos != null && <span className={extra ? ambar : secundario}>{extra ? minutos + ' min de tiempo extra' : 'Restan ' + minutos + ' min'}</span>}
    </span>
  </button>;
}

function HeroCard({ stats, sesiones, estado, onIr, onRefresh }) {
  const incidentes = stats?.incidentes_abiertos ?? stats?.alertas?.incidentes_total;
  const haySesiones = sesiones.length > 0;
  return <section className={superficie + ' space-y-3'} aria-label="Estado operativo del laboratorio">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-semibold"><IconoSiga tipo="pc" />Estado operativo</h2>
      <button type="button" className={enlace} onClick={onRefresh}><IconoSiga tipo="actualizar" />Actualizar</button>
    </div>
    <div className="flex flex-wrap gap-2">
      {estado === 'listo' && <EstadoSiga tono={haySesiones ? 'ok' : 'neutro'}>{haySesiones ? 'En uso' : 'Sin sesión activa'}</EstadoSiga>}
      {incidentes > 0 && <EstadoSiga tono="pendiente">{incidentes} {incidentes === 1 ? 'incidencia abierta' : 'incidencias abiertas'}</EstadoSiga>}
    </div>
    {stats && <dl className="grid grid-cols-2 gap-3 border-b border-[var(--surface-border)] pb-2 text-sm">
      <div><dt className={secundario}>Sesiones de hoy</dt><dd className="font-semibold">{stats.sesiones_hoy ?? stats.sesiones?.hoy ?? '—'}</dd>
        {stats.sesiones_semana != null && <dd className={secundario}>{stats.sesiones_semana} esta semana</dd>}</div>
      <div><dt className={secundario}>Alumnos atendidos hoy</dt><dd className="font-semibold">{stats.alumnos_hoy ?? '—'}</dd></div>
    </dl>}
    {estado === 'cargando' ? <p role="status" className={secundario}>Consultando sesiones abiertas…</p> :
      estado === 'error' ? <p role="alert" className={secundario}>No se pudo consultar el estado de las sesiones.</p> :
      haySesiones ? <div className="grid max-h-64 gap-2 overflow-y-auto p-1">{sesiones.map(sesion =>
        <TarjetaSesion key={sesion.id} sesion={sesion} onIr={onIr} />)}</div> :
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={secundario}>Puedes solicitar uso libre. Confirma la disponibilidad en la agenda.</p>
        <button type="button" className={enlace + ' bg-emerald-500/10'} onClick={abrirUsoLibre}><IconoSiga tipo="sesion" />Abrir uso libre</button>
      </div>}
  </section>;
}

function SidebarAcciones({ navigate, mostrarUsoLibre }) {
  const acciones = [
    ...(mostrarUsoLibre ? [['sesion', 'Abrir uso libre', abrirUsoLibre]] : []),
    ['calendario', 'Nueva reservación', () => navigate('/admin/reservaciones')],
    ['prestamo', 'Registrar préstamo', () => navigate('/admin/prestamos')],
    ['incidente', 'Reportar incidente', () => navigate('/admin/mantenimiento')],
    ['total', 'Consultar reportes', () => navigate('/admin/reportes')],
  ];
  return <section className={superficie + ' space-y-2'}>
    <h2 className="text-base font-semibold">Acciones rápidas</h2>
    <div className="grid gap-1 min-[420px]:grid-cols-2">
      {acciones.map(([icono, etiqueta, accion]) => <button key={etiqueta} type="button" onClick={accion}
        className={interactivo + ' flex min-h-11 items-center gap-2 border border-[var(--surface-border)] px-2 py-1.5 text-left text-sm font-semibold hover:bg-[var(--surface-panel-soft)]'}>
        <span className={verde}><IconoSiga tipo={icono} /></span>{etiqueta}
      </button>)}
    </div>
  </section>;
}

function GraficaSesiones({ datos }) {
  const max = Math.max(0, ...(datos ?? []).map(dia => dia.count));
  return <section className={superficie + ' space-y-2'}>
    <h2 className="flex items-center gap-2 text-base font-semibold"><IconoSiga tipo="total" />Sesiones de los últimos 7 días</h2>
    {max === 0 ? <p className={secundario}>Sin sesiones registradas en los últimos siete días.</p> :
      <ul className="grid grid-cols-7 gap-2" aria-label="Número de sesiones por día">
        {datos.map((dia, i) => <li key={i} className="min-w-0 text-center" aria-label={dia.dia + ': ' + dia.count + ' sesiones' + (dia.es_hoy ? ', hoy' : '')}>
          <span className="block text-xs font-semibold tabular-nums">{dia.count}</span>
          <div aria-hidden="true" className="flex h-10 items-end"><span className={'w-full rounded-t ' + (dia.es_hoy ?
            'bg-emerald-600' : dia.count ? 'bg-emerald-500/40' : 'bg-[var(--surface-border)]')}
            style={{ height: Math.max(5, dia.count / max * 100) + '%' }} /></div>
          <span className={secundario + (dia.es_hoy ? ' font-bold underline' : '')}>{dia.dia}</span>
        </li>)}
      </ul>}
  </section>;
}

function WidgetEquipos({ pcs, navigate }) {
  if (!pcs) return null;
  const porcentaje = pcs.total > 0 ? Math.round(pcs.operativas / pcs.total * 100) : 0;
  const tono = porcentaje >= 80 ? verde : porcentaje >= 50 ? ambar : rojo;
  return <section className={superficie + ' space-y-3'}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-semibold"><IconoSiga tipo="pc" />Disponibilidad de equipos</h2>
      <strong className={'text-xl tabular-nums ' + tono}>{porcentaje}%</strong>
    </div>
    <div role="progressbar" aria-label="Equipos operativos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje}
      aria-valuetext={pcs.operativas + ' de ' + pcs.total + ' equipos operativos'}
      className="h-2 overflow-hidden rounded-full bg-[var(--surface-border)]">
      <div className={'h-full rounded-full bg-current ' + tono} style={{ width: porcentaje + '%' }} />
    </div>
    <dl className="grid grid-cols-3 gap-2 text-sm">
      {[['Operativos', pcs.operativas, verde], ['Mantenimiento', pcs.mantenimiento, ambar], ['Con fallas', pcs.danadas, rojo]].map(([etiqueta, total, color]) =>
        <div key={etiqueta}><dt className={secundario + ' break-words'}>{etiqueta}</dt><dd className={'font-semibold tabular-nums ' + color}>{total}</dd></div>)}
    </dl>
    <div className="flex flex-wrap gap-1">
      <button type="button" className={enlace} onClick={() => navigate('/admin/laboratorios')}>Ver equipos</button>
      {(pcs.mantenimiento > 0 || pcs.danadas > 0) && <button type="button" className={enlace} onClick={() => navigate('/admin/mantenimiento')}>Ver incidencias</button>}
    </div>
  </section>;
}

export function WidgetProximas({ reservaciones = [], navigate, integrado = false }) {
  const ahora = new Date();
  const hoy = todayISOInMexico(ahora);
  const horaActual = ahora.toLocaleTimeString('es-MX', { timeZone: MEXICO_TIME_ZONE, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
  const proxima = reservaciones.find(r => r.fecha > hoy || (r.fecha === hoy && r.hora_ini?.slice(0, 5) >= horaActual));
  const grupos = [
    ['Hoy', reservaciones.filter(r => r.fecha === hoy)],
    ['Siguientes días', reservaciones.filter(r => r.fecha !== hoy)],
  ];
  return <section className={(integrado ? 'p-3' : superficie) + ' space-y-2'} aria-label="Reservaciones del laboratorio">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
        <IconoSiga tipo="calendario" />Próximas reservaciones
        {integrado && <span className="op-agenda-count" aria-label={reservaciones.length + ' próximas reservaciones'}>{reservaciones.length}</span>}
      </h2>
      <button type="button" className={enlace} onClick={() => navigate('/admin/reservaciones')}>Ver agenda completa</button>
    </div>
    {grupos.map(([titulo, filas]) => <div key={titulo} className="space-y-1">
      <h3 className={secundario + ' font-semibold'}>{titulo}</h3>
      {filas.length === 0 ? <p className={secundario}>Sin reservaciones en este periodo.</p> :
        <ul className="space-y-1">{filas.map(r => <li key={r.id} className={'flex flex-wrap gap-x-3 gap-y-1 rounded-lg px-2 py-1.5 ' +
          (r === proxima ? 'bg-emerald-500/10' : 'border-b border-[var(--surface-border)]')}>
          <div className="min-w-24 text-sm font-semibold tabular-nums">
            <span>{r.hora_ini?.slice(0, 5)}–{r.hora_fin?.slice(0, 5)}</span>
            {r.fecha !== hoy && <span className={'block ' + secundario}>{formatDateInMexico(r.fecha, { day: 'numeric', month: 'short' })}</span>}
          </div>
          <div className="min-w-0 flex-1 basis-32">
            <p className="break-words text-sm font-semibold">{r.materia}</p>
            <p className={secundario}>{[r.docente, r.grupo].filter(Boolean).join(' · ')}</p>
          </div>
          {r === proxima && <span className={secundario + ' font-semibold ' + verde}>Próxima</span>}
        </li>)}</ul>}
    </div>)}
  </section>;
}

function PanelAlertas({ alertas, navigate }) {
  if (!alertas?.total) return null;
  const peso = { ALTA: 3, MEDIA: 2, BAJA: 1 };
  const incidentes = [...(alertas.incidentes_pendientes ?? [])].sort((a, b) =>
    (peso[b.prioridad] ?? 0) - (peso[a.prioridad] ?? 0) || b.dias - a.dias);
  const mantenimiento = '/admin/mantenimiento?foco=pendientes';
  const grupos = [
    ['Incidentes sin atender', alertas.incidentes_total, 'incidente', mantenimiento, incidentes.slice(0, 3).map(i =>
      [i.id, i.descripcion, (i.prioridad || 'Media') + ' · ' + i.dias + ' días · ' + i.tipo, 'Atender'])],
    ['Préstamos vencidos', alertas.prestamos_total, 'prestamo', '/admin/prestamos', (alertas.prestamos_vencidos ?? []).map(p =>
      [p.id, p.persona, p.activo + ' · ' + p.dias_vencido + ' días de atraso', 'Gestionar'])],
    ['Adeudos +7 días', alertas.adeudos_total, 'pago', '/admin/adeudos', (alertas.adeudos_criticos ?? []).map(a =>
      [a.id, a.persona, a.tipo.toLowerCase().replace('_', ' ') + ' · ' + a.dias + ' días sin resolver', 'Resolver'])],
  ].filter(([, total]) => total > 0);
  const alta = incidentes.filter(i => i.prioridad === 'ALTA').length;
  return <section className={superficie + ' space-y-3'}>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-semibold"><span className={ambar}><IconoSiga tipo="incidente" /></span>Atención operativa</h2>
      <div className="flex flex-wrap items-center gap-2">
        <EstadoSiga tono="pendiente">{alertas.total} pendientes</EstadoSiga>
        {alta > 0 && <span className={secundario + ' font-semibold ' + rojo}>{alta} de prioridad alta</span>}
        <button type="button" className={enlace} onClick={() => navigate(mantenimiento)}>Ver tablero</button>
      </div>
    </header>
    <div className="grid gap-3 md:grid-cols-3">
      {grupos.map(([nombre, total, icono, ruta, filas]) => <div key={nombre} className="min-w-0 rounded-xl bg-[var(--surface-panel-soft)] p-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><IconoSiga tipo={icono} />{nombre} · {total}</h3>
        <ul>{filas.map(([id, titulo, detalle, accion]) => <li key={id}
          className="flex flex-wrap items-center justify-between gap-1 border-b border-[var(--surface-border)] py-1">
          <div className="min-w-0 flex-1 basis-32">
            <p className="break-words text-sm font-medium">{titulo}</p>
            <p className={secundario}>{detalle}</p>
          </div>
          <button type="button" className={enlace} onClick={() => navigate(ruta)}>{accion}</button>
        </li>)}</ul>
        <button type="button" className={enlace} onClick={() => navigate(ruta)}>
          {total > filas.length ? 'Ver los ' + total + ' registros' : 'Ver todos'}
        </button>
      </div>)}
    </div>
  </section>;
}

export default function DashboardAdmin() {
  const { usuario } = useAuth();
  const navigate    = useNavigate();
  const [stats, setStats]       = useState(null);
  const [errorStats, setErrorStats] = useState(false);
  const [cargandoStats, setCargandoStats] = useState(true);
  const [sesiones, setSesiones] = useState([]);
  const [labId, setLabId]       = useState('');
  const [estadoSesiones, setEstadoSesiones] = useState('cargando');
  const timerRef = useRef(null);
  const statsSolicitud = useRef(0);
  const statsLaboratorio = useRef(undefined);
  const idLaboratorioContexto = usuario?.laboratorio_id || labId;
  const { categoria: categoriaLaboratorio, estado: estadoCategoria, reintentar: reintentarCategoria } = useCategoriaLaboratorio(idLaboratorioContexto);
  const esPanelComputo = !idLaboratorioContexto || categoriaLaboratorio === 'COMPUTO';

  const cargarStats = useCallback(async (lid) => {
    const solicitud = ++statsSolicitud.current;
    if (statsLaboratorio.current !== lid) { setStats(null); statsLaboratorio.current = lid; }
    setCargandoStats(true);
    try {
      const params = lid ? `?laboratorio_id=${lid}` : '';
      const { data } = await api.get(`/reportes/dashboard${params}`);
      if (solicitud === statsSolicitud.current) { setStats(data); setErrorStats(false); }
    } catch { if (solicitud === statsSolicitud.current) setErrorStats(true); }
    finally { if (solicitud === statsSolicitud.current) setCargandoStats(false); }
  }, []);

  const cargarSesiones = useCallback(async () => {
    try {
      const { data } = await api.get('/sesiones?estado=ABIERTA');
      setSesiones(data);
      setEstadoSesiones('listo');
    } catch { setEstadoSesiones('error'); }
  }, []);

  useEffect(() => {
    cargarStats(idLaboratorioContexto);
    if (esPanelComputo) cargarSesiones();
    else { setSesiones([]); setEstadoSesiones('cargando'); }
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      cargarStats(idLaboratorioContexto);
      if (esPanelComputo) cargarSesiones();
    }, 30000);
    return () => clearInterval(timerRef.current);
  }, [idLaboratorioContexto, cargarStats, cargarSesiones, esPanelComputo]);

  const irASesion = (s) => {
    if (usuario?.rol === 'DOCENTE') navigate(`/docente/sesion/${s.id}`);
    else navigate(`/admin/sesion/${s.id}`);
  };

  const sesionesVisibles = idLaboratorioContexto ?
    sesiones.filter(s => String(s.laboratorio_id) === String(idLaboratorioContexto)) : sesiones;
  const ahora    = new Date();
  const fechaStr = ahora.toLocaleDateString('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    weekday:'long',
    day:'numeric',
    month:'long',
    year:'numeric',
  });

  return (
    <AdminLayout>{({ itemsVisibles }) => {
      const rutasLaterales = new Set(itemsVisibles.map(item => item.path));
      const accesosComplementarios = rutasModulo.filter(([, , ruta, soloSuperAdmin]) =>
        (!soloSuperAdmin || usuario?.rol === 'SUPER_ADMIN') && !rutasLaterales.has(ruta) &&
        (ruta !== '/admin/catalogo' || !rutasLaterales.has('/division-carrera/materias')));
      return <div className={esPanelComputo ? 'space-y-4 text-[color:var(--text-primary)]' :
        'siga-flip7-panel siga-flip7-panel--laboratorios space-y-4'}>

        {/* Encabezado */}
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h1 className="break-words text-xl font-bold md:text-2xl">Panel de laboratorio</h1>
            <p className="mt-1 text-sm text-[color:var(--text-secondary)]">{[usuario?.nombre, fechaStr].filter(Boolean).join(' · ')}</p>
          </div>
          {usuario?.rol === 'SUPER_ADMIN' && stats?.labs?.length > 1 && (
            <div className="lab-filter">
              <p className="block text-sm font-medium mb-1" style={{color: 'var(--main-text)'}}>Laboratorio</p>
              <SelectDark value={labId} onChange={v => setLabId(Number(v))} className="w-full"
                options={[{ value:'', label:'Todos' }, ...stats.labs.map(l => ({ value:l.id, label:l.nombre }))]}/>
            </div>
          )}
        </div>

        {estadoCategoria === 'error' && <div role="alert" className="rounded-xl border border-amber-300 px-4 py-3 text-sm" style={{ color: 'var(--main-text)' }}>
          No se pudo identificar la categoría del laboratorio. Se conserva la última categoría confirmada, si existe.
          <button className="ml-3 rounded-lg border px-3 py-1.5 font-semibold" onClick={reintentarCategoria}>Reintentar identificación</button>
        </div>}
        {esPanelComputo ? <>
        {errorStats && <div role="alert" className={superficie + ' flex flex-wrap items-center justify-between gap-2 text-sm'}>
          <p>No se pudo actualizar el resumen del laboratorio.</p>
          <button type="button" className={enlace} onClick={() => cargarStats(idLaboratorioContexto)}>Reintentar resumen</button>
        </div>}
        {cargandoStats && !stats && <p className={secundario} role="status">Consultando resumen del laboratorio…</p>}
        <KpiRow stats={stats} sesiones={sesionesVisibles} estadoSesiones={estadoSesiones} navigate={navigate} />

        {/* Alertas operativas (solo cuando hay pendientes) */}
        {stats?.alertas && <PanelAlertas alertas={stats.alertas} navigate={navigate}/>}

        <div className="grid items-start gap-3 lg:grid-cols-2">
          <div className="min-w-0 space-y-3">
            <HeroCard stats={stats} sesiones={sesionesVisibles} estado={estadoSesiones}
              onIr={irASesion} onRefresh={() => { cargarSesiones(); cargarStats(idLaboratorioContexto); }} />
            <WidgetEquipos pcs={stats?.pcs} navigate={navigate} />
          </div>
          <div className="min-w-0 space-y-3">
            {stats && <WidgetProximas reservaciones={stats.proximas_reservaciones} navigate={navigate} />}
            <SidebarAcciones navigate={navigate} mostrarUsoLibre={estadoSesiones !== 'listo' || sesionesVisibles.length > 0} />
          </div>
        </div>

        {stats && <GraficaSesiones datos={stats.sesiones_7d} />}

        {accesosComplementarios.length > 0 && <section className="flex flex-wrap gap-2" aria-label="Otros accesos">
          {accesosComplementarios.map(([titulo, icono, ruta]) => <button key={ruta} type="button" className={enlace} onClick={() => navigate(ruta)}>
            <IconoSiga tipo={icono} />{titulo}
          </button>)}
        </section>}
        </> : <DashboardLaboratorioNoComputo categoria={categoriaLaboratorio} estadoCategoria={estadoCategoria} stats={stats} navigate={navigate} laboratorioId={idLaboratorioContexto} rol={usuario?.rol} errorStats={errorStats} cargandoStats={cargandoStats && !stats} onRetry={() => cargarStats(idLaboratorioContexto)} />}

        <p className={secundario + ' flex items-center gap-1.5'}><IconoSiga tipo="actualizar" />Actualización automática cada 30 segundos</p>
      </div>;
    }}</AdminLayout>
  );
}
