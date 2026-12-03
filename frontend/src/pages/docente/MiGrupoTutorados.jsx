import { useEffect, useMemo, useRef, useState } from 'react';
import { IconoSiga } from '../../components/IconoSiga';
import { formatNombre } from '../../utils/presentacion';
import { formatDateInMexico } from '../../utils/timezone';

const filtros = {
  TODOS: 'Todos', RIESGO: 'Con materias en riesgo', ALERTAS: 'Con alertas abiertas',
  ATENCION: 'Requieren atención', SIN_SESION: 'Sin tutoría registrada', CANALIZADOS: 'Con canalización abierta',
};
const ordenes = {
  original: 'Orden original', nombre: 'Orden alfabético', asistencia: 'Menor asistencia observada',
  riesgo: 'Más materias en riesgo', alertas: 'Más alertas abiertas', tutoria: 'Última tutoría más antigua',
};
const ordenNombre = new Intl.Collator('es-MX', { sensitivity: 'base' });
const normalizar = valor => String(valor ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-MX');
const numero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 });
const porcentaje = valor => `${numero.format(valor)} %`;
const alertas = alumno => Number(alumno.canalizaciones_abiertas || 0) + Number(alumno.reportes_abiertos || 0);
const coberturaParcial = alumno => alumno.cobertura_sesiones != null && alumno.umbral_cobertura != null
  && Number(alumno.cobertura_sesiones) < Number(alumno.umbral_cobertura);
const firmaCobertura = a => [a.sesiones_registradas, a.sesiones_esperadas, a.cobertura_sesiones, a.umbral_cobertura, a.semana_academica];
const compararAsistencia = (a, b) => (a ?? Infinity) - (b ?? Infinity) || 0;
const estadosSeguimiento = {
  EN_OBSERVACION: 'En observación', CANALIZADO: 'Canalizado', ATENDIDO: 'Atendido',
  CERRADO: 'Cerrado', CERRADO_ADMINISTRATIVO: 'Cierre administrativo',
};
const panel = 'rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)]';
const secundario = 'text-[color:var(--text-secondary)]';
const ambar = 'text-[color:var(--accent-warning-ui)]';
const foco = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)]';
const boton = `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--surface-border)] px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--surface-panel-soft)] ${foco}`;
const celda = 'min-w-0 px-3 py-2 [overflow-wrap:anywhere] lg:table-cell';

export function consultarTutorados(alumnos, texto = '', filtro = 'TODOS', orden = 'original') {
  const palabras = normalizar(texto).trim().split(/\s+/).filter(Boolean);
  const criterios = {
    RIESGO: a => a.materias_riesgo > 0, ALERTAS: a => alertas(a) > 0, ATENCION: a => a.requiere_atencion,
    SIN_SESION: a => !a.ultima_sesion, CANALIZADOS: a => a.canalizaciones_abiertas > 0,
  };
  const comparadores = {
    original: (a, b) => Number(b.requiere_atencion) - Number(a.requiere_atencion)
      || (b.materias_riesgo || 0) - (a.materias_riesgo || 0) || a.nombre.localeCompare(b.nombre, 'es-MX'),
    nombre: (a, b) => ordenNombre.compare(a.nombre, b.nombre),
    asistencia: (a, b) => compararAsistencia(a.asistencia_global, b.asistencia_global),
    riesgo: (a, b) => (b.materias_riesgo || 0) - (a.materias_riesgo || 0),
    alertas: (a, b) => alertas(b) - alertas(a),
    tutoria: (a, b) => (a.ultima_sesion || '9999').localeCompare(b.ultima_sesion || '9999'),
  };
  return alumnos.filter(a => {
    const contenido = normalizar(`${a.nombre} ${a.matricula ?? ''}`);
    return palabras.every(palabra => contenido.includes(palabra)) && (criterios[filtro]?.(a) ?? true);
  }).sort(comparadores[orden] || comparadores.original);
}

function Cobertura({ alumno, uniforme }) {
  if (!alumno) return null;
  const { cobertura_sesiones: cobertura, sesiones_esperadas: esperadas, sesiones_registradas: registradas, semana_academica: semana } = alumno;
  const disponible = cobertura != null && esperadas > 0;
  return <section aria-label="Cobertura de captura académica" className={`${panel} px-4 py-3`}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="text-sm font-semibold">Cobertura de captura académica</h2>
      {uniforme && disponible && <p className={`text-sm font-semibold tabular-nums ${coberturaParcial(alumno) ? ambar : secundario}`}>{porcentaje(cobertura)}</p>}
    </div>
    {uniforme && disponible && <>
      <progress value={cobertura} max={100} aria-label="Cobertura de captura académica"
        className="my-1.5 block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-[var(--surface-border)] [&::-webkit-progress-bar]:bg-[var(--surface-border)] [&::-webkit-progress-value]:bg-[var(--accent-success-ui)] [&::-moz-progress-bar]:bg-[var(--accent-success-ui)]" />
      <p className={`text-xs ${secundario}`}>{registradas} de {esperadas} sesiones capturadas{semana != null && <> · Semana académica {semana}</>}{coberturaParcial(alumno) && <> · <span className={ambar}>Cobertura parcial</span></>}</p>
    </>}
    <p className={`mt-1 text-xs ${secundario}`}>{!uniforme ? 'La cobertura varía por estudiante y se indica en cada registro. ' : !disponible ? 'Cobertura grupal no disponible. ' : ''}La asistencia observada incluye únicamente listas registradas.</p>
  </section>;
}

function DetalleRiesgo({ alumno, dialogo, cerrar, verExpediente }) {
  const materias = [...(alumno?.detalle_materias_riesgo || [])].sort((a, b) => compararAsistencia(a.asistencia, b.asistencia));
  return <dialog ref={dialogo} aria-labelledby="tutorados-materias-titulo" onClose={cerrar}
    onClick={e => { if (e.target === dialogo.current) dialogo.current.close(); }}
    className="fixed inset-0 m-auto max-h-[min(75dvh,32rem)] w-[min(27rem,calc(100%_-_2rem))] overflow-y-auto rounded-xl border border-[var(--surface-border)] bg-[var(--dropdown-bg)] p-0 text-[color:var(--text-primary)] shadow-xl backdrop:bg-slate-950/40">
    {alumno && <div className="space-y-3 p-4 [overflow-wrap:anywhere]">
      <header className="flex items-start justify-between gap-2">
        <div><h3 id="tutorados-materias-titulo" className="font-semibold">Materias en riesgo</h3><p className={`text-sm ${secundario}`}>{formatNombre(alumno.nombre)}</p></div>
        <button type="button" autoFocus onClick={() => dialogo.current.close()} className={`${boton} shrink-0 whitespace-nowrap`}>Cerrar</button>
      </header>
      {materias.length ? <ul className="divide-y divide-[var(--surface-border)]">
        {materias.map((m, i) => <li key={i} className="py-2">
          <p className="text-sm font-medium">{m.materia}</p>
          <p className={`text-xs ${secundario}`}>{m.docente || 'Docente sin identificar'}</p>
          <p className={`mt-1 text-xs tabular-nums ${secundario}`}>{m.asistencia == null ? 'Asistencia sin dato' : `${porcentaje(m.asistencia)} de asistencia observada`} · {m.faltas} {m.faltas === 1 ? 'falta' : 'faltas'}</p>
        </li>)}
      </ul> : <p className={`text-sm ${secundario}`}>El detalle por asignatura no está disponible.</p>}
      <button type="button" className={boton} onClick={() => verExpediente(alumno.id, true)}>Ver asistencia en el expediente</button>
    </div>}
  </dialog>;
}

export default function MiGrupoTutorados({ alumnos, carga, reintentar, aviso, cerrarAviso, consulta, guardarConsulta, abrirExpediente }) {
  const [texto, setTexto] = useState(consulta?.texto ?? '');
  const [filtro, setFiltro] = useState(consulta?.filtro ?? 'TODOS');
  const [orden, setOrden] = useState(consulta?.orden ?? 'original');
  const [detalle, setDetalle] = useState(null);
  const dialogo = useRef(null);
  const origen = useRef(null);
  const destino = useRef(consulta?.alumnoId);
  const acciones = useRef(null);
  const visibles = useMemo(() => consultarTutorados(alumnos, texto, filtro, orden), [alumnos, texto, filtro, orden]);
  const cobertura = alumnos[0];
  const datosCobertura = cobertura && firmaCobertura(cobertura);
  const uniforme = datosCobertura && alumnos.every(a => firmaCobertura(a).every((v, i) => v === datosCobertura[i]));
  const atencion = alumnos.filter(a => a.requiere_atencion).length;

  useEffect(() => { if (detalle && !dialogo.current.open) dialogo.current.showModal(); }, [detalle]);

  function cambiarConsulta(cambios) {
    const nueva = { texto, filtro, orden, ...cambios };
    setTexto(nueva.texto);
    setFiltro(nueva.filtro);
    setOrden(nueva.orden);
    guardarConsulta(nueva);
  }

  useEffect(() => {
    if (destino.current == null || carga !== 'lista') return;
    const enlace = [...acciones.current.querySelectorAll('[data-tutorado-expediente]')]
      .find(elemento => elemento.dataset.tutoradoExpediente === String(destino.current));
    if (!enlace) return;
    destino.current = null;
    enlace.scrollIntoView({ block: 'center' });
    enlace.focus({ preventScroll: true });
  }, [carga, visibles]);

  function abrirDetalle(e, alumno) {
    origen.current = e.currentTarget;
    setDetalle(alumno);
    const modal = dialogo.current;
    const ancla = e.currentTarget.getBoundingClientRect();
    const anclado = window.matchMedia('(min-width: 820px)').matches;
    Object.assign(modal.style, anclado ? {
      margin: '0', right: 'auto',
      left: `${Math.max(16, Math.min(ancla.left, window.innerWidth - 448))}px`,
      ...(ancla.bottom < window.innerHeight / 2
        ? { top: `${ancla.bottom + 8}px`, bottom: 'auto', maxHeight: `${window.innerHeight - ancla.bottom - 24}px` }
        : { top: 'auto', bottom: `${window.innerHeight - ancla.top + 8}px`, maxHeight: `${ancla.top - 24}px` }),
    } : { right: '', margin: '', left: '', top: '', bottom: '', maxHeight: '' });
  }
  function cerrarDetalle() {
    setDetalle(null);
    origen.current?.focus({ preventScroll: true });
  }
  function verExpediente(alumnoId, asistencia) {
    abrirExpediente(alumnoId, asistencia, { texto, filtro, orden, alumnoId });
  }

  if (carga === 'cargando') return <p role="status" className={`${panel} p-4 text-sm ${secundario}`}>Cargando estudiantes del grupo…</p>;
  if (carga === 'error') return <div role="alert" className={`${panel} flex flex-wrap items-center gap-3 p-4 text-sm`}>
    No se pudo consultar el seguimiento del grupo. <button type="button" className={boton} onClick={reintentar}>Reintentar</button>
  </div>;

  return <div className="space-y-3">
    {aviso && <aside className={`flex items-start justify-between gap-2 px-1 text-xs ${secundario}`}>
      <p><strong>Actualizamos los criterios de seguimiento.</strong> Este panel utiliza los mismos indicadores que Dirección de División e incorpora la cobertura de captura.</p>
      <button type="button" className={`${boton} !min-h-7`} aria-label="Cerrar aviso" onClick={cerrarAviso}>×</button>
    </aside>}
    <Cobertura alumno={cobertura} uniforme={uniforme} />
    <section ref={acciones} className={panel}>
      <header className="space-y-3 border-b border-[var(--surface-border)] px-4 py-3">
        <div>
          <h2 className="font-semibold">Seguimiento de estudiantes</h2>
          <p className={`text-xs ${secundario}`}>Asistencia observada en todas las materias del estudiante.{alumnos.length > 0 && atencion === 0 && ' Ningún estudiante requiere atención en este grupo.'}</p>
        </div>
        {alumnos.length > 0 && <>
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1 text-xs font-semibold sm:max-w-sm">Buscar estudiante
              <input type="search" value={texto} onChange={e => cambiarConsulta({ texto: e.target.value })} placeholder="Nombre, apellidos o matrícula" className={`input-dark mt-1 block w-full ${foco}`} />
            </label>
            <label className="text-xs font-semibold">Ordenar por
              <select value={orden} onChange={e => cambiarConsulta({ orden: e.target.value })} className={`input-dark mt-1 block w-full ${foco}`}>
                {Object.entries(ordenes).map(([id, etiqueta]) => <option key={id} value={id}>{etiqueta}</option>)}
              </select>
            </label>
            {(texto || filtro !== 'TODOS' || orden !== 'original') && <button type="button" className={boton}
              onClick={() => cambiarConsulta({ texto: '', filtro: 'TODOS', orden: 'original' })}>Limpiar consulta</button>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Filtrar estudiantes" className="flex flex-wrap gap-1.5">
              {Object.entries(filtros).map(([id, etiqueta]) => <button type="button" key={id}
                aria-pressed={filtro === id} onClick={() => cambiarConsulta({ filtro: id })}
                className={`${boton} !rounded-full aria-pressed:border-emerald-500/40 aria-pressed:bg-emerald-500/10 aria-pressed:text-[color:var(--accent-success-ui)]`}>
                {filtro === id && <span aria-hidden="true">✓</span>}{etiqueta}
              </button>)}
            </div>
            <p role="status" className={`text-xs ${secundario}`}>Mostrando {visibles.length} de {alumnos.length} estudiantes</p>
          </div>
        </>}
      </header>
      {visibles.length > 0 ? (
        <table className="block w-full text-left text-sm lg:table lg:table-fixed lg:border-collapse">
          <thead className={`sr-only bg-[var(--surface-panel-soft)] text-xs ${secundario} lg:not-sr-only lg:sticky lg:top-0 lg:z-10`}>
            <tr>{[
              ['Estudiante', 'w-[24%]'], ['Asistencia observada', 'w-[21%]'], ['Materias en riesgo', 'w-[15%]'],
              ['Última tutoría', 'w-[13%]'], ['Alertas abiertas', 'w-[12%]'], ['Acciones', 'w-[15%]'],
            ].map(([etiqueta, ancho]) => <th key={etiqueta} scope="col" className={`${ancho} border-b border-[var(--surface-border)] px-3 py-2 font-semibold`}>{etiqueta}</th>)}</tr>
          </thead>
          <tbody className="block divide-y divide-[var(--surface-border)] lg:table-row-group">
            {visibles.map(a => {
              const asist = a.asistencia_global;
              const colorAsist = a.estado_riesgo === 'RIESGO' ? 'text-red-300 [.theme-day_&]:text-red-800'
                : a.estado_riesgo === 'ATENCION' ? ambar : a.estado_riesgo === 'REGULAR' ? 'text-[color:var(--accent-success-ui)]' : secundario;
              return <tr key={a.id} className="grid grid-cols-2 items-start px-1 py-1 hover:bg-[var(--surface-panel-soft)] lg:table-row lg:align-top">
                <th scope="row" className={`col-span-2 text-left font-medium ${celda}`}>
                  {formatNombre(a.nombre)} <span className={`block text-xs ${secundario}`}>{a.matricula}</span>
                  {(a.requiere_atencion || estadosSeguimiento[a.estado_seguimiento]) && <span className={`mt-1 flex flex-wrap gap-x-2 text-xs ${secundario}`}>
                    {a.requiere_atencion && <span className={ambar}>Requiere atención</span>}
                    {estadosSeguimiento[a.estado_seguimiento] && <span>{estadosSeguimiento[a.estado_seguimiento]}</span>}
                  </span>}
                </th>
                <td className={celda}>
                  <span className={`mb-0.5 block text-xs ${secundario} lg:hidden`}>Asistencia observada</span>
                  {asist == null || a.estado_riesgo === 'SIN_DATOS' ? <span className={secundario}>Sin listas capturadas</span> : <>
                    <span className={`font-semibold tabular-nums ${colorAsist}`}>{porcentaje(asist)}</span>
                    <p className={`text-xs ${secundario}`}>{a.registros_asistencia} {a.registros_asistencia === 1 ? 'lista considerada' : 'listas consideradas'}</p>
                    {a.estado_riesgo === 'BASE_INSUFICIENTE' && <p className={`text-xs ${secundario}`}>Muestra inicial</p>}
                  </>}
                  {!uniforme && <p className={`text-xs ${coberturaParcial(a) ? ambar : secundario}`}>
                    {a.cobertura_sesiones == null ? 'Cobertura no disponible' : `Cobertura ${porcentaje(a.cobertura_sesiones)} · ${a.sesiones_registradas} de ${a.sesiones_esperadas} sesiones`}
                    {a.semana_academica != null && <> · Semana {a.semana_academica}</>}
                  </p>}
                </td>
                <td className={celda}>
                  <span className={`mb-0.5 block text-xs ${secundario} lg:hidden`}>Materias en riesgo</span>
                  {a.materias_riesgo > 0 ? <button type="button" aria-haspopup="dialog" onClick={e => abrirDetalle(e, a)}
                    className={`${boton} !rounded-full border-amber-500/30 bg-amber-500/10 ${ambar}`}>
                    {a.materias_riesgo} {a.materias_riesgo === 1 ? 'materia' : 'materias'} <span aria-hidden="true">›</span>
                  </button> : <span className={secundario}>Ninguna</span>}
                </td>
                <td className={celda}><span className={`mb-0.5 block text-xs ${secundario} lg:hidden`}>Última tutoría</span>
                  {a.ultima_sesion ? <time dateTime={a.ultima_sesion}>{formatDateInMexico(a.ultima_sesion, { dateStyle: 'medium' })}</time> : <span className={secundario}>Sin tutorías</span>}
                </td>
                <td className={celda}><span className={`mb-0.5 block text-xs ${secundario} lg:hidden`}>Alertas abiertas</span>
                  {alertas(a) ? <span className={`rounded-full bg-amber-500/10 px-2 py-1 text-xs font-semibold ${ambar}`}>{alertas(a)} {alertas(a) === 1 ? 'abierta' : 'abiertas'}</span> : <span className={secundario}>Ninguna</span>}
                </td>
                <td className={`col-span-2 ${celda}`}><button type="button" data-tutorado-expediente={a.id}
                  aria-label={`Ver expediente de ${formatNombre(a.nombre)}`} onClick={() => verExpediente(a.id, false)}
                  className={`${boton} whitespace-nowrap lg:[&>svg]:hidden 2xl:[&>svg]:block`}><IconoSiga tipo="alumno" />Ver expediente</button></td>
              </tr>;
            })}
          </tbody>
        </table>
      ) : <p className={`p-4 text-sm ${secundario}`}>{alumnos.length ? 'No hay estudiantes que coincidan con la consulta.' : 'No hay estudiantes asignados a este grupo. Contacta al Responsable de Tutoría.'}</p>}
    </section>
    <DetalleRiesgo alumno={detalle} dialogo={dialogo} cerrar={cerrarDetalle} verExpediente={verExpediente} />
  </div>;
}
