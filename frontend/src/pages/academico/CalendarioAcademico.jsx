import './TableroCierre.css';
import VentanaExtraordinaria from './VentanaExtraordinaria';
import RevisionesSesion from './RevisionesSesion';
import { claveDocenteCierre, claveMateria, etiquetasMaterias, resumenOperativoDocentes, resumenParaDocente, sesionesEnDetalle, sesionesPorAtender } from './pendientesAcademicos';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import api from '../../hooks/useApi';
import { usePeriodo } from '../../context/PeriodoContext';

import CalendarioConsulta from './CalendarioConsulta';
import { TIPOS, TIPO_MAP } from './calendarioTipos';

const VACIO = {
  titulo: '', tipo: 'RECESO_CLASES', fecha_inicio: '', fecha_fin: '', descripcion: '',
  color: '#e11d48', requiere_asistencia: false, permite_iniciar_clase: false,
  genera_alertas: false, motivo_cambio: '',
};
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

function isoLocal(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function CalendarGrid({ cursor, eventos, onDay, onEvent }) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstMondayIndex = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = Array(firstMondayIndex).fill(null).concat(Array.from({ length: days }, (_, i) => i + 1));
  while (cells.length % 7) cells.push(null);
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/50 shadow-xl shadow-black/10">
      <div className="grid grid-cols-7 border-b border-white/10 bg-white/[0.04] text-center text-xs font-semibold uppercase text-slate-400">
        {['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(d => <div key={d} className="py-3 text-[13px]">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((day, idx) => {
          if (!day) return <div key={`blank-${idx}`} className="min-h-40 border-b border-r border-white/5 bg-black/20" />;
          const iso = isoLocal(year, month, day);
          const delDia = eventos.filter(e => e.fecha_inicio <= iso && e.fecha_fin >= iso);
          const today = new Date();
          const esHoy = today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
          return (
            <button type="button" key={iso} onClick={() => onDay(iso)} className={`min-h-40 border-b border-r border-white/5 p-2.5 text-left align-top transition hover:bg-white/[0.05] focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 ${idx % 7 > 4 ? 'bg-white/[0.015]' : ''}`} aria-label={`${day} de ${MESES[month]}`}>
              <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium ${esHoy ? 'bg-blue-600 font-bold text-white' : 'text-slate-400'}`}>{day}</span>
              <div className="mt-1.5 space-y-1.5">
                {delDia.slice(0, 3).map(e => {
                  const spec = TIPO_MAP[e.tipo] || TIPO_MAP.OTRO;
                  const inicia = e.fecha_inicio === iso;
                  const termina = e.fecha_fin === iso;
                  return (
                  <span key={e.id} onClick={ev => { ev.stopPropagation(); onEvent(e); }} className={`flex min-h-8 items-start gap-1.5 border-l-2 bg-white/[0.07] px-2 py-1.5 text-xs font-semibold leading-4 text-slate-100 hover:bg-white/[0.12] ${inicia ? 'rounded-l-md' : '-ml-2.5'} ${termina ? 'rounded-r-md' : '-mr-2.5'}`} style={{ borderLeftColor: e.color || spec[2] }} title={`${e.titulo} · ${e.fecha_inicio}${e.fecha_fin !== e.fecha_inicio ? ` al ${e.fecha_fin}` : ''}`}><i className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] not-italic text-white" style={{ backgroundColor: e.color || spec[2] }}>{spec[5]}</i><span className="line-clamp-2 min-w-0 whitespace-normal break-words">{e.titulo}</span></span>
                  );
                })}
                {delDia.length > 3 && <span className="text-xs font-medium text-slate-500">+{delDia.length - 3} más</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Agenda({ eventos, onEvent }) {
  if (!eventos.length) return <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-sm text-slate-500">No hay actividades para mostrar con estos filtros.</div>;
  return <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/50">
    {eventos.map(e => {
      const spec = TIPO_MAP[e.tipo] || TIPO_MAP.OTRO;
      const inicio = new Date(`${e.fecha_inicio}T12:00:00`);
      return <button key={e.id} type="button" onClick={() => onEvent(e)} className="flex w-full items-center gap-4 border-b border-white/5 p-4 text-left transition last:border-0 hover:bg-white/[0.04]">
        <span className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-white/[0.05] py-2"><b className="text-lg text-white">{inicio.getDate()}</b><span className="text-[10px] font-bold uppercase text-slate-500">{MESES[inicio.getMonth()].slice(0, 3)}</span></span>
        <i className="h-9 w-1 shrink-0 rounded-full" style={{ backgroundColor: e.color || spec[2] }} />
        <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-white">{e.titulo}</span><span className="mt-1 block text-xs text-slate-400">{spec[4]}{e.fecha_fin !== e.fecha_inicio ? ` · Hasta el ${new Date(`${e.fecha_fin}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}` : ''}</span></span>
        <span className="text-slate-500">›</span>
      </button>;
    })}
  </div>;
}

const ACCIONES_HISTORIAL = {
  CREAR_CALENDARIO: 'Calendario creado',
  CREAR_EVENTO: 'Actividad agregada',
  EDITAR_EVENTO: 'Actividad modificada',
  CANCELAR_EVENTO: 'Actividad cancelada',
  ESTADO_BORRADOR: 'Calendario reabierto para edición',
  ESTADO_PUBLICADO: 'Calendario publicado',
  CIERRE_CUATRIMESTRE: 'Cuatrimestre y calendario cerrados',
};

function EntradaHistorial({ registro }) {
  const titulo = ACCIONES_HISTORIAL[registro.accion]
    || registro.accion.replaceAll('_', ' ').toLocaleLowerCase('es-MX').replace(/^./, letra => letra.toUpperCase());
  const datosEvento = registro.datos_nuevos?.titulo
    ? registro.datos_nuevos
    : registro.datos_anteriores?.titulo ? registro.datos_anteriores : null;
  const fecha = new Date(`${registro.creado_en}Z`).toLocaleString('es-MX', {
    dateStyle: 'long', timeStyle: 'short',
  });
  return (
    <article className="py-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-white">{titulo}</h3>
          {datosEvento?.titulo && <p className="mt-1 text-sm font-medium text-emerald-300">{datosEvento.titulo}</p>}
          {registro.accion === 'CREAR_CALENDARIO' && registro.datos_nuevos?.periodo && <p className="mt-1 text-sm text-slate-300">Periodo {registro.datos_nuevos.periodo}</p>}
        </div>
        <time className="shrink-0 text-xs text-slate-500">{fecha}</time>
      </div>
      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-[110px_1fr]">
        <dt className="font-semibold text-slate-500">Responsable</dt>
        <dd className="text-slate-300">{registro.usuario || 'Usuario no disponible'}</dd>
        {registro.motivo && <><dt className="font-semibold text-slate-500">Motivo</dt><dd className="whitespace-pre-wrap font-medium text-slate-200">{registro.motivo}</dd></>}
      </dl>
    </article>
  );
}

const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const resuelta = carga => ['CONFIRMADA_DOCENTE', 'CERRADA_ADMINISTRATIVA'].includes(carga.estado);
const textoBusqueda = valor => (valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const ESTADO_REPOSICION = {
  NO_REQUERIDA: 'Sin reposición',
  PENDIENTE: 'Reposición pendiente',
  PROGRAMADA: 'Reposición programada',
  EN_CURSO: 'Reposición en curso',
  CANCELADA: 'Reposición cancelada',
  REALIZADA: 'Clase repuesta',
  NO_IMPARTIDA: 'Reposición no impartida',
};

function estadoCierreCarga(carga) {
  if (carga.estado === 'CONFIRMADA_DOCENTE') return 'Confirmada por el docente';
  if (carga.estado === 'CERRADA_ADMINISTRATIVA') return 'Cerrada administrativamente';
  return 'Reabierta para corrección';
}

const fechaLocal = fecha => new Date(`${fecha}T12:00:00`);
const horarioCarga = carga => carga.hora_inicio ? `${carga.hora_inicio}–${carga.hora_fin}` : '';
const agendaCarga = carga => [dias[carga.dia_semana], horarioCarga(carga)].filter(Boolean).join(' ');

const ESTADO_SESION = {
  resuelta_administrativa: 'Resuelta administrativamente',
  faltante: 'Sin registro', abierta: 'Abierta', correccion: 'En corrección',
  reposicion: 'No impartida', no_impartida: 'No impartida',
};
const formatDia = fecha => fechaLocal(fecha)
  .toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' })
  .replace(/[.,]/g, '').replace(' de ', ' ').replace(/^(\p{L})/u, letra => letra.toUpperCase());

function SesionesPorMes({ bloques }) {
  const fechas = bloques.flatMap(carga => sesionesEnDetalle(carga).map(fila => ({ ...fila, cargaId: carga.carga_id })))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || horarioCarga(a).localeCompare(horarioCarga(b)));
  if (!fechas.length) return null;

  const meses = new Map();
  for (const fila of fechas) {
    const mes = fila.fecha.slice(0, 7);
    if (!meses.has(mes)) meses.set(mes, []);
    meses.get(mes).push(fila);
  }
  return <div className="space-y-2">
    <h4 className="font-semibold">Detalle de sesiones</h4>
    {[...meses].reverse().map(([mes, filas], indice) => <details key={mes} open={indice === 0}>
      <summary className="cursor-pointer first-letter:uppercase">{MESES[Number(mes.slice(5)) - 1]} {mes.slice(0, 4)} · {filas.length}</summary>
      <ul className="space-y-2 py-2 pl-4">
        {filas.map(fila => <li key={`${fila.cargaId}/${fila.fecha}`}>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <time dateTime={fila.fecha}>{formatDia(fila.fecha)}</time>
            {horarioCarga(fila) && <span className="tabular-nums">{horarioCarga(fila)}</span>}
            <span className={`rounded px-1.5 py-0.5 font-semibold ${['no_impartida', 'resuelta_administrativa'].includes(fila.tipo) ? 'bg-slate-500/10 text-slate-500' : 'bg-amber-500/10 text-amber-600'}`}>{ESTADO_SESION[fila.tipo]}</span>
            {['reposicion', 'no_impartida'].includes(fila.tipo) && <span>{ESTADO_REPOSICION[fila.estado_reposicion] || 'Reposición sin definir'}{fila.fecha_reposicion && ` · ${formatDia(fila.fecha_reposicion)}`}</span>}
          </p>
          {['reposicion', 'no_impartida'].includes(fila.tipo) && <p className="mt-1">{fila.motivo || 'Sin motivo registrado'}</p>}
        </li>)}
      </ul>
    </details>)}
  </div>;
}

function BotonCopiar({ texto, etiqueta, ayuda, clase, copiar }) {
  const [confirmacion, setConfirmacion] = useState(null);
  useEffect(() => {
    if (!confirmacion) return;
    const temporizador = setTimeout(() => setConfirmacion(null), 2000);
    return () => clearTimeout(temporizador);
  }, [confirmacion]);
  const copiarResumen = async () => {
    setConfirmacion(null);
    if (await copiar()) setConfirmacion({});
  };

  return <button type="button" aria-label={etiqueta || texto} title={ayuda} onClick={copiarResumen}
    className={`rounded-lg border px-2 py-1 text-xs font-semibold ${clase}`} style={{ borderColor: 'var(--topbar-border)' }}>
    <span className="invisible col-start-1 row-start-1" aria-hidden="true">{texto}</span>
    <span className="col-start-1 row-start-1">{confirmacion ? '✓ Copiado' : texto}</span>
  </button>;
}

function MateriaCierre({ bloques, titulo, copiar, cierre, abrirReapertura, abrirAdministrativo }) {
  const asistencias = bloques.reduce((total, c) => total + c.resumen.asistencias_registradas, 0);
  const pendientes = bloques.flatMap(sesionesPorAtender);
  const faltantes = pendientes.filter(fila => fila.tipo === 'faltante').length;
  const abiertas = pendientes.filter(fila => ['abierta', 'correccion'].includes(fila.tipo)).length;
  const reposiciones = pendientes.filter(fila => fila.tipo === 'reposicion').length;
  const noImpartidas = bloques.reduce((total, carga) => total
    + (carga.resumen.detalle_no_impartidas ?? carga.resumen.fechas_no_impartidas ?? []).length, 0);
  const tieneCobertura = bloques.every(c => c.resumen.clases_esperadas != null);
  const mostrarEstado = cierre.estado === 'CONFIRMACION' || cierre.estado === 'CERRADO';
  return <div className="relative border-t" style={{ borderColor: 'var(--topbar-border)' }}>
    {pendientes.length > 0 && <BotonCopiar texto="Copiar materia" etiqueta={`Copiar materia: ${titulo.nombre}`}
      clase="absolute right-2 top-2 grid w-28" copiar={copiar} />}
    <details className="group/materia p-3">
      <summary className={`flex cursor-pointer list-none items-start gap-2 text-sm [&::-webkit-details-marker]:hidden ${pendientes.length > 0 ? 'pr-28' : ''}`}>
        <span aria-hidden="true" className="mt-0.5 shrink-0 text-xs transition-transform group-open/materia:rotate-90">▸</span>
        <span className="min-w-0">
          <strong>{titulo.principal}</strong>
          {titulo.complemento && <span className="block font-normal text-slate-500 sm:inline sm:before:content-['·_'] sm:before:ml-1">{titulo.complemento}</span>}
          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-slate-500">
            <span>{bloques.length} {bloques.length === 1 ? 'horario' : 'horarios'}</span>
            {tieneCobertura && <span>{asistencias} con asistencia</span>}
            {faltantes > 0 && <span className="font-semibold text-amber-600">{faltantes} sin registro</span>}
            {noImpartidas > 0 && <span>{noImpartidas} {noImpartidas === 1 ? 'no impartida' : 'no impartidas'}</span>}
            {abiertas > 0 && <span className="font-semibold text-amber-600">{abiertas} {abiertas === 1 ? 'abierta o en corrección' : 'abiertas o en corrección'}</span>}
            {reposiciones > 0 && <span className="font-semibold text-amber-600">{reposiciones} {reposiciones === 1 ? 'reposición pendiente' : 'reposiciones pendientes'}</span>}
            {mostrarEstado && <span>{bloques.filter(resuelta).length}/{bloques.length} resueltos</span>}
          </span>
        </span>
      </summary>
      <div className="mt-3 space-y-3 pl-4 text-xs">
        {!tieneCobertura && <p>Publica el calendario con inicio y fin para calcular la cobertura.</p>}
        <div>
          <h4 className="mb-1 font-semibold">Horarios de la materia</h4>
          <ul className="space-y-2">
            {bloques.map(c => <li key={c.carga_id} className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p>{agendaCarga(c) || 'Sin horario'}{(resuelta(c) || c.estado === 'REABIERTA') && ` · ${estadoCierreCarga(c)}`}</p>
                {c.cierre_administrativo && <p>{c.cierre_administrativo.motivo} · {c.cierre_administrativo.responsable}{c.cierre_administrativo.folio && ` · Folio ${c.cierre_administrativo.folio}`}</p>}
              </div>
              {c.estado === 'CONFIRMADA_DOCENTE' && <button type="button" onClick={() => abrirReapertura(c)} className="rounded border border-blue-500/30 px-2 py-1 text-blue-300">Reabrir</button>}
              {cierre.permite_cierre_administrativo && !resuelta(c) && <button type="button" onClick={() => abrirAdministrativo(c)} className="rounded border border-amber-500/40 px-2 py-1 text-amber-500">Cerrar administrativamente</button>}
            </li>)}
          </ul>
        </div>
        <SesionesPorMes bloques={bloques} />
      </div>
    </details>
  </div>;
}

const superficieCierre = 'rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-panel)]';
const textoSecundario = 'text-[color:var(--text-secondary)]';
const focoCierre = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';
const fechaCierre = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const formatearFechaCierre = fecha => fecha ? fechaCierre.format(new Date(`${fecha}T12:00:00Z`)) : 'fecha sin definir';

function EsqueletoCierre() {
  return <div className="space-y-3" role="status" aria-live="polite">
    <span className="sr-only">Cargando tablero de cierre…</span>
    <div aria-hidden="true" className="space-y-3 motion-safe:animate-pulse">
      <div className={`${superficieCierre} h-16`}><div className="m-4 h-3 w-2/5 rounded bg-[var(--surface-panel-soft)]" /></div>
      <div className="cierre-indicadores">
        {[0, 1, 2].map(item => <div key={item} className={`${superficieCierre} p-3`}>
          <div className="h-3 w-3/4 rounded bg-[var(--surface-panel-soft)]" />
          <div className="mt-3 h-6 w-1/4 rounded bg-[var(--surface-panel-soft)]" />
        </div>)}
      </div>
      <div className={`${superficieCierre} space-y-3 p-4`}>
        {[0, 1, 2].map(item => <div key={item} className="h-7 rounded bg-[var(--surface-panel-soft)]" />)}
      </div>
    </div>
  </div>;
}

function IndicadoresCierre({ cierre, mostrarAvance, historicas }) {
  const { total_cargas: total, confirmadas, administrativas, resueltas, operaciones_academicas_activas: activas } = cierre;
  const pendientes = Number.isInteger(total) && Number.isInteger(resueltas) ? total - resueltas : null;
  const avance = mostrarAvance && total > 0 && Number.isInteger(pendientes);
  const segmentos = [
    { etiqueta: 'Confirmadas por docentes', cantidad: confirmadas, color: 'bg-emerald-600' },
    { etiqueta: 'Resueltas por División', cantidad: administrativas, color: 'bg-sky-600' },
    { etiqueta: 'Pendientes', cantidad: pendientes, color: 'bg-slate-400/50' },
  ];
  const bloqueos = cierre.laboratorios?.sesiones_abiertas;
  return <div className="cierre-indicadores">
    <div className={`${superficieCierre} min-w-0 p-3`}>
      <h3 className={`text-sm font-medium ${textoSecundario}`}>Padrón de cierre</h3>
      <p className="mt-0.5 text-2xl font-semibold tabular-nums">{total ?? '—'} <span className="text-sm font-normal">cargas</span></p>
      {avance && <>
        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
          <span>Avance administrativo</span><strong className="shrink-0 whitespace-nowrap">{Math.round(resueltas * 100 / total)} %</strong>
        </div>
        <div role="progressbar" aria-label="Avance administrativo del cierre" aria-valuemin={0} aria-valuemax={total}
          aria-valuenow={resueltas} className="my-1.5 flex h-2 overflow-hidden rounded-full bg-slate-400/30">
          {segmentos.map(({ etiqueta, cantidad, color }) => cantidad > 0 && <span key={etiqueta} className={color} style={{ width: `${100 * cantidad / total}%` }} />)}
        </div>
        <dl className={`flex flex-wrap gap-x-3 gap-y-1 text-xs ${textoSecundario}`}>
          {segmentos.map(({ etiqueta, cantidad, color }) => <div key={etiqueta} className="flex items-center gap-1">
            <span className={`size-2 rounded-full ${color}`} aria-hidden="true" />
            <dt>{etiqueta}</dt><dd className="font-semibold tabular-nums">{cantidad ?? '—'}</dd>
          </div>)}
        </dl>
        <p className={`mt-2 text-xs ${textoSecundario}`}>Mide la resolución de cargas; no mide cumplimiento académico ni clases impartidas.</p>
      </>}
    </div>
    <div className={`${superficieCierre} p-3`}>
      <h3 className={`text-sm font-medium ${textoSecundario}`}>Operaciones académicas activas</h3>
      <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${activas > 0 ? 'text-[color:var(--accent-warning-ui)]' : ''}`}>{activas ?? '—'}</p>
      <p className={`text-xs ${textoSecundario}`}>Clases abiertas o en corrección{historicas > 0 ? ` · Incluye ${historicas} históricas` : ''}</p>
    </div>
    <div className={`${superficieCierre} p-3`}>
      <h3 className={`text-sm font-medium ${textoSecundario}`}>Bloqueos de laboratorio</h3>
      <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${bloqueos > 0 ? 'text-red-300 [.theme-day_&]:text-red-700' : ''}`}>{bloqueos ?? '—'}</p>
      <p className={`text-xs ${textoSecundario}`}>Sesiones o prácticas que impiden cerrar</p>
    </div>
  </div>;
}

function avisoResolucionHistorica(cierre) {
  if (cierre.permite_cierre_administrativo) {
    return 'División ya puede revisar y resolver las clases pendientes de cada docente.';
  }
  if (cierre.estado === 'CERRADO') {
    return 'El cuatrimestre ya está cerrado. Las resoluciones se conservan en el historial.';
  }
  if (cierre.estado === 'CONFIRMACION' && cierre.confirmacion_fin) {
    // Fecha informativa. Solo el servidor determina si se puede resolver.
    const fecha = new Date(cierre.confirmacion_fin + 'T12:00:00Z');
    fecha.setUTCDate(fecha.getUTCDate() + 1);
    const desde = fecha.toLocaleDateString('es-MX', { dateStyle: 'long', timeZone: 'UTC' });
    return 'División puede revisar las clases ahora. Podrá resolverlas desde el ' + desde
      + ' si se mantiene el plazo de confirmación docente.';
  }
  return 'División puede revisar las clases ahora y resolverlas cuando termine el plazo de confirmación docente. Todavía no hay una fecha definida.';
}

function OperacionesHistoricas({ cierre, abrirAdministrativo }) {
  const porDocente = new Map();
  for (const fila of cierre.operaciones_historicas || []) {
    if (!porDocente.has(fila.docente_id)) porDocente.set(fila.docente_id, []);
    porDocente.get(fila.docente_id).push(fila);
  }
  if (!porDocente.size) return null;
  const contarPendientes = filas => filas.flatMap(fila => fila.sesiones)
    .filter(sesion => ['ABIERTA', 'CORRECCION'].includes(sesion.estado)).length;
  const pendientesDocentes = [...porDocente.values()].map(filas => contarPendientes(filas));
  const pendientes = pendientesDocentes.reduce((total, cantidad) => total + cantidad, 0);
  const docentes = pendientesDocentes.filter(cantidad => cantidad > 0).length;
  const asignaciones = new Set(cierre.operaciones_historicas.filter(fila => contarPendientes([fila])).map(fila => fila.carga_id)).size;
  const textoPendientes = cantidad => cantidad + (cantidad === 1 ? ' clase pendiente' : ' clases pendientes');
  return <details className={superficieCierre + ' px-3 py-2'}>
    <summary className={'cursor-pointer rounded text-sm ' + focoCierre}>
      <strong>Clases pendientes de asignaciones anteriores</strong>
      <span className={'ml-2 ' + textoSecundario}>
        {textoPendientes(pendientes)} · {docentes} {docentes === 1 ? 'docente' : 'docentes'} · {asignaciones} {asignaciones === 1 ? 'asignación anterior' : 'asignaciones anteriores'}
      </span>
    </summary>
    <p className={'mt-2 text-sm ' + textoSecundario}>Durante el cuatrimestre, algunas asignaciones docentes cambiaron o dejaron de estar activas. Quedaron clases abiertas o en corrección que División debe revisar para concluir el cierre académico.</p>
    {(cierre.puede_administrar || cierre.permite_cierre_administrativo) && <p id="aviso-resolucion-historica" className={'mt-2 rounded-lg px-3 py-2 text-sm ' + (cierre.permite_cierre_administrativo ? 'bg-emerald-500/10 ' + textoSecundario : 'bg-amber-500/10 text-amber-300 [.theme-day_&]:text-amber-900')}>
      {cierre.permite_cierre_administrativo && pendientes === 0 ? 'No quedan clases pendientes en estas asignaciones.' : avisoResolucionHistorica(cierre)}
    </p>}
    <details className="my-2 text-sm">
      <summary className={'cursor-pointer rounded font-medium ' + focoCierre}>¿Por qué aparecen estas clases?</summary>
      <p className={'mt-1 ' + textoSecundario}>La clase sigue vinculada a la asignación anterior, aunque exista otra que la sustituyó. División debe revisar las fechas y registrar el motivo si decide resolverlas. La resolución administrativa conserva el registro original y no acredita que la clase haya sido impartida.</p>
    </details>
    {[...porDocente].map(([docente, filas]) => {
      const elegibles = filas.filter(fila => fila.sesiones.some(sesion => sesion.estado !== 'RESUELTA_ADMINISTRATIVA') && !fila.cierre_administrativo);
      return <details key={docente} className="mt-2 border-t border-[var(--surface-border)] py-2">
        <summary className={'cursor-pointer rounded font-medium ' + focoCierre}>
          {filas[0].docente} <span className={'ml-1 text-sm ' + textoSecundario}>· {textoPendientes(contarPendientes(filas))}</span>
        </summary>
        <ul className="my-2 space-y-2 text-sm">
          {filas.map(fila => <li key={fila.carga_id} className="rounded-xl border border-[var(--surface-border)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <p className="font-semibold">{fila.materia}{fila.grupo ? ' · ' + fila.grupo : ''}</p>
              <span className={'rounded-full bg-slate-500/10 px-2 py-0.5 text-xs font-medium ' + textoSecundario}>Asignación anterior #{fila.carga_id}</span>
            </div>
            <p className={textoSecundario}>{agendaCarga(fila)}</p>
            <p className={'mt-2 text-xs ' + textoSecundario}>
              {fila.sucesora ? <>Asignación que la sustituyó #{fila.sucesora.id} · {fila.sucesora.materia}{agendaCarga(fila.sucesora) && ' · ' + agendaCarga(fila.sucesora)}</>
                : 'No se identificó una asignación activa que la sustituyera.'}
            </p>
            <ul className="mt-2 divide-y divide-[var(--surface-border)] border-t border-[var(--surface-border)]">
              {fila.sesiones.map(sesion => <li key={sesion.id} className="flex flex-wrap items-center justify-between gap-1 py-1.5">
                <time dateTime={sesion.fecha}>{formatearFechaCierre(sesion.fecha)}</time>
                <span className={'rounded-full px-2 py-0.5 text-xs font-medium ' + (sesion.estado === 'RESUELTA_ADMINISTRATIVA'
                  ? 'bg-slate-500/10 ' + textoSecundario : 'bg-amber-500/15 text-amber-300 [.theme-day_&]:text-amber-900')}>
                  {sesion.estado === 'RESUELTA_ADMINISTRATIVA' ? 'Resuelta administrativamente' : sesion.estado === 'ABIERTA' ? 'Abierta' : 'En corrección'}
                </span>
              </li>)}
            </ul>
          </li>)}
        </ul>
        {(cierre.permite_cierre_administrativo || (cierre.puede_administrar && cierre.estado !== 'CERRADO')) && elegibles.length > 0 && <button type="button"
          disabled={!cierre.permite_cierre_administrativo}
          aria-describedby="aviso-resolucion-historica"
          className={'w-full rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold enabled:bg-emerald-700 enabled:text-white disabled:cursor-not-allowed disabled:border-dashed disabled:opacity-70 sm:w-auto ' + focoCierre}
          onClick={() => abrirAdministrativo(elegibles)}>Resolver clases pendientes</button>}
      </details>;
    })}
  </details>;
}

function CargasCierre({ cierre, abrirReapertura, abrirAdministrativo }) {
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todas');
  const [orden, setOrden] = useState('operaciones');
  const [categoria, setCategoria] = useState('todos');
  const { docentes: universo, cantidades } = useMemo(() => resumenOperativoDocentes(cierre), [cierre]);
  const seguimientoAdministrativo = ['CONFIRMACION', 'CERRADO'].includes(cierre.estado);
  const [resultadoCopia, setResultadoCopia] = useState('');
  const [copiaManual, setCopiaManual] = useState('');
  const copiar = async (nombre, cargas, etiquetas) => {
    const texto = resumenParaDocente(nombre, cierre.periodo, cargas, etiquetas);
    setCopiaManual('');
    try {
      await navigator.clipboard.writeText(texto);
      setResultadoCopia(`Resumen copiado para ${nombre}.`);
      return true;
    } catch {
      setResultadoCopia('Selecciona el texto para copiar el resumen.');
      setCopiaManual(texto);
      return false;
    }
  };
  const [docenteAbierto, setDocenteAbierto] = useState(null);
  const grupos = new Map();
  const consulta = textoBusqueda(busqueda.trim());
  for (const carga of cierre?.cargas || []) {
    const id = claveDocenteCierre(carga);
    if (categoria !== 'todos' && universo.get(id).categoria !== categoria) continue;
    if (!textoBusqueda(`${carga.docente || ''} ${carga.materia} ${carga.grupo || ''} ${carga.programa_educativo || ''}`).includes(consulta)) continue;
    if (filtro === 'pendientes' && resuelta(carga)) continue;
    const pendientes = sesionesPorAtender(carga);
    if (filtro === 'sin-registro' && !pendientes.some(fila => fila.tipo === 'faltante')) continue;
    if (filtro === 'abiertas' && !pendientes.some(fila => ['abierta', 'correccion'].includes(fila.tipo))) continue;
    if (filtro === 'reposicion' && !pendientes.some(fila => fila.tipo === 'reposicion')) continue;
    if (!grupos.has(id)) grupos.set(id, { id, nombre: (carga.docente || 'Sin docente').replace(/^(Dr|Dra|Mtro|Mtra|Ing)\.(?=\S)/i, '$1. '), cargas: [], pendientes: 0 });
    const docente = grupos.get(id);
    docente.cargas.push(carga);
    if (carga.estado !== 'CERRADA_ADMINISTRATIVA') docente.pendientes += pendientes.length;
  }
  const valorOrden = docente => {
    const resumen = universo.get(docente.id);
    switch (orden) {
      case 'operaciones': return resumen.activas;
      case 'faltantes': return resumen.cobertura || resumen.sinRegistro > 0 ? resumen.sinRegistro : -1;
      case 'cierre': return seguimientoAdministrativo ? resumen.pendientes : 0;
      case 'pendientes': return docente.pendientes;
      default: return 0;
    }
  };
  const docentes = [...grupos.values()].sort((a, b) =>
    valorOrden(b) - valorOrden(a) || a.nombre.localeCompare(b.nombre, 'es'));
  const categorias = [
    ['todos', 'Todos los docentes'],
    ['activas', 'Con operaciones activas'],
    ['faltantes', 'Solo sesiones sin registro'],
    ['sinSituaciones', 'Sin estas situaciones'],
  ];
  if (!cierre?.cargas?.length) return <p className={`py-3 text-sm ${textoSecundario}`}>No hay cargas sujetas a cierre en este periodo.</p>;

  return <section className={`${superficieCierre} space-y-3 p-3 sm:p-4`} aria-labelledby="seguimiento-docente">
    <div>
      <h2 id="seguimiento-docente" className="font-semibold">Seguimiento por docente</h2>
      <p className={`text-xs ${textoSecundario}`}>Una sesión sin registro indica que falta evidencia en SIGA. Las clases abiertas o en corrección se muestran aparte.</p>
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Clasificar docentes del padrón">
      {categorias.map(([id, etiqueta]) => <button key={id} type="button"
        aria-pressed={categoria === id} onClick={() => setCategoria(id)}
        className={`rounded-lg border px-2.5 py-2 text-xs font-semibold ${focoCierre} ${categoria === id
          ? 'border-emerald-600 bg-emerald-700 text-[#fff]'
          : 'border-[var(--surface-border)] hover:bg-[var(--surface-panel-soft)]'}`}>
        {etiqueta} <span className="ml-1 tabular-nums">{cantidades[id]}</span>
      </button>)}
    </div>
    <p className={`text-xs ${textoSecundario}`}>Los totales se calculan sobre el padrón completo. La búsqueda y «Mostrar cargas» afectan las filas visibles.
      {cantidades.indeterminada > 0 && ` Cobertura no determinable: ${cantidades.indeterminada} ${cantidades.indeterminada === 1 ? 'docente' : 'docentes'} en «Todos los docentes».`}
    </p>
    <div className="cierre-filtros">
      <label className="text-sm">Buscar docente, materia, grupo o programa
        <input type="search" className="input-dark mt-1 w-full" value={busqueda} onChange={e => setBusqueda(e.target.value)} />
      </label>
      <label className="text-sm">Mostrar cargas
        <select className="input-dark mt-1 w-full" value={filtro} onChange={e => setFiltro(e.target.value)}>
          <option value="todas">Todas</option>
          <option value="pendientes">Sin resolver</option>
          <option value="sin-registro">Con fechas sin registro</option>
          <option value="abiertas">Con operaciones activas</option>
          <option value="reposicion">Con reposición pendiente</option>
        </select>
      </label>
      <label className="text-sm">Ordenar docentes
        <select className="input-dark mt-1 w-full" value={orden === 'cierre' && !seguimientoAdministrativo ? 'nombre' : orden} onChange={e => setOrden(e.target.value)}>
          <option value="operaciones">Más operaciones activas</option>
          <option value="faltantes">Más sesiones sin registro</option>
          {seguimientoAdministrativo && <option value="cierre">Más cargas pendientes de cierre</option>}
          <option value="pendientes">Más por revisar</option>
          <option value="nombre">Nombre</option>
        </select>
      </label>
    </div>

    {resultadoCopia && <p role="status" className="text-sm">{resultadoCopia}</p>}
    {copiaManual && <textarea aria-label="Resumen para copiar" className="input-dark w-full" readOnly rows={5}
      value={copiaManual} onFocus={e => e.target.select()} />}
    {docentes.length === 0 && <p className="py-3 text-sm text-slate-400">No hay cargas que coincidan con la selección y los filtros.</p>}
    {docentes.map(({ id, nombre, cargas, pendientes }) => {
      const abierto = docenteAbierto === id || (docenteAbierto === null && consulta && docentes.length === 1);
      const filas = [...cargas].sort((a, b) =>
        a.materia.localeCompare(b.materia, 'es') || (a.grupo || '').localeCompare(b.grupo || '', 'es')
        || a.dia_semana - b.dia_semana || (a.hora_inicio || '').localeCompare(b.hora_inicio || ''));
      const materias = new Map();
      for (const carga of filas) {
        const clave = claveMateria(carga);
        if (!materias.has(clave)) materias.set(clave, []);
        materias.get(clave).push(carga);
      }
      const etiquetas = etiquetasMaterias((cierre.cargas || []).filter(carga =>
        claveDocenteCierre(carga) === id));
      const confirmadas = cargas.filter(carga => carga.estado === 'CONFIRMADA_DOCENTE').length;
      const administrativas = cargas.filter(carga => carga.estado === 'CERRADA_ADMINISTRATIVA').length;
      const sinRegistro = cargas.every(carga => carga.resumen.clases_esperadas != null)
        ? cargas.reduce((total, carga) => total + (carga.resumen.fechas_sin_registro || []).length, 0) : null;
      const activas = cargas.reduce((total, carga) => total + (carga.resumen.clases_abiertas || 0), 0);
      return <section key={id} className="border-t border-[var(--surface-border)] pt-1">
        <button type="button" aria-expanded={Boolean(abierto)} onClick={() => setDocenteAbierto(abierto ? false : id)}
          className={`cierre-docente-fila w-full rounded-lg px-2 py-2 text-left hover:bg-[var(--surface-panel-soft)] ${focoCierre}`}>
          <span className="cierre-docente-nombre font-semibold">{nombre}</span>
          <span className={`cierre-docente-datos text-xs tabular-nums ${textoSecundario}`}>
            <span><strong>{cargas.length}</strong> {cargas.length === 1 ? 'carga' : 'cargas'}</span>
            <span>{sinRegistro == null ? 'Sin registro: no determinable' : <><strong>{sinRegistro}</strong> sin registro</>}</span>
            <span className={activas > 0 ? 'text-[color:var(--accent-warning-ui)]' : ''}><strong>{activas}</strong> {activas === 1 ? 'operación activa' : 'operaciones activas'}{universo.get(id).historicas > 0 && <small className={`block ${textoSecundario}`}>+ {universo.get(id).historicas} {universo.get(id).historicas === 1 ? 'histórica' : 'históricas'}</small>}</span>
            {['CONFIRMACION', 'CERRADO'].includes(cierre.estado) && <>
              <span><strong>{confirmadas}</strong> confirmadas</span>
              <span><strong>{administrativas}</strong> administrativas</span>
              <span><strong>{cargas.length - confirmadas - administrativas}</strong> pendientes</span>
            </>}
          </span>
          <span aria-hidden="true" className="cierre-docente-expansion">{abierto ? '▴' : '▾'}</span>
        </button>
        {abierto && <div className="mt-2">
          <details className="mb-2 text-xs text-slate-500">
            <summary className="cursor-pointer">Cómo se calcula el total</summary>
            <p className="mt-1">Cada horario y fecha cuenta una vez. Las clases abiertas o en corrección se cuentan en su estado. Las no impartidas sin reposición pendiente quedan en el detalle.</p>
          </details>
          {pendientes > 0 && <BotonCopiar texto="Copiar resumen para el docente"
            ayuda="Incluye las cargas visibles con los filtros actuales" clase="mb-2 inline-grid px-3 py-2"
            copiar={() => copiar(nombre, cargas, etiquetas)} />}
          {cierre.permite_cierre_administrativo && cargas.some(carga => !resuelta(carga)) && (
            <button type="button" className={`mb-3 rounded border border-amber-500/40 px-3 py-2 ${focoCierre}`}
              onClick={() => abrirAdministrativo(cierre.cargas.filter(carga => claveDocenteCierre(carga) === id && !resuelta(carga)))}>
              Resolver cargas administrativamente
            </button>
          )}
          {[...materias].map(([clave, bloques]) => <MateriaCierre key={clave} bloques={bloques} titulo={etiquetas.get(clave)} cierre={cierre} copiar={() => copiar(nombre, bloques, etiquetas)}
            abrirReapertura={abrirReapertura} abrirAdministrativo={abrirAdministrativo} />)}
        </div>}
      </section>;
    })}
  </section>;
}

export default function CalendarioAcademico() {
  const contexto = usePeriodo();
  return contexto.periodo?.puede_administrar
    ? <CalendarioAdministracion {...contexto} />
    : <AdminLayout><CalendarioConsulta key={contexto.periodo?.id} periodo={contexto.periodo} cargandoPeriodo={contexto.cargando} /></AdminLayout>;
}

function CalendarioAdministracion({ periodo, actualizarPeriodo }) {
  const periodoId = periodo?.id ? String(periodo.id) : '';
  const [calendario, setCalendario] = useState(null);
  const [cierre, setCierre] = useState(null);
  const [consultaCierre, setConsultaCierre] = useState(null);
  const solicitudCierre = useRef(0);
  const [cursor, setCursor] = useState(new Date());
  const [modal, setModal] = useState(null);
  const [accion, setAccion] = useState(null);
  const [motivoAccion, setMotivoAccion] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [modalCierre, setModalCierre] = useState(null);
  const [formCierre, setFormCierre] = useState({ inicio: '', fin: '', motivo: '', horas: 24 });
  const [form, setForm] = useState(VACIO);
  const [historial, setHistorial] = useState([]);
  const [verHistorial, setVerHistorial] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [vista, setVista] = useState('mes');
  const [seccion, setSeccion] = useState('fechas');
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const [tiposVisibles, setTiposVisibles] = useState(() => new Set(TIPOS.map(t => t[0])));
  const [eventoDetalle, setEventoDetalle] = useState(null);

  const cargar = useCallback(async id => {
    if (!id) return;
    const solicitud = ++solicitudCierre.current;
    setConsultaCierre({ id, estado: 'cargando' });
    try {
      const [calRes, cierreRes] = await Promise.all([
        api.get('/calendario-academico', { params: { periodo_id: id } }),
        api.get('/cierre-academico', { params: { periodo_id: id } }),
      ]);
      if (solicitud !== solicitudCierre.current) return;
      setCalendario(calRes.data); setCierre(cierreRes.data);
      setConsultaCierre({ id, estado: 'lista' });
    } catch (e) {
      if (solicitud !== solicitudCierre.current) return;
      setConsultaCierre({ id, estado: 'error', detalle: e.response?.data?.detail });
    }
  }, []);

  useEffect(() => {
    if (!periodoId) return;
    setError('');
    cargar(periodoId);
  }, [cargar, periodoId]);

  const eventos = useMemo(() => calendario?.eventos || [], [calendario]);
  const eventosVisibles = useMemo(() => eventos.filter(e => tiposVisibles.has(e.tipo)).sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio)), [eventos, tiposVisibles]);
  const cuatrimestreCerrado = cierre?.estado === 'CERRADO';
  const puedeAdministrar = Boolean(periodo?.puede_administrar);
  const finActividades = useMemo(() => {
    const porTipo = tipo => eventos.filter(e => e.tipo === tipo).sort((a, b) => b.fecha_fin.localeCompare(a.fecha_fin))[0];
    return porTipo('FIN_ACTIVIDADES_ACADEMICAS') || porTipo('FIN_CUATRIMESTRE') || null;
  }, [eventos]);
  const hoyLocal = isoLocal(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  const cierreDisponible = Boolean(finActividades && hoyLocal > finActividades.fecha_fin);
  const estadoCierre = cierre?.estado || 'ACTIVO';

  const crearCalendario = async () => {
    setGuardando(true); setError('');
    try {
      const { data } = await api.post('/calendario-academico', { periodo_id: Number(periodoId) });
      setCalendario(data); setMensaje('Calendario creado en borrador. Agrega las actividades oficiales antes de publicarlo.');
    } catch (e) { setError(e.response?.data?.detail || 'No se pudo crear el calendario.'); }
    finally { setGuardando(false); }
  };

  const abrirNuevo = fecha => {
    if (!calendario?.puede_editar) return;
    setForm({ ...VACIO, fecha_inicio: fecha, fecha_fin: fecha }); setModal({ tipo: 'nuevo' });
  };
  const abrirEditar = evento => {
    if (!calendario?.puede_editar) return;
    setForm({ ...VACIO, ...evento, motivo_cambio: '' }); setModal({ tipo: 'editar', evento });
  };
  const alternarTipo = tipo => setTiposVisibles(actual => {
    const siguiente = new Set(actual);
    if (siguiente.has(tipo)) siguiente.delete(tipo); else siguiente.add(tipo);
    return siguiente;
  });
  const cambiarTipo = tipo => {
    const spec = TIPO_MAP[tipo];
    const requiere = spec?.[3] ?? true;
    setForm(f => ({ ...f, tipo, color: spec?.[2] || f.color, requiere_asistencia: requiere, permite_iniciar_clase: requiere, genera_alertas: requiere }));
  };
  const guardarEvento = async e => {
    e.preventDefault(); setGuardando(true); setError('');
    try {
      const payload = { ...form };
      if (modal.tipo === 'nuevo') await api.post(`/calendario-academico/${calendario.id}/eventos`, payload);
      else await api.put(`/calendario-academico/${calendario.id}/eventos/${modal.evento.id}`, payload);
      await cargar(periodoId); setModal(null); setMensaje(modal.tipo === 'nuevo' ? 'Actividad agregada al calendario.' : 'Actividad actualizada y registrada en el historial.');
    } catch (err) { setError(err.response?.data?.detail || 'No se pudo guardar la actividad.'); }
    finally { setGuardando(false); }
  };
  const abrirAccion = tipo => { setAccion(tipo); setMotivoAccion(''); setErrorAccion(''); };
  const cancelarEvento = () => abrirAccion('cancelar');
  const cambiarEstado = async estado => {
    if (estado === 'BORRADOR') { abrirAccion('borrador'); return; }
    setGuardando(true); setError(''); setMensaje('');
    try {
      const { data } = await api.put(`/calendario-academico/${calendario.id}/estado`, { estado });
      setCalendario(data); setMensaje('Calendario publicado. Sus reglas ya alimentan el sistema docente.');
    } catch (e) { setError(e.response?.data?.detail || 'No se pudo cambiar el estado.'); }
    finally { setGuardando(false); }
  };
  const confirmarAccion = async e => {
    e.preventDefault(); setErrorAccion(''); setGuardando(true); setMensaje(''); setError('');
    try {
      if (accion === 'cerrar') {
        const { data } = await api.put('/cierre-academico', {
          periodo_id: Number(periodoId), estado: 'CERRADO', observaciones: motivoAccion.trim() || cierre?.observaciones || null,
        });
        setCierre(data);
        actualizarPeriodo({ id: Number(periodoId), estado_periodo: 'CERRADO', es_actual: false, estado_calendario: calendario ? 'CERRADO' : null });
        setMensaje(`${periodo.clave}: cierre completado. La operación académica y su calendario quedan en solo consulta.`);
      } else if (accion === 'precierre') {
        const { data } = await api.put('/cierre-academico', {
          periodo_id: Number(periodoId), estado: 'PRECIERRE', observaciones: cierre?.observaciones || null,
        });
        setCierre(data);
        setMensaje('Pre-cierre iniciado. Ahora puedes preparar la confirmación de las cargas docentes.');
      } else if (accion === 'borrador') {
        await api.put(`/calendario-academico/${calendario.id}/estado`, { estado: 'BORRADOR', motivo: motivoAccion.trim() });
        setMensaje('Calendario en borrador. El cuatrimestre sigue abierto.');
      } else {
        await api.delete(`/calendario-academico/${calendario.id}/eventos/${modal.evento.id}`, { params: { motivo: motivoAccion.trim() } });
        setModal(null); setMensaje('Actividad cancelada; el historial se conserva.');
      }
      await cargar(periodoId); setAccion(null);
    } catch (e) { setErrorAccion(e.response?.data?.detail || 'No se pudo completar la operación.'); }
    finally { setGuardando(false); }
  };
  const abrirHistorial = async () => {
    try { const { data } = await api.get(`/calendario-academico/${calendario.id}/historial`); setHistorial(data); setVerHistorial(true); }
    catch (e) { setError(e.response?.data?.detail || 'No se pudo consultar el historial.'); }
  };
  const configurarCierre = async (estado, fechas = {}) => {
    setGuardando(true); setError(''); setMensaje('');
    try {
      const { data } = await api.put('/cierre-academico', { periodo_id: Number(periodoId), estado, confirmacion_inicio: fechas.inicio || cierre?.confirmacion_inicio || null, confirmacion_fin: fechas.fin || cierre?.confirmacion_fin || null, observaciones: cierre?.observaciones || null });
      setCierre(data); setMensaje(`Cierre académico actualizado a ${estado.toLowerCase()}.`);
      setModalCierre(null);
    } catch (e) { setError(e.response?.data?.detail || 'No se pudo actualizar el cierre académico.'); }
    finally { setGuardando(false); }
  };
  const abrirConfirmacion = () => {
    const hoy = new Date().toISOString().slice(0, 10);
    setFormCierre({ inicio: cierre?.confirmacion_inicio || hoy, fin: cierre?.confirmacion_fin || hoy, motivo: '', horas: 24 });
    setModalCierre({ tipo: 'confirmacion' });
  };
  const abrirReapertura = carga => {
    setFormCierre({ inicio: '', fin: '', motivo: '', horas: 24 });
    setModalCierre({ tipo: 'reapertura', carga });
  };
  const guardarModalCierre = async e => {
    e.preventDefault(); setError('');
    if (modalCierre.tipo === 'confirmacion') {
      await configurarCierre('CONFIRMACION', formCierre); return;
    }
    if (modalCierre.tipo === 'administrativo') {
      if (guardando) return;
      setGuardando(true);
      try {
        const { data } = await api.post('/cierre-academico/cierre-administrativo', {
          periodo_id: Number(periodoId), cargas: modalCierre.seleccion,
          motivo: formCierre.motivo.trim(), vista_previa: modalCierre.vista?.vista_previa,
          historicas: modalCierre.historicas || false,
        });
        if (!modalCierre.vista) {
          setModalCierre({ ...modalCierre, vista: data });
          return;
        }
        setCierre(data);
        setModalCierre(null);
        setMensaje('Cargas resueltas administrativamente.');
      } catch (e) {
        setError(e.response?.data?.detail || 'No se pudo resolver la selección.');
        if (e.response?.status === 409) setModalCierre({ ...modalCierre, vista: null });
      } finally {
        setGuardando(false);
      }
      return;
    }
    try { await api.post(`/cierre-academico/cargas/${modalCierre.carga.carga_id}/reabrir`, { motivo: formCierre.motivo, horas: Number(formCierre.horas) }); await cargar(periodoId); setModalCierre(null); setMensaje(`Carga reabierta por ${formCierre.horas} horas.`); }
    catch (e) { setError(e.response?.data?.detail || 'No se pudo reabrir la carga.'); }
  };

  const tituloSeccion = puedeAdministrar && seccion !== 'fechas'
    ? seccion === 'regularizacion' ? 'Regularización' : 'Cierre académico'
    : 'Calendario académico';
  const bloqueosCierre = cierre ? [
    cierre.resueltas < cierre.total_cargas && 'cargas por resolver',
    cierre.operaciones_academicas_activas > 0 && 'clases abiertas o en corrección',
    cierre.laboratorios?.sesiones_abiertas > 0 && 'bloqueos de laboratorio',
  ].filter(Boolean) : [];
  const snapshot = cuatrimestreCerrado && Number.isInteger(cierre?.reporte_final?.total_cargas)
    ? cierre.reporte_final : null;
  const datosIndicadores = snapshot || cierre;
  const historicasActivas = (datosIndicadores?.operaciones_historicas || []).flatMap(fila => fila.sesiones)
    .filter(sesion => ['ABIERTA', 'CORRECCION'].includes(sesion.estado)).length;
  const solicitudesPorRevisar = (cierre?.cargas || []).flatMap(carga => carga.revisiones_sesion || [])
    .filter(revision => revision.estado === 'EN_REVISION').length;

  return (
    <AdminLayout seccion={seccion !== 'fechas' && puedeAdministrar ? tituloSeccion : undefined}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><h1 className="text-2xl font-bold text-white">{tituloSeccion}</h1></div>
        </div>
        {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{typeof error === 'string' ? error : JSON.stringify(error)}</div>}
        {seccion !== 'cierre' && consultaCierre?.id === periodoId && consultaCierre.estado === 'error' && (
          <p role="alert" className="rounded-xl border border-red-500/30 p-3 text-sm text-red-300 [.theme-day_&]:text-red-700">No se pudo consultar el calendario.</p>
        )}
        {mensaje && <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{mensaje}</div>}
        {puedeAdministrar && <nav aria-label="Calendario académico" className="flex flex-wrap gap-2">
          {[['fechas', 'Calendario de fechas'], ['cierre', 'Cierre académico'], ['regularizacion', solicitudesPorRevisar ? `Regularización (${solicitudesPorRevisar})` : 'Regularización']].map(([id, etiqueta]) => (
            <button key={id} type="button" aria-pressed={seccion === id} onClick={() => setSeccion(id)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold ${focoCierre} ${seccion === id ? 'bg-emerald-700 text-[#fff]' : 'border border-[var(--surface-border)] text-[color:var(--text-primary)] hover:bg-[var(--surface-panel-soft)]'}`}>
              {etiqueta}
            </button>
          ))}
        </nav>}
        {puedeAdministrar && seccion === 'cierre' && (
          <section className="cierre-tablero space-y-3 text-[color:var(--text-primary)]" aria-label="Resumen del cierre académico">
            {(consultaCierre?.id !== periodoId || consultaCierre.estado === 'cargando') ? (
              <EsqueletoCierre />
            ) : consultaCierre.estado === 'error' ? (
              <div className={`${superficieCierre} p-4`} role="alert">
                <p>No se pudo consultar el tablero de cierre.</p>
                {typeof consultaCierre.detalle === 'string' && <p className={`text-sm ${textoSecundario}`}>{consultaCierre.detalle}</p>}
                <button type="button" onClick={() => { setError(''); cargar(periodoId); }} className="mt-2 rounded-lg border border-[var(--surface-border)] px-3 py-2">Reintentar</button>
              </div>
            ) : cierre ? <>
            <header className={`${superficieCierre} flex flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-4 ${cuatrimestreCerrado ? 'border-l-4 border-l-emerald-500' : ''}`}>
              <div className="min-w-0">
                <h2 className="font-semibold">{cierre.periodo || periodo?.clave} <span className={`font-normal ${textoSecundario}`}>· {cuatrimestreCerrado ? 'Cuatrimestre cerrado' : estadoCierre === 'CONFIRMACION' ? cierre.permite_cierre_administrativo ? 'Resolución administrativa' : 'Confirmación docente' : estadoCierre === 'PRECIERRE' ? 'Pre-cierre' : 'Periodo en curso'}</span></h2>
                {cuatrimestreCerrado ? <p className={`text-sm ${textoSecundario}`}>Consulta histórica{cierre.cerrado_en && ` · Cerrado el ${new Date(`${cierre.cerrado_en}Z`).toLocaleString('es-MX')}`}</p>
                  : estadoCierre === 'ACTIVO' ? <p className={`text-sm ${textoSecundario}`}>{finActividades ? `El cierre se habilita después del ${formatearFechaCierre(finActividades.fecha_fin)}.` : 'Define el fin de actividades en el calendario oficial para habilitar el cierre.'}</p>
                  : estadoCierre === 'PRECIERRE' ? <p className={`text-sm ${textoSecundario}`}>En espera de la ventana de confirmación docente.</p>
                  : cierre.confirmacion_fin && <p className={`text-sm ${textoSecundario}`}>Confirmación docente del {formatearFechaCierre(cierre.confirmacion_inicio)} al {formatearFechaCierre(cierre.confirmacion_fin)}{cierre.confirmacion_vigente && ' · Por confirmar por el docente'}{cierre.permite_cierre_administrativo && ' · Plazo vencido'}</p>}
                {estadoCierre === 'CONFIRMACION' && bloqueosCierre.length > 0 && <p className="mt-1 text-xs font-medium text-red-300 [.theme-day_&]:text-red-700">El cierre definitivo requiere atender: {bloqueosCierre.join(', ')}.</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {estadoCierre === 'ACTIVO' && cierreDisponible && <button disabled={guardando} onClick={() => abrirAccion('precierre')} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-[#fff] disabled:opacity-50">Comenzar cierre del cuatrimestre</button>}
                {estadoCierre === 'PRECIERRE' && <button disabled={guardando} onClick={abrirConfirmacion} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-[#fff] disabled:opacity-50">Solicitar confirmación a docentes</button>}
                {estadoCierre === 'CONFIRMACION' && <>
                  <button disabled={guardando} onClick={abrirConfirmacion} className="rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold disabled:opacity-50">Ampliar plazo</button>
                  {bloqueosCierre.length === 0 && <button disabled={guardando} title="Cierra definitivamente el cuatrimestre y archiva su calendario" onClick={() => abrirAccion('cerrar')} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-[#fff] disabled:opacity-50">Cerrar definitivamente</button>}
                </>}
                {cierre?.reporte_final && <button type="button" onClick={() => {
              const archivo = new Blob([JSON.stringify(cierre.reporte_final, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(archivo);
              const link = document.createElement('a');
              link.href = url;
              link.download = `Cierre ${cierre.periodo}.json`;
              link.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }} className={`rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold hover:bg-[var(--surface-panel-soft)] ${focoCierre}`}>Descargar reporte final (JSON)</button>}
              </div>
            </header>
            {cuatrimestreCerrado && <h3 className={`px-1 text-sm font-semibold ${textoSecundario}`}>{snapshot ? 'Indicadores registrados al cierre' : 'Indicadores actuales · Sin instantánea disponible'}</h3>}
            <IndicadoresCierre cierre={datosIndicadores} mostrarAvance={['CONFIRMACION', 'CERRADO'].includes(estadoCierre)} historicas={historicasActivas} />
            {cierre?.historial_plazos?.length > 0 && <details className="mt-2 text-xs text-slate-400">
              <summary>Historial de plazos</summary>
              {cierre.historial_plazos.map(p => <p key={p.fecha}>{new Date(p.fecha + 'Z').toLocaleString('es-MX')} · {p.inicio} a {p.fin}</p>)}
            </details>}
            {cierre?.laboratorios?.detalle_abiertas?.length > 0 && <details className="mt-2 text-xs text-amber-300">
              <summary>Ver sesiones de laboratorio pendientes</summary>
              {cierre.laboratorios.detalle_abiertas.map(sesion => <p key={sesion.tipo + sesion.id}>{sesion.laboratorio} · {sesion.tipo} {sesion.id}{sesion.reservacion_id && ` · Reserva ${sesion.reservacion_id}`} · {sesion.estado}</p>)}
            </details>}
            {cuatrimestreCerrado && <p className={`px-1 text-sm ${textoSecundario}`}>El seguimiento y las excepciones muestran el estado actual e incluyen las reaperturas registradas.</p>}
            <OperacionesHistoricas cierre={cierre} abrirAdministrativo={cargas => {
              setError('');
              setFormCierre({ motivo: '' });
              setModalCierre({ tipo: 'administrativo', historicas: true, cargas,
                seleccion: cargas.length === 1 ? [cargas[0].carga_id] : [], vista: null });
            }} />
            <CargasCierre key={periodoId} cierre={cierre} abrirReapertura={abrirReapertura}
              abrirAdministrativo={origen => {
                const cargas = Array.isArray(origen) ? origen : [origen];
                setError('');
                setFormCierre({ motivo: '' });
                setModalCierre({ tipo: 'administrativo', cargas, seleccion: cargas.length === 1 ? [cargas[0].carga_id] : [], vista: null });
              }} />
            </> : <p className={`${superficieCierre} p-4`}>No hay información del cierre para este periodo.</p>}
          </section>
        )}
        {puedeAdministrar && seccion === 'regularizacion' && <>
          <VentanaExtraordinaria key={`ventana-${periodoId}`} cierre={cierre} recargar={() => cargar(periodoId)} />
          <RevisionesSesion key={periodoId} cierre={cierre} recargar={() => cargar(periodoId)} />
        </>}
        {(!puedeAdministrar || seccion === 'fechas') && (!calendario ? (
          <div className="glass rounded-2xl p-8 text-center"><h2 className="text-lg font-semibold text-white">{periodo?.clave} todavía no tiene calendario publicado</h2><p className="mt-2 text-sm text-slate-400">{cuatrimestreCerrado ? 'Cuatrimestre cerrado. No se pueden crear calendarios ni registrar clases.' : 'El calendario oficial se mostrará cuando División de Carrera lo publique.'}</p>{puedeAdministrar && !cuatrimestreCerrado && <button onClick={crearCalendario} disabled={guardando} className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white">Crear calendario en borrador</button>}</div>
        ) : <>
          <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
            <div><div className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${calendario.estado === 'PUBLICADO' ? 'bg-emerald-500/15 text-emerald-300' : calendario.estado === 'CERRADO' ? 'bg-slate-500/20 text-slate-300' : 'bg-amber-500/15 text-amber-300'}`}>{calendario.estado}</span><span className="text-xs text-slate-500">Versión {calendario.version}</span></div><p className="mt-2 text-xs text-slate-400">{calendario.estado === 'PUBLICADO' ? 'Las reglas están activas en el sistema docente.' : calendario.estado === 'BORRADOR' ? 'Los cambios aún no afectan al sistema docente.' : 'Calendario archivado. Sus fechas e historial se conservan para consulta.'}</p></div>
            <div className="flex flex-wrap gap-2">{calendario.puede_editar && calendario.estado === 'BORRADOR' && <button disabled={guardando} onClick={() => cambiarEstado('PUBLICADO')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">Publicar calendario</button>}{calendario.puede_editar && calendario.estado === 'PUBLICADO' && <><button disabled={guardando} onClick={() => cambiarEstado('BORRADOR')} className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white">Volver a borrador</button></>} {puedeAdministrar && <button onClick={abrirHistorial} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-300">Ver historial</button>}</div>
          </div>
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2"><button aria-label="Mes anterior" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-slate-300 hover:bg-white/10">←</button><button onClick={() => setCursor(new Date())} className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5">Hoy</button><button aria-label="Mes siguiente" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-slate-300 hover:bg-white/10">→</button></div>
              <h2 className="order-first w-full text-xl font-bold capitalize text-white sm:order-none sm:w-auto">{MESES[cursor.getMonth()]} {cursor.getFullYear()}</h2>
              <div className="flex items-center gap-2">
                <div className="flex rounded-xl border border-white/10 bg-black/10 p-1"><button onClick={() => setVista('mes')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${vista === 'mes' ? 'bg-emerald-600 text-white' : 'text-slate-400'}`}>Mes</button><button onClick={() => setVista('agenda')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${vista === 'agenda' ? 'bg-emerald-600 text-white' : 'text-slate-400'}`}>Agenda</button></div>
                <button onClick={() => setFiltrosAbiertos(!filtrosAbiertos)} className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5">Filtros <span className="text-emerald-400">{tiposVisibles.size}/{TIPOS.length}</span></button>
              </div>
            </div>
            {filtrosAbiertos && <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4"><div className="mb-3 flex items-center justify-between"><div><h3 className="text-sm font-semibold text-white">Simbología del calendario</h3><p className="text-xs text-slate-500">Selecciona qué actividades deseas visualizar.</p></div><button onClick={() => setTiposVisibles(new Set(TIPOS.map(t => t[0])))} className="text-xs font-semibold text-emerald-400">Mostrar todas</button></div><div className="flex flex-wrap gap-2">{TIPOS.map(t => <button key={t[0]} onClick={() => alternarTipo(t[0])} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${tiposVisibles.has(t[0]) ? 'border-white/15 bg-white/[0.06] text-slate-200' : 'border-white/5 text-slate-600 opacity-60'}`}><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t[2] }} />{t[1]} {tiposVisibles.has(t[0]) ? '✓' : ''}</button>)}</div></div>}
            <div className={vista === 'mes' ? 'hidden md:block' : 'hidden'}><CalendarGrid cursor={cursor} eventos={eventosVisibles} onDay={abrirNuevo} onEvent={setEventoDetalle} /></div>
            <div className={vista === 'agenda' ? 'block' : 'md:hidden'}><Agenda eventos={eventosVisibles} onEvent={setEventoDetalle} /></div>
            <p className="text-xs text-slate-500">Selecciona una actividad para consultar sus detalles{calendario.puede_editar ? '; selecciona un día vacío para agregar una nueva' : ''}.</p>
          </section>
        </>)}
      </div>
      {eventoDetalle && (() => { const spec = TIPO_MAP[eventoDetalle.tipo] || TIPO_MAP.OTRO; const sinEfecto = !eventoDetalle.requiere_asistencia && !eventoDetalle.permite_iniciar_clase && !eventoDetalle.genera_alertas; return <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-sm" onClick={() => setEventoDetalle(null)}><aside className="h-full w-full max-w-md overflow-y-auto border-l border-white/10 bg-slate-900 p-6 shadow-2xl" onClick={e => e.stopPropagation()}><div className="flex items-start justify-between gap-4"><span className="rounded-full border border-white/10 px-3 py-1 text-xs font-semibold text-slate-200"><i className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: eventoDetalle.color || spec[2] }} />{spec[4]}</span><button onClick={() => setEventoDetalle(null)} className="text-2xl leading-none text-slate-400 hover:text-white" aria-label="Cerrar detalle">×</button></div><div className="mt-8"><div className="flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-bold text-white" style={{ backgroundColor: eventoDetalle.color || spec[2] }}>{spec[5]}</div><h2 className="mt-4 text-2xl font-bold text-white">{eventoDetalle.titulo}</h2><p className="mt-2 text-sm font-medium text-slate-300">{new Date(`${eventoDetalle.fecha_inicio}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}{eventoDetalle.fecha_fin !== eventoDetalle.fecha_inicio ? ` — ${new Date(`${eventoDetalle.fecha_fin}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</p>{eventoDetalle.descripcion ? <p className="mt-6 whitespace-pre-line text-sm leading-6 text-slate-400">{eventoDetalle.descripcion}</p> : <p className="mt-6 text-sm italic text-slate-600">Esta actividad no tiene una descripción adicional.</p>}<div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Operación docente</p>{sinEfecto ? <div className="mt-3"><p className="text-sm font-semibold text-slate-200">Sin efecto en la operación docente</p><p className="mt-1 text-sm leading-5 text-slate-400">Este evento es únicamente informativo. No modifica las clases, asistencias ni alertas.</p></div> : <div className="mt-3 space-y-2.5 text-sm">{[[eventoDetalle.requiere_asistencia, 'Requiere registro de asistencia', 'No requiere registro de asistencia'], [eventoDetalle.permite_iniciar_clase, 'Permite iniciar clases', 'No permite iniciar clases'], [eventoDetalle.genera_alertas, 'Genera alertas automáticas', 'No genera alertas automáticas']].map(([activo, positivo, negativo]) => <p key={positivo} className={`flex items-start gap-2 ${activo ? 'text-emerald-300' : 'text-slate-400'}`}><span className="font-bold" aria-hidden="true">{activo ? '✓' : '×'}</span><span>{activo ? positivo : negativo}</span></p>)}</div>}</div></div>{calendario?.puede_editar && <button onClick={() => { const actual = eventoDetalle; setEventoDetalle(null); abrirEditar(actual); }} className="mt-8 w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-500">Editar actividad</button>}</aside></div>; })()}
      {accion && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm" onKeyDown={e => { if (e.key === 'Escape' && !guardando) setAccion(null); }}>
        <form role="dialog" aria-modal="true" aria-labelledby="titulo-accion-calendario" onSubmit={confirmarAccion} className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl" style={{ background: 'var(--main-bg)', color: 'var(--main-text)', borderColor: 'var(--topbar-border)' }}>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-500">{periodo?.clave}</p>
          <h2 id="titulo-accion-calendario" className="mt-2 text-xl font-bold">{accion === 'cerrar' ? 'Cerrar definitivamente el cuatrimestre' : accion === 'precierre' ? 'Comenzar cierre del cuatrimestre' : accion === 'borrador' ? 'Volver el calendario a borrador' : 'Cancelar actividad del calendario'}</h2>
          <p className="mt-3 text-sm leading-6 opacity-80">{accion === 'cerrar' ? 'Esta es la etapa final: se cerrará la operación académica, se archivará el calendario y la agenda de laboratorio. No se podrán crear ni activar materias.' : accion === 'precierre' ? 'El periodo dejará su operación normal e iniciará el proceso de cierre. Después podrás solicitar a los docentes que revisen y confirmen sus materias.' : accion === 'borrador' ? 'Las reglas del calendario dejarán de aplicarse hasta que vuelvas a publicarlo. Esta acción no cierra el cuatrimestre.' : 'La actividad dejará de aplicarse. El registro se conservará en el historial.'}</p>
          {accion !== 'precierre' && <label className="mt-5 block text-sm">{accion === 'cerrar' ? 'Observaciones del cierre (opcional)' : 'Motivo del cambio *'}<textarea autoFocus required={accion !== 'cerrar'} minLength={accion === 'cerrar' ? undefined : 5} maxLength={500} value={motivoAccion} onChange={e => setMotivoAccion(e.target.value)} className="input-dark mt-2 min-h-24" /></label>}
          {errorAccion && <p role="alert" className="mt-3 text-sm text-red-500">{typeof errorAccion === 'string' ? errorAccion : JSON.stringify(errorAccion)}</p>}
          <div className="mt-6 flex justify-end gap-3"><button type="button" disabled={guardando} onClick={() => setAccion(null)} className="rounded-xl border px-4 py-2 text-sm disabled:opacity-40">Cancelar</button><button disabled={guardando} type="submit" className={`rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-40 ${accion === 'cerrar' ? 'bg-red-600' : 'bg-emerald-600'}`}>{guardando ? 'Procesando…' : accion === 'cerrar' ? 'Confirmar cierre definitivo' : accion === 'precierre' ? 'Sí, comenzar el cierre' : 'Confirmar cambio'}</button></div>
        </form>
      </div>}
      {modal && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"><form onSubmit={guardarEvento} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl"><div className="flex justify-between"><div><h2 className="text-lg font-bold text-white">{modal.tipo === 'nuevo' ? 'Nueva actividad' : 'Editar actividad'}</h2><p className="text-xs text-slate-400">Define cómo esta fecha afecta la operación docente.</p></div><button type="button" onClick={() => setModal(null)} className="text-2xl text-slate-400">×</button></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm text-slate-300 sm:col-span-2">Nombre *<input required value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} className="input-dark mt-1" /></label><label className="text-sm text-slate-300 sm:col-span-2">Tipo<select value={form.tipo} onChange={e => cambiarTipo(e.target.value)} className="input-dark mt-1">{TIPOS.map(t => <option key={t[0]} value={t[0]}>{t[1]}</option>)}</select></label><label className="text-sm text-slate-300">Fecha inicial<input required type="date" value={form.fecha_inicio} onChange={e => setForm({ ...form, fecha_inicio: e.target.value })} className="input-dark mt-1" /></label><label className="text-sm text-slate-300">Fecha final<input required type="date" value={form.fecha_fin} onChange={e => setForm({ ...form, fecha_fin: e.target.value })} className="input-dark mt-1" /></label><label className="text-sm text-slate-300 sm:col-span-2">Descripción<textarea value={form.descripcion || ''} onChange={e => setForm({ ...form, descripcion: e.target.value })} className="input-dark mt-1 min-h-20" /></label><div className="space-y-2 rounded-xl border border-white/10 p-4 text-sm text-slate-300 sm:col-span-2">{[['requiere_asistencia','Requiere registro de asistencia'],['permite_iniciar_clase','Permite iniciar una clase'],['genera_alertas','Genera alertas por falta de registro']].map(([key,label]) => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={form[key]} onChange={e => setForm({ ...form, [key]: e.target.checked })} />{label}</label>)}</div>{calendario.estado === 'PUBLICADO' && <label className="text-sm text-slate-300 sm:col-span-2">Motivo del cambio *<textarea required minLength={5} value={form.motivo_cambio} onChange={e => setForm({ ...form, motivo_cambio: e.target.value })} className="input-dark mt-1" /></label>}</div><div className="mt-6 flex justify-between gap-3">{modal.tipo === 'editar' ? <button type="button" onClick={cancelarEvento} className="rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-300">Cancelar actividad</button> : <span />}<div className="flex gap-2"><button type="button" onClick={() => setModal(null)} className="rounded-lg bg-white/5 px-4 py-2 text-sm text-slate-300">Cerrar</button><button disabled={guardando} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">{guardando ? 'Guardando…' : 'Guardar'}</button></div></div></form></div>}
      {modalCierre?.tipo === 'administrativo' && <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3 sm:p-5">
        <form role="dialog" aria-modal="true" aria-labelledby="titulo-resolucion" onSubmit={guardarModalCierre}
          className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-xl [.theme-day_&]:border-slate-200 [.theme-day_&]:bg-white [.theme-day_&]:text-slate-900">
          <header className="space-y-2 px-4 pb-3 pt-4 sm:px-6">
            <h2 id="titulo-resolucion" className="text-lg font-semibold">{modalCierre.historicas ? 'Resolver clases pendientes' : 'Resolver cargas administrativamente'}</h2>
            <p className="text-sm">{modalCierre.cargas[0].docente} · {cierre.periodo}</p>
            <ol aria-label="Progreso" className="flex flex-wrap gap-2 text-xs font-semibold">
              {['Selección', 'Confirmación'].map((paso, indice) => {
                const actual = indice === Number(Boolean(modalCierre.vista));
                return <li key={paso} aria-current={actual ? 'step' : undefined}
                  className={actual ? 'rounded-full bg-emerald-700 px-3 py-1 text-[#fff]' : 'rounded-full border border-current px-3 py-1'}>
                  {indice + 1}. {paso}
                </li>;
              })}
            </ol>
          </header>
          <div className="min-h-0 space-y-3 overflow-y-auto px-4 pb-4 sm:px-6">
            {modalCierre.vista ? <>
              <dl className="grid grid-cols-3 gap-2 text-sm">
                <div className="rounded-lg border border-slate-500/40 p-2"><dt>Cargas</dt><dd className="text-lg font-semibold">{modalCierre.vista.cargas.length}</dd></div>
                <div className="rounded-lg border border-slate-500/40 p-2"><dt>Sin registro</dt><dd className="text-lg font-semibold">{modalCierre.vista.cargas.some(carga => carga.resumen.clases_esperadas == null) ? 'Parcial' : modalCierre.vista.cargas.reduce((total, carga) => total + carga.resumen.fechas_sin_registro.length, 0)}</dd></div>
                <div className="rounded-lg border border-slate-500/40 p-2"><dt>Abiertas o en corrección</dt><dd className="text-lg font-semibold">{modalCierre.vista.cargas.reduce((total, carga) => total + carga.sesiones_activas.length, 0)}</dd></div>
              </dl>
              <ul className="space-y-2">
                {modalCierre.vista.cargas.map(carga => {
                  const original = modalCierre.cargas.find(item => item.carga_id === carga.carga_id);
                  return <li key={carga.carga_id} className="rounded-lg border border-slate-500/40 p-3 text-sm">
                    <h3 className="font-semibold">{original.materia} · {original.grupo}</h3>
                    <p>{agendaCarga(original) || 'Sin horario'} · Sin registro: {carga.resumen.clases_esperadas == null ? 'No determinable' : carga.resumen.fechas_sin_registro.length}</p>
                    {carga.sesiones_activas.map(sesion => <p key={sesion.id}><time dateTime={sesion.fecha}>{new Date(sesion.fecha + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}</time> · {sesion.estado === 'CORRECCION' ? 'En corrección' : 'Abierta'}</p>)}
                  </li>;
                })}
              </ul>
              <div className="rounded-lg bg-slate-500/10 p-3 text-sm"><h3 className="font-semibold">Motivo registrado</h3><p className="whitespace-pre-wrap break-words">{formCierre.motivo.trim()}</p></div>
              <p className="text-sm">{modalCierre.historicas ? 'Se resolverán administrativamente las clases enumeradas. Las asignaciones anteriores siguen inactivas. Esta resolución no acredita que las clases hayan sido impartidas.' : 'Se resolverán las cargas y las clases activas enumeradas. La resolución no acredita impartición.'} Se conservan los faltantes, las asistencias y la bitácora. Los bloqueos de laboratorio se atienden por separado.</p>
            </> : <>
              <fieldset disabled={guardando} className="space-y-2 text-sm">
                <legend className="mb-2 font-semibold">Cargas elegibles</legend>
                <label className="flex min-h-10 items-center gap-2 font-semibold">
                  <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={modalCierre.seleccion.length === modalCierre.cargas.length}
                    onChange={e => setModalCierre({ ...modalCierre, seleccion: e.target.checked ? modalCierre.cargas.map(carga => carga.carga_id) : [] })} />
                  Seleccionar todas las cargas elegibles
                </label>
                <p aria-live="polite">{modalCierre.seleccion.length} de {modalCierre.cargas.length} seleccionadas</p>
                {modalCierre.cargas.map(carga => <label key={carga.carga_id} className="flex min-h-10 items-center gap-2 rounded-lg border border-slate-500/40 p-2">
                  <input type="checkbox" className="h-4 w-4 shrink-0 accent-emerald-600" checked={modalCierre.seleccion.includes(carga.carga_id)}
                    onChange={e => setModalCierre({ ...modalCierre, seleccion: e.target.checked
                      ? [...modalCierre.seleccion, carga.carga_id] : modalCierre.seleccion.filter(id => id !== carga.carga_id) })} />
                  {carga.materia} · {carga.grupo} · {agendaCarga(carga) || 'Sin horario'}
                </label>)}
              </fieldset>
              <label className="block text-sm font-semibold">Motivo (obligatorio)
                <textarea required minLength={5} maxLength={1000} value={formCierre.motivo}
                  onChange={e => setFormCierre({ ...formCierre, motivo: e.target.value })} className="input-dark mt-1 min-h-20 w-full" />
              </label>
            </>}
            {error && <p role="alert" className="text-sm text-red-400 [.theme-day_&]:text-red-700">{typeof error === 'string' ? error : JSON.stringify(error)}</p>}
          </div>
          <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-500/40 p-3 sm:px-6">
            <button type="button" disabled={guardando} className="rounded-lg border border-slate-500/40 px-3 py-2 text-sm" onClick={() => setModalCierre(null)}>Cancelar</button>
            {modalCierre.vista && <button type="button" disabled={guardando} className="rounded-lg border border-slate-500/40 px-3 py-2 text-sm" onClick={() => setModalCierre({ ...modalCierre, vista: null })}>Volver a selección</button>}
            <button disabled={guardando || !modalCierre.seleccion.length || formCierre.motivo.trim().length < 5} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {modalCierre.vista ? 'Confirmar resolución administrativa' : 'Revisar selección'}
            </button>
          </footer>
        </form>
      </div>}
      {modalCierre && modalCierre.tipo !== 'administrativo' && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"><form onSubmit={guardarModalCierre} className="w-full max-w-lg rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-amber-300">Cierre académico</p><h2 className="mt-1 text-lg font-bold text-white">{modalCierre.tipo === 'confirmacion' ? 'Abrir confirmación docente' : 'Reabrir carga docente'}</h2><p className="mt-1 text-sm text-slate-400">{modalCierre.tipo === 'confirmacion' ? 'Define el periodo en el que cada docente revisará y confirmará sus materias.' : `${modalCierre.carga.materia} · ${modalCierre.carga.docente}`}</p></div><button type="button" onClick={() => setModalCierre(null)} className="text-2xl leading-none text-slate-400 hover:text-white">×</button></div>{modalCierre.tipo === 'confirmacion' ? <div className="mt-6 grid gap-4 sm:grid-cols-2"><label className="text-sm text-slate-300">Inicio de confirmación<input required type="date" readOnly={estadoCierre === 'CONFIRMACION'} value={formCierre.inicio} onChange={e => setFormCierre({ ...formCierre, inicio: e.target.value })} className="input-dark mt-1.5" /></label><label className="text-sm text-slate-300">Fin de confirmación<input required type="date" min={cierre?.confirmacion_fin || formCierre.inicio} value={formCierre.fin} onChange={e => setFormCierre({ ...formCierre, fin: e.target.value })} className="input-dark mt-1.5" /></label><p className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-3 text-xs text-blue-200 sm:col-span-2">Durante estas fechas, los docentes podrán confirmar únicamente materias sin clases abiertas.</p></div> : <div className="mt-6 space-y-4"><label className="block text-sm text-slate-300">Motivo de la reapertura *<textarea required minLength={5} value={formCierre.motivo} onChange={e => setFormCierre({ ...formCierre, motivo: e.target.value })} className="input-dark mt-1.5 min-h-24" placeholder="Describe la información que debe corregirse" /></label><label className="block text-sm text-slate-300">Tiempo disponible<select value={formCierre.horas} onChange={e => setFormCierre({ ...formCierre, horas: e.target.value })} className="input-dark mt-1.5"><option value="12">12 horas</option><option value="24">24 horas</option><option value="48">48 horas</option><option value="72">72 horas</option><option value="168">7 días</option></select></label></div>}<div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setModalCierre(null)} className="rounded-lg bg-white/5 px-4 py-2 text-sm text-slate-300">Cancelar</button><button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">{modalCierre.tipo === 'confirmacion' ? 'Abrir confirmación' : 'Autorizar reapertura'}</button></div></form></div>}
      {verHistorial && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"><div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-6"><div className="flex items-start justify-between gap-4"><div><h2 className="text-lg font-bold text-white">Historial del calendario</h2><p className="mt-1 text-xs text-slate-500">Registro de publicaciones, reaperturas y cambios realizados.</p></div><button onClick={() => setVerHistorial(false)} className="text-2xl text-slate-400" aria-label="Cerrar historial">×</button></div><div className="mt-4 divide-y divide-white/10">{historial.map(h => <EntradaHistorial key={h.id} registro={h} />)}</div></div></div>}
    </AdminLayout>
  );
}
