import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../../hooks/useApi';
import { IconoSiga } from '../../components/IconoSiga';
import { formatDateInMexico, todayISOInMexico } from '../../utils/timezone';
import { ICONO_CALENDARIO, TIPOS, TIPO_MAP } from './calendarioTipos';

const DIA = 86400000;
const MAX_FILAS = 3;
const SUPERFICIE = 'rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)]';
const SECUNDARIO = 'text-[color:var(--text-secondary)]';
const FOCO = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';
const CONTROL = `min-h-10 rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold hover:bg-slate-500/10 ${FOCO}`;
const VERDE = 'border-emerald-700 bg-emerald-700 text-[#fff] hover:bg-emerald-800';
const MESES = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const NOMBRE_MES = new Intl.DateTimeFormat('es-MX', { month: 'long', timeZone: 'UTC' });
const FECHA_BREVE = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const FECHA_COMPLETA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const TODOS_LOS_TIPOS = () => new Set(TIPOS.map(([id]) => id));
const fmt = fecha => formatDateInMexico(fecha, { day: 'numeric', month: 'short', year: 'numeric' });
const fechaUTC = fecha => new Date(fecha + 'T00:00:00Z');
const iso = fecha => fecha.toISOString().slice(0, 10);
const mover = (fecha, dias) => iso(new Date(fechaUTC(fecha).getTime() + dias * DIA));
const diasEntre = (a, b) => (fechaUTC(b) - fechaUTC(a)) / DIA;
const fechaMes = (mes, salto = 0) => {
  const fecha = fechaUTC(mes + '-01');
  fecha.setUTCMonth(fecha.getUTCMonth() + salto);
  return iso(fecha).slice(0, 7);
};
const rango = evento => evento.fecha_inicio === evento.fecha_fin ? fmt(evento.fecha_inicio)
  : `${fmt(evento.fecha_inicio)} – ${fmt(evento.fecha_fin)}`;
const tipo = evento => TIPO_MAP[evento.tipo] || TIPO_MAP.OTRO;
const temporal = (evento, hoy) => evento.fecha_inicio > hoy ? 'Próxima' : evento.fecha_fin < hoy ? 'Finalizada' : 'En curso';
const comparar = (a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio) || a.fecha_fin.localeCompare(b.fecha_fin) || a.id - b.id;
const coincide = (e, inicio, fin) => e.fecha_inicio <= fin && e.fecha_fin >= inicio;
const claveTipo = e => TIPO_MAP[e.tipo] ? e.tipo : 'OTRO';

export function fechaActividad(evento, hoy) {
  const inicio = fechaUTC(evento.fecha_inicio);
  const fin = fechaUTC(evento.fecha_fin);
  const formato = evento.fecha_inicio.slice(0, 4) === hoy.slice(0, 4) && evento.fecha_fin.slice(0, 4) === hoy.slice(0, 4)
    ? FECHA_BREVE : FECHA_COMPLETA;
  return inicio.getTime() === fin.getTime() ? formato.format(inicio)
    : formato.formatRange?.(inicio, fin) || rango(evento);
}

export function contextoActividad(evento, hoy) {
  if (evento.fecha_fin < hoy) return 'Finalizada';
  if (evento.fecha_inicio <= hoy) {
    const restantes = diasEntre(hoy, evento.fecha_fin);
    return restantes === 0 ? 'Finaliza hoy' : restantes === 1 ? 'Finaliza mañana' : 'En curso';
  }
  const faltan = diasEntre(hoy, evento.fecha_inicio);
  return faltan === 1 ? 'Inicia mañana' : faltan <= 7 ? `Inicia en ${faltan} días` : 'Próxima';
}

export function semanasDelMes(mes, eventos) {
  const inicio = mes + '-01';
  const fin = mover(fechaMes(mes, 1) + '-01', -1);
  const lunes = mover(inicio, -((fechaUTC(inicio).getUTCDay() + 6) % 7));
  const semanas = [];
  for (let desde = lunes; desde <= fin; desde = mover(desde, 7)) {
    const fechas = Array.from({ length: 7 }, (_, i) => mover(desde, i));
    const inicioVisible = desde < inicio ? inicio : desde;
    const finVisible = fechas[6] > fin ? fin : fechas[6];
    const filas = [];
    const segmentos = eventos.filter(e => coincide(e, inicioVisible, finVisible)).sort(comparar).map(evento => {
      const primero = evento.fecha_inicio < inicioVisible ? inicioVisible : evento.fecha_inicio;
      const ultimo = evento.fecha_fin > finVisible ? finVisible : evento.fecha_fin;
      const comienzo = diasEntre(desde, primero);
      const final = diasEntre(desde, ultimo);
      const libre = filas.findIndex(tope => tope < comienzo);
      const fila = libre < 0 ? filas.length : libre;
      filas[fila] = final;
      return { evento, comienzo, final, fila, anterior: evento.fecha_inicio < primero, siguiente: evento.fecha_fin > ultimo };
    });
    semanas.push({ fechas, segmentos, filas: Math.min(filas.length, MAX_FILAS) });
  }
  return semanas;
}

function Simbolo({ evento }) {
  return <span aria-hidden="true" className="inline-flex shrink-0" style={{ color: tipo(evento)[2] }}>
    <IconoSiga tipo={ICONO_CALENDARIO[claveTipo(evento)]} />
  </span>;
}

function Cuadricula({ mes, eventos, hoy, abrir }) {
  const semanas = useMemo(() => semanasDelMes(mes, eventos), [mes, eventos]);
  return <div className={`overflow-x-auto ${SUPERFICIE} ${FOCO}`} role="region" aria-label="Cuadrícula mensual del calendario" tabIndex={0}>
    <div className="min-w-[660px]">
      <div className={`grid grid-cols-7 border-b border-[var(--surface-border)] text-center text-sm font-medium ${SECUNDARIO}`}>
        {['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map(d => <span key={d} className="py-2">{d}</span>)}
      </div>
      {semanas.map(({ fechas, segmentos, filas }) => {
        const sobra = fechas.map((_, i) => segmentos.filter(s => s.fila >= MAX_FILAS && s.comienzo <= i && s.final >= i));
        return <div key={fechas[0]} className="relative isolate grid min-h-[5.25rem] grid-cols-7 gap-y-1 border-b border-[var(--surface-border)] py-1.5 last:border-b-0"
          style={{ gridTemplateRows: `2rem repeat(${Math.max(1, filas)}, minmax(1.65rem, auto))${sobra.some(s => s.length) ? ' 1.75rem' : ''}` }}>
          {fechas.map((dia, i) => <div key={dia} aria-hidden="true" className={`pointer-events-none absolute inset-y-0 -z-10 border-r border-[var(--surface-border)] last:border-r-0 ${dia === hoy ? 'bg-emerald-500/[0.06]' : !dia.startsWith(mes) ? 'bg-slate-500/[0.045]' : i >= 5 ? 'bg-slate-500/[0.025]' : ''}`}
            style={{ left: `${i * 100 / 7}%`, width: `${100 / 7}%` }} />)}
          {fechas.map((dia, i) => <div key={dia} className="px-2" style={{ gridColumn: i + 1, gridRow: 1 }}>
            <time dateTime={dia} aria-current={dia === hoy ? 'date' : undefined} aria-label={fmt(dia)}
              className={`grid size-8 place-items-center rounded-full text-sm font-medium tabular-nums ${dia === hoy ? 'bg-emerald-700 font-bold text-[#fff]' : dia.startsWith(mes) ? '' : SECUNDARIO}`}>{Number(dia.slice(-2))}</time>
          </div>)}
          {segmentos.filter(s => s.fila < MAX_FILAS).map(({ evento, comienzo, final, fila, anterior, siguiente }) => (
            <button key={evento.id} type="button" className={`mx-0.5 flex min-w-0 items-center gap-1.5 rounded-md border-l-[3px] bg-slate-500/10 px-1.5 py-1 text-left text-xs font-semibold hover:bg-slate-500/20 ${FOCO}`}
              style={{ gridColumn: `${comienzo + 1} / ${final + 2}`, gridRow: fila + 2,
                borderLeftColor: tipo(evento)[2],
                backgroundColor: `color-mix(in srgb, ${tipo(evento)[2]} 13%, var(--surface-panel))` }}
              aria-label={`${evento.titulo}, ${tipo(evento)[1]}, ${rango(evento)}`} title={`${evento.titulo} · ${rango(evento)}`}
              onClick={e => abrir({ evento }, e.currentTarget)}>
              {anterior && <span aria-hidden="true">‹</span>}<Simbolo evento={evento} />
              <span className="min-w-0 flex-1 truncate">{evento.titulo}</span>{siguiente && <span aria-hidden="true">›</span>}
            </button>
          ))}
          {sobra.map((restantes, i) => restantes.length > 0 && <button key={fechas[i]} type="button"
            className={`mx-1 min-w-0 rounded text-xs font-semibold hover:bg-slate-500/10 ${FOCO}`}
            style={{ gridColumn: i + 1, gridRow: Math.max(1, filas) + 2 }}
            aria-label={`${restantes.length} actividades adicionales el ${fmt(fechas[i])}`}
            onClick={e => abrir({ dia: fechas[i], eventos: eventos.filter(item => coincide(item, fechas[i], fechas[i])) }, e.currentTarget)}>
            +{restantes.length} {restantes.length === 1 ? 'actividad' : 'actividades'}
          </button>)}
        </div>;
      })}
    </div>
  </div>;
}

function ListaActividades({ eventos, hoy, abrir, compacta = false }) {
  return <ul className="divide-y divide-[var(--surface-border)]">
    {eventos.map(evento => <li key={evento.id}>
      <button type="button" className={`flex w-full items-start gap-2 rounded px-3 py-2.5 text-left hover:bg-slate-500/10 ${FOCO}`}
        onClick={e => abrir({ evento }, e.currentTarget)}>
        <span className="mt-0.5 text-xs"><Simbolo evento={evento} /></span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-semibold">{evento.titulo}</span>
          <span className={`block text-xs leading-relaxed ${SECUNDARIO}`}>{fechaActividad(evento, hoy)} · {tipo(evento)[1]}</span>
          {(!compacta || !['Próxima', 'En curso'].includes(contextoActividad(evento, hoy))) && <span className={`block text-xs font-medium ${SECUNDARIO}`}>{contextoActividad(evento, hoy)}</span>}
        </span><span aria-hidden="true" className={SECUNDARIO}>›</span>
      </button>
    </li>)}
  </ul>;
}

function SelectorMes({ mes, cambiarMes }) {
  const selector = useRef(null);
  function cerrar() {
    selector.current.open = false;
    selector.current.querySelector('summary').focus();
  }
  return <details ref={selector} className="relative z-10" onKeyDown={e => {
    if (e.key === 'Escape' && selector.current.open) {
      e.stopPropagation();
      cerrar();
    }
  }}>
    <summary className={`flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-xl font-semibold [&::-webkit-details-marker]:hidden ${FOCO}`}
      aria-label={`Seleccionar mes y año: ${MESES.format(fechaUTC(mes + '-01'))}`}>
      <span className="first-letter:uppercase" aria-live="polite">{MESES.format(fechaUTC(mes + '-01'))}</span><IconoSiga tipo="calendario" />
    </summary>
    <form key={mes} className={`${SUPERFICIE} absolute left-0 top-full mt-1 grid w-64 grid-cols-[minmax(0,1fr)_5rem] gap-2 p-3 shadow-md`}
      onSubmit={e => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        const anio = Number(datos.get('anio'));
        if (!Number.isInteger(anio) || anio < 1900 || anio > 2100) return;
        cambiarMes(`${anio}-${datos.get('mes')}`);
        cerrar();
      }}>
      <label className="min-w-0 text-sm font-medium">Mes
        <select name="mes" defaultValue={mes.slice(5)} className={`${CONTROL} mt-1 w-full bg-[var(--surface-panel)]`}>
          {Array.from({ length: 12 }, (_, i) => {
            const numero = String(i + 1).padStart(2, '0');
            return <option key={numero} value={numero}>{NOMBRE_MES.format(fechaUTC(`2000-${numero}-01`))}</option>;
          })}
        </select>
      </label>
      <label className="text-sm font-medium">Año
        <input name="anio" type="number" min="1900" max="2100" required defaultValue={mes.slice(0, 4)}
          className={`${CONTROL} mt-1 w-full px-1.5`} />
      </label>
      <button type="submit" className={`${CONTROL} ${VERDE} col-span-2`}>Ir al mes</button>
    </form>
  </details>;
}

function AgendaDelMes({ eventos, inicio, hoy, abrir }) {
  const grupos = new Map();
  eventos.forEach(evento => {
    const fecha = evento.fecha_inicio < inicio ? inicio : evento.fecha_inicio;
    const clave = evento.fecha_inicio < inicio ? 'anteriores' : fecha;
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(evento);
  });
  return <section className={`${SUPERFICIE} divide-y divide-[var(--surface-border)]`} aria-label="Agenda del mes">
    {[...grupos].map(([dia, items]) => <div key={dia}>
      <h3 className={`bg-slate-500/5 px-3 py-2 text-sm font-semibold ${SECUNDARIO}`}>{dia === 'anteriores' ? 'Iniciadas antes de este mes' : fmt(dia)}</h3>
      <ListaActividades eventos={items} hoy={hoy} abrir={abrir} />
    </div>)}
  </section>;
}

const reglas = [
  ['permite_iniciar_clase', 'Inicio de clases', 'Permitido', 'Restringido'],
  ['requiere_asistencia', 'Registro de asistencia', 'Requerido', 'Sin obligación de registro'],
  ['genera_alertas', 'Alertas académicas', 'Habilitadas', 'Desactivadas'],
];

function ReglasActividad({ datos }) {
  return <dl className="divide-y divide-[var(--surface-border)] text-sm">
    {reglas.filter(([campo]) => typeof datos[campo] === 'boolean').map(([campo, nombre, si, no]) =>
      <div key={campo} className="flex flex-wrap justify-between gap-x-3 py-1.5">
        <dt>{nombre}</dt><dd className="font-medium">{datos[campo] ? si : no}</dd>
      </div>)}
  </dl>;
}

function Impacto({ evento, periodoId, hoy }) {
  const [fecha, setFecha] = useState(hoy >= evento.fecha_inicio && hoy <= evento.fecha_fin ? hoy : evento.fecha_inicio);
  const [consulta, setConsulta] = useState(null);
  useEffect(() => {
    if (!fecha || !coincide(evento, fecha, fecha)) return;
    const solicitud = new AbortController();
    api.get(`/calendario-academico/fecha/${fecha}`, { params: { periodo_id: periodoId }, signal: solicitud.signal })
      .then(({ data }) => { if (!solicitud.signal.aborted) setConsulta({ fecha, data }); })
      .catch(() => { if (!solicitud.signal.aborted) setConsulta({ fecha, error: true }); });
    return () => solicitud.abort();
  }, [evento, fecha, periodoId]);
  const efectiva = consulta?.fecha === fecha ? consulta : null;
  return <section className={`${SUPERFICIE} space-y-3 p-4`}>
    <h3 className="font-semibold">Impacto en la operación académica</h3>
    {reglas.some(([campo]) => typeof evento[campo] === 'boolean') && (
      <details className="rounded-lg border border-[var(--surface-border)] px-3 py-2">
        <summary className={`cursor-pointer rounded text-sm font-semibold ${FOCO}`}>Reglas registradas para la actividad</summary>
        <ReglasActividad datos={evento} />
      </details>
    )}
    <h4 className="text-sm font-semibold">Regla oficial efectiva por fecha</h4>
    <label className="block text-sm font-medium">Fecha de consulta
      <input aria-label="Fecha de consulta" type="date" value={fecha} min={evento.fecha_inicio} max={evento.fecha_fin}
        onChange={e => { if (e.target.value && !e.target.validity.rangeUnderflow && !e.target.validity.rangeOverflow) setFecha(e.target.value); }}
        className={`${CONTROL} themed-date-input mt-1 block w-full bg-[var(--surface-panel)]`} />
    </label>
    {!efectiva ? <p role="status" className={`text-sm ${SECUNDARIO}`}>Consultando la regla oficial…</p>
      : efectiva.error || !efectiva.data?.calendario_publicado ? <p role="alert" className={`text-sm ${SECUNDARIO}`}>No se pudo confirmar la regla del calendario para esta fecha.</p>
      : <>
        {efectiva.data.evento_id !== evento.id && efectiva.data.motivo && <p className={`text-sm ${SECUNDARIO}`}>Regla determinada por: {efectiva.data.motivo}.</p>}
        <ReglasActividad datos={efectiva.data} />
      </>}
    <p className={`text-xs ${SECUNDARIO}`}>Estas son las reglas del calendario para la fecha. El horario, el cierre académico y los permisos de cada sesión se verifican en sus módulos.</p>
  </section>;
}

export default function CalendarioConsulta({ periodo, cargandoPeriodo }) {
  const hoy = todayISOInMexico();
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const [vista, setVista] = useState(() => window.matchMedia?.('(max-width: 639px)').matches ? 'agenda' : 'mes');
  const [tipos, setTipos] = useState(TODOS_LOS_TIPOS);
  const [filtros, setFiltros] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [intento, reintentar] = useState(0);
  const [detalle, setDetalle] = useState(null);
  const dialogo = useRef(null);
  const disparador = useRef(null);
  const periodoId = periodo?.id;
  const consulta = resultado?.periodoId === periodoId ? resultado : null;
  const calendario = consulta?.calendario;
  useEffect(() => {
    if (!periodoId) return;
    const solicitud = new AbortController();
    api.get('/calendario-academico', { params: { periodo_id: periodoId }, signal: solicitud.signal })
      .then(({ data }) => {
        if (solicitud.signal.aborted) return;
        const calendarioVisible = ['PUBLICADO', 'CERRADO'].includes(data?.estado) ? data : null;
        setResultado({ periodoId, calendario: calendarioVisible });
        const eventos = calendarioVisible?.eventos || [];
        const limites = eventos.map(e => e.fecha_inicio).sort();
        const ultima = eventos.map(e => e.fecha_fin).sort().at(-1);
        const fecha = hoy < limites[0] ? limites[0] : hoy > ultima ? ultima : hoy;
        setMes(fecha.slice(0, 7));
      }).catch(error => {
        if (!solicitud.signal.aborted) setResultado({ periodoId, error: true, denegado: error.response?.status === 403 });
      });
    return () => solicitud.abort();
  }, [periodoId, intento, hoy]);

  const abrir = (seleccion, boton) => {
    if (!detalle) disparador.current = boton;
    setDetalle(seleccion);
  };
  useEffect(() => {
    if (detalle && !dialogo.current.open) dialogo.current.showModal?.();
  }, [detalle]);
  function cerrar() {
    if (dialogo.current.open && dialogo.current.close) dialogo.current.close();
    else {
      setDetalle(null);
      disparador.current?.focus({ preventScroll: true });
    }
  }
  const eventos = calendario?.eventos || [];
  const visibles = eventos.filter(e => tipos.has(claveTipo(e))).sort(comparar);
  const inicio = mes + '-01';
  const fin = mover(fechaMes(mes, 1) + '-01', -1);
  const delMes = visibles.filter(e => coincide(e, inicio, fin));
  const categoriasDelMes = new Set(delMes.map(claveTipo));
  const enCurso = visibles.filter(e => coincide(e, hoy, hoy));
  const proximas = visibles.filter(e => e.fecha_inicio > hoy);
  const evento = detalle?.evento;
  const estado = calendario?.estado === 'CERRADO' ? 'Archivado' : 'Publicado';
  const alternar = id => setTipos(anteriores => {
    const siguientes = new Set(anteriores);
    if (siguientes.has(id)) siguientes.delete(id);
    else siguientes.add(id);
    return siguientes;
  });
  return <div className="mx-auto max-w-[1480px] min-w-0 space-y-4 text-[color:var(--text-primary)]">
    <header className={`${SUPERFICIE} flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5`}>
      <div><h1 className="text-2xl font-bold">Calendario académico</h1>
        <p className={`mt-1 text-sm ${SECUNDARIO}`}>Consulta las actividades y reglas oficiales del periodo.</p>
      </div>
      <div className="space-y-1 text-sm">
        {periodo?.clave && <p className="font-semibold">{periodo.clave}</p>}
        {calendario && <>
          <p className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${estado === 'Publicado' ? 'bg-emerald-700 text-[#fff]' : 'bg-slate-500/15'}`}>{estado}</span> Versión {calendario.version}</p>
          <p className={`text-xs ${SECUNDARIO}`}>{estado === 'Publicado' ? 'Reglas oficiales vigentes para el periodo.' : 'Fechas y reglas archivadas para consulta.'}</p>
        </>}
      </div>
    </header>
    {(cargandoPeriodo || (periodoId && !consulta)) && <p role="status" className={`${SUPERFICIE} p-4`}>Cargando calendario académico…</p>}
    {!cargandoPeriodo && !periodoId && <p className={`${SUPERFICIE} p-4`}>No hay un periodo académico disponible para consultar.</p>}
    {consulta?.error && <div className={`${SUPERFICIE} flex flex-wrap items-center gap-3 p-4`}>
      <p role="alert">{consulta.denegado ? 'No tienes acceso al calendario de este periodo.' : 'No se pudo consultar el calendario académico.'}</p>
      {!consulta.denegado && <button type="button" className={CONTROL} onClick={() => { setResultado(null); reintentar(n => n + 1); }}>Reintentar</button>}
    </div>}
    {consulta && !consulta.error && !calendario && <section className={`${SUPERFICIE} p-4`}>
      <h2 className="font-semibold">Calendario publicado no disponible</h2>
      <p className={`mt-1 text-sm ${SECUNDARIO}`}>Cuando División de Carrera publique el calendario de este periodo, podrás consultarlo aquí.</p>
    </section>}
    {calendario && <>
      <section className={`${SUPERFICIE} space-y-3 p-3 sm:p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SelectorMes mes={mes} cambiarMes={setMes} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-label="Mes anterior" className={CONTROL} onClick={() => setMes(fechaMes(mes, -1))}>‹</button>
            <button type="button" className={CONTROL} onClick={() => setMes(hoy.slice(0, 7))}>Hoy</button>
            <button type="button" aria-label="Mes siguiente" className={CONTROL} onClick={() => setMes(fechaMes(mes, 1))}>›</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <div role="group" aria-label="Vista del calendario" className="flex">
              {[['mes', 'Mes'], ['agenda', 'Agenda']].map(([id, nombre]) => <button key={id} type="button" aria-pressed={vista === id}
                onClick={() => setVista(id)} className={`${CONTROL} ${vista === id ? VERDE : ''}`}>{nombre}</button>)}
            </div>
            <button type="button" className={CONTROL} aria-expanded={filtros} aria-controls="categorias-calendario" onClick={() => setFiltros(!filtros)}>
              Filtros · {tipos.size}/{TIPOS.length}
            </button>
          </div>
        </div>
        <div id="categorias-calendario" hidden={!filtros} className="border-t border-[var(--surface-border)] pt-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div>
            <h3 className="font-semibold">Categorías y colores</h3>
            <p className={`text-xs ${SECUNDARIO}`}>Los filtros se aplican al calendario, a Agenda y a próximas actividades.</p>
          </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={CONTROL} onClick={() => setTipos(TODOS_LOS_TIPOS())}>Mostrar todas</button>
              <button type="button" className={CONTROL} onClick={() => setTipos(new Set())}>Deseleccionar todas</button>
            </div>
          </div>
          <div role="group" aria-label="Categorías del calendario" className="flex flex-wrap gap-2">
            {TIPOS.map(([id, nombre]) => <button type="button" key={id} aria-pressed={tipos.has(id)} onClick={() => alternar(id)}
              className={`${CONTROL} inline-flex items-center gap-2 ${tipos.has(id) ? 'border-emerald-600 bg-emerald-500/10' : ''}`}>
              <Simbolo evento={{ tipo: id }} />{nombre}
            </button>)}
          </div>
        </div>
      </section>
      <div className={`grid min-w-0 gap-4 ${vista === 'mes' ? '2xl:grid-cols-[minmax(0,4fr)_minmax(15rem,1fr)]' : ''}`}>
        <div className="min-w-0 space-y-2">
          {vista === 'mes' && <Cuadricula mes={mes} eventos={delMes} hoy={hoy} abrir={abrir} />}
          {vista === 'mes' && categoriasDelMes.size > 0 && <ul aria-label="Leyenda de categorías del mes" className={`flex flex-wrap gap-x-4 gap-y-1 px-2 py-1.5 text-xs ${SECUNDARIO}`}>
            {TIPOS.filter(([id]) => categoriasDelMes.has(id)).map(([id, nombre]) => <li key={id} className="flex items-center gap-1.5">
              <Simbolo evento={{ tipo: id }} />{nombre}
            </li>)}
          </ul>}
          {delMes.length === 0 ? <p role="status" className={`${SUPERFICIE} p-4 text-sm`}>
            {eventos.some(e => coincide(e, inicio, fin)) ? 'Los filtros ocultan las actividades de este mes.' : 'Este mes no tiene actividades registradas.'}
          </p> : vista === 'agenda' && <AgendaDelMes eventos={delMes} inicio={inicio} hoy={hoy} abrir={abrir} />}
        </div>
        {vista === 'mes' && <aside className={`${SUPERFICIE} self-start`}>
          <div className="border-b border-[var(--surface-border)] px-3 py-3">
            <h2 className="font-semibold">Próximas actividades</h2>
            <p className={`text-xs ${SECUNDARIO}`}>Desde hoy · Todo el periodo seleccionado</p>
          </div>
          {enCurso.length || proximas.length ? [['En curso', enCurso], ['Próximamente', proximas]].map(([titulo, items]) => items.length > 0 && (
            <section key={titulo} className="border-b border-[var(--surface-border)] last:border-b-0">
              <h3 className={`px-3 pt-2 text-xs font-semibold ${SECUNDARIO}`}>{titulo}</h3>
              <ListaActividades eventos={items.slice(0, 3)} hoy={hoy} abrir={abrir} compacta />
              {items.length > 3 && <p className={`px-3 pb-2 text-xs ${SECUNDARIO}`}>Mostrando 3 de {items.length}</p>}
            </section>
          )) : <p className={`p-3 text-sm ${SECUNDARIO}`}>Sin actividades en curso o próximas con los filtros actuales.</p>}
        </aside>}
      </div>
    </>}
    <dialog ref={dialogo} open={typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal ? Boolean(detalle) : undefined}
      aria-labelledby="titulo-detalle-calendario" className={`${SUPERFICIE} max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-auto p-4 text-[color:var(--text-primary)] backdrop:bg-slate-950/60 sm:p-5`}
      onClick={e => { if (e.target === e.currentTarget) {
        const rect = e.currentTarget.getBoundingClientRect();
        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) cerrar();
      } }}
      onClose={() => { setDetalle(null); disparador.current?.focus({ preventScroll: true }); }}>
      {detalle && <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {evento && <p className={`flex flex-wrap items-center gap-2 text-sm ${SECUNDARIO}`}><Simbolo evento={evento} />{tipo(evento)[1]} · {temporal(evento, hoy)}</p>}
            <h2 id="titulo-detalle-calendario" className="mt-1 break-words text-xl font-bold">{evento?.titulo || `Actividades del ${fmt(detalle.dia)}`}</h2>
          </div>
          <button type="button" autoFocus className={CONTROL} aria-label="Cerrar detalle" onClick={cerrar}>×</button>
        </div>
        {evento ? <>
          <p className={`text-xs ${SECUNDARIO}`}>{calendario?.periodo || periodo?.clave} · {estado} · Versión {calendario?.version}</p>
          <dl className={`${SUPERFICIE} grid grid-cols-1 gap-2 p-3 text-sm sm:grid-cols-3`}>
            {[
              ['Inicio', fmt(evento.fecha_inicio)], ['Fin', fmt(evento.fecha_fin)],
              ['Duración', `${diasEntre(evento.fecha_inicio, evento.fecha_fin) + 1} ${evento.fecha_inicio === evento.fecha_fin ? 'día' : 'días'}`],
            ].map(([label, valor]) => <div key={label}><dt className={SECUNDARIO}>{label}</dt><dd className="font-medium">{valor}</dd></div>)}
          </dl>
          {evento.descripcion && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{evento.descripcion}</p>}
          <Impacto key={`${periodoId}-${evento.id}`} evento={evento} periodoId={periodoId} hoy={hoy} />
        </> : <ListaActividades eventos={detalle.eventos} hoy={hoy} abrir={abrir} />}
      </div>}
    </dialog>
  </div>;
}
