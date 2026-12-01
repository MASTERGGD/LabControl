import FechaHorario from '../../components/FechaHorario';
import { validarFechaHorario } from '../../utils/fechaHorario';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import AdminLayout from '../../components/AdminLayout';
import { useAuth } from '../../context/AuthContext';
import api from '../../hooks/useApi';
import GestionDisponibilidadLaboratorio from '../../components/GestionDisponibilidadLaboratorio';
import CuatrimestreSelect, { getCuatrimestreActual } from '../../components/CuatrimestreSelect';
import AutocompleteInput, { formatApiError } from '../../components/AutocompleteInput';
import SelectDark from '../../components/SelectDark';
import TimeGrid from '../../components/TimeGrid';
import { useTheme } from '../../context/ThemeContext';
import ReservacionesPuntualesModal from '../../components/ReservacionesPuntualesModal';

// ─── Constantes ───────────────────────────────────────────────────────────────

const DIAS_LABEL = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const DIAS_CORTO = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa'];
const formatearFechaReserva = fecha => {
  if (!fecha) return '';
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
};

const ESTADOS_CUMPLIMIENTO = [
  { value: 'IMPARTIDA', label: 'Impartida' },
  { value: 'NO_ASISTIO', label: 'No asistió' },
  { value: 'CANCELADA_TARDIA', label: 'Cancelada tarde' },
];

// Backgrounds por estado
const GRAD_SLOT = {
  MIO:         'rgba(79,70,229,0.28)',
  OCUPADO:     '#1e2d45',
  EN_DISPUTA:  'rgba(120,53,15,0.35)',
  YO_SOLICITE: 'rgba(124,45,18,0.30)',
};
const GRAD_SLOT_DAY = {
  MIO:         '#EFF6FF',
  OCUPADO:     '#F0F4FF',
  EN_DISPUTA:  '#FFFBEB',
  YO_SOLICITE: '#FFF7ED',
};
// Borde izquierdo de color según estado (coherente con la leyenda)
const BORDER_LEFT_COLOR = {
  MIO:         '#6366f1',
  OCUPADO:     '#3b82f6',
  EN_DISPUTA:  '#f59e0b',
  YO_SOLICITE: '#f97316',
};

// ─── Helpers de Requerimientos ───────────────────────────────────────────────

const REQ_ESTADO_STYLE = {
  PENDIENTE:      { bg:'rgba(234,179,8,0.10)',   border:'rgba(234,179,8,0.30)',   text:'#fde68a', label:'⏳ Pendiente' },
  CONFIRMADO:     { bg:'rgba(34,197,94,0.10)',   border:'rgba(34,197,94,0.30)',   text:'#86efac', label:'✅ Confirmado' },
  RECHAZADO:      { bg:'rgba(239,68,68,0.10)',   border:'rgba(239,68,68,0.30)',   text:'#fca5a5', label:'❌ Rechazado' },
  DOCENTE_PROVEE: { bg:'rgba(99,102,241,0.12)',  border:'rgba(99,102,241,0.35)',  text:'#c4b5fd', label:'💾 Docente provee' },
  RESUELTO_PARCIAL:{ bg:'rgba(14,165,233,0.10)', border:'rgba(14,165,233,0.30)', text:'#38bdf8', label:'✓ Atendido por recurso' },
  CANCELADO_RESERVACION:{ bg:'rgba(100,116,139,0.12)', border:'rgba(100,116,139,0.35)', text:'#94a3b8', label:'Cancelado: reservación cancelada' },
};
const REQ_ESTADO_CLASS = {
  PENDIENTE: 'text-amber-700 dark:text-amber-300',
  CONFIRMADO: 'text-emerald-700 dark:text-emerald-300',
  RECHAZADO: 'text-red-700 dark:text-red-300',
  DOCENTE_PROVEE: 'text-indigo-700 dark:text-indigo-300',
  RESUELTO_PARCIAL: 'text-sky-700 dark:text-sky-300',
  CANCELADO_RESERVACION: 'text-slate-600 dark:text-slate-400',
};

const REQ_ESTADO_TEXT_DAY = {
  PENDIENTE: '#92400e',
  CONFIRMADO: '#166534',
  RECHAZADO: '#991b1b',
  DOCENTE_PROVEE: '#3730a3',
  RESUELTO_PARCIAL: '#075985',
  CANCELADO_RESERVACION: '#475569',
};

function RequerimientoPanel({ req, esAdmin = false, onActualizado }) {
  const { themeKey } = useTheme();
  const isDay = themeKey === 'day';
  const colorEstado = estado => isDay
    ? (REQ_ESTADO_TEXT_DAY[estado] || REQ_ESTADO_TEXT_DAY.PENDIENTE)
    : (REQ_ESTADO_STYLE[estado] || REQ_ESTADO_STYLE.PENDIENTE).text;
  const [actual, setActual] = useState(req || {});
  const [notasItem, setNotasItem] = useState({});
  const [resolviendoItem, setResolviendoItem] = useState(null);
  useEffect(() => { setActual(req || {}); }, [req]);
  if (!req) return null;
  const items = Array.isArray(actual.items_detalle) && actual.items_detalle.length
    ? actual.items_detalle
    : (actual.items || []).map(item => ({ item, estado: 'PENDIENTE', nota_admin: null }));
  const style = REQ_ESTADO_STYLE[actual.estado] || REQ_ESTADO_STYLE.PENDIENTE;

  const resolverItem = async (index, estado) => {
    setResolviendoItem(index);
    try {
      const { data } = await api.put(`/horarios/requerimientos/${actual.id}/items/${index}/resolver`, {
        estado,
        nota_admin: notasItem[index]?.trim() || null,
      });
      setActual(data);
      onActualizado?.(data);
    } catch (err) {
      alert(err.response?.data?.detail || 'No se pudo responder el recurso.');
    } finally {
      setResolviendoItem(null);
    }
  };

  return (
    <div className="rounded-xl p-3 space-y-2" style={{ background: style.bg, border: `1px solid ${style.border}` }}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
          📋 Requerimientos de clase
        </p>
        <span className="text-xs px-2 py-0.5 rounded-full font-semibold" style={{ color: colorEstado(actual.estado), background: style.bg, border: `1px solid ${style.border}` }}>
          {actual.estado_label || style.label}
        </span>
      </div>
      {items.length > 0 && (
        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {items.map((item, index) => {
            const estadoItem = REQ_ESTADO_STYLE[item.estado] || REQ_ESTADO_STYLE.PENDIENTE;
            return (
              <div key={`${item.item}-${index}`} className="rounded-lg border p-2.5" style={{ background: 'var(--surface-panel)', borderColor: 'var(--surface-border)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{item.item}</span>
                  <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: colorEstado(item.estado), background: estadoItem.bg, border: `1px solid ${estadoItem.border}` }}>{estadoItem.label}</span>
                </div>
                {item.nota_admin && <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>Respuesta: {item.nota_admin}</p>}
                {esAdmin && item.estado === 'PENDIENTE' && (
                  <div className="mt-2 space-y-2">
                    <input value={notasItem[index] || ''} onChange={e => setNotasItem(value => ({ ...value, [index]: e.target.value }))} className="input-dark w-full text-xs" placeholder="Nota para este recurso (opcional)" />
                    <div className="grid grid-cols-3 gap-1.5">
                      <button disabled={resolviendoItem === index} onClick={() => resolverItem(index, 'CONFIRMADO')} className="rounded-md border px-2 py-1.5 text-[10px] font-semibold hover:brightness-95 disabled:opacity-50" style={{ background: 'var(--surface-panel-soft)', borderColor: 'var(--surface-border)', color: 'var(--text-primary)' }}>Confirmar</button>
                      <button disabled={resolviendoItem === index} onClick={() => resolverItem(index, 'DOCENTE_PROVEE')} className="rounded-md border px-2 py-1.5 text-[10px] font-semibold hover:brightness-95 disabled:opacity-50" style={{ background: 'var(--surface-panel-soft)', borderColor: 'var(--surface-border)', color: 'var(--text-primary)' }}>Docente provee</button>
                      <button disabled={resolviendoItem === index} onClick={() => resolverItem(index, 'RECHAZADO')} className="rounded-md border px-2 py-1.5 text-[10px] font-semibold hover:brightness-95 disabled:opacity-50" style={{ background: 'var(--surface-panel-soft)', borderColor: 'var(--surface-border)', color: 'var(--text-primary)' }}>No disponible</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {actual.descripcion && <p className="text-xs italic leading-relaxed" style={{ color: 'var(--text-secondary)' }}>"{actual.descripcion}"</p>}
      {actual.tiene_instalador && (
        <p className="text-xs flex items-center gap-1.5" style={{ color: colorEstado('DOCENTE_PROVEE') }}>
          <span>💾</span> El docente tiene el instalador disponible
        </p>
      )}
      {actual.urgente && (
        <p className="text-xs font-semibold flex items-center gap-1.5" style={{ color: colorEstado('RECHAZADO') }}>
          <span>🔴</span> URGENTE — menos de 3 días hábiles
        </p>
      )}
      {actual.nota_admin && (
        <div className="pt-1.5 border-t" style={{ borderColor: 'var(--surface-border)' }}>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Nota del administrador:</p>
          <p className="text-xs italic mt-0.5" style={{ color: 'var(--text-primary)' }}>"{actual.nota_admin}"</p>
        </div>
      )}
    </div>
  );
}

function BandejaRequerimientos({ laboratorioId, cuatrimestre, onActualizado, onAbrirReservacion, isDay }) {
  const [requerimientos, setRequerimientos] = useState([]);
  const [vista, setVista] = useState('PENDIENTE');
  const [expandida, setExpandida] = useState(false);
  const [notas, setNotas] = useState({});
  const [notaVisible, setNotaVisible] = useState(null);
  const [resolviendo, setResolviendo] = useState(null);
  const guardando = useRef(false);
  const [mensaje, setMensaje] = useState('');
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    if (!laboratorioId || !cuatrimestre) return;
    setCargando(true);
    try {
      const params = new URLSearchParams({
        laboratorio_id: String(laboratorioId),
        cuatrimestre,
        estado: 'TODOS',
      });
      const { data } = await api.get(`/horarios/requerimientos/pendientes?${params}`);
      setRequerimientos(Array.isArray(data) ? data : []);
    } catch {
      setRequerimientos([]);
    } finally {
      setCargando(false);
    }
  }, [laboratorioId, cuatrimestre]);

  useEffect(() => { cargar(); }, [cargar]);

  const filas = requerimientos.flatMap(req => {
    const items = req.items_detalle?.length
      ? req.items_detalle
      : (!req.items?.length && req.descripcion ? [{ item: 'Detalle adicional', estado: req.estado, nota_admin: req.nota_admin, esDescripcion: true }] : []);
    return items.map((item, itemIndex) => ({
      ...item,
      itemIndex,
      key: `${req.id}-${itemIndex}`,
      req,
    }));
  });
  const pendientes = filas
    .filter(fila => fila.estado === 'PENDIENTE')
    .sort((a, b) => Number(b.req.urgente) - Number(a.req.urgente)
      || (a.req.dias_anticipacion ?? 999) - (b.req.dias_anticipacion ?? 999)
      || String(a.req.hora_inicio || '').localeCompare(String(b.req.hora_inicio || '')));
  const historial = filas.filter(fila => fila.estado !== 'PENDIENTE');

  const aplicarRespuesta = actualizados => {
    setRequerimientos(prev => prev.map(req => {
      const actualizado = actualizados.find(item => item.id === req.id);
      return actualizado ? { ...req, ...actualizado } : req;
    }));
  };

  const resolverFila = async (fila, estado, nota = null) => {
    if (guardando.current) return;
    guardando.current = true;
    setMensaje('');
    setResolviendo(fila.key);
    try {
      const endpoint = fila.esDescripcion
        ? `/horarios/requerimientos/${fila.req.id}/resolver`
        : `/horarios/requerimientos/${fila.req.id}/items/${fila.itemIndex}/resolver`;
      const { data } = await api.put(endpoint, {
        estado,
        nota_admin: nota?.trim() || null,
      });
      aplicarRespuesta([data]);
      setMensaje('Recurso actualizado.');
      setNotaVisible(null);
      onActualizado?.();
    } catch (err) {
      alert(err.response?.data?.detail || 'No se pudo actualizar el recurso.');
    } finally {
      guardando.current = false;
      setResolviendo(null);
    }
  };

  const resolverLote = async (grupo, estado) => {
    const seleccion = grupo.filter(fila => !fila.esDescripcion);
    if (!seleccion.length || guardando.current) return;
    guardando.current = true;
    setMensaje('');
    setResolviendo(`lote-${grupo[0].item}`);
    try {
      const { data } = await api.put('/horarios/requerimientos/items/resolver-lote', {
        estado,
        items: seleccion.map(fila => ({ requerimiento_id: fila.req.id, item_index: fila.itemIndex })),
      });
      aplicarRespuesta(data.requerimientos);
      setMensaje(`${data.actualizados} recursos actualizados correctamente.`);
      onActualizado?.();
    } catch (err) {
      alert(err.response?.data?.detail || 'No se pudieron actualizar los recursos en lote.');
    } finally {
      guardando.current = false;
      setResolviendo(null);
    }
  };

  const gruposPendientes = Object.entries(pendientes.reduce((grupos, fila) => {
    (grupos[fila.item] ||= []).push(fila);
    return grupos;
  }, {}));

  const filaCompacta = fila => {
    const urgente = fila.req.urgente;
    const dias = fila.req.dias_anticipacion;
    const rechazando = notaVisible === fila.key;
    const estadoClase = REQ_ESTADO_CLASS[fila.estado] || REQ_ESTADO_CLASS.PENDIENTE;
    return (
      <div key={fila.key} className={`border-t px-3 py-2.5 first:border-t-0 ${isDay ? 'border-slate-200' : 'border-white/10'}`}>
        <div className="grid items-center gap-2 lg:grid-cols-[minmax(170px,1.1fr)_minmax(260px,2fr)_110px_auto]">
          <div className="min-w-0">
            <p className={`truncate text-xs font-semibold ${isDay ? 'text-slate-900' : 'text-white'}`}>{fila.item}</p>
            {fila.nota_admin && <p className="truncate text-[10px] text-slate-500" title={fila.nota_admin}>{fila.nota_admin}</p>}
          </div>
          <button type="button" onClick={() => onAbrirReservacion?.(fila.req.reservacion_id)} className="min-w-0 text-left">
            <p className={`truncate text-xs ${isDay ? 'text-slate-700' : 'text-slate-200'}`}>{fila.req.materia} · Grupo {fila.req.grupo || '—'}</p>
            <p className="truncate text-[10px] text-slate-500">{fila.req.docente_nombre} · {fila.req.dia_nombre} {fila.req.hora_inicio}–{fila.req.hora_fin}</p>
          </button>
          <div>
            {fila.estado === 'PENDIENTE' ? (
              <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${urgente ? 'bg-red-500/15 text-red-600 dark:text-red-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}>
                {urgente ? `Urgente · ${dias ?? 0} días` : dias != null ? `${dias} días` : 'Pendiente'}
              </span>
            ) : <span className={`text-[10px] font-semibold ${estadoClase}`}>{REQ_ESTADO_STYLE[fila.estado]?.label || fila.estado}</span>}
          </div>
          {fila.estado === 'PENDIENTE' && (
            <div className="flex flex-wrap justify-start gap-1 lg:justify-end">
              <button disabled={!!resolviendo} onClick={() => resolverFila(fila, 'CONFIRMADO')} className="rounded-md border border-slate-300 px-2 py-1.5 text-[10px] font-semibold text-slate-600 hover:border-emerald-500 hover:text-emerald-700 disabled:opacity-50 dark:border-white/15 dark:text-slate-300">Confirmar</button>
              <button disabled={!!resolviendo} onClick={() => resolverFila(fila, 'DOCENTE_PROVEE')} className="rounded-md border border-slate-300 px-2 py-1.5 text-[10px] font-semibold text-slate-600 hover:border-indigo-500 hover:text-indigo-700 disabled:opacity-50 dark:border-white/15 dark:text-slate-300">Docente provee</button>
              <button disabled={!!resolviendo} onClick={() => setNotaVisible(rechazando ? null : fila.key)} className="rounded-md border border-slate-300 px-2 py-1.5 text-[10px] font-semibold text-slate-600 hover:border-red-500 hover:text-red-700 disabled:opacity-50 dark:border-white/15 dark:text-slate-300">No disponible</button>
            </div>
          )}
        </div>
        {rechazando && (
          <div className="mt-2 flex flex-col gap-2 rounded-lg bg-red-500/[0.06] p-2 sm:flex-row">
            <input autoFocus value={notas[fila.key] || ''} onChange={e => setNotas(actual => ({ ...actual, [fila.key]: e.target.value }))} className="input-dark min-w-0 flex-1 text-xs" placeholder="Explica al docente por qué no está disponible" />
            <button disabled={!notas[fila.key]?.trim() || !!resolviendo} onClick={() => resolverFila(fila, 'RECHAZADO', notas[fila.key])} className="rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Confirmar no disponible</button>
            <button onClick={() => setNotaVisible(null)} className="px-2 text-xs text-slate-500">Cancelar</button>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="overflow-hidden rounded-2xl" style={{ background: isDay ? '#fff' : 'rgba(255,255,255,0.04)', border: `1px solid ${isDay ? '#E2E8F0' : 'rgba(255,255,255,0.09)'}` }}>
      <header className={`flex cursor-pointer flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${expandida ? 'border-b border-slate-200/20' : ''}`} onClick={() => setExpandida(value => !value)}>
        <div>
          <div className="flex items-center gap-2">
            <h2 className={`font-semibold ${isDay ? 'text-slate-900' : 'text-white'}`}>📋 Requerimientos de clase</h2>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${pendientes.length ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'}`}>{pendientes.length} recursos pendientes</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">{pendientes.filter(fila => fila.req.urgente).length} urgentes · abre la bandeja para gestionar excepciones.</p>
        </div>
        <button type="button" className="self-start rounded-lg border border-slate-500/20 px-3 py-1.5 text-xs font-semibold text-slate-500 sm:self-center">{expandida ? 'Ocultar' : 'Gestionar'} {expandida ? '▴' : '▾'}</button>
      </header>

      {(resolviendo || mensaje) && (
        <p role="status" aria-live="polite" className="px-4 py-2 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
          {resolviendo ? 'Guardando los requerimientos…' : mensaje}
        </p>
      )}
      {expandida && (
        <div>
          <div className="flex gap-1 border-b border-slate-500/15 px-3 py-2">
            {[['PENDIENTE', `Pendientes (${pendientes.length})`], ['HISTORIAL', `Historial (${historial.length})`]].map(([value, label]) => (
              <button key={value} type="button" onClick={() => setVista(value)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${vista === value ? 'bg-emerald-600 text-white' : 'text-slate-500'}`}>{label}</button>
            ))}
          </div>
          {vista === 'PENDIENTE' ? gruposPendientes.map(([nombre, grupo]) => (
            <div key={nombre} className="border-b border-slate-500/15 last:border-b-0">
              <div className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 ${isDay ? 'bg-slate-50' : 'bg-white/[0.025]'}`}>
                <p className={`text-xs font-bold ${isDay ? 'text-slate-800' : 'text-slate-200'}`}>{nombre} · {grupo.length} solicitud{grupo.length === 1 ? '' : 'es'}</p>
                {grupo.length > 1 && !grupo.some(fila => fila.esDescripcion) && (
                  <div className="flex gap-1.5">
                    <button disabled={!!resolviendo} onClick={() => resolverLote(grupo, 'CONFIRMADO')} className="rounded-md bg-emerald-600 px-2.5 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">{resolviendo === `lote-${nombre}` ? 'Procesando…' : 'Confirmar todas'}</button>
                    <button disabled={!!resolviendo} onClick={() => resolverLote(grupo, 'DOCENTE_PROVEE')} className="rounded-md bg-indigo-600 px-2.5 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">{resolviendo === `lote-${nombre}` ? 'Procesando…' : 'Docente provee todas'}</button>
                  </div>
                )}
              </div>
              {grupo.map(filaCompacta)}
            </div>
          )) : historial.map(filaCompacta)}
          {!cargando && !(vista === 'PENDIENTE' ? pendientes : historial).length && <p className="py-8 text-center text-sm text-slate-500">{vista === 'PENDIENTE' ? 'No hay recursos pendientes para este laboratorio y periodo.' : 'Todavía no hay recursos resueltos.'}</p>}
          {cargando && <p className="py-8 text-center text-sm text-slate-500">Cargando requerimientos…</p>}
        </div>
      )}
    </section>
  );
}

// ─── Modal: Reservar un slot libre ───────────────────────────────────────────

// Checkboxes de requerimientos rápidos
const CHECKS_REQ = [
  { key: 'proyector',  label: 'Proyector / pantalla',     icon: '📽️' },
  { key: 'internet',   label: 'Acceso a internet',         icon: '🌐' },
  { key: 'software',   label: 'Software específico',       icon: '💿' },
  { key: 'audio',      label: 'Micrófono / bocinas',       icon: '🔊' },
  { key: 'extensiones',label: 'Extensiones / contactos',   icon: '🔌' },
];

function esLaboratorioDePracticas(laboratorio) {
  const categoria = (laboratorio?.categoria || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const nombre = (laboratorio?.nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  return ['QUIMICA', 'AGROINDUSTRIA', 'AGROINDUSTRIAL'].includes(categoria)
    || /QUIM|AGROINDUSTR/.test(nombre);
}

function ModalReservar({ slot, cuatrimestre, laboratorio_id, laboratorio, onClose, onGuardado }) {
  const { usuario } = useAuth();
  const { themeKey } = useTheme();
  const isDay = themeKey === 'day';
  const esPracticas = esLaboratorioDePracticas(laboratorio);
  const [form, setForm] = useState({
    materia: '', carrera: '', cuatrimestre_materia: '', grupo: '', cuatrimestre,
  });
  const [materiaQuery, setMateriaQuery] = useState('');
  const [materiaInfo, setMateriaInfo]   = useState(null);
  const [checks, setChecks]             = useState({});
  const [notaReq, setNotaReq]           = useState('');
  const [materialesPractica, setMaterialesPractica] = useState('');
  const [seguridadPractica, setSeguridadPractica] = useState('');
  const [tieneInstalador, setTieneInstalador] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');
  const [soloUnaFecha, setSoloUnaFecha] = useState(false);
  const [fechaActividad, setFechaActividad] = useState('');
  const errorFecha = soloUnaFecha ? validarFechaHorario(fechaActividad, slot.dia_semana) : '';

  const seleccionarMateria = (m) => {
    setMateriaQuery(m.label || m.nombre || '');
    setMateriaInfo(m);
    setForm(f => ({
      ...f,
      materia:              m.nombre || '',
      carrera:              m.carrera || '',
      cuatrimestre_materia: m.cuatrimestre_oficial ? String(m.cuatrimestre_oficial) : '',
    }));
  };

  const toggleCheck = (key) => setChecks(c => ({ ...c, [key]: !c[key] }));
  const hayReqs = esPracticas
    ? materialesPractica.trim() || seguridadPractica.trim()
    : CHECKS_REQ.some(c => checks[c.key]) || notaReq.trim();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (errorFecha) { setError(errorFecha); return; }
    if (!materiaInfo) { setError('Selecciona una materia del catálogo académico.'); return; }
    if (soloUnaFecha && !fechaActividad) { setError('Selecciona la fecha de la sesión.'); return; }
    setSaving(true); setError('');
    const reqItems = esPracticas
      ? [
          ...(materialesPractica.trim() ? ['Materiales, reactivos o equipo para la práctica'] : []),
          ...(seguridadPractica.trim() ? ['Seguridad y equipo de protección'] : []),
        ]
      : CHECKS_REQ.filter(c => checks[c.key]).map(c => c.label);
    const reqDescripcion = esPracticas
      ? [
          materialesPractica.trim() && `Materiales/reactivos/equipo: ${materialesPractica.trim()}`,
          seguridadPractica.trim() && `Seguridad/EPP: ${seguridadPractica.trim()}`,
        ].filter(Boolean).join('\n')
      : notaReq.trim();
    try {
      await api.post('/horarios/reservaciones', {
        horario_id:           slot.horario_id,
        laboratorio_id:       laboratorio_id,
        docente_id:           usuario.id,
        materia:              form.materia,
        carrera:              form.carrera   || undefined,
        cuatrimestre:         form.cuatrimestre,
        cuatrimestre_materia: form.cuatrimestre_materia || undefined,
        grupo:                form.grupo,
        fecha_actividad:      soloUnaFecha ? fechaActividad : undefined,
        req_items:            reqItems.length ? reqItems : undefined,
        req_descripcion:      reqDescripcion || undefined,
        req_tiene_instalador: !esPracticas && checks.software ? tieneInstalador : undefined,
      });
      onGuardado(); onClose();
    } catch (err) {
      setError(formatApiError(err, 'Error al reservar'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="glass w-full max-w-2xl rounded-2xl overflow-hidden shadow-xl" style={{ animation:'fadeUp .2s ease' }}>
        <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom:'1px solid rgba(255,255,255,0.06)' }}>
          <div>
            <h2 className="font-semibold text-white">Reservar horario</h2>
            <p className="text-sm text-slate-400 mt-0.5">
              {DIAS_LABEL[slot.dia_semana]} · {slot.hora_inicio} – {slot.hora_fin}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-2xl leading-none transition-colors">×</button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 md:p-6 space-y-4 max-h-[88vh] overflow-y-auto">
          <div className="rounded-xl border border-slate-700 p-3">
            <label className="flex items-start gap-2 text-sm text-slate-300"><input type="checkbox" checked={soloUnaFecha} onChange={e => { setSoloUnaFecha(e.target.checked); setFechaActividad(''); }} className="mt-1"/><span><b>Reservar para una sola fecha</b><span className="mt-0.5 block text-xs text-slate-500">El horario se aparta solo para la fecha indicada; no se repite cada semana del cuatrimestre.</span></span></label>
            {soloUnaFecha && <FechaHorario value={fechaActividad} onChange={fecha => { setFechaActividad(fecha); setError(''); }} diaSemana={slot.dia_semana} />}
          </div>
          {/* Materia */}
          <div>
            <label className="block text-xs text-slate-400 uppercase tracking-wide font-medium mb-1.5">
              Materia <span className="text-red-400">*</span>
              <span className="text-slate-600 normal-case font-normal ml-1">(escribe para buscar del catálogo)</span>
            </label>
            <AutocompleteInput
              endpoint="/catalogo/materias/buscar"
              placeholder="Ej. Bases de Datos, Inglés…"
              value={materiaQuery}
              onChange={(txt) => {
                setMateriaQuery(txt);
                setMateriaInfo(null);
                setForm(f => ({ ...f, materia: txt, carrera: '', cuatrimestre_materia: '' }));
              }}
              onSelect={seleccionarMateria}
              renderItem={(m) => (
                <div>
                  <p className="font-medium leading-tight">{m.nombre}</p>
                  {(m.carrera || m.cuatrimestre_oficial) && (
                    <p className="text-xs text-slate-500 leading-tight">
                      {[m.carrera, m.cuatrimestre_oficial ? `${m.cuatrimestre_oficial}° cuat.` : ''].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
              )}
            />
            {/* Contexto académico autocompletado */}
            {materiaInfo && (materiaInfo.carrera || materiaInfo.cuatrimestre_oficial) && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {materiaInfo.carrera && (
                  <span className="text-xs bg-blue-900/50 text-blue-300 border border-blue-700/50 px-2 py-0.5 rounded-full font-medium">
                    🎓 {materiaInfo.carrera}
                  </span>
                )}
                {materiaInfo.cuatrimestre_oficial && (
                  <span className="text-xs bg-purple-900/50 text-purple-300 border border-purple-700/50 px-2 py-0.5 rounded-full font-medium">
                    {materiaInfo.cuatrimestre_oficial}° cuatrimestre
                  </span>
                )}
              </div>
            )}
            {!materiaInfo && form.materia && (
              <p className="text-xs text-amber-500 mt-1">⚠️ Selecciona una opción del catálogo para registrar la identidad académica.</p>
            )}
            <input type="text" required className="sr-only" value={form.materia} readOnly tabIndex={-1} />
          </div>

          {/* Grupo */}
          <div>
            <label className="block text-xs text-slate-400 uppercase tracking-wide font-medium mb-1.5">
              Grupo <span className="text-red-400">*</span>
            </label>
            <input required type="text" placeholder="Ej. A, B, C…"
              value={form.grupo} onChange={e => setForm({...form, grupo: e.target.value})}
              className="input-dark w-full"
            />
          </div>

          {/* ── Requerimientos ── */}
          <div className="rounded-xl p-4 space-y-3" style={{ background:'rgba(30,41,59,0.6)', border:'1px solid rgba(255,255,255,0.07)' }}>
            <p className={`text-xs uppercase tracking-wide font-semibold flex items-center gap-1.5 ${isDay ? 'text-slate-700' : 'text-slate-400'}`}>
              {esPracticas ? 'Preparación de la práctica en laboratorio' : 'Requerimientos para la clase'}
              <span className={`${isDay ? 'text-slate-500' : 'text-slate-600'} normal-case font-normal`}>(opcional)</span>
            </p>
            {esPracticas ? <>
              <p className={`text-xs ${isDay ? 'text-slate-600' : 'text-slate-400'}`}>
                Indica qué debe preparar el laboratorio: materiales, reactivos, equipo y seguridad. La asistencia y el consumo real se registran después en Prácticas y reportes.
              </p>
              <div className="grid gap-3 md:grid-cols-2">
              <label className={`block text-xs font-medium ${isDay ? 'text-slate-700' : 'text-slate-300'}`}>Materiales, reactivos y equipo
              <textarea rows={4} value={materialesPractica} onChange={e => setMaterialesPractica(e.target.value)}
                placeholder="Materiales, reactivos y equipo. Ej.: 4 matraces de 250 ml, 20 ml de reactivo por mesa…"
                className="input-dark mt-1 w-full text-sm resize-y" />
              </label>
              <label className={`block text-xs font-medium ${isDay ? 'text-slate-700' : 'text-slate-300'}`}>Seguridad y equipo de protección
              <textarea rows={4} value={seguridadPractica} onChange={e => setSeguridadPractica(e.target.value)}
                placeholder="Indicaciones de seguridad o EPP: bata, guantes, lentes, manejo especial…"
                className="input-dark mt-1 w-full text-sm resize-y" />
              </label>
              </div>
            </> : <>
            <div className="grid grid-cols-2 gap-2">
              {CHECKS_REQ.map(c => (
                <label key={c.key}
                  className="flex items-center gap-2 cursor-pointer rounded-lg px-3 py-2 transition-colors select-none"
                  style={{
                    background: checks[c.key] ? 'rgba(59,130,246,0.18)' : 'rgba(15,23,42,0.5)',
                    border: `1px solid ${checks[c.key] ? 'rgba(59,130,246,0.4)' : 'rgba(255,255,255,0.06)'}`,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={!!checks[c.key]}
                    onChange={() => toggleCheck(c.key)}
                    className="accent-blue-500 w-3.5 h-3.5 shrink-0"
                  />
                  <span className="text-xs">{c.icon}</span>
                  <span className="text-xs text-slate-300 leading-tight">{c.label}</span>
                </label>
              ))}
            </div>
            <textarea
              rows={2}
              placeholder="Detalle adicional… ej. 'Necesito MATLAB R2024 instalado'"
              value={notaReq}
              onChange={e => setNotaReq(e.target.value)}
              className="input-dark w-full text-sm resize-none"
              style={{ minHeight: '56px' }}
            />

            {/* Toggle instalador — aparece solo si marcó Software específico */}
            {checks.software && (
              <label className="flex items-center gap-3 cursor-pointer rounded-xl px-4 py-3 transition-colors select-none"
                style={{ background: tieneInstalador ? 'rgba(234,179,8,0.12)' : 'rgba(15,23,42,0.5)', border: `1px solid ${tieneInstalador ? 'rgba(234,179,8,0.4)' : 'rgba(255,255,255,0.08)'}` }}>
                <input type="checkbox" checked={tieneInstalador} onChange={() => setTieneInstalador(v => !v)}
                  className="accent-yellow-400 w-4 h-4 shrink-0" />
                <div>
                  <p className="text-sm text-slate-200 font-medium">💾 Tengo el instalador disponible</p>
                  <p className="text-xs text-slate-500 leading-tight mt-0.5">Puedo compartirlo con el administrador del laboratorio</p>
                </div>
              </label>
            )}
            </>}

            {/* Aviso urgencia visual */}
            {hayReqs && (
              <p className={`text-xs flex items-center gap-1.5 px-3 py-2 rounded-lg ${isDay ? 'bg-amber-50 text-amber-900 border border-amber-200' : 'bg-amber-950/30 text-amber-200 border border-amber-900/40'}`}>
                {esPracticas ? 'La solicitud se marcará como urgente porque faltan menos de 3 días hábiles.' : <>Si la clase es en menos de 3 días hábiles, el sistema marcará la solicitud como <strong>urgente</strong>.</>}
              </p>
            )}
          </div>

          {error && <p className="text-sm text-red-400 bg-red-950/50 border border-red-800/50 rounded-xl px-3 py-2">{error}</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="btn-ghost flex-1 py-2.5 text-sm">Cancelar</button>
            <button type="submit" disabled={saving || Boolean(errorFecha) || (soloUnaFecha && !fechaActividad)}
              className="flex-1 py-2.5 text-sm font-semibold rounded-xl text-white disabled:opacity-50 transition-all"
              style={{ background:'#007A53', boxShadow:'none' }}>
              {saving ? 'Reservando…' : 'Reservar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Modal: Ver mi reservación ────────────────────────────────────────────────

function ModalMiReservacion({ slot, onClose, onCancelada, onGuardado, esAdmin, requiereMotivoCancelacion = esAdmin }) {
  const [cancelando, setCancelando] = useState(false);
  const [cediendo,   setCediendo]   = useState(false);
  const [confirmar,  setConfirmar]  = useState(false);
  const [motivoCancelacion, setMotivoCancelacion] = useState('');
  const [error,      setError]      = useState('');
  const [estadoCumplimiento, setEstadoCumplimiento] = useState('');
  const [motivoCumplimiento, setMotivoCumplimiento] = useState('');
  const [marcando, setMarcando] = useState(false);
  const [motivoAutorizacion, setMotivoAutorizacion] = useState('');
  const [autorizando, setAutorizando] = useState(false);
  const r = slot.reservacion;
  const haySolicitud = slot.solicitudes_n > 0;

  const handleCancelar = async () => {
    setCancelando(true); setError('');
    try {
      await api.delete(`/horarios/reservaciones/${r.id}`, { data: { motivo: motivoCancelacion.trim() || undefined } });
      onCancelada();
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Error al cancelar');
    } finally {
      setCancelando(false);
    }
  };

  const handleCeder = async () => {
    setCediendo(true); setError('');
    try {
      await api.post(`/horarios/reservaciones/${r.id}/ceder`);
      onCancelada(); // recarga grid
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Error al ceder el espacio');
    } finally {
      setCediendo(false);
    }
  };

  const handleMarcarEstado = async () => {
    setMarcando(true); setError('');
    try {
      await api.post(`/horarios/reservaciones/${r.id}/marcar-estado`, {
        estado: estadoCumplimiento,
        motivo: motivoCumplimiento.trim() || undefined,
      });
      onGuardado();
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Error al marcar estado');
    } finally {
      setMarcando(false);
    }
  };

  const handleAutorizar = async () => {
    if (motivoAutorizacion.trim().length < 5) return;
    setAutorizando(true); setError('');
    try {
      await api.post(`/horarios/reservaciones/${r.id}/autorizar-dia-no-lectivo`, { motivo: motivoAutorizacion.trim() });
      onGuardado(); onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'No se pudo autorizar la actividad');
    } finally { setAutorizando(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6">
      <div className="glass flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl shadow-glass" style={{ animation:'fadeUp .2s ease' }}>
        <div className="flex shrink-0 items-center justify-between px-5 py-4 sm:px-7" style={{ borderBottom:'1px solid rgba(255,255,255,0.06)' }}>
          <div>
            <h2 className="font-semibold text-white">{esAdmin ? 'Detalle de la reservación' : 'Mi reservación'}</h2>
            <p className="text-sm text-slate-400">{DIAS_LABEL[slot.dia_semana]} · {slot.hora_inicio} – {slot.hora_fin}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-2xl leading-none transition-colors">×</button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4 sm:space-y-5 sm:p-7">
          <div className="glass-sm rounded-xl p-4 space-y-2 text-sm" style={{ border:'1px solid rgba(59,130,246,0.2)' }}>
            <p><span className="text-slate-400">Tipo:</span> <span className="font-semibold text-white ml-2">{(r.tipo_actividad || 'CLASE').replaceAll('_', ' ')}</span></p>
            <p><span className="text-slate-400">Docente:</span> <span className="font-semibold text-white ml-2">{r.docente_nombre || '—'}</span></p>
            <p><span className="text-slate-400">Laboratorio:</span> <span className="text-slate-200 ml-2">{r.laboratorio_nombre || '—'}</span></p>
            <p><span className="text-slate-400">Frecuencia:</span> <span className="font-medium text-slate-200 ml-2">{r.fecha_actividad ? `Sesión única · ${formatearFechaReserva(r.fecha_actividad)}` : `Recurrente · cada ${DIAS_LABEL[slot.dia_semana]?.toLocaleLowerCase('es-MX')}`}</span></p>
            {r.fecha_actividad && <p><span className="text-slate-400">Fecha:</span> <span className="text-slate-200 ml-2">{r.fecha_actividad}</span></p>}
            <p><span className="text-slate-400">Materia:</span> <span className="font-semibold text-white ml-2">{r.materia}</span></p>
            {(r.carrera || r.cuatrimestre_materia) && (
              <div className="flex flex-wrap gap-1.5 ml-1">
                {r.carrera && (
                  <span className="text-xs bg-blue-900/50 text-blue-300 border border-blue-700/50 px-2 py-0.5 rounded-full font-medium">
                    🎓 {r.carrera}
                  </span>
                )}
                {r.cuatrimestre_materia && (
                  <span className="text-xs bg-purple-900/50 text-purple-300 border border-purple-700/50 px-2 py-0.5 rounded-full font-medium">
                    {r.cuatrimestre_materia}° cuatrimestre
                  </span>
                )}
              </div>
            )}
            <p><span className="text-slate-400">Grupo:</span> <span className="text-slate-200 ml-2">{r.grupo}</span></p>
            <p><span className="text-slate-400">Cuatrimestre:</span> <span className="text-slate-200 ml-2">{r.cuatrimestre}</span></p>
          </div>

          {esAdmin && r.estado === 'PENDIENTE_AUTORIZACION' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
              <div><p className="text-sm font-semibold text-amber-300">Actividad en día no lectivo</p><p className="mt-1 text-xs text-slate-400">Autoriza únicamente si corresponde a una actividad institucional válida.</p></div>
              <textarea rows={2} value={motivoAutorizacion} onChange={e => setMotivoAutorizacion(e.target.value)} className="input-dark w-full" placeholder="Motivo y fundamento de la autorización" />
              <button type="button" disabled={autorizando || motivoAutorizacion.trim().length < 5} onClick={handleAutorizar} className="w-full rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{autorizando ? 'Autorizando…' : 'Autorizar uso excepcional'}</button>
            </div>
          )}

          {/* Requerimientos registrados (nuevo modelo) */}
          {r.requerimiento && <RequerimientoPanel req={r.requerimiento} esAdmin={esAdmin} />}

          {esAdmin && r.estado !== 'IMPARTIDA' && (
            <div className="rounded-xl p-4 space-y-3" style={{ background:'rgba(15,23,42,0.65)', border:'1px solid rgba(255,255,255,0.08)' }}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">Cumplimiento docente</p>
                  <p className="text-xs text-slate-500 mt-0.5">Registra el resultado de este turno</p>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full border border-white/10 text-slate-400">{r.estado}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {ESTADOS_CUMPLIMIENTO.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setEstadoCumplimiento(opt.value)}
                    className={`rounded-lg border py-2 text-xs font-semibold transition-all ${estadoCumplimiento === opt.value ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/15 dark:bg-emerald-500/15 dark:text-emerald-200' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 dark:border-white/15 dark:bg-white/5 dark:text-slate-200'}`}>
                    {opt.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={motivoCumplimiento}
                onChange={e => setMotivoCumplimiento(e.target.value)}
                placeholder="Nota opcional"
                className="input-dark w-full text-sm resize-none"
              />
              <button
                type="button"
                onClick={handleMarcarEstado}
                disabled={marcando || !estadoCumplimiento}
                className="w-full py-2.5 rounded-xl text-sm font-semibold transition-all disabled:opacity-50"
                style={{ background:'#059669', color:'#fff' }}>
                {marcando ? 'Guardando...' : 'Guardar cumplimiento'}
              </button>
            </div>
          )}

          {/* ── Solicitud pendiente ── */}
          {haySolicitud && (
            <div className="rounded-xl p-4 space-y-3" style={{ background:'rgba(120,53,15,0.35)', border:'1px solid rgba(245,158,11,0.35)' }}>
              <p className="text-amber-300 font-semibold text-sm flex items-center gap-2">
                <span>📩</span>
                {slot.solicitudes_n} docente{slot.solicitudes_n > 1 ? 's' : ''} solicita{slot.solicitudes_n > 1 ? 'n' : ''} este espacio
              </p>
              <p className="text-xs text-slate-400">
                Puedes ceder el espacio directamente al solicitante, o mantener tu reservación.
              </p>
              <button
                onClick={handleCeder}
                disabled={cediendo || cancelando}
                className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-50"
                style={{ background:'linear-gradient(135deg,#059669,#047857)' }}>
                {cediendo ? 'Cediendo espacio…' : '✓ Ceder espacio al solicitante'}
              </button>
            </div>
          )}

          {error && <p className="text-sm text-red-400 bg-red-950/50 border border-red-800/50 rounded-xl px-3 py-2">{error}</p>}

          {/* ── Liberar (cancelar) ── */}
          {!confirmar ? (
            <button onClick={() => setConfirmar(true)}
              disabled={cediendo}
              className="w-full py-2.5 rounded-xl text-sm font-medium transition-all text-red-400 hover:text-red-300 disabled:opacity-40"
              style={{ border:'1px solid rgba(239,68,68,0.3)', background:'rgba(239,68,68,0.06)' }}>
              🗑 {haySolicitud ? 'Rechazar solicitud y liberar horario' : 'Liberar este horario'}
            </button>
          ) : (
            <div className="glass-sm rounded-xl p-4 space-y-3" style={{ border:'1px solid rgba(239,68,68,0.25)' }}>
              <p className="text-sm text-slate-300 text-center">
                {haySolicitud
                  ? '¿Rechazar la solicitud y liberar el horario? El solicitante no obtendrá el espacio.'
                  : '¿Confirmar liberación del horario?'}
              </p>
              <textarea rows={2} maxLength={300} value={motivoCancelacion} onChange={e => setMotivoCancelacion(e.target.value)}
                className="input-dark w-full text-sm" placeholder={requiereMotivoCancelacion ? 'Motivo obligatorio (mínimo 5 caracteres)' : 'Motivo (opcional)'} />
              <div className="flex gap-2">
                <button onClick={() => setConfirmar(false)} className="btn-ghost flex-1 py-2 text-sm">No, mantener</button>
                <button onClick={handleCancelar} disabled={cancelando || (requiereMotivoCancelacion && motivoCancelacion.trim().length < 5)}
                  className="flex-1 py-2 text-sm font-semibold rounded-xl text-white disabled:opacity-50 transition-all"
                  style={{ background:'linear-gradient(135deg,#ef4444,#dc2626)' }}>
                  {cancelando ? 'Liberando…' : 'Sí, liberar'}
                </button>
              </div>
            </div>
          )}
          <button onClick={onClose} className="btn-ghost w-full py-2 text-sm">Cerrar</button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal: Solicitar slot ocupado ────────────────────────────────────────────

function ModalSolicitar({ slot, onClose, onSolicitado }) {
  const r = slot.reservacion;
  const [form, setForm]               = useState({ materia: '', grupo: '', motivo: '' });
  const [materiaQuery, setMateriaQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const seleccionarMateria = (m) => {
    setMateriaQuery(m.nombre || '');
    setForm(f => ({ ...f, materia: m.nombre || '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post(`/horarios/reservaciones/${r.id}/solicitar`, form);
      onSolicitado();
      onClose();
    } catch (err) {
      setError(formatApiError(err, 'Error al enviar solicitud'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="glass w-full max-w-md rounded-2xl overflow-hidden shadow-glass" style={{ animation:'fadeUp .2s ease' }}>
        <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom:'1px solid rgba(255,255,255,0.06)' }}>
          <div>
            <h2 className="font-semibold text-white">Solicitar horario</h2>
            <p className="text-sm text-slate-400">{DIAS_LABEL[slot.dia_semana]} · {slot.hora_inicio} – {slot.hora_fin}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-2xl leading-none transition-colors">×</button>
        </div>
        <div className="p-5 space-y-4">
          {/* Info del dueño actual */}
          <div className="glass-sm rounded-xl p-3 text-sm" style={{ border:'1px solid rgba(239,68,68,0.2)' }}>
            <p className="text-slate-500 mb-1">Actualmente ocupado por:</p>
            <p className="font-semibold text-white">{r.docente_nombre}</p>
            <p className="text-slate-400">{r.materia} · {r.grupo}</p>
            {slot.solicitudes_n > 0 && (
              <p className="text-amber-400 text-xs mt-1">⚠️ {slot.solicitudes_n} solicitud(es) pendiente(s)</p>
            )}
          </div>
          <p className="text-sm text-slate-400">
            Al enviar esta solicitud, el administrador del laboratorio revisará el caso y decidirá si el horario puede ser reasignado.
          </p>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 uppercase tracking-wide font-medium mb-1.5">
                Tu materia <span className="text-red-400">*</span>
                <span className="text-slate-600 normal-case font-normal ml-1">(escribe para buscar)</span>
              </label>
              <AutocompleteInput
                endpoint="/catalogo/materias/buscar"
                placeholder="Ej. Minería de Datos…"
                value={materiaQuery}
                onChange={(txt) => { setMateriaQuery(txt); setForm(f => ({ ...f, materia: txt })); }}
                onSelect={seleccionarMateria}
                renderItem={(m) => (
                  <div>
                    <p className="font-medium leading-tight">{m.nombre}</p>
                    {m.cuatrimestre_oficial && (
                      <p className="text-xs text-slate-500">{m.cuatrimestre_oficial}º cuatrimestre</p>
                    )}
                  </div>
                )}
              />
              <input type="text" required className="sr-only" value={form.materia} readOnly tabIndex={-1} />
            </div>
            <div>
              <label className="block text-xs text-slate-400 uppercase tracking-wide font-medium mb-1.5">Tu grupo <span className="text-red-400">*</span></label>
              <input required type="text" placeholder="Ej. TIeID-5to. A"
                value={form.grupo} onChange={e => setForm({...form, grupo: e.target.value})}
                className="input-dark w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 uppercase tracking-wide font-medium mb-1.5">Motivo (opcional)</label>
              <textarea rows={2} placeholder="¿Por qué necesitas este horario en particular?"
                value={form.motivo} onChange={e => setForm({...form, motivo: e.target.value})}
                className="input-dark resize-none w-full"
              />
            </div>
            {error && <p className="text-sm text-red-400 bg-red-950/50 border border-red-800/50 rounded-xl px-3 py-2">{error}</p>}
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={onClose} className="btn-ghost flex-1 py-2.5 text-sm">Cancelar</button>
              <button type="submit" disabled={saving}
                className="flex-1 py-2.5 text-sm font-semibold rounded-xl text-white disabled:opacity-50 transition-all"
                style={{ background:'linear-gradient(135deg,#ea580c,#c2410c)', boxShadow:'0 0 16px rgba(234,88,12,.25)' }}>
                {saving ? 'Enviando…' : '📩 Enviar solicitud'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

// ─── Modal: Retiro de mi solicitud ────────────────────────────────────────────

function ModalYoSolicite({ slot, onClose, onRetirado }) {
  const [retirando, setRetirando] = useState(false);
  const [error,     setError]     = useState('');
  const r = slot.reservacion;

  const handleRetirar = async () => {
    setRetirando(true); setError('');
    try {
      await api.delete(`/horarios/reservaciones/${r.id}/solicitar`);
      onRetirado();
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Error al retirar');
    } finally {
      setRetirando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="glass w-full max-w-sm rounded-2xl overflow-hidden shadow-glass" style={{ animation:'fadeUp .2s ease' }}>
        <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom:'1px solid rgba(255,255,255,0.06)' }}>
          <h2 className="font-semibold text-white">Mi solicitud pendiente</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-2xl leading-none transition-colors">×</button>
        </div>
        <div className="p-5 space-y-3">
          <div className="glass-sm rounded-xl p-4 text-sm space-y-1" style={{ border:'1px solid rgba(245,158,11,0.25)' }}>
            <p className="font-semibold text-amber-400">En espera de resolución del administrador</p>
            <p className="text-slate-300">{DIAS_LABEL[slot.dia_semana]} · {slot.hora_inicio} – {slot.hora_fin}</p>
            <p className="text-slate-500 text-xs mt-1">Actualmente de: {r.docente_nombre} ({r.materia})</p>
          </div>
          {error && <p className="text-sm text-red-400 bg-red-950/50 border border-red-800/50 rounded-xl px-3 py-2">{error}</p>}
          <div className="flex gap-2">
            <button onClick={onClose} className="btn-ghost flex-1 py-2.5 text-sm">Cerrar</button>
            <button onClick={handleRetirar} disabled={retirando}
              className="flex-1 py-2.5 text-sm font-semibold rounded-xl text-white disabled:opacity-50 transition-all"
              style={{ border:'1px solid rgba(239,68,68,0.4)', background:'rgba(239,68,68,0.1)', color:'#fca5a5' }}>
              {retirando ? 'Retirando…' : 'Retirar solicitud'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Panel de Conflictos (solo admins) ───────────────────────────────────────

function PanelConflictos({ laboratorio_id, onResuelto }) {
  const [conflictos, setConflictos] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [resolviendo, setResolviendo] = useState(null);
  const [notas, setNotas]           = useState('');

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const params = laboratorio_id ? `?laboratorio_id=${laboratorio_id}` : '';
      const res = await api.get(`/horarios/conflictos${params}`);
      setConflictos(res.data);
    } catch { setConflictos([]); }
    finally { setLoading(false); }
  }, [laboratorio_id]);

  useEffect(() => { cargar(); }, [cargar]);

  const resolver = async (solicitud_id, decision) => {
    try {
      await api.put(`/horarios/conflictos/${solicitud_id}/resolver`, { decision, notas });
      setResolviendo(null);
      setNotas('');
      cargar();
      onResuelto();
    } catch (err) {
      alert(err.response?.data?.detail || 'Error al resolver');
    }
  };

  if (loading) return <div className="text-center py-6 text-slate-400 text-sm">Cargando conflictos…</div>;
  if (conflictos.length === 0) return (
    <div className="text-center py-8 text-slate-400">
      <span className="text-3xl block mb-2">✅</span>
      <p className="text-sm">Sin conflictos pendientes</p>
    </div>
  );

  return (
    <div className="space-y-4">
      {conflictos.map(c => (
        <div key={c.solicitud_id} className="glass-sm rounded-2xl overflow-hidden"
          style={{ border:'1px solid rgba(245,158,11,0.2)' }}>
          {/* Encabezado */}
          <div className="px-4 py-3 flex items-center gap-2"
            style={{ background:'rgba(245,158,11,0.07)', borderBottom:'1px solid rgba(245,158,11,0.15)' }}>
            <span className="text-lg">⚠️</span>
            <div>
              <p className="font-semibold text-amber-300 text-sm">{c.dia_nombre} · {c.hora_inicio}–{c.hora_fin}</p>
              <p className="text-xs text-amber-500">{c.laboratorio}</p>
            </div>
          </div>
          {/* Comparación lado a lado */}
          <div className="grid grid-cols-2" style={{ borderBottom:'1px solid rgba(255,255,255,0.05)' }}>
            <div className="p-4" style={{ borderRight:'1px solid rgba(255,255,255,0.05)' }}>
              <p className="text-xs text-slate-500 font-medium mb-1 uppercase tracking-wide">Tiene el slot</p>
              <p className="font-semibold text-white text-sm">{c.docente_original_nombre}</p>
              <p className="text-xs text-slate-400 mt-0.5">{c.materia_original}</p>
              <p className="text-xs text-slate-500">{c.grupo_original}</p>
            </div>
            <div className="p-4">
              <p className="text-xs text-orange-400 font-medium mb-1 uppercase tracking-wide">Lo solicita</p>
              <p className="font-semibold text-white text-sm">{c.solicitante_nombre}</p>
              <p className="text-xs text-slate-400 mt-0.5">{c.materia_solicitada}</p>
              <p className="text-xs text-slate-500">{c.grupo_solicitado}</p>
            </div>
          </div>
          {c.motivo && (
            <div className="px-4 py-2 text-xs text-slate-500 italic"
              style={{ borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
              Motivo: "{c.motivo}"
            </div>
          )}
          {/* Acciones */}
          {resolviendo === c.solicitud_id ? (
            <div className="px-4 py-3 space-y-2">
              <textarea rows={2} placeholder="Notas para los docentes (opcional)…"
                value={notas} onChange={e => setNotas(e.target.value)}
                className="input-dark resize-none w-full text-sm"
              />
              <div className="flex gap-2">
                <button onClick={() => { setResolviendo(null); setNotas(''); }}
                  className="btn-ghost flex-1 py-2 text-xs">Cancelar</button>
                <button onClick={() => resolver(c.solicitud_id, 'RECHAZAR')}
                  className="flex-1 py-2 rounded-xl text-xs font-medium text-slate-300 transition-all"
                  style={{ background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)' }}>
                  ✗ Mantener original
                </button>
                <button onClick={() => resolver(c.solicitud_id, 'APROBAR')}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold text-white transition-all"
                  style={{ background:'linear-gradient(135deg,#10b981,#059669)', boxShadow:'0 0 12px rgba(16,185,129,.2)' }}>
                  ✓ Transferir slot
                </button>
              </div>
            </div>
          ) : (
            <div className="px-4 py-3">
              <button onClick={() => setResolviendo(c.solicitud_id)}
                className="btn-blue w-full py-2 text-sm font-medium">
                Resolver conflicto
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Grid semanal ─────────────────────────────────────────────────────────────

function GridSemanal({ slots, onSlotClick, isDay = false }) {
  const horas       = [...new Set(slots.map(s => s.hora_inicio))].sort();
  const dias        = [...new Set(slots.map(s => s.dia_semana))].sort();
  const idx         = {};
  // horaFinMap: primer slot encontrado para cada hora_inicio
  const horaFinMap  = {};
  slots.forEach(s => {
    idx[`${s.dia_semana}-${s.hora_inicio}`] = s;
    if (!horaFinMap[s.hora_inicio] || s.hora_fin < horaFinMap[s.hora_inicio]) {
      horaFinMap[s.hora_inicio] = s.hora_fin;
    }
  });

  return (
    <TimeGrid
      dias={dias}
      horas={horas}
      horaFinMap={horaFinMap}
      showBreak={false}
      renderCell={(dia, hora) => {
        const slot = idx[`${dia}-${hora}`];

        /* Sin dato en este cruce */
        if (!slot) {
          return (
            <div className="h-full rounded-lg"
              style={{ background: isDay ? '#F8FAFC' : 'rgba(255,255,255,0.015)', border: `1px solid ${isDay ? '#E2E8F0' : 'rgba(255,255,255,0.04)'}`, minHeight: '56px' }} />
          );
        }

        /* LIBRE — rectángulo sutil + hover azul eléctrico */
        if (slot.estado_vista === 'LIBRE') {
          const sesionesPuntuales = slot.reservaciones_puntuales || [];
          return (
            <div
              onClick={() => onSlotClick(slot)}
              className="group relative h-full flex flex-col items-center justify-center gap-1 cursor-pointer rounded-lg transition-all duration-150"
              title={sesionesPuntuales.length
                ? `Disponible en el horario semanal. Sesión(es) única(s): ${sesionesPuntuales.map(r => `${formatearFechaReserva(r.fecha_actividad)} · ${r.materia}`).join('; ')}`
                : 'Disponible para reservar'}
              style={{
                background: isDay ? '#F8FAFC' : 'rgba(255,255,255,0.02)',
                border: `1px solid ${isDay ? '#E2E8F0' : '#1e293b'}`,
                minHeight: '56px',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background   = isDay ? '#EFF6FF' : 'rgba(59,130,246,0.10)';
                e.currentTarget.style.border       = '1px solid rgba(59,130,246,0.50)';
                e.currentTarget.style.boxShadow    = isDay ? '0 1px 4px rgba(15,23,42,0.08)' : '0 0 12px rgba(59,130,246,0.15)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background   = isDay ? '#F8FAFC' : 'rgba(255,255,255,0.03)';
                e.currentTarget.style.border       = `1px solid ${isDay ? '#E2E8F0' : 'rgba(255,255,255,0.07)'}`;
                e.currentTarget.style.boxShadow    = 'none';
              }}
            >
              <svg className="w-4 h-4 text-slate-700 group-hover:text-blue-400 transition-colors" aria-hidden="true"
                fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v16m8-8H4" />
              </svg>
              {sesionesPuntuales.length > 0 && (
                <>
                  <span className={`text-[10px] font-semibold ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
                    Disponible en otras fechas
                  </span>
                  <span className={`absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[9px] font-bold ${isDay ? 'bg-teal-100 text-teal-900' : 'bg-teal-800 text-white'}`}>
                    🗓 Única · {formatearFechaReserva(sesionesPuntuales[0].fecha_actividad)}{sesionesPuntuales.length > 1 ? ` (+${sesionesPuntuales.length - 1})` : ''}
                  </span>
                </>
              )}
            </div>
          );
        }

        /* Ocupado / mío / disputa / solicitado */
        const grad      = isDay ? (GRAD_SLOT_DAY[slot.estado_vista] || GRAD_SLOT_DAY.OCUPADO) : (GRAD_SLOT[slot.estado_vista] || GRAD_SLOT.OCUPADO);
        const accentClr = BORDER_LEFT_COLOR[slot.estado_vista] || BORDER_LEFT_COLOR.OCUPADO;
        const clickable = ['MIO','OCUPADO','EN_DISPUTA','YO_SOLICITE'].includes(slot.estado_vista);
        const nombreDoc = slot.reservacion?.docente_nombre
          ? slot.reservacion.docente_nombre.toLowerCase().replace(/(?:^|\s)\S/g, c => c.toUpperCase())
          : null;

        return (
          <div
            onClick={() => clickable && onSlotClick(slot)}
            className={`relative h-full flex flex-col gap-0.5 px-2 py-1.5 rounded-lg overflow-hidden transition-all duration-150
              ${clickable ? 'cursor-pointer' : ''}
              ${slot.estado_vista === 'EN_DISPUTA' ? 'slot-disputa' : ''}`}
            style={{
              background: grad,
              /* Borde izquierdo grueso — coherente con la leyenda de colores */
              borderLeft:   `3px solid ${accentClr}`,
              borderTop:    `1px solid ${isDay ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)'}`,
              borderRight:  `1px solid ${isDay ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)'}`,
              borderBottom: `1px solid ${isDay ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)'}`,
              boxShadow: isDay ? '0 1px 3px rgba(15,23,42,0.06)' : '0 2px 8px rgba(0,0,0,0.25)',
              minHeight: '56px',
            }}
            onMouseEnter={e => { if (clickable) e.currentTarget.style.opacity = '0.85'; }}
            onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
          >
            {/* Fila superior: materia + tag de grupo */}
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '4px' }}>
              <p className={`text-xs font-semibold leading-tight line-clamp-2 ${isDay ? 'text-slate-900' : 'text-white'}`}
                style={{ flex: 1, minWidth: 0 }}>
                {slot.reservacion?.materia || '—'}
              </p>
              {slot.reservacion?.grupo && (
                <span className={`text-[9px] font-semibold leading-none mt-0.5 ${
                  isDay ? 'text-slate-400' : 'text-slate-500'
                }`} style={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                  {slot.reservacion.grupo}
                </span>
              )}
            </div>

            {slot.reservacion && <span className={`mt-0.5 w-fit rounded px-1.5 py-0.5 text-[9px] font-bold ${isDay ? 'bg-blue-100 text-blue-800' : 'bg-blue-950 text-blue-200'}`}>
              ↻ Recurrente · cada {DIAS_LABEL[slot.dia_semana]?.toLocaleLowerCase('es-MX')}
            </span>}

            {/* Docente en formato título */}
            {slot.estado_vista !== 'MIO' && nombreDoc && (
              <p className={`text-[10px] truncate leading-tight ${isDay ? 'text-slate-500' : ''}`}
                style={!isDay ? { color: '#cbd5e1' } : {}}>
                {nombreDoc}
              </p>
            )}

            {/* Badges de estado especial — disputa y solicitudes */}
            {slot.estado_vista === 'EN_DISPUTA' && (
              <span className="absolute top-1 right-1 text-[9px] bg-amber-400 text-amber-900 px-1 rounded font-bold leading-tight">!</span>
            )}
            {slot.estado_vista === 'MIO' && slot.solicitudes_n > 0 && (
              <span className="absolute top-1 right-1 text-[9px] bg-yellow-400 text-yellow-900 px-1 rounded font-bold leading-tight">
                {slot.solicitudes_n}↑
              </span>
            )}
            {!!slot.reservaciones_puntuales?.length && <span className={`absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[9px] font-bold ${isDay ? 'bg-teal-100 text-teal-900' : 'bg-teal-800 text-white'}`} title={`Sesión única: ${slot.reservaciones_puntuales.map(r => `${formatearFechaReserva(r.fecha_actividad)} · ${r.materia}`).join('; ')}`}>🗓 Única · {formatearFechaReserva(slot.reservaciones_puntuales[0].fecha_actividad)}{slot.reservaciones_puntuales.length > 1 ? ` (+${slot.reservaciones_puntuales.length - 1})` : ''}</span>}
            {slot.reservacion?.requerimiento && (
              <span className="absolute bottom-1 right-1 rounded bg-violet-600 px-1.5 py-0.5 text-[9px] font-bold text-white" title="Esta reservación tiene requerimientos de clase">📋 Req.</span>
            )}
          </div>
        );
      }}
    />
  );
}

// ─── Leyenda ──────────────────────────────────────────────────────────────────

function GridMobileAdmin({ slots, onSlotClick, isDay = false }) {
  const dias = [...new Set(slots.map(s => s.dia_semana))].sort((a, b) => a - b);
  const hoy = new Date().getDay();
  const hoyIdx = hoy === 0 ? 5 : hoy - 1;
  const [diaActivo, setDiaActivo] = useState(dias.includes(hoyIdx) ? hoyIdx : (dias[0] ?? 0));

  useEffect(() => {
    if (dias.length > 0 && !dias.includes(diaActivo)) {
      setDiaActivo(dias.includes(hoyIdx) ? hoyIdx : dias[0]);
    }
  }, [dias, diaActivo, hoyIdx]);

  const slotsDia = slots
    .filter(s => s.dia_semana === diaActivo)
    .sort((a, b) => String(a.hora_inicio).localeCompare(String(b.hora_inicio)));

  const surface = isDay
    ? {
        tabBg: '#F8FAFC',
        tabBorder: '#E2E8F0',
        tabText: '#475569',
        tabActiveBg: '#DBEAFE',
        tabActiveBorder: '#60A5FA',
        tabActiveText: '#1D4ED8',
        emptyBg: '#F8FAFC',
        emptyBorder: '#CBD5E1',
        emptyText: '#475569',
      }
    : {
        tabBg: 'rgba(15,23,42,0.78)',
        tabBorder: 'rgba(148,163,184,0.18)',
        tabText: '#CBD5E1',
        tabActiveBg: 'rgba(37,99,235,0.25)',
        tabActiveBorder: 'rgba(96,165,250,0.65)',
        tabActiveText: '#DBEAFE',
        emptyBg: 'rgba(15,23,42,0.70)',
        emptyBorder: 'rgba(148,163,184,0.18)',
        emptyText: '#CBD5E1',
      };

  const estadoLabel = {
    LIBRE: '+ Reservar',
    MIO: 'Mi reserva',
    OCUPADO: 'Ocupado',
    EN_DISPUTA: 'En disputa',
    YO_SOLICITE: 'Solicitado',
  };

  const estadoStyle = {
    LIBRE: {
      bg: isDay ? '#ECFDF5' : 'rgba(6,78,59,0.45)',
      border: '#10B981',
      text: isDay ? '#047857' : '#6EE7B7',
      badgeBg: isDay ? '#D1FAE5' : 'rgba(16,185,129,0.22)',
    },
    MIO: {
      bg: isDay ? '#EEF2FF' : 'rgba(79,70,229,0.28)',
      border: '#6366F1',
      text: isDay ? '#312E81' : '#C7D2FE',
      badgeBg: isDay ? '#E0E7FF' : 'rgba(99,102,241,0.25)',
    },
    OCUPADO: {
      bg: isDay ? '#EFF6FF' : 'rgba(30,45,69,0.92)',
      border: '#3B82F6',
      text: isDay ? '#1D4ED8' : '#BFDBFE',
      badgeBg: isDay ? '#DBEAFE' : 'rgba(59,130,246,0.22)',
    },
    EN_DISPUTA: {
      bg: isDay ? '#FFFBEB' : 'rgba(120,53,15,0.35)',
      border: '#F59E0B',
      text: isDay ? '#92400E' : '#FDE68A',
      badgeBg: isDay ? '#FEF3C7' : 'rgba(245,158,11,0.22)',
    },
    YO_SOLICITE: {
      bg: isDay ? '#FFF7ED' : 'rgba(124,45,18,0.30)',
      border: '#F97316',
      text: isDay ? '#9A3412' : '#FED7AA',
      badgeBg: isDay ? '#FFEDD5' : 'rgba(249,115,22,0.22)',
    },
  };

  const formatDocente = (nombre) => (
    nombre ? nombre.toLowerCase().replace(/(?:^|\s)\S/g, c => c.toUpperCase()) : null
  );

  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {dias.map(dia => {
          const active = dia === diaActivo;
          return (
            <button
              key={dia}
              type="button"
              onClick={() => setDiaActivo(dia)}
              className="shrink-0 rounded-xl px-3 py-2 text-sm font-semibold transition"
              style={{
                background: active ? surface.tabActiveBg : surface.tabBg,
                border: `1px solid ${active ? surface.tabActiveBorder : surface.tabBorder}`,
                color: active ? surface.tabActiveText : surface.tabText,
                minWidth: 76,
              }}
            >
              <span className="block text-[10px] uppercase tracking-wide">{DIAS_CORTO[dia] || 'Dia'}</span>
              <span className="block leading-tight">{DIAS_LABEL[dia] || 'Dia'}</span>
            </button>
          );
        })}
      </div>

      {slotsDia.length === 0 ? (
        <div
          className="rounded-2xl px-4 py-8 text-center text-sm"
          style={{ background: surface.emptyBg, border: `1px solid ${surface.emptyBorder}`, color: surface.emptyText }}
        >
          No hay horarios para este dia.
        </div>
      ) : (
        <div className="space-y-2.5">
          {slotsDia.map(slot => {
            const style = estadoStyle[slot.estado_vista] || estadoStyle.OCUPADO;
            const clickable = ['LIBRE', 'MIO', 'OCUPADO', 'EN_DISPUTA', 'YO_SOLICITE'].includes(slot.estado_vista);
            const docente = formatDocente(slot.reservacion?.docente_nombre);
            const materia = slot.reservacion?.materia;
            const grupo = slot.reservacion?.grupo;

            return (
              <button
                key={`${slot.dia_semana}-${slot.hora_inicio}-${slot.horario_id || slot.slot_id || ''}`}
                type="button"
                onClick={() => clickable && onSlotClick(slot)}
                className="w-full rounded-2xl p-4 text-left transition active:scale-[0.99]"
                style={{
                  background: style.bg,
                  border: `1px solid ${style.border}`,
                  boxShadow: isDay ? '0 8px 18px rgba(15,23,42,0.06)' : '0 10px 24px rgba(0,0,0,0.22)',
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold tracking-wide" style={{ color: style.text }}>
                      {slot.hora_inicio} - {slot.hora_fin}
                    </p>
                    <p className="mt-2 text-base font-semibold leading-tight" style={{ color: isDay ? '#0F172A' : '#F8FAFC' }}>
                      {materia || 'Disponible para reservar'}
                    </p>
                    {docente && (
                      <p className="mt-1 truncate text-sm" style={{ color: isDay ? '#475569' : '#CBD5E1' }}>
                        {docente}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span
                      className="rounded-full px-2.5 py-1 text-xs font-semibold"
                      style={{ background: style.badgeBg, color: style.text }}
                    >
                      {estadoLabel[slot.estado_vista] || slot.estado_vista}
                    </span>
                    {grupo && (
                      <span
                        className="rounded-lg px-2 py-1 text-xs font-bold"
                        style={{
                          background: isDay ? '#FFFFFF' : 'rgba(255,255,255,0.10)',
                          color: isDay ? '#475569' : '#E2E8F0',
                        }}
                      >
                        {grupo}
                      </span>
                    )}
                  </div>
                </div>

                {slot.estado_vista === 'MIO' && slot.solicitudes_n > 0 && (
                  <p className="mt-3 text-xs font-semibold" style={{ color: isDay ? '#A16207' : '#FDE68A' }}>
                    {slot.solicitudes_n} solicitud(es) esperando revision.
                  </p>
                )}
                {slot.reservacion && <p className="mt-3 text-xs font-semibold" style={{ color: isDay ? '#1D4ED8' : '#BFDBFE' }}>
                  ↻ Recurrente · cada {DIAS_LABEL[slot.dia_semana]?.toLocaleLowerCase('es-MX')}
                </p>}
                {!!slot.reservaciones_puntuales?.length && <p className="mt-3 text-xs font-semibold" style={{ color: isDay ? '#0F766E' : '#99F6E4' }} title={`Sesión única: ${slot.reservaciones_puntuales.map(r => `${formatearFechaReserva(r.fecha_actividad)} · ${r.materia}`).join('; ')}`}>
                  🗓 Sesión única · {formatearFechaReserva(slot.reservaciones_puntuales[0].fecha_actividad)}{slot.reservaciones_puntuales.length > 1 ? ` (+${slot.reservaciones_puntuales.length - 1})` : ''}
                </p>}
                {slot.reservacion?.requerimiento && (
                  <p className="mt-3 text-xs font-semibold text-violet-500">📋 Esta reservación tiene requerimientos de clase.</p>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Leyenda({ esDocente }) {
  const items = [
    { color: '#10b981', label: 'Disponible',  dot: true },
    { color: '#6366f1', label: 'Mi reserva',  dot: false },
    { color: '#3b82f6', label: 'Ocupado',     dot: false },
    { color: '#f59e0b', label: 'En disputa',  dot: false },
    ...(esDocente ? [{ color: '#f97316', label: 'Solicité', dot: false }] : []),
  ];
  return (
    <div className="flex flex-wrap gap-3 items-center justify-end">
      {items.map(item => (
        <div key={item.label} className="flex items-center gap-1.5">
          {item.dot
            ? <span className="w-2 h-2 rounded-full" style={{ background: item.color }} />
            : <span className="w-0.5 h-3.5 rounded-full" style={{ background: item.color }} />
          }
          <span className="text-xs text-slate-300">{item.label}</span>
        </div>
      ))}
      <span className="rounded-full bg-blue-950 px-2 py-1 text-[11px] font-semibold text-blue-200">↻ Recurrente = semanal</span>
      <span className="rounded-full bg-teal-900 px-2 py-1 text-[11px] font-semibold text-teal-100">🗓 Sesión única = fecha indicada</span>
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function Reservaciones() {
  const { themeKey } = useTheme();
  const isDay = themeKey === 'day';
  const { usuario } = useAuth();
  const esAdmin     = ['SUPER_ADMIN', 'LAB_ADMIN'].includes(usuario?.rol);
  const esResponsableLab = usuario?.rol === 'RESPONSABLE_LAB';
  const esPersonalLaboratorio = esAdmin || esResponsableLab;
  const esDocente   = usuario?.rol === 'DOCENTE';

  const [laboratorios, setLaboratorios]   = useState([]);
  const [labId, setLabId]                 = useState('');
  const filtrosIniciales = useRef(new URLSearchParams(window.location.search));
  const [cuatrimestre, setCuatrimestre] = useState(() => {
    const periodo = filtrosIniciales.current.get('cuatrimestre');
    return esAdmin && /^(ENE-ABR|MAY-AGO|SEP-DIC)-\d{4}$/.test(periodo ?? '') ? periodo : getCuatrimestreActual();
  });
  const [slots, setSlots]                 = useState([]);
  const [loading, setLoading]             = useState(false);
  const [error, setError]                 = useState('');
  const [conflictosN, setConflictosN]     = useState(0);
  const [verConflictos, setVerConflictos] = useState(false);

  // Modales
  const [modalSlot, setModalSlot] = useState(null); // { tipo, slot }

  // Cargar labs
  useEffect(() => {
    api.get('/laboratorios').then(res => {
      const labsVisibles = ['LAB_ADMIN', 'RESPONSABLE_LAB'].includes(usuario?.rol)
        ? res.data.filter(l => String(l.id) === String(usuario.laboratorio_id))
        : res.data;
      setLaboratorios(labsVisibles);
      if (labsVisibles.length > 0) {
        const solicitado = esAdmin ? labsVisibles.find(l => String(l.id) === filtrosIniciales.current.get('laboratorio_id')) : null;
        const defaultLab = solicitado ?? (['LAB_ADMIN', 'RESPONSABLE_LAB'].includes(usuario?.rol)
          ? labsVisibles.find(l => String(l.id) === String(usuario.laboratorio_id))
          : labsVisibles[0]);
        setLabId(defaultLab?.id || '');
      }
    }).catch(() => {});
  }, []);

  const cargarGrid = useCallback(async () => {
    if (!labId || !cuatrimestre) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/horarios/disponibilidad?laboratorio_id=${labId}&cuatrimestre=${cuatrimestre}`);
      setSlots(res.data.slots || []);
    } catch (e) {
      setError('Error al cargar el horario del laboratorio');
    } finally {
      setLoading(false);
    }
  }, [labId, cuatrimestre]);

  // Cargar conflictos pendientes (solo admins)
  const cargarConflictos = useCallback(async () => {
    if (!esAdmin) return;
    try {
      const params = labId ? `?laboratorio_id=${labId}` : '';
      const res = await api.get(`/horarios/conflictos${params}`);
      setConflictosN(res.data.length);
    } catch { setConflictosN(0); }
  }, [esAdmin, labId]);

  useEffect(() => { cargarGrid(); }, [cargarGrid]);
  useEffect(() => { cargarConflictos(); }, [cargarConflictos]);

  const handleSlotClick = (slot) => {
    const tipo = slot.estado_vista;
    if (tipo === 'LIBRE' && slot.reservaciones_puntuales?.length) setModalSlot({ tipo: 'puntuales', slot });
    else if (tipo === 'LIBRE' && esDocente) setModalSlot({ tipo: 'reservar', slot });
    else if (tipo === 'MIO')    setModalSlot({ tipo: 'mi_reserva', slot });
    else if (tipo === 'OCUPADO' || tipo === 'EN_DISPUTA') {
      if (esPersonalLaboratorio) setModalSlot({ tipo: 'mi_reserva', slot });
      else if (esDocente) setModalSlot({ tipo: 'solicitar', slot });
    }
    else if (tipo === 'YO_SOLICITE') setModalSlot({ tipo: 'yo_solicite', slot });
  };

  const cerrarModal = () => setModalSlot(null);
  const recargar    = () => { cargarGrid(); cargarConflictos(); };
  const abrirReservacionPorId = (reservacionId) => {
    const slot = slots.find(item => String(item.reservacion?.id) === String(reservacionId));
    if (slot) setModalSlot({ tipo: 'mi_reserva', slot });
    else alert('La reservación no está visible en el horario seleccionado.');
  };

  const conflictosPendientes = slots.filter(s => s.estado_vista === 'EN_DISPUTA').length;

  return (
    <AdminLayout>
      {/* Fondo oscuro slate-950 */}
      <div className="p-4 md:p-6 space-y-5 min-h-screen" style={{ background: isDay ? '#F8FAFC' : 'rgb(2 6 23)' }}>

        {/* Encabezado */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className={`text-2xl font-bold ${isDay ? 'text-slate-950' : 'text-white'}`}>Horario del Laboratorio</h1>
            <p className="text-sm text-slate-400 mt-1">
              {esDocente
                ? 'Selecciona un horario disponible o solicita uno ocupado'
                : 'Vista semanal de reservaciones. Resuelve conflictos desde el panel lateral.'}
            </p>
          </div>
          {esAdmin && conflictosN > 0 && (
            <button onClick={() => setVerConflictos(!verConflictos)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition"
              style={{
                background: verConflictos
                  ? 'rgba(217,119,6,0.9)'
                  : 'rgba(217,119,6,0.15)',
                color: verConflictos ? '#fff' : '#fbbf24',
                border: '1px solid rgba(217,119,6,0.4)',
              }}>
              ⚠️ {conflictosN} conflicto{conflictosN > 1 ? 's' : ''} pendiente{conflictosN > 1 ? 's' : ''}
            </button>
          )}
        </div>

        {/* Filtros — glass card */}
        <div style={{
          background: isDay ? '#FFFFFF' : 'rgba(255,255,255,0.04)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: `1px solid ${isDay ? '#E2E8F0' : 'rgba(255,255,255,0.08)'}`,
          borderRadius: '12px',
          padding: '16px',
          position: 'relative',
          zIndex: 2,
        }}>
          <div className="flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-slate-500">Laboratorio</label>
              <SelectDark
                value={labId}
                onChange={setLabId}
                className="min-w-[180px]"
                placeholder="— Seleccionar —"
                options={[{ value: '', label: '— Seleccionar —' }, ...laboratorios.map(l => ({ value: l.id, label: l.nombre }))]}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-500">Cuatrimestre</span>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full"
                style={{ background: isDay ? '#DBEAFE' : 'rgba(59,130,246,0.15)', color: isDay ? '#1D4ED8' : '#93c5fd', border:'1px solid rgba(59,130,246,0.25)' }}>
                📅 {cuatrimestre}
              </span>
            </div>
            <button onClick={recargar}
              title="Actualizar"
              style={{
                background: isDay ? '#F8FAFC' : 'rgba(255,255,255,0.06)',
                border: `1px solid ${isDay ? '#CBD5E1' : 'rgba(255,255,255,0.1)'}`,
                borderRadius: '8px',
                padding: '7px 12px',
                fontSize: '14px',
                cursor: 'pointer',
                color: isDay ? '#475569' : '#94a3b8',
              }}>
              🔄
            </button>
          </div>
        </div>

        {esPersonalLaboratorio && labId && ['QUIMICA','AGROINDUSTRIA'].includes((laboratorios.find(l=>String(l.id)===String(labId))?.categoria||'').toUpperCase()) && <GestionDisponibilidadLaboratorio key={labId} laboratorioId={labId} onActualizado={recargar}/>}
        {esAdmin && (
          <BandejaRequerimientos
            laboratorioId={labId}
            cuatrimestre={cuatrimestre}
            isDay={isDay}
            onActualizado={recargar}
            onAbrirReservacion={abrirReservacionPorId}
          />
        )}

        {/* Layout: Grid + Panel conflictos */}
        <div className={`flex flex-col lg:flex-row gap-5 ${verConflictos ? 'items-start' : ''}`}>

          {/* Grid semanal — glass container */}
          <div className="flex-1 min-w-0 space-y-3">

            {/* Leyenda — parte superior derecha */}
            <Leyenda esDocente={esDocente} />

            {error && (
              <div style={{
                background: 'rgba(239,68,68,0.1)',
                border: '1px solid rgba(239,68,68,0.3)',
                color: '#fca5a5',
                borderRadius: '8px',
                padding: '12px 16px',
                fontSize: '14px',
              }}>{error}</div>
            )}

            {!labId ? (
              <div style={{
                background: 'rgba(255,255,255,0.03)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255,255,255,0.07)',
                borderRadius: '12px',
                padding: '64px 16px',
                textAlign: 'center',
                color: '#475569',
              }}>
                <span className="text-4xl block mb-3">📅</span>
                <p>Selecciona un laboratorio para ver el horario</p>
              </div>
            ) : loading ? (
              <div style={{
                background: 'rgba(255,255,255,0.03)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255,255,255,0.07)',
                borderRadius: '12px',
                padding: '64px 16px',
                textAlign: 'center',
                color: '#475569',
              }}>
                <div className="text-3xl animate-spin mb-2">⚙️</div>
                <p className="text-sm">Cargando horario…</p>
              </div>
            ) : slots.length === 0 ? (
              <div style={{
                background: 'rgba(255,255,255,0.03)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255,255,255,0.07)',
                borderRadius: '12px',
                padding: '64px 16px',
                textAlign: 'center',
                color: '#475569',
              }}>
                <span className="text-4xl block mb-3">📅</span>
                <p className="text-sm">No hay horarios definidos para este laboratorio y cuatrimestre</p>
                {esAdmin && (
                  <p className="text-xs mt-2" style={{ color: '#60a5fa' }}>
                    Ve a <strong>Horarios</strong> para agregar slots disponibles
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="block md:hidden">
                  <GridMobileAdmin slots={slots} onSlotClick={handleSlotClick} isDay={isDay} />
                </div>

                {/* Contenedor del grid con backdrop-blur */}
                <div className="hidden md:block" style={{
                  background: 'rgba(255,255,255,0.02)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  border: '1px solid rgba(255,255,255,0.06)',
                  borderRadius: '12px',
                  overflow: 'hidden',
                }}>
                  <GridSemanal slots={slots} onSlotClick={handleSlotClick} isDay={isDay} />
                </div>
                {/* Resumen de conflictos para docente */}
                {esDocente && conflictosPendientes > 0 && (
                  <div style={{
                    background: 'rgba(217,119,6,0.1)',
                    border: '1px solid rgba(217,119,6,0.3)',
                    borderRadius: '12px',
                    padding: '16px',
                    fontSize: '14px',
                    color: '#fbbf24',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}>
                    <span>⚠️</span>
                    <span>Hay <strong>{conflictosPendientes}</strong> horario(s) en disputa. El administrador revisará cada caso.</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Panel de conflictos (admin) */}
          {esAdmin && verConflictos && (
            <div className="w-full lg:w-80 shrink-0">
              <PanelConflictos laboratorio_id={labId} onResuelto={recargar} />
            </div>
          )}
        </div>
      </div>

      {/* ── Modales ── */}
      {modalSlot?.tipo === 'reservar' && (
        <ModalReservar
          slot={modalSlot.slot}
          cuatrimestre={cuatrimestre}
          laboratorio_id={labId}
          laboratorio={laboratorios.find(l => String(l.id) === String(labId))}
          onClose={cerrarModal}
          onGuardado={recargar}
        />
      )}
      {modalSlot?.tipo === 'mi_reserva' && (
        <ModalMiReservacion
          slot={modalSlot.slot}
          onClose={cerrarModal}
          onCancelada={recargar}
          onGuardado={recargar}
          esAdmin={esAdmin}
          requiereMotivoCancelacion={esPersonalLaboratorio}
        />
      )}
      {modalSlot?.tipo === 'puntuales' && (
        <ReservacionesPuntualesModal
          slot={modalSlot.slot}
          esPersonalLaboratorio={esPersonalLaboratorio}
          onClose={cerrarModal}
          onActualizada={recargar}
        />
      )}
      {modalSlot?.tipo === 'solicitar' && (
        <ModalSolicitar
          slot={modalSlot.slot}
          onClose={cerrarModal}
          onSolicitado={recargar}
        />
      )}
      {modalSlot?.tipo === 'yo_solicite' && (
        <ModalYoSolicite slot={modalSlot.slot}
          onClose={cerrarModal} onRetirado={recargar} />
      )}
    </AdminLayout>
  );
}
