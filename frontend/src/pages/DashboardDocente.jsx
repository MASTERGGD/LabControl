import AgendaPracticasDocente from '../components/AgendaPracticasDocente';
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { usePeriodo } from '../context/PeriodoContext';
import api from '../hooks/useApi';
import { abrirClaseDocente } from '../utils/abrirClaseDocente';
import { accionClaseDashboard } from '../utils/accionClaseDashboard';
import { getApiErrorMessage } from '../utils/apiError';
import { abreviarCarrera } from '../utils/resumenConsultaHorario';
import { formatNombre } from '../utils/presentacion';
import { MEXICO_TIME_ZONE, todayISOInMexico } from '../utils/timezone';
import { countPendingOfflineClasses, getOfflineSnapshot, listOfflineSnapshots, readOfflineQueue, saveOfflinePackage, OFFLINE_EVENT, retryOfflineOperation, saveOfflineSnapshot } from '../utils/offlineStore';
import { configureOfflineAccess, getOfflineAccessInfo, unlockOfflineAccess } from '../utils/offlineAccess';
import { offlineDataOwner } from '../utils/offlineCrypto';
import { getOfflineDeviceId, getOfflineDeviceName } from '../utils/offlineDevice';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const toTitleCase = formatNombre;

function saludar(nombre) {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: MEXICO_TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const prefijo = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  return { prefijo, nombre: nombre || 'docente' };
}

function fmtCountdown(ms) {
  if (ms <= 0) return 'En curso';
  const totalMin = Math.floor(ms / 60_000);
  const dias = Math.floor(totalMin / 1_440);
  const h = Math.floor((totalMin % 1_440) / 60);
  const m = totalMin % 60;

  if (dias > 0) {
    const textoDias = dias === 1 ? '1 día' : `${dias} días`;
    return h > 0 ? `${textoDias} ${h}h` : textoDias;
  }

  if (h > 0) return `${h}h ${m}m`;
  return `${m} min`;
}

function fmtFechaClase(fecha) {
  const hoy    = new Date();
  const manana = new Date(hoy); manana.setDate(hoy.getDate() + 1);
  const esMismoDia = (a, b) =>
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear();

  if (esMismoDia(fecha, hoy))    return 'Hoy';
  if (esMismoDia(fecha, manana)) return 'Mañana';
  return fecha.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'short' });
}

function fmtHora(str) {
  if (!str) return '';
  const [h, m] = str.split(':');
  return `${h}:${m}`;
}

const plural = (cantidad, singular, pluralTexto) => `${cantidad} ${cantidad === 1 ? singular : pluralTexto}`;

function semanaDelPeriodo(clave) {
  const coincidencia = String(clave || '').match(/(ENE-ABR|MAY-AGO|SEP-DIC)\s+(\d{4})/i);
  if (!coincidencia) return null;
  const meses = { 'ENE-ABR': 0, 'MAY-AGO': 4, 'SEP-DIC': 8 };
  const inicio = new Date(Number(coincidencia[2]), meses[coincidencia[1].toUpperCase()], 1);
  const hoy = new Date();
  if (hoy < inicio) return null;
  return Math.floor((hoy - inicio) / 604_800_000) + 1;
}

// ─── Componentes ──────────────────────────────────────────────────────────────

function IconoPanel({ name, className = 'h-5 w-5' }) {
  const paths = {
    asistencia: <><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>,
    alumnos: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    acuerdos: <><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 13l2 2 4-5"/></>,
    calendario: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></>,
  };
  return <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

function Flecha() {
  return <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/></svg>;
}

// Indicador compacto: los ceros permanecen discretos y los pendientes destacan.
function StatCard({ icon, label, value, sub, urgent, onClick }) {
  const activo = Number(value) > 0;
  return (
    <button
      onClick={onClick}
      className={`dashboard-surface ${urgent ? 'dashboard-urgent' : ''} group w-full text-left rounded-xl border px-4 py-3 transition-all duration-200
        hover:bg-white/6
        ${urgent
          ? 'border-red-500/35 bg-gradient-to-br from-red-500/12 to-red-500/4 hover:from-red-500/18'
          : 'border-white/8 bg-white/[0.025]'}`}
    >
      <div className="flex items-center gap-3">
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${activo ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[0.04] text-slate-500'}`}><IconoPanel name={icon} /></span>
        <div className="min-w-0 flex-1"><div className="flex items-baseline gap-2"><b className={`text-xl tabular-nums ${activo ? 'text-white' : 'text-slate-400'}`}>{value ?? '—'}</b><span className="text-sm font-semibold text-slate-300">{label}</span></div>{sub && <p className="truncate text-[11px] text-slate-500">{sub}</p>}</div>
        <Flecha />
      </div>
    </button>
  );
}

// Banner de sesión activa — prioridad máxima
function BannerSesionActiva({ sesion, onIr }) {
  return (
    <button
      onClick={onIr}
      className="w-full text-left rounded-2xl border border-emerald-500/40
        bg-gradient-to-r from-emerald-500/15 to-emerald-500/5
        hover:from-emerald-500/22 transition-all p-4 flex items-center justify-between gap-4"
    >
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/30
          flex items-center justify-center flex-shrink-0">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-400" />
          </span>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-400 leading-none mb-1">
            Sesión activa ahora
          </p>
          <p className="text-white font-semibold text-sm">{sesion.materia}</p>
          <p className="text-slate-400 text-xs">{sesion.grupo} · {sesion.laboratorio_nombre}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold flex-shrink-0">
        Ir a la sesión
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/>
        </svg>
      </div>
    </button>
  );
}

// Bloque "Próxima clase"
function BloqueProximaClase({ reservacion, tiempoRestante, accion, ocupado, onIr }) {
  if (!reservacion) return null;
  const prox = reservacion._proxFecha;
  const fechaClase = fmtFechaClase(prox);
  const esHoy = fechaClase === 'Hoy';
  const enCurso = tiempoRestante <= 0;
  const comienzaPronto = tiempoRestante > 0 && tiempoRestante <= 60 * 60_000;
  const referenciaFecha = esHoy ? 'hoy' : fechaClase === 'Mañana' ? 'mañana' : `el ${fechaClase}`;
  const esTutoria = reservacion.tipo_actividad === 'TUTORIA';

  return (
    <div className="rounded-2xl border border-blue-500/20 bg-gradient-to-br from-blue-500/10 to-blue-500/3 p-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest mb-1" style={{ color: '#10b981' }}>
            {reservacion.practica_id ? (reservacion.practica_estado === 'EN_CURSO' ? 'Actividad de laboratorio en curso' : 'Próxima actividad de laboratorio') : esTutoria ? (esHoy ? 'Próxima tutoría hoy' : 'Próxima tutoría') : accion.texto === 'Continuar clase' ? 'Clase en curso' : enCurso ? 'Tu clase actual' : esHoy ? 'Próxima clase hoy' : 'Próxima clase'}
          </p>
          <p className="text-white font-bold text-base leading-tight">{reservacion.materia}{reservacion.practica_titulo ? ` · ${reservacion.practica_titulo}` : ''}</p>
          <p className="text-slate-400 text-sm mt-0.5">
            {reservacion.grupo} · {toTitleCase(reservacion.laboratorio_nombre)}
          </p>
        </div>
        <div className="flex-shrink-0 text-left sm:text-right">
          {enCurso ? (
            <>
              <p className="text-lg font-bold text-emerald-400">{reservacion.practica_id ? (reservacion.practica_estado === 'EN_CURSO' ? 'Actividad en curso' : 'Horario de laboratorio') : 'Clase en curso'}</p>
              <p className="text-xs text-slate-500">{reservacion.practica_id ? (reservacion.practica_estado === 'SOLICITADA' ? 'Materiales pendientes de preparación' : (reservacion.proposito === 'INDIVIDUAL' ? 'Consulta la sesión y su bitácora de trabajo' : 'Consulta la sesión y la asistencia del grupo')) : accion.texto === 'Continuar clase' ? 'Continúa con el registro de tu clase' : 'Puedes iniciar la clase'}</p>
            </>
          ) : comienzaPronto ? (
            <>
              <p className="text-2xl font-black tabular-nums leading-none text-emerald-400">{fmtCountdown(tiempoRestante)}</p>
              <p className="mt-1 text-[11px] text-slate-500">para comenzar</p>
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-slate-500">Tu próxima {esTutoria ? 'tutoría' : 'clase'} es {referenciaFecha}</p>
              <p className="mt-0.5 text-lg font-bold text-blue-300">{fmtHora(reservacion.hora_inicio)}–{fmtHora(reservacion.hora_fin)}</p>
            </>
          )}
          <button
            onClick={onIr}
            disabled={ocupado}
            className="mt-2 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors
              flex items-center gap-1 sm:ml-auto"
          >
            {ocupado ? 'Abriendo…' : accion.texto}
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

const mensajesProximaClase = {
  SIN_CLASES_RESTANTES: 'No tienes más clases lectivas programadas en este cuatrimestre.',
  SIN_CARGAS: 'No tienes cargas lectivas asignadas en este cuatrimestre.',
  PERIODO_CERRADO: 'El cuatrimestre está cerrado.',
  SIN_LIMITE_OFICIAL: 'No hay información oficial suficiente para determinar la próxima clase lectiva.',
  SIN_CLASES_EN_HORIZONTE: 'No se encontró una próxima clase lectiva en las fechas consultadas.',
  ERROR: 'No se pudo consultar la próxima clase lectiva.',
};

function BannerCalendarioOficial({ estado, proximaClase, mensajeProximaClase, onCalendario }) {
  if (!estado) return null;
  return (
    <div className="rounded-2xl border border-slate-400/25 bg-gradient-to-br from-slate-500/10 to-slate-500/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Calendario académico oficial</p>
          <h2 className="mt-1 text-lg font-bold text-white">{estado.motivo || 'Día no lectivo'}</h2>
          <p className="mt-1 text-sm text-slate-400">Hoy no se requiere registrar clases ni asistencias.</p>
          {proximaClase && <p className="mt-2 text-xs font-semibold text-slate-300">Próxima clase lectiva: {fmtFechaClase(proximaClase._proxFecha)} · {proximaClase.hora_inicio} · {proximaClase.materia}</p>}
          {mensajeProximaClase && <p className="mt-2 text-sm text-slate-300">{mensajeProximaClase}</p>}
        </div>
        <button onClick={onCalendario} className="rounded-xl border border-slate-400/25 bg-white/[0.03] px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/[0.06]">Ver calendario oficial</button>
      </div>
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function DashboardDocente() {
  const { usuario, offlineAccess, logout } = useAuth();
  const { themeKey } = useTheme();
  const { periodo }   = usePeriodo();
  const navigate      = useNavigate();

  // Estado
  const [pendientesComunicados, setPendientesComunicados] = useState(null);
  const [sesionActiva,  setSesionActiva]   = useState(null);
  const [proximaClase,  setProximaClase]   = useState(null);
  const [solicitudes,   setSolicitudes]    = useState({ total: 0, pendientes: 0 });
  const [operacion,     setOperacion]      = useState(null);
  const [ahora, setAhora] = useState(() => new Date());
  const [abriendo, setAbriendo] = useState(false);
  const [mostrarAtencion, setMostrarAtencion] = useState(false);
  const aperturaEnCurso = useRef(false);
  const [errorClase, setErrorClase] = useState('');
  const [loading,       setLoading]        = useState(true);
  const [modoLocal, setModoLocal] = useState(false);
  const [errorConsulta, setErrorConsulta] = useState(false);
  const [sinDatosLocales, setSinDatosLocales] = useState(false);
  const [pinOffline, setPinOffline] = useState('');
  const [pinOfflineConfirmacion, setPinOfflineConfirmacion] = useState('');
  const [pinOfflineAnterior, setPinOfflineAnterior] = useState('');
  const [configurandoPin, setConfigurandoPin] = useState(false);
  const offlineInfo = getOfflineAccessInfo(usuario?.id);
  const [offlinePinError, setOfflinePinError] = useState('');
  const [modalPinAbierto, setModalPinAbierto] = useState(false);
  const [colaConsultada, setColaConsultada] = useState(null);
  const [copiaVerificada, setCopiaVerificada] = useState(null);
  const [dispositivoAutorizado, setDispositivoAutorizado] = useState(false);
  const [requiereActualizacion, setRequiereActualizacion] = useState(false);
  const [errorPreparacion, setErrorPreparacion] = useState('');
  const [renovarPin, setRenovarPin] = useState(false);
  const preparacionEnCurso = useRef(false);
  const consultaPaquete = useRef(0);
  const alcance = useRef(null);
  const alcanceActual = [usuario?.id, periodo?.id, offlineAccess].join(':');
  alcance.current = alcanceActual;
  const claveActiva = offlineDataOwner() === String(usuario?.id);
  const colaOffline = claveActiva && colaConsultada?.alcance === alcanceActual ? colaConsultada.items : null;
  const capturasPendientesOffline = colaOffline || [];
  const perteneceAlPeriodo = useCallback(paquete => Boolean(
    paquete?.operacion && periodo?.id != null && String(paquete.operacion.periodo?.id) === String(periodo.id)
  ), [periodo?.id]);
  const pinInputRef = useRef(null);
  const paqueteKey = `paquete-docente:${usuario?.id || 'anon'}`;

  useEffect(() => {
    if (!usuario?.id) return undefined;
    let activo = true;
    const actualizarCapturas = () => readOfflineQueue(usuario.id).then(items => {
      if (activo) setColaConsultada({ alcance: alcanceActual, items });
    }).catch(() => { if (activo) setColaConsultada(null); });
    actualizarCapturas();
    window.addEventListener(OFFLINE_EVENT, actualizarCapturas);
    return () => {
      activo = false;
      window.removeEventListener(OFFLINE_EVENT, actualizarCapturas);
    };
  }, [alcanceActual, usuario?.id]);

  useEffect(() => {
    if (!modalPinAbierto) return undefined;
    pinInputRef.current?.focus();
    const cerrarConEscape = event => {
      if (event.key === 'Escape' && !configurandoPin) setModalPinAbierto(false);
    };
    window.addEventListener('keydown', cerrarConEscape);
    return () => window.removeEventListener('keydown', cerrarConEscape);
  }, [modalPinAbierto, configurandoPin]);

  useEffect(() => {
    setCopiaVerificada(null);
    setDispositivoAutorizado(false);
    setRequiereActualizacion(false);
    setColaConsultada(null);
    if (offlineAccess || !usuario?.id || !getOfflineAccessInfo(usuario.id) || !navigator.onLine) return undefined;
    let activo = true;
    api.get('/docencia/offline/dispositivo').then(({ data }) => {
      if (activo && !preparacionEnCurso.current && data?.dispositivo_id) setDispositivoAutorizado(data.dispositivo_id === getOfflineDeviceId());
    }).catch(() => {});
    return () => { activo = false; };
  }, [alcanceActual, offlineAccess, usuario?.id]);

  // Cargar datos al montar
  const cargarDatos = useCallback(async (silencioso = false) => {
    const consulta = ++consultaPaquete.current;
    const vigente = () => alcance.current === alcanceActual && consultaPaquete.current === consulta;
    if (!silencioso) setLoading(true);
    try {
      if (offlineAccess) {
        setErrorConsulta(false);
        const local = await getOfflineSnapshot(paqueteKey).catch(() => null);
        if (!vigente()) return;
        if (perteneceAlPeriodo(local?.data)) {
          setCopiaVerificada(local);
          const snapshots = await listOfflineSnapshots(`clase:${usuario?.id}:`).catch(() => []);
          const clasesLocales = snapshots.map(item => item.data?.clase).filter(clase => clase?.es_local);
          const datosOperacion = local.data.operacion;
          const jornadaActualizada = (datosOperacion.jornada || []).map(item => {
            const clase = clasesLocales.find(registro => registro.carga?.id === item.carga_id && registro.fecha === datosOperacion.fecha);
            return clase ? { ...item, clase_id: clase.id, estado: clase.estado === 'CERRADA' ? 'CERRADA' : 'EN_CURSO' } : item;
          });
          setOperacion({ ...datosOperacion, jornada: jornadaActualizada });

          const proxima = datosOperacion.proxima_clase;
          const capturada = clasesLocales.some(clase => clase.fecha === proxima?.fecha && clase.carga?.id === proxima?.carga_id && clase.estado === 'CERRADA');
          setProximaClase(proxima && !capturada && proxima.fecha >= todayISOInMexico() ? { ...proxima, _proxFecha: new Date(proxima.inicio) } : null);
          setModoLocal(true);
          setSinDatosLocales(false);
        } else {
          setOperacion(null);
          setProximaClase(null);
          setSinDatosLocales(true);
        }
        return;
      }

      // Mostrar la última jornada guardada al volver al panel; la red actualiza
      // los datos después sin mantener bloqueada la pantalla.
      const guardado = await getOfflineSnapshot(paqueteKey).catch(() => null);
      if (!vigente()) return;
      if (perteneceAlPeriodo(guardado?.data)) {
        if (!preparacionEnCurso.current) setCopiaVerificada(guardado);
        const datosGuardados = guardado.data;
        setOperacion(datosGuardados.operacion);

        setModoLocal(false);
        setSinDatosLocales(false);
        setProximaClase(datosGuardados.operacion.proxima_clase ? {
          ...datosGuardados.operacion.proxima_clase,
          _proxFecha: new Date(datosGuardados.operacion.proxima_clase.inicio),
        } : null);
        setLoading(false);
      }

      const [resComunicados, resSesion, resSolicitudes, resOperacion] = await Promise.allSettled([
        api.get('/comunicados/pendientes-count'),
        api.get('/sesiones/activas'),
        api.get('/espacios/mis-solicitudes'),
        api.get('/docencia/offline/paquete'),
      ]);

      if (!vigente()) return;

      // Comunicados pendientes
      if (resComunicados.status === 'fulfilled') {
        setPendientesComunicados(resComunicados.value.data?.pendientes ?? 0);
      }

      // Sesión activa
      if (resSesion.status === 'fulfilled') {
        setSesionActiva(resSesion.value.data?.[0] || null);
      }

      // Solicitudes de espacio
      if (resSolicitudes.status === 'fulfilled') {
        const sol = resSolicitudes.value.data || [];
        setSolicitudes({
          total: sol.length,
          pendientes: sol.filter(s => ['PENDIENTE', 'EN_REVISION'].includes(s.estado)).length,
        });
      }
      setErrorConsulta(resOperacion.status === 'rejected');
      if (resOperacion.status === 'fulfilled') {
        const paquete = resOperacion.value.data;
        const datosOperacion = paquete.operacion;
        setOperacion(datosOperacion);

        setModoLocal(false);
        setSinDatosLocales(false);
        setProximaClase(datosOperacion?.proxima_clase ? {
          ...datosOperacion.proxima_clase,
          _proxFecha: new Date(datosOperacion.proxima_clase.inicio),
        } : null);
        const corresponde = perteneceAlPeriodo(paquete);
        if (!preparacionEnCurso.current) setRequiereActualizacion(!corresponde || guardado?.data?.generado_en !== paquete.generado_en);
        if (corresponde && offlineDataOwner() === String(usuario?.id) && !preparacionEnCurso.current) {
          const token = sessionStorage.getItem('token');
          const canWrite = () => vigente() && Boolean(token) && token === sessionStorage.getItem('token') && !preparacionEnCurso.current;
          if (canWrite()) {
            try {
              const copia = await saveOfflinePackage(usuario.id, paquete, canWrite);
              if (canWrite()) {
                setCopiaVerificada(copia);
                setRequiereActualizacion(false);
              }
            } catch {
              if (canWrite()) setRequiereActualizacion(true);
            }
          }
        }
      } else {
        const local = await getOfflineSnapshot(paqueteKey).catch(() => null);
        if (!vigente()) return;
        setRequiereActualizacion(true);
        if (perteneceAlPeriodo(local?.data)) {
          setCopiaVerificada(local);
          const paquete = local.data;
          const datosOperacion = paquete.operacion;
          setOperacion(datosOperacion);

          setModoLocal(true);
          setSinDatosLocales(false);
          setProximaClase(datosOperacion?.proxima_clase ? { ...datosOperacion.proxima_clase, _proxFecha: new Date(datosOperacion.proxima_clase.inicio) } : null);
        } else {
          setSinDatosLocales(true);
          setOperacion(null);
          setProximaClase(null);
        }
      }
    } finally {
      if (vigente()) setLoading(false);
    }
  }, [alcanceActual, perteneceAlPeriodo, paqueteKey, usuario?.id, offlineAccess]);

  useEffect(() => { cargarDatos(); }, [cargarDatos]);
  useEffect(() => {
    const recargarDespuesDeSincronizar = () => {
      if (!offlineAccess && navigator.onLine) cargarDatos(true);
    };
    window.addEventListener('siga:offline-synced', recargarDespuesDeSincronizar);
    return () => window.removeEventListener('siga:offline-synced', recargarDespuesDeSincronizar);
  }, [cargarDatos, offlineAccess]);

  // El reloj cambia las acciones sin recargar; al volver a la pestaña se actualizan los estados.
  useEffect(() => {
    const reloj = setInterval(() => setAhora(new Date()), 1000);
    const refrescar = () => { setAhora(new Date()); cargarDatos(true); };
    const datos = setInterval(refrescar, 30_000);
    window.addEventListener('focus', refrescar);
    return () => {
      clearInterval(reloj);
      clearInterval(datos);
      window.removeEventListener('focus', refrescar);
    };
  }, [cargarDatos]);

  const jornada = operacion?.jornada || [];
  const jornadaVigente = operacion?.fecha === todayISOInMexico(ahora);
  const actual = jornadaVigente && (jornada.find(item => ['CLASE', 'TUTORIA', 'PRACTICA'].includes(item.tipo_actividad) && (item.estado === 'EN_CURSO' || item.estado === 'CORRECCION'))
    || jornada.find(item => item.practica_puede_iniciar || accionClaseDashboard(item, operacion?.fecha, ahora).iniciar));
  const claseDestacada = actual ? {
    ...actual, fecha: operacion.fecha,
    laboratorio_nombre: actual.espacio,
    _proxFecha: new Date(`${operacion.fecha}T${actual.hora_inicio}-06:00`),
  } : proximaClase ? {
    ...proximaClase,
    ...(proximaClase.fecha === operacion?.fecha ? jornada.find(item => item.carga_id === proximaClase.carga_id) : {}),
    estado: proximaClase.fecha === operacion?.fecha
      ? jornada.find(item => item.carga_id === proximaClase.carga_id)?.estado || 'PROGRAMADA'
      : 'PROGRAMADA',
  } : null;
  const accionDestacada = claseDestacada && accionClaseDashboard(claseDestacada, claseDestacada.fecha, ahora);
  const gruposConMuestra = (operacion?.grupos || []).filter(grupo => grupo.total_clases >= 5);
  const asistenciaPendiente = operacion?.asistencias_pendientes?.[0];

  const abrirDesdeInicio = async (item, fecha) => {
    if (aperturaEnCurso.current) return;
    const accion = accionClaseDashboard(item, fecha, new Date());
    if (!accion.iniciar && accion.texto !== 'Continuar clase') {
      navigate(accion.path);
      return;
    }
    aperturaEnCurso.current = true;
    setAbriendo(true);
    setErrorClase('');
    try {
      if (!navigator.onLine || offlineAccess) {
        if (item.tipo_actividad !== 'CLASE') throw new Error('Esta operación requiere conexión al servidor.');
        if (item.clase_id) {
          const cache = await getOfflineSnapshot(`clase:${usuario?.id}:${item.clase_id}`);
          if (!cache?.data?.clase) throw new Error('Esta clase no se descargó en el dispositivo. Actualiza los datos cuando tengas internet.');
          navigate(`/docente/clase/${item.clase_id}`);
          return;
        }
        if (!accion.iniciar) throw new Error('Solo puedes iniciar sin conexión una clase dentro de su horario permitido.');
        const alumnos = copiaVerificada?.data?.listas?.[String(item.carga_id)] || [];
        if (!alumnos.length) throw new Error('La lista de este grupo no está descargada. Usa “Actualizar datos offline” cuando tengas internet.');
        const localId = `local-${item.carga_id}-${fecha}`;
        const claveLocal = `clase:${usuario?.id}:${localId}`;
        const existente = await getOfflineSnapshot(claveLocal);
        if (!existente?.data?.clase) {
          const alumnosClase = alumnos.map(alumno => ({ ...alumno, asistencia_id: `local-${alumno.alumno_id}`, estado: 'PRESENTE', observacion: null }));
          const claseLocal = {
            id: localId, fecha, estado: 'ABIERTA', inicio: new Date().toISOString(), fin: null,
            es_local: true, correcciones_asistencia: [], bitacora: {},
            carga: { id: item.carga_id, periodo_id: operacion?.periodo?.id, periodo: operacion?.periodo?.clave, actividad_nombre: item.materia, grupo: item.grupo, carrera: item.carrera, espacio_nombre: item.espacio, hora_inicio: item.hora_inicio, hora_fin: item.hora_fin },
            resumen: { total: alumnosClase.length, presente: alumnosClase.length, falta: 0, retardo: 0, justificada: 0 },
            alumnos: alumnosClase,
          };
          await saveOfflineSnapshot(claveLocal, { clase: claseLocal, contextos: {} });
        }
        navigate(`/docente/clase/${localId}`);
        return;
      }
      // Obtener el bloque vigente conserva las reservas y el flujo de laboratorio del horario.
      const { data } = await api.get('/docencia/hoy');
      const bloque = data.find(c => c.id === item.carga_id && (!item.clase_id || c.clase_id === item.clase_id));
      if (!bloque) throw new Error('La clase ya no está disponible para hoy. Actualiza tu horario.');
      if (bloque.calendario && (!bloque.calendario.requiere_asistencia || !bloque.calendario.permite_iniciar_clase)) {
        navigate('/calendario-academico');
        return;
      }
      await abrirClaseDocente(api, navigate, bloque);
    } catch (err) {
      setErrorClase(getApiErrorMessage(err, 'No se pudo abrir la clase. Intenta de nuevo.'));
      cargarDatos(true);
    } finally {
      aperturaEnCurso.current = false;
      setAbriendo(false);
    }
  };

  const { prefijo, nombre: nombreCorto } = saludar(usuario?.nombre);
  const semana = semanaDelPeriodo(periodo?.clave);
  const mensajeProximaClase = errorConsulta
    ? mensajesProximaClase.ERROR
    : (jornadaVigente && operacion?.motivo_fin_lectivo) || mensajesProximaClase[operacion?.estado_proxima_clase];
  const mostrarCalendarioHoy = jornadaVigente && operacion?.calendario_hoy;
  const sinCarga = !errorConsulta && (!operacion?.estado_proxima_clase || operacion.estado_proxima_clase === 'SIN_CARGAS') && !loading && !sinDatosLocales && !operacion?.resumen?.grupos_activos && !operacion?.jornada?.length && !proximaClase;
  const abrirPreparacionOffline = (renovar = false) => {
    setRenovarPin(renovar);
    setOfflinePinError('');
    setModalPinAbierto(true);
  };

  const activarPinOffline = async event => {
    event.preventDefault();
    if (preparacionEnCurso.current) return;
    setOfflinePinError('');
    setErrorPreparacion('');
    const crear = !offlineInfo || renovarPin;
    if (crear && pinOffline !== pinOfflineConfirmacion) { setOfflinePinError('Los PIN no coinciden.'); return; }
    const token = sessionStorage.getItem('token');
    const sigueSesion = () => Boolean(token) && token === sessionStorage.getItem('token') && alcance.current === alcanceActual;
    const verificarSesion = () => {
      if (!sigueSesion()) throw new Error('Inicia sesión de nuevo para continuar la preparación.');
    };
    preparacionEnCurso.current = true;
    setConfigurandoPin(true);
    try {
      verificarSesion();
      let paquete;
      try {
        ({ data: paquete } = await api.get('/docencia/offline/paquete'));
      } catch {
        throw new Error('No se pudo descargar la información. Comprueba tu conexión y vuelve a intentar.');
      }
      verificarSesion();
      if (!perteneceAlPeriodo(paquete)) throw new Error('No se pudo verificar la información del periodo seleccionado.');

      if (crear) {
        await configureOfflineAccess(pinOffline, usuario, periodo, pinOfflineAnterior || pinOffline, sigueSesion);
        setRenovarPin(false);
      } else {
        const acceso = await unlockOfflineAccess(pinOfflineAnterior, false, sigueSesion);
        if (String(acceso.periodo.id) !== String(periodo.id)) {
          await configureOfflineAccess(pinOfflineAnterior, usuario, periodo, pinOfflineAnterior, sigueSesion);
        }
      }
      verificarSesion();
      let copia;
      try {
        copia = await saveOfflinePackage(usuario.id, paquete, sigueSesion);
      } catch {
        verificarSesion();
        throw new Error('No se pudo guardar la copia protegida. Vuelve a intentarlo.');
      }
      verificarSesion();
      setCopiaVerificada(copia);
      setRequiereActualizacion(false);
      window.dispatchEvent(new Event(OFFLINE_EVENT));

      const dispositivo = { dispositivo_id: getOfflineDeviceId(), nombre: getOfflineDeviceName() };
      const consultarAutorizacion = () => api.get('/docencia/offline/dispositivo');
      const activar = confirmar => api.post('/docencia/offline/dispositivo/activar', {
        ...dispositivo, confirmar_transferencia: confirmar,
      });
      const { data: actual } = await consultarAutorizacion();
      verificarSesion();
      if (actual?.dispositivo_id !== dispositivo.dispositivo_id) {
        setDispositivoAutorizado(false);
        try {
          try {
            await activar(false);
          } catch (error) {
            const detail = error.response?.data?.detail;
            if (error.response?.status !== 409 || detail?.codigo !== 'CONFIRMAR_TRANSFERENCIA_OFFLINE') throw error;
            verificarSesion();
            if (!window.confirm('Otro dispositivo está autorizado. Conserva sus capturas pendientes antes de cambiar. ¿Activar este dispositivo?')) {
              setErrorPreparacion('Copia verificada. La autorización de este dispositivo sigue pendiente.');
              setModalPinAbierto(false);
              return;
            }
            verificarSesion();
            await activar(true);
          }
        } catch (error) {
          verificarSesion();
          const confirmacion = await consultarAutorizacion();
          if (confirmacion.data?.dispositivo_id !== dispositivo.dispositivo_id) throw error;
        }
      }
      verificarSesion();
      setDispositivoAutorizado(true);
      const cola = await readOfflineQueue(usuario.id);
      verificarSesion();
      const conflictos = (cola || []).filter(item => item.status === 'CONFLICT' && /cambió su dispositivo offline autorizado/i.test(item.error || ''));
      await Promise.allSettled(conflictos.map(item => retryOfflineOperation(item.id)));
      if (sigueSesion()) {
        setModalPinAbierto(false);
        window.dispatchEvent(new Event('siga:offline-sync-request'));
      }
    } catch (error) {
      if (alcance.current === alcanceActual) {
        const mensaje = error.response ? 'No se pudo confirmar este dispositivo. Vuelve a intentar.' : error.message;
        setOfflinePinError(mensaje || 'No se pudo completar la preparación.');
        setErrorPreparacion('Preparación incompleta. Puedes volver a intentarlo.');
      }
    } finally {
      preparacionEnCurso.current = false;
      setConfigurandoPin(false);
      setPinOffline('');
      setPinOfflineConfirmacion('');
      setPinOfflineAnterior('');
    }
  };
  const cerrarModalPin = () => {
    if (configurandoPin) return;
    setModalPinAbierto(false);
    setPinOffline('');
    setPinOfflineConfirmacion('');
    setPinOfflineAnterior('');
    setOfflinePinError('');
  };
  const pinActivo = Boolean(offlineInfo && Date.now() < offlineInfo.expiresAt);
  const copiaDesactualizada = requiereActualizacion || Boolean(copiaVerificada?.data?.operacion?.fecha && copiaVerificada.data.operacion.fecha < todayISOInMexico());
  const estadoCopia = copiaVerificada && claveActiva
    ? (copiaDesactualizada ? 'Información pendiente de actualizar' : 'Información local verificada')
    : offlineInfo && !claveActiva ? 'Información bloqueada'
      : offlineInfo ? 'Preparación incompleta' : 'Acceso offline sin configurar';
  const clasesPendientesOffline = countPendingOfflineClasses(capturasPendientesOffline);
  const clasesConflictoOffline = countPendingOfflineClasses(capturasPendientesOffline.filter(item => item.status === 'CONFLICT'));

  // Items de "Atención requerida"
  const atencionItems = [];
  if (pendientesComunicados > 0) atencionItems.push({
    label: `${pendientesComunicados} comunicado${pendientesComunicados > 1 ? 's' : ''} sin leer`,
    path: '/comunicados',
    color: 'text-amber-400',
    dot: 'bg-amber-400',
  });
  if (solicitudes.pendientes > 0) atencionItems.push({
    label: plural(solicitudes.pendientes, 'solicitud de espacio en revisión', 'solicitudes de espacio en revisión'),
    path: '/espacios/mis-solicitudes',
    color: 'text-blue-400',
    dot: 'bg-blue-400',
  });

  return (
    <AdminLayout>
      <div className="siga-flip7-panel siga-flip7-panel--docente w-full max-w-[1920px] 2xl:mx-auto space-y-5">

        {modoLocal && !(offlineAccess && navigator.onLine) && <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${themeKey === 'day' ? 'border-amber-400 bg-amber-50 text-amber-950' : 'border-amber-400/60 bg-amber-950/35 text-amber-100'}`}><div><b>{navigator.onLine ? 'Trabajando con datos descargados' : 'Modo sin conexión'}</b><p className={`text-xs ${themeKey === 'day' ? 'text-amber-900' : 'text-amber-200'}`}>Información descargada el {copiaVerificada?.savedAt ? new Date(copiaVerificada.savedAt).toLocaleString('es-MX') : 'fecha no disponible'}</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${themeKey === 'day' ? 'bg-amber-200 text-amber-950' : 'bg-amber-800/50 text-amber-100'}`}>Los cambios quedarán en este dispositivo</span></div>}
        {(capturasPendientesOffline.length > 0 || (offlineAccess && navigator.onLine)) && <div role="status" className={`rounded-xl border p-4 text-sm ${themeKey === 'day' ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : 'border-emerald-400/40 bg-emerald-950/30 text-emerald-100'}`}><b>{capturasPendientesOffline.length ? `${clasesPendientesOffline} clase(s) guardada(s) en este dispositivo todavía no confirmadas por SIGA.` : 'Hay conexión disponible; el acceso offline aún no está sincronizado.'}</b><p className="mt-1">{!navigator.onLine ? 'Conéctate a internet para enviar las capturas. Se conservarán aquí mientras tanto.' : offlineAccess ? 'El PIN permite abrir los datos locales, pero inicia sesión con tu cuenta institucional para enviarlas.' : 'SIGA intentará sincronizarlas automáticamente mientras la conexión y la sesión sigan activas.'}{copiaVerificada?.savedAt ? ` Última copia verificada: ${new Date(copiaVerificada.savedAt).toLocaleString('es-MX')}.` : ''}</p>{clasesConflictoOffline > 0 && <p className="mt-2 font-semibold">{clasesConflictoOffline} clase(s) requiere(n) revisión. Abre “Capturas de este dispositivo” para ver el motivo.</p>}{clasesPendientesOffline >= 3 && <p className="mt-2 font-semibold">Hay varias clases pendientes. Mantén este dispositivo conectado y confirma que SIGA termine de sincronizarlas.</p>}{offlineAccess && navigator.onLine && <button type="button" onClick={() => { logout(); navigate('/login'); }} className="mt-2 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white">Iniciar sesión y sincronizar</button>}{!offlineAccess && navigator.onLine && capturasPendientesOffline.some(item => item.status === 'PENDING') && <button type="button" onClick={() => window.dispatchEvent(new Event('siga:offline-sync-request'))} className="mt-2 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white">Sincronizar ahora</button>}</div>}
        {sinDatosLocales && !errorConsulta && !loading && <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5"><h2 className="font-bold text-amber-700">No hay información disponible sin conexión</h2><p className="mt-1 text-sm text-slate-500">Conéctate a internet y pulsa “Actualizar datos offline” para descargar tu jornada y listas.</p></section>}

        {/* ── Saludo ──────────────────────────────────────────────────── */}
        <div>
          <h1 className="text-2xl font-bold text-white">
            {prefijo},{' '}
            <span className="text-slate-300">{nombreCorto}</span>
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">
            {[periodo?.clave, semana && `Semana ${semana}`, new Date().toLocaleDateString('es-MX', { timeZone: MEXICO_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · ')}
          </p>
        </div>

        <AgendaPracticasDocente soloExtra periodoId={periodo?.id}/>

        {!offlineAccess && !modoLocal && (
          <section aria-label="Preparación para trabajar sin conexión" className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm ${themeKey === 'day' ? 'border-slate-200 bg-white text-slate-700' : 'border-slate-700 bg-slate-800/40 text-slate-300'}`}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`font-semibold ${themeKey === 'day' ? 'text-slate-900' : 'text-slate-100'}`}>Datos para trabajar sin internet</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span role="status">{configurandoPin ? 'Preparando la copia protegida…' : estadoCopia}</span>
              {copiaVerificada?.savedAt && claveActiva && <span>Última copia verificada: {new Date(copiaVerificada.savedAt).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}</span>}
              {copiaVerificada && claveActiva && <span>{dispositivoAutorizado && pinActivo && !copiaDesactualizada && !errorPreparacion ? 'Acceso offline listo' : !dispositivoAutorizado ? 'Dispositivo pendiente de autorización' : ''}</span>}
              {colaOffline === null && offlineInfo && <span>Capturas pendientes de verificar</span>}
              {errorPreparacion && <span role="status">{errorPreparacion}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {periodo && <button type="button" disabled={configurandoPin} onClick={() => abrirPreparacionOffline(Boolean(offlineInfo && !pinActivo))} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{!offlineInfo ? 'Configurar PIN' : !pinActivo ? 'Renovar PIN' : claveActiva ? 'Actualizar datos' : 'Desbloquear y preparar'}</button>}
              {pinActivo && periodo && <button type="button" disabled={configurandoPin} onClick={() => abrirPreparacionOffline(true)} className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold">Renovar PIN</button>}
            </div>
          </section>
        )}

        {modalPinAbierto && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm" onMouseDown={cerrarModalPin}>
          <section role="dialog" aria-modal="true" aria-labelledby="titulo-pin-offline" onMouseDown={event => event.stopPropagation()} className="w-full max-w-md rounded-2xl border border-slate-600 bg-slate-900 p-6 text-slate-200 shadow-2xl">
            <div className="flex items-start justify-between gap-4"><div><h2 id="titulo-pin-offline" className="text-lg font-semibold text-white">{renovarPin ? 'Renovar acceso offline' : offlineInfo ? 'Desbloquear y preparar' : 'Configurar acceso offline'}</h2><p className="mt-1 text-sm text-slate-400">Abre tus clases descargadas aunque cierres el navegador.</p></div><button type="button" onClick={cerrarModalPin} aria-label="Cerrar" className="text-xl text-slate-400 hover:text-white">×</button></div>
            <form onSubmit={activarPinOffline} className="mt-5 space-y-4">
              {offlineInfo && <label className="block text-sm">PIN actual<input ref={pinInputRef} required type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} value={pinOfflineAnterior} onChange={event => setPinOfflineAnterior(event.target.value.replace(/\D/g, ''))} className="mt-1 block w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-white" /><small className="text-slate-400">Permite conservar tus copias y capturas guardadas.</small></label>}
              {(!offlineInfo || renovarPin) && <>
              <label className="block text-sm">PIN de 6 dígitos<input ref={offlineInfo ? undefined : pinInputRef} type="password" inputMode="numeric" autoComplete="off" required pattern="[0-9]{6}" maxLength={6} value={pinOffline} onChange={event => setPinOffline(event.target.value.replace(/\D/g, ''))} className="mt-1 block w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-white" /></label>
              <label className="block text-sm">Confirmar PIN<input type="password" inputMode="numeric" autoComplete="off" required pattern="[0-9]{6}" maxLength={6} value={pinOfflineConfirmacion} onChange={event => setPinOfflineConfirmacion(event.target.value.replace(/\D/g, ''))} className="mt-1 block w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-white" /></label>
              </>}
              <p className="text-xs leading-5 text-slate-400">Vigencia de 7 días desde su creación o renovación. Al volver internet, inicia sesión para sincronizar. Úsalo solo en un dispositivo personal: las listas y capturas se guardan cifradas y se bloquean al salir.</p>
              {offlinePinError && <p role="alert" className="text-sm text-red-300">{offlinePinError}</p>}
              <div className="flex justify-end gap-2 pt-1"><button type="button" onClick={cerrarModalPin} className="rounded-lg px-4 py-2 text-sm text-slate-300 hover:bg-white/5">Cancelar</button><button type="submit" disabled={configurandoPin} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{configurandoPin ? 'Preparando…' : renovarPin ? 'Renovar PIN' : offlineInfo ? 'Continuar' : 'Activar PIN'}</button></div>
            </form>
          </section>
        </div>}

        {/* ── Sesión activa (prioridad máxima) ───────────────────────── */}
        {sesionActiva && (
          <BannerSesionActiva
            sesion={sesionActiva}
            onIr={() => navigate(`/docente/sesion/${sesionActiva.id}`)}
          />
        )}

        {/* ── Próxima clase ──────────────────────────────────────────── */}
        {!loading && mostrarCalendarioHoy && (
          <BannerCalendarioOficial
            estado={operacion.calendario_hoy}
            proximaClase={errorConsulta ? null : proximaClase}
            mensajeProximaClase={mensajeProximaClase}
            onCalendario={() => navigate('/calendario-academico')}
          />
        )}
        {!loading && !mostrarCalendarioHoy && mensajeProximaClase && (
          <p className="rounded-2xl border border-slate-400/25 p-4 text-sm text-slate-300" role="status">{mensajeProximaClase}</p>
        )}
        {!loading && claseDestacada && !mostrarCalendarioHoy && (!errorConsulta || actual) && (
          <BloqueProximaClase
            reservacion={claseDestacada}
            tiempoRestante={claseDestacada._proxFecha - ahora}
            accion={accionDestacada}
            ocupado={abriendo}
            onIr={() => abrirDesdeInicio(claseDestacada, claseDestacada.fecha)}
          />
        )}

        {errorClase && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{errorClase}</p>}

        {sinCarga && <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-5"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300"><IconoPanel name="calendario" /></span><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-400">{periodo?.clave || 'Periodo actual'}</p><h2 className="mt-1 text-lg font-bold text-white">Todavía no has registrado tus materias</h2><p className="mt-1 text-sm text-slate-400">Cuando recibas tu horario de División de Carrera, captura aquí tus materias, grupos y actividades.</p></div></div><button onClick={() => navigate('/docente/horario')} className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500">Registrar mi horario <Flecha /></button></div></section>}

        {/* ── Pendientes accionables ─────────────────────────────────── */}
        {!sinCarga && <div><p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">Pendientes</p>{(operacion?.resumen.asistencias_pendientes > 0 || operacion?.resumen.acuerdos_pendientes > 0) ? <div className="grid gap-3 md:grid-cols-2">
          {operacion?.resumen.asistencias_pendientes > 0 && <StatCard
            icon="asistencia"
            label="Asistencias"
            value={operacion?.resumen.asistencias_pendientes ?? '…'}
            sub={asistenciaPendiente ? `${asistenciaPendiente.accion} · ${asistenciaPendiente.materia} · ${asistenciaPendiente.fecha}` : 'Requieren registro o cierre'}
            urgent={operacion?.resumen.asistencias_pendientes > 0}
            onClick={() => navigate(asistenciaPendiente?.clase_id ? `/docente/clase/${asistenciaPendiente.clase_id}` : '/docente/horario')}
          />}
          {operacion?.resumen.acuerdos_pendientes > 0 && <StatCard
            icon="acuerdos"
            label="Acuerdos"
            value={operacion?.resumen.acuerdos_pendientes ?? '…'}
            sub={operacion?.resumen.acuerdos_vencidos > 0 ? plural(operacion.resumen.acuerdos_vencidos, 'acuerdo vencido', 'acuerdos vencidos') : operacion?.resumen.acuerdos_pendientes > 0 ? 'Seguimiento académico pendiente' : 'Sin acuerdos pendientes'}
            urgent={operacion?.resumen.acuerdos_vencidos > 0}
            onClick={() => navigate('/docente/seguimiento')}
          />}
        </div> : <p className="dashboard-surface rounded-xl border border-white/8 px-4 py-3 text-sm text-slate-500">Sin asistencias ni acuerdos pendientes.</p>}</div>}

        {/* ── Atención requerida ─────────────────────────────────────── */}
        {atencionItems.length > 0 && (
          <div className="dashboard-surface rounded-2xl border border-white/8 p-4">
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500 mb-3">
              Atención requerida
            </p>
            <div className="space-y-2">
              {atencionItems.map((item, i) => (
                <button
                  key={i}
                  onClick={() => navigate(item.path)}
                  className="flex items-center gap-3 w-full text-left group"
                >
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${item.dot}`} />
                  <span className={`text-sm font-medium ${item.color} group-hover:underline`}>
                    {item.label}
                  </span>
                  <svg className={`w-3.5 h-3.5 ml-auto flex-shrink-0 opacity-50 ${item.color}`}
                    fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/>
                  </svg>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── Jornada de hoy ─────────────────────────────────────────── */}
        {!sinCarga && <div className="dashboard-surface rounded-2xl border border-white/8 overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-white/8 px-5 py-4">
            <div>
              <h2 className="font-bold text-white">{jornadaVigente ? 'Mi jornada de hoy' : `Jornada descargada del ${operacion?.fecha || 'último acceso'}`}</h2>
              <p className="text-xs text-slate-500">{jornadaVigente ? 'Clases, tutorías y otras actividades de tu horario.' : 'Consulta histórica; actualiza datos cuando recuperes internet.'}</p>
            </div>
            <button onClick={() => navigate('/docente/horario')} className="flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300">Ver horario completo <Flecha /></button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-white/3 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Hora</th><th>Actividad</th><th>Grupo</th><th>Espacio</th><th>Estado</th><th className="pr-5 text-right"></th></tr></thead>
              <tbody className="divide-y divide-white/5">
                {jornada.map(item => {
                  const accion = accionClaseDashboard(item, operacion.fecha, ahora);
                  const estado = {
                    PROGRAMADA: ['Programada', 'bg-blue-500/15 text-blue-300'],
                    EN_CURSO: ['En curso', 'bg-emerald-500/15 text-emerald-300'],
                    CERRADA: [item.sesion_tutoria_id ? 'Tutoría registrada' : 'Cerrada', 'bg-slate-500/15 text-slate-400'],
                    CORRECCION: ['En corrección', 'bg-amber-500/15 text-amber-300'],
                    FINALIZADA: ['Finalizada', 'bg-slate-500/15 text-slate-400'],
                    SIN_REGISTRO: ['Sin registro', 'bg-red-500/15 text-red-300'],
                    NO_LECTIVA: [item.calendario?.motivo || (item.motivo_fin_lectivo ? 'Fin de actividades lectivas' : 'Día no lectivo'), 'bg-slate-500/15 text-slate-300'],
                  }[item.estado] || [item.estado, 'bg-slate-500/15 text-slate-400'];
                  return (
                    <tr key={item.carga_id} className="hover:bg-white/3">
                      <td className="px-5 py-3 font-bold text-white">{item.hora_inicio}–{item.hora_fin}</td>
                      <td><p className="font-semibold text-white">{item.materia}</p><p className="text-xs text-slate-500">{item.estado === 'NO_LECTIVA' ? (item.calendario?.motivo || 'Horario de referencia') : item.carrera}</p></td>
                      <td className="text-slate-400">{item.grupo}</td>
                      <td className="text-slate-400">{item.espacio}</td>
                      <td><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${estado[1]}`}>{estado[0]}</span></td>
                      <td className="pr-5 text-right"><button disabled={abriendo} onClick={() => abrirDesdeInicio(item, operacion.fecha)} className="ml-auto flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5">{abriendo ? 'Abriendo…' : accion.texto} <Flecha /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!loading && !operacion?.jornada.length && <p className="p-8 text-center text-sm text-slate-500">No tienes actividades programadas para hoy.</p>}
          </div>
        </div>}

        {/* ── Panorama de grupos y alumnos prioritarios ─────────────── */}
        {!sinCarga && <div className="space-y-5">
          <div className="dashboard-surface rounded-2xl border border-white/8 overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
              <div><h2 className="font-bold text-white">Panorama de mis grupos</h2><p className="text-xs text-slate-500">Asistencia y alertas de las materias que impartes.</p></div>
              <button onClick={() => navigate('/docente/seguimiento')} className="flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300">Ver seguimiento <Flecha /></button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-white/3 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Materia</th><th>Grupo</th><th>Clases</th><th>Asistencia</th><th>Atención</th><th className="pr-5"></th></tr></thead>
                <tbody className="divide-y divide-white/5">
                  {[...(operacion?.grupos || [])].sort((a, b) => Number(b.total_clases < b.clases_esperadas) - Number(a.total_clases < a.clases_esperadas) || b.alumnos_alerta - a.alumnos_alerta || b.acuerdos_vencidos - a.acuerdos_vencidos || a.materia.localeCompare(b.materia, 'es')).map(grupo => {
                    const sinRegistro = grupo.total_clases === 0;
                    const faltanClases = grupo.total_clases < grupo.clases_esperadas;
                    return <tr key={grupo.carga_id} onClick={() => navigate(`/docente/seguimiento?carga=${grupo.carga_id}`)} className="cursor-pointer hover:bg-white/3">
                      <td className="px-5 py-3"><p className="font-semibold text-white">{grupo.materia}</p><p className="text-xs text-slate-500" title={grupo.carrera}>{abreviarCarrera(grupo.carrera)}</p></td>
                      <td className="text-slate-300">{grupo.grupo}<span className="block text-xs text-slate-500">{plural(grupo.total_alumnos, 'alumno', 'alumnos')}</span></td>
                      <td><span className={faltanClases ? 'font-semibold text-amber-300' : 'text-slate-300'}>{grupo.total_clases} / {grupo.clases_esperadas}</span><span className="block text-xs text-slate-500">registradas</span></td>
                      <td>{sinRegistro ? <span className="text-slate-500">Sin registro</span> : <div className="flex items-center gap-2"><span className={`font-semibold tabular-nums ${grupo.asistencia_promedio < 80 ? 'text-red-400' : 'text-emerald-400'}`}>{grupo.asistencia_promedio}%</span><span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/5"><span className={`block h-full ${grupo.asistencia_promedio < 80 ? 'bg-red-400' : 'bg-emerald-400'}`} style={{ width: `${Math.min(100, grupo.asistencia_promedio)}%` }} /></span></div>}</td>
                      <td>{grupo.alumnos_alerta > 0 && <span className="rounded-full bg-red-500/15 px-2 py-1 text-[10px] font-bold text-red-300">{plural(grupo.alumnos_alerta, 'alerta', 'alertas')}</span>}{grupo.acuerdos_pendientes > 0 && <span className="ml-1 rounded-full bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-300">{plural(grupo.acuerdos_pendientes, 'acuerdo', 'acuerdos')}</span>}{!grupo.alumnos_alerta && !grupo.acuerdos_pendientes && <span className="text-slate-600">—</span>}</td>
                      <td className="pr-5 text-right text-emerald-400"><span className="inline-flex items-center gap-1 text-xs font-semibold">Ver grupo <Flecha /></span></td>
                    </tr>;
                  })}
                </tbody>
              </table>
              {!loading && !operacion?.grupos.length && <p className="p-6 text-center text-sm text-slate-500">Todavía no hay grupos activos configurados.</p>}
            </div>
          </div>

          {!!operacion?.alumnos_prioritarios.length && <div className="dashboard-surface rounded-2xl border border-white/8 overflow-hidden">
            <button type="button" onClick={() => setMostrarAtencion(valor => !valor)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"><div><h2 className="font-bold text-white">{plural(operacion.alumnos_prioritarios.length, 'alumno requiere atención', 'alumnos requieren atención')}</h2><p className="text-xs text-slate-500">Información privada · {mostrarAtencion ? 'Ocultar' : 'Ver detalle'}</p></div><span className="text-slate-400">{mostrarAtencion ? '▲' : '▼'}</span></button>
            {mostrarAtencion && <div className="overflow-x-auto border-t border-white/8"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-white/3 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Alumno</th><th>Grupo / materia</th><th>Motivo</th><th>Faltas</th><th className="pr-5"></th></tr></thead><tbody className="divide-y divide-white/5">
              {operacion.alumnos_prioritarios.slice(0, 5).map(alumno => <tr key={`${alumno.carga_id}-${alumno.alumno_id}`} className="hover:bg-white/3"><td className="px-5 py-3 font-semibold text-white">{toTitleCase(alumno.nombre)}</td><td className="text-slate-400">{alumno.grupo}<span className="block text-xs text-slate-500">{alumno.materia}</span></td><td className={alumno.prioridad === 'ALTA' ? 'text-red-300' : 'text-amber-300'}>{alumno.motivos[0]}</td><td className="text-slate-300">{alumno.faltas}</td><td className="pr-5 text-right"><button onClick={() => navigate(`/docente/seguimiento/${alumno.carga_id}/alumno/${alumno.alumno_id}`)} className="text-xs font-semibold text-emerald-400">Ver ficha →</button></td></tr>)}
            </tbody></table></div>}
          </div>}
          {!loading && !operacion?.alumnos_prioritarios.length && <p className="dashboard-surface rounded-xl border border-white/8 px-4 py-3 text-sm text-slate-500">{operacion?.grupos?.length > 0 && gruposConMuestra.length === 0 ? 'Aún no hay suficientes clases registradas para evaluar riesgo.' : 'Sin alumnos que requieran atención.'}</p>}
        </div>}

      </div>
    </AdminLayout>
  );
}
