import { Fragment, useEffect, useId, useState } from 'react';
import { IconoSiga } from '../../components/IconoSiga';
import api from '../../hooks/useApi';
import { formatDateInMexico, todayISOInMexico } from '../../utils/timezone';

const superficie = 'rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)]';
const secundario = 'text-[color:var(--text-secondary)]';
const verde = 'text-[color:var(--accent-success-ui)]';
const ambar = 'text-[color:var(--accent-warning-ui)]';
const foco = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)]';
const boton = `inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--surface-border)] px-3 text-sm font-semibold hover:bg-[var(--surface-panel-soft)] ${foco}`;
const fechaControl = `input-dark mt-1 block [color-scheme:dark] [.theme-day_&]:[color-scheme:light] ${foco}`;
const estados = {
  registrada: { filtro: 'Registradas', indicador: 'Sesiones registradas', etiqueta: 'Registrada', icono: 'activo', tono: verde, fondo: 'bg-emerald-500/10', vacio: 'No hay sesiones registradas.' },
  vencida: { filtro: 'Vencidas', indicador: 'Programadas vencidas', etiqueta: 'Programada vencida', icono: 'incidente', tono: ambar, fondo: 'bg-amber-500/10', vacio: 'No hay sesiones programadas vencidas.' },
  proxima: { filtro: 'Próximas', indicador: 'Próximas programadas', etiqueta: 'Próxima programada', icono: 'calendario', tono: secundario, fondo: 'bg-[var(--surface-panel-soft)]', vacio: 'No hay próximas sesiones programadas.' },
};
const ordenEstados = ['vencida', 'registrada', 'proxima'];
const normalizar = valor => String(valor ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-MX');
const nombreTipo = tipo => ({ GRUPAL: 'Grupal', INDIVIDUAL: 'Individual' })[tipo] || tipo;
const fechaVisible = fecha => formatDateInMexico(fecha, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const textoPublico = fila => fila.datos.tipo_sesion === 'GRUPAL' ? fila.tema : '';

export function organizarTutorias(sesiones, programadas, hoy = todayISOInMexico()) {
  const filas = { registrada: [], vencida: [], proxima: [] };
  for (const datos of sesiones) {
    filas.registrada.push({ clave: `sesion-${datos.id}`, estado: 'registrada', fecha: datos.fecha, tema: datos.tema, datos });
  }
  for (const datos of programadas) {
    if (datos.estado !== 'PROGRAMADA') continue;
    const estado = datos.fecha_programada < hoy ? 'vencida' : 'proxima';
    filas[estado].push({ clave: `programacion-${datos.id}`, estado, fecha: datos.fecha_programada, tema: datos.objetivo, datos });
  }
  filas.registrada.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  return filas;
}

export function filtrarTutorias(grupos, { estado, texto, tipo, desde, hasta }) {
  const palabras = normalizar(texto).trim().split(/\s+/).filter(Boolean);
  return (estado === 'todas' ? ordenEstados.flatMap(clave => grupos[clave]) : grupos[estado]).filter(fila => {
    const tema = normalizar(textoPublico(fila));
    return (!tipo || tipo === fila.datos.tipo_sesion)
      && (!desde || (fila.fecha && fila.fecha >= desde))
      && (!hasta || (fila.fecha && fila.fecha <= hasta))
      && palabras.every(palabra => tema.includes(palabra));
  });
}

function DetalleTutoria({ fila, onVer }) {
  const { datos, estado } = fila;
  const registrada = estado === 'registrada';
  const horario = [datos.hora_inicio, datos.duracion_minutos ? `${datos.duracion_minutos} min` : null].filter(Boolean).join(' · ');
  const campos = registrada ? [
    ['Tema', datos.tema], ['Lugar', datos.lugar], ['Acuerdos y acciones', datos.acciones_preventivas],
    ['Observaciones generales', datos.observaciones_generales],
  ] : [['Objetivo', datos.objetivo]];
  return <div className="border-l-2 border-l-emerald-600 bg-[var(--surface-panel-soft)] px-4 py-3 sm:px-5">
    <h3 className="mb-2 font-semibold">Detalle de la tutoría</h3>
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
      <section>
        <h4 className="text-sm font-semibold">Información de la sesión</h4>
        <p className={`mt-0.5 text-xs ${secundario}`}>{[fechaVisible(fila.fecha), horario, nombreTipo(datos.tipo_sesion)].filter(Boolean).join(' · ')}</p>
        {campos.filter(([, valor]) => valor?.trim()).map(([nombre, valor]) => <div key={nombre} className="mt-2 max-w-[72ch]">
          <h5 className="text-xs font-semibold">{nombre}</h5>
          <p className={`whitespace-pre-wrap text-sm [overflow-wrap:anywhere] ${secundario}`}>{valor}</p>
        </div>)}
      </section>
      {registrada && datos.asistentes != null && <section>
        <h4 className="text-sm font-semibold">Resumen de asistencia</h4>
        <p className={`mt-0.5 text-sm tabular-nums ${secundario}`}>{datos.asistentes} {datos.asistentes === 1 ? 'asistente' : 'asistentes'}</p>
        {datos.total_registros != null && <p className={`text-xs ${secundario}`}>{datos.total_registros} registros de participación</p>}
        {datos.con_canalizacion > 0 && <p className={`text-xs ${secundario}`}>{datos.con_canalizacion} {datos.con_canalizacion === 1 ? 'canalización' : 'canalizaciones'}</p>}
      </section>}
    </div>
    {registrada && <button type="button" className={`${boton} mt-3`} onClick={() => onVer(datos.id)}>
      <IconoSiga tipo="servicio" /> Ver registro completo
    </button>}
  </div>;
}

export default function TutoriasSesiones({ grupoId, periodo, onVer }) {
  const id = useId();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState('todas');
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [abierta, setAbierta] = useState(null);

  useEffect(() => {
    let vigente = true;
    setDatos(null);
    setError(false);
    Promise.all([
      api.get('/tutoria/sesiones', { params: { grupo_tutorado_id: grupoId, periodo } }),
      api.get('/tutoria/programaciones', { params: { grupo_id: grupoId, periodo } }),
    ]).then(([sesiones, programadas]) => {
      if (vigente) setDatos({ sesiones: sesiones.data, programadas: programadas.data });
    }).catch(() => { if (vigente) setError(true); });
    return () => { vigente = false; };
  }, [grupoId, periodo, intento]);

  if (error) return <div role="alert" className={`${superficie} flex flex-wrap items-center gap-3 p-4 text-sm`}>
    No se pudieron consultar las sesiones de tutoría. <button type="button" className={boton} onClick={() => setIntento(n => n + 1)}>Reintentar</button>
  </div>;
  if (!datos) return <p role="status" className={`${superficie} p-4 text-sm ${secundario}`}>Cargando sesiones de tutoría…</p>;

  const grupos = organizarTutorias(datos.sesiones, datos.programadas);
  const todas = ordenEstados.flatMap(clave => grupos[clave]);
  const tipos = [...new Set(todas.map(fila => fila.datos.tipo_sesion).filter(Boolean))];
  const visibles = filtrarTutorias(grupos, { estado, texto, tipo, desde, hasta });
  const hayConsulta = Boolean(texto || tipo || desde || hasta);
  const filtros = [['todas', 'Todas', todas.length], ...Object.entries(estados).map(([clave, datosEstado]) => [clave, datosEstado.filtro, grupos[clave].length])];
  const sinResultados = hayConsulta ? 'No se encontraron sesiones con los filtros seleccionados.'
    : estado === 'todas' ? 'Aún no hay sesiones registradas ni programadas.' : estados[estado].vacio;

  return <div className="space-y-3">
    <section aria-label="Indicadores de tutoría" className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--surface-border)] sm:grid-cols-3">
      {Object.entries(estados).map(([clave, indicador]) => <div key={clave} className="flex items-center justify-between gap-2 bg-[var(--surface-panel)] px-4 py-2.5 sm:block">
        <p className={`flex items-center gap-1.5 text-xs font-medium ${secundario}`}><IconoSiga tipo={indicador.icono} />{indicador.indicador}</p>
        <p className={`text-xl font-bold tabular-nums ${grupos[clave].length ? indicador.tono : secundario}`}>{grupos[clave].length}</p>
      </div>)}
    </section>

    <section aria-labelledby={`${id}-titulo`} className={superficie}>
      <header className="space-y-3 border-b border-[var(--surface-border)] px-4 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div><h2 id={`${id}-titulo`} className="font-semibold">Sesiones de tutoría</h2>{periodo && <p className={`text-xs ${secundario}`}>{periodo}</p>}</div>
          <p role="status" className={`text-xs ${secundario}`}>Mostrando {visibles.length} de {todas.length} sesiones</p>
        </div>
        {todas.length > 0 && <div className="flex flex-wrap items-end gap-3">
          <label className="w-full text-xs font-semibold sm:max-w-xs">Buscar tema u objetivo grupal
            <input type="search" className={`input-dark mt-1 w-full ${foco}`} value={texto} onChange={e => setTexto(e.target.value)} />
          </label>
          {tipos.length > 1 && <label className="text-xs font-semibold">Tipo
            <select className={`input-dark mt-1 block ${foco}`} value={tipo} onChange={e => setTipo(e.target.value)}>
              <option value="">Todos los tipos</option>{tipos.map(v => <option value={v} key={v}>{nombreTipo(v)}</option>)}
            </select>
          </label>}
          <label className="text-xs font-semibold">Desde <input type="date" className={fechaControl} value={desde} max={hasta || undefined} onChange={e => setDesde(e.target.value)} /></label>
          <label className="text-xs font-semibold">Hasta <input type="date" className={fechaControl} value={hasta} min={desde || undefined} onChange={e => setHasta(e.target.value)} /></label>
          {hayConsulta && <button type="button" className={boton} onClick={() => { setTexto(''); setTipo(''); setDesde(''); setHasta(''); }}>Limpiar consulta</button>}
        </div>}
        <div role="group" aria-label="Filtrar sesiones por estado" className="flex flex-wrap gap-1.5">
          {filtros.map(([clave, etiqueta, total]) => <button key={clave} type="button" aria-pressed={estado === clave} onClick={() => setEstado(clave)}
            className={`${boton} !min-h-9 !rounded-full !text-xs aria-pressed:border-emerald-500/40 aria-pressed:bg-emerald-500/10 aria-pressed:text-[color:var(--accent-success-ui)]`}>
            {estado === clave && <span aria-hidden="true">✓</span>}{etiqueta} ({total})
          </button>)}
        </div>
      </header>
      {visibles.length ? <table className="block w-full text-left text-sm lg:table lg:table-fixed">
        <thead className={`sr-only bg-[var(--surface-panel-soft)] text-xs ${secundario} lg:not-sr-only`}>
          <tr>{[['Fecha', 'w-[17%]'], ['Tipo', 'w-[12%]'], ['Tema o actividad', 'w-[34%]'], ['Asistencia', 'w-[12%]'], ['Estado', 'w-[18%]'], ['Detalle', 'w-[7%]']]
            .map(([nombre, ancho]) => <th scope="col" key={nombre} className={`${ancho} px-3 py-2 font-semibold`}>{nombre}</th>)}</tr>
        </thead>
        <tbody className="block divide-y divide-[var(--surface-border)] lg:table-row-group">
          {visibles.map(fila => {
            const seleccionada = abierta === fila.clave;
            const detalle = `${id}-${fila.clave}`;
            const estadoFila = estados[fila.estado];
            const tema = textoPublico(fila);
            return <Fragment key={fila.clave}>
              <tr className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-2 lg:table-row lg:px-0">
                <td className="col-start-1 row-start-1 font-medium lg:px-3 lg:py-2"><time dateTime={fila.fecha}>{fechaVisible(fila.fecha)}</time></td>
                <td className={`col-start-1 row-start-2 text-xs ${secundario} lg:px-3 lg:py-2 lg:text-sm`}>{nombreTipo(fila.datos.tipo_sesion) || '—'}</td>
                <td className={`col-span-2 row-start-4 min-w-0 lg:px-3 lg:py-2 ${tema ? '' : 'hidden lg:table-cell'}`}><p className="line-clamp-2 [overflow-wrap:anywhere]">{tema || <span className={secundario}>—</span>}</p></td>
                <td className={`col-start-1 row-start-3 text-xs tabular-nums ${secundario} lg:px-3 lg:py-2 lg:text-sm ${fila.datos.asistentes == null ? 'hidden lg:table-cell' : ''}`}>
                  {fila.datos.asistentes == null ? '—' : `${fila.datos.asistentes} ${fila.datos.asistentes === 1 ? 'asistente' : 'asistentes'}`}
                </td>
                <td className="col-start-2 row-start-2 text-right lg:px-3 lg:py-2 lg:text-left">
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${estadoFila.fondo} ${estadoFila.tono}`}>{estadoFila.etiqueta}</span>
                </td>
                <td className="col-start-2 row-start-1 text-right lg:px-2 lg:py-2">
                  <button type="button" aria-expanded={seleccionada} aria-controls={detalle}
                    aria-label={`${seleccionada ? 'Contraer' : 'Expandir'} tutoría del ${fechaVisible(fila.fecha)}`}
                    className={`${boton} !min-h-9 !w-9 !px-0`} onClick={() => setAbierta(seleccionada ? null : fila.clave)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`size-4 ${seleccionada ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></svg>
                  </button>
                </td>
              </tr>
              <tr hidden={!seleccionada} className={seleccionada ? 'block lg:table-row' : undefined}><td id={detalle} colSpan={6} className="block p-0 lg:table-cell">
                {seleccionada && <DetalleTutoria fila={fila} onVer={onVer} />}
              </td></tr>
            </Fragment>;
          })}
        </tbody>
      </table> : <p className={`p-4 text-sm ${secundario}`}>{sinResultados}</p>}
    </section>
  </div>;
}
