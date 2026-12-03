import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import SelectDark from '../../components/SelectDark';
import { IconoSiga } from '../../components/IconoSiga';
import api from '../../hooks/useApi';
import { usePeriodo } from '../../context/PeriodoContext';
import { formatAsistencia, formatNombre } from '../../utils/presentacion';
import { estiloPrograma } from '../../utils/presentacionSiga';

const fechaLocal = (fecha) => [
  fecha.getFullYear(),
  String(fecha.getMonth() + 1).padStart(2, '0'),
  String(fecha.getDate()).padStart(2, '0'),
].join('-');
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const fechaCorta = (fecha) => new Intl.DateTimeFormat('es-MX', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(`${fecha}T12:00:00Z`));

const FILTROS = {
  todos: 'Todos', falta: 'Con faltas', retardo: 'Con retardos', justificada: 'Con justificaciones', alerta: 'En alerta',
};
const ORDENES = {
  original: 'Orden original', nombre: 'Nombre (A–Z)', falta: 'Más faltas', retardo: 'Más retardos',
  justificada: 'Más justificaciones', porcentaje_asistencia: 'Menor asistencia',
};
const compararNombre = new Intl.Collator('es-MX', { sensitivity: 'base' });
const normalizar = valor => String(valor ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-MX');
const superficie = 'rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)]';
const secundario = 'text-[color:var(--text-secondary)]';
const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)]';
const boton = `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--surface-border)] px-2.5 py-1.5 text-sm font-semibold hover:bg-[var(--surface-panel-soft)] ${foco}`;
const tonos = {
  presente: 'text-[color:var(--accent-success-ui)]',
  falta: 'text-red-300 [.theme-day_&]:text-red-800',
  retardo: 'text-[color:var(--accent-warning-ui)]',
  justificada: 'text-blue-300 [.theme-day_&]:text-blue-800',
};
const tonosAsistencia = { 'text-red-400': tonos.falta, 'text-amber-400': tonos.retardo, 'text-emerald-400': tonos.presente };
const tonoAsistencia = asistencia => tonosAsistencia[asistencia.clase] ?? secundario;
const programaVisible = programa => programa.split(/(\([A-ZÁÉÍÓÚÜÑ0-9-]{2,}\)|\b(?:IA|TIID|ASP|DGS|IDGS|IITID)\b)/u)
  .map((parte, indice) => indice % 2 ? parte : estiloPrograma(parte)).join('');

export function consultarAlumnos(alumnos, texto, filtro, orden) {
  const palabras = normalizar(texto).trim().split(/\s+/).filter(Boolean);
  const visibles = alumnos.filter(alumno => {
    if (filtro === 'alerta' ? !(alumno.alerta ?? alumno.alertas?.length) : filtro !== 'todos' && !(alumno[filtro] > 0)) return false;
    const contenido = normalizar(`${alumno.nombre} ${alumno.matricula ?? ''}`);
    return palabras.every(palabra => contenido.includes(palabra));
  });
  if (orden === 'original') return visibles;
  return visibles.sort((a, b) => {
    if (orden === 'nombre') return compararNombre.compare(a.nombre, b.nombre);
    if (orden === 'porcentaje_asistencia') {
      if (a.porcentaje_asistencia == null) return b.porcentaje_asistencia == null ? 0 : 1;
      if (b.porcentaje_asistencia == null) return -1;
      return a.porcentaje_asistencia - b.porcentaje_asistencia;
    }
    return b[orden] - a[orden];
  });
}

function AlertasAlumno({ alertas }) {
  if (!alertas?.length) return <span className={secundario}>—</span>;
  return <div className="space-y-1.5">
    {alertas.map(alerta => <div key={alerta.tipo}>
      <p className={`font-semibold ${tonos.falta}`}>{alerta.mensaje}</p>
      <p className={`text-xs ${secundario}`}>{alerta.accion}</p>
    </div>)}
  </div>;
}

export default function SeguimientoGrupos() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const seleccion = params.get('carga') || '';
  const consulta = state?.consultaGrupo?.carga === seleccion ? state.consultaGrupo : null;
  const restaurarAlumno = useRef(consulta?.alumnoId);
  const { periodo: periodoSeleccionado, periodoActual, esCerrado, seleccionarPeriodo } = usePeriodo();
  const [cargas, setCargas] = useState([]);
  const [cargandoCargas, setCargandoCargas] = useState(true);
  const [datos, setDatos] = useState(null);
  const [errorCargas, setErrorCargas] = useState('');
  const [errorDatos, setErrorDatos] = useState('');
  const [errorExportacion, setErrorExportacion] = useState('');
  const [reintentoCargas, setReintentoCargas] = useState(0);
  const [reintentoDatos, setReintentoDatos] = useState(0);
  const [texto, setTexto] = useState(consulta?.texto ?? '');
  const [filtro, setFiltro] = useState(consulta?.filtro ?? 'todos');
  const [orden, setOrden] = useState(consulta?.orden ?? 'original');
  const [justificacion, setJustificacion] = useState(null);
  const periodoId = periodoSeleccionado?.id ? String(periodoSeleccionado.id) : '';
  const esPeriodoActual = periodoSeleccionado?.estado_periodo === 'ACTUAL';
  const cargaActual = useMemo(() => cargas.find((c) => String(c.id) === seleccion), [cargas, seleccion]);

  useEffect(() => {
    if (!datos || restaurarAlumno.current == null) return;
    const filas = document.querySelectorAll(`[data-expediente-alumno="${CSS.escape(String(restaurarAlumno.current))}"]`);
    const acceso = [...filas].find(fila => fila.getClientRects().length > 0);
    if (!acceso) return;
    restaurarAlumno.current = null;
    acceso.scrollIntoView({ block: 'center' });
    acceso.focus({ preventScroll: true });
  }, [datos]);

  useEffect(() => {
    if (!periodoId) return;
    let vigente = true;
    setCargandoCargas(true);
    setDatos(null);
    setErrorCargas('');
    api.get('/docencia/horario', { params: { periodo_id: periodoId } }).then(({ data }) => {
      if (!vigente) return;
      const clases = data.filter((c) => c.tipo_actividad === 'CLASE' && c.grupo_academico_id);
      const unicas = Array.from(clases.reduce((mapa, carga) => {
        const materia = carga.materia_id ? `materia:${carga.materia_id}` : `nombre:${carga.actividad_nombre.trim().toLocaleUpperCase('es-MX')}`;
        const clave = `${carga.periodo_id}|${carga.grupo_academico_id}|${materia}`;
        const existente = mapa.get(clave);
        const horario = { dia: carga.dia_semana, inicio: carga.hora_inicio, fin: carga.hora_fin };
        if (existente) existente.horarios.push(horario);
        else mapa.set(clave, { ...carga, horarios: [horario] });
        return mapa;
      }, new Map()).values());
      setCargas(unicas);
      const existe = unicas.some((c) => String(c.id) === seleccion);
      setParams(existe ? { carga: seleccion } : unicas.length ? { carga: String(unicas[0].id) } : {}, { replace: true });
    }).catch(() => {
      if (!vigente) return;
      setCargas([]);
      setErrorCargas('No se pudieron cargar tus grupos.');
    }).finally(() => { if (vigente) setCargandoCargas(false); });
    return () => { vigente = false; };
  }, [periodoId, reintentoCargas]);

  useEffect(() => {
    setDatos(null);
    setErrorDatos('');
    if (cargandoCargas || !cargaActual) return;
    let vigente = true;
    api.get(`/docencia/seguimiento/${seleccion}`)
      .then(({ data }) => { if (vigente) setDatos(data); })
      .catch(() => { if (vigente) setErrorDatos('No se pudo cargar el seguimiento del grupo.'); });
    return () => { vigente = false; };
  }, [seleccion, cargaActual, cargandoCargas, reintentoDatos]);

  const alumnos = useMemo(() => consultarAlumnos(datos?.alumnos ?? [], texto, filtro, orden), [datos, texto, filtro, orden]);
  const asistenciaGrupo = formatAsistencia(datos?.promedio_asistencia, datos?.total_clases);
  const detalleMuestra = !datos?.total_clases ? 'Sin sesiones con lista'
    : asistenciaGrupo.estado === 'MUESTRA_INSUFICIENTE' ? 'Muestra inicial' : 'Promedio del grupo';

  const exportarConcentrado = async () => {
    setErrorExportacion('');
    try {
      const { data, headers } = await api.get(`/docencia/seguimiento/${seleccion}/exportar.xlsx`, { responseType: 'blob' });
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(data);
      const indicado = headers['content-disposition']?.match(/filename="?([^";]+)"?/i)?.[1];
      enlace.download = indicado || 'concentrado_asistencia.xlsx';
      enlace.click();
      URL.revokeObjectURL(enlace.href);
    } catch {
      setErrorExportacion('No se pudo generar el concentrado de asistencia.');
    }
  };

  const abrirJustificacion = (alumno) => {
    const hoy = new Date();
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    setJustificacion({
      alumno,
      fecha_inicio: fechaLocal(inicioMes),
      fecha_fin: fechaLocal(hoy),
      motivo: '',
      folio: '',
      documento_validado: false,
      faltas: [],
      seleccionadas: [],
      consultado: false,
      cargando: false,
      guardando: false,
      error: '',
    });
  };

  const buscarFaltas = async () => {
    if (!justificacion.fecha_inicio || !justificacion.fecha_fin) return;
    setJustificacion((actual) => ({ ...actual, cargando: true, error: '' }));
    try {
      const { data } = await api.get(
        `/docencia/seguimiento/${seleccion}/alumnos/${justificacion.alumno.alumno_id}/faltas`,
        { params: {
          fecha_inicio: justificacion.fecha_inicio,
          fecha_fin: justificacion.fecha_fin,
        } },
      );
      setJustificacion((actual) => ({
        ...actual,
        faltas: data.faltas,
        seleccionadas: data.faltas.map((falta) => falta.asistencia_id),
        consultado: true,
        cargando: false,
      }));
    } catch (err) {
      setJustificacion((actual) => ({
        ...actual,
        faltas: [],
        seleccionadas: [],
        consultado: true,
        cargando: false,
        error: err.response?.data?.detail || 'No se pudieron consultar las faltas.',
      }));
    }
  };

  const alternarFalta = (asistenciaId) => {
    setJustificacion((actual) => ({
      ...actual,
      seleccionadas: actual.seleccionadas.includes(asistenciaId)
        ? actual.seleccionadas.filter((id) => id !== asistenciaId)
        : [...actual.seleccionadas, asistenciaId],
    }));
  };

  const guardarJustificacion = async () => {
    if (justificacion.motivo.trim().length < 5 || !justificacion.seleccionadas.length || !justificacion.documento_validado) return;
    setJustificacion((actual) => ({ ...actual, guardando: true, error: '' }));
    try {
      await api.post(
        `/docencia/seguimiento/${seleccion}/alumnos/${justificacion.alumno.alumno_id}/justificar-faltas`,
        {
          fecha_inicio: justificacion.fecha_inicio,
          fecha_fin: justificacion.fecha_fin,
          asistencia_ids: justificacion.seleccionadas,
          motivo: justificacion.motivo.trim(),
          folio: justificacion.folio.trim() || null,
        },
      );
      const { data } = await api.get(`/docencia/seguimiento/${seleccion}`);
      setDatos(data);
      setJustificacion(null);
    } catch (err) {
      setJustificacion((actual) => ({
        ...actual,
        guardando: false,
        error: err.response?.data?.detail || 'No se pudieron justificar las faltas.',
      }));
    }
  };

  const limpiarConsulta = () => {
    setTexto('');
    setFiltro('todos');
    setOrden('original');
  };
  const accionesAlumno = alumno => <div className="flex flex-wrap gap-1.5">
    {esPeriodoActual && alumno.falta > 0 &&
      <button type="button" onClick={() => abrirJustificacion(alumno)}
        className={`${boton} bg-emerald-700 !text-xs text-[#fff] hover:bg-emerald-800`}>
        <IconoSiga tipo="servicio" />Justificar faltas
      </button>}
    <button type="button" data-expediente-alumno={alumno.alumno_id} onClick={() => navigate(`/docente/seguimiento/${seleccion}/alumno/${alumno.alumno_id}`, {
      state: { consultaGrupo: { carga: seleccion, texto, filtro, orden, alumnoId: alumno.alumno_id } },
    })}
      aria-label={`Ver expediente de ${formatNombre(alumno.nombre)}`} className={`${boton} !text-xs ${secundario}`}>
      <IconoSiga tipo="alumno" />Ver expediente
    </button>
  </div>;

  const indicadores = datos && [
    ['Sesiones con lista', datos.total_clases, 'Capturas concluidas', 'calendario'],
    ['Alumnos inscritos', datos.total_alumnos, 'Grupo seleccionado', 'alumno'],
    ['Asistencia registrada', asistenciaGrupo.texto, detalleMuestra, 'total', tonoAsistencia(asistenciaGrupo)],
    ['Alumnos en alerta', datos.alumnos_en_alerta, datos.alumnos_en_alerta ? 'Requieren atención' : 'Sin alertas activas', 'incidente',
      datos.alumnos_en_alerta ? tonos.retardo : '', Boolean(datos.alumnos_en_alerta)],
  ];
  return (
    <AdminLayout>
      <div className="mx-auto w-full min-w-0 max-w-[1440px] space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Seguimiento de grupos</h1>
            <p className={`mt-1 text-sm ${secundario}`}>Consulta la asistencia de tus estudiantes e identifica situaciones que requieren seguimiento académico.</p>
          </div>
          {seleccion && <button type="button" onClick={exportarConcentrado}
            className={`${boton} text-[color:var(--accent-success-ui)]`}><IconoSiga tipo="descarga" />Exportar concentrado Excel</button>}
        </header>
        {esCerrado && periodoSeleccionado && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700">
            <p><b>Solo consulta.</b> {periodoSeleccionado.clave} está cerrado y no admite correcciones.</p>
            {periodoActual && periodoActual.id !== periodoSeleccionado.id && <button type="button" onClick={() => seleccionarPeriodo(periodoActual.id)} className="font-semibold text-emerald-700">Ir a {periodoActual.clave} →</button>}
          </div>
        )}
        <div className={`${superficie} grid items-start gap-3 p-3 sm:px-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-5`}>
          <div role="group" aria-labelledby="seguimiento-materia-grupo" className="min-w-0">
            <p id="seguimiento-materia-grupo" className="mb-1.5 text-sm font-semibold">Materia y grupo</p>
            <SelectDark value={seleccion} disabled={cargandoCargas || !cargas.length}
              onChange={value => { limpiarConsulta(); setParams({ carga: String(value) }); }}
              placeholder="Sin materias o grupos asignados" className="w-full" wrapSelected
              options={cargas.map(c => ({ value: c.id, label: `${c.actividad_nombre} · ${c.grupo}`, wrap: true }))} />
            {cargaActual?.carrera && <p className={`mt-1.5 text-sm ${secundario}`}>{programaVisible(cargaActual.carrera)}</p>}
          </div>
          {cargaActual?.horarios?.length > 0 && <div>
            <p className="mb-1.5 text-sm font-semibold">Horario semanal</p>
            <ul className="flex flex-wrap gap-1.5">
              {[...cargaActual.horarios].sort((a, b) => a.dia - b.dia || a.inicio.localeCompare(b.inicio)).map((horario, indice) =>
                <li key={indice} className={`rounded-lg bg-[var(--surface-panel-soft)] px-2 py-1 text-sm ${secundario}`}>
                  <span className="font-semibold">{DIAS[horario.dia] || 'Día'}</span>
                  {' · '}<span className="whitespace-nowrap tabular-nums">{horario.inicio}–{horario.fin} h</span>
                </li>)}
            </ul>
          </div>}
        </div>
        {!cargandoCargas && periodoSeleccionado && !cargas.length && !errorCargas &&
          <p className={`${superficie} p-5 text-sm`}>No tienes materias o grupos asignados en este periodo.</p>}
        {(errorCargas || errorDatos) && <div className={`${superficie} flex flex-wrap items-center gap-3 p-3`}>
          <p role="alert" className={`text-sm ${tonos.falta}`}>{errorCargas || errorDatos}</p>
          <button type="button" className={boton} onClick={() => errorCargas ? setReintentoCargas(n => n + 1) : setReintentoDatos(n => n + 1)}>Reintentar</button>
        </div>}
        {errorExportacion && <p role="alert" className={`${superficie} p-3 text-sm ${tonos.falta}`}>{errorExportacion}</p>}
        {(cargandoCargas || (cargaActual && !datos)) && !errorCargas && !errorDatos &&
          <p role="status" className={`${superficie} p-4 text-sm ${secundario}`}>Cargando seguimiento…</p>}
        {datos && !cargandoCargas && (
          <>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--surface-border)] lg:grid-cols-4">
              {indicadores.map(([label, value, detail, icono, tono, alerta]) => (
                <div key={label} className={`min-w-0 px-3 py-2.5 sm:px-4 ${alerta
                  ? 'bg-[color-mix(in_srgb,var(--surface-panel),#f59e0b_10%)]' : 'bg-[var(--surface-panel)]'}`}>
                  <dt className={`flex items-center gap-1.5 text-sm font-semibold ${tono || secundario}`}><IconoSiga tipo={icono} />{label}</dt>
                  <dd className={`text-xl font-bold tabular-nums sm:text-2xl ${tono || ''}`}>{value}</dd>
                  <dd className={`text-xs ${secundario}`}>{detail}</dd>
                </div>
              ))}
            </dl>
            {datos.clases_sin_cerrar?.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <p className={`text-sm font-semibold ${tonos.retardo}`}>{datos.clases_sin_cerrar.length === 1 ? 'Tienes una asistencia sin cerrar' : `Tienes ${datos.clases_sin_cerrar.length} asistencias sin cerrar`}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {datos.clases_sin_cerrar.map(clase => (
                    <button key={clase.id} type="button" onClick={() => navigate(`/docente/clase/${clase.id}`)} className={`${boton} ${tonos.retardo}`}>
                      {fechaCorta(clase.fecha)} · Continuar cierre
                    </button>
                  ))}
                </div>
              </div>
            )}
            <section aria-labelledby="seguimiento-alumnos" className={`${superficie} min-w-0`}>
              <div className="space-y-3 px-3 py-3 sm:px-4">
                <div>
                  <h2 id="seguimiento-alumnos" className="text-lg font-semibold">Alumnos del grupo</h2>
                  <p className={`text-sm ${secundario}`}>{datos.total_clases
                    ? `Asistencia sobre ${datos.total_clases} ${datos.total_clases === 1 ? 'sesión' : 'sesiones'} con lista${asistenciaGrupo.estado === 'MUESTRA_INSUFICIENTE' ? ' · muestra inicial' : ''}.`
                    : 'Este grupo aún no tiene sesiones con lista.'}</p>
                </div>
                {datos.alumnos.length > 0 && <>
                  <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
                    <label className="min-w-0 text-sm font-medium sm:w-full sm:max-w-xs">Buscar estudiante
                      <span className="relative mt-1 block">
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                          className={`pointer-events-none absolute left-3 top-3 size-4 ${secundario}`}><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 5 5" /></svg>
                        <input type="search" placeholder="Nombre, apellidos o matrícula" className={`input-dark h-10 w-full !pl-9 ${foco}`}
                          value={texto} onChange={e => setTexto(e.target.value)} />
                      </span>
                    </label>
                    <label className="text-sm font-medium">Ordenar por
                      <select value={orden} onChange={e => setOrden(e.target.value)} className={`input-dark mt-1 block h-10 w-full sm:w-auto ${foco}`}>
                        {Object.entries(ORDENES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                    {(texto || filtro !== 'todos' || orden !== 'original') &&
                      <button type="button" className={`${boton} self-start sm:self-auto`} onClick={limpiarConsulta}>Limpiar filtros</button>}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div role="group" aria-label="Filtrar estudiantes" className="flex flex-wrap gap-1.5">
                      {Object.entries(FILTROS).map(([value, label]) =>
                        <button key={value} type="button" aria-pressed={filtro === value} onClick={() => setFiltro(value)}
                          className={`${boton} rounded-full aria-pressed:border-emerald-500/40 aria-pressed:bg-emerald-500/10 aria-pressed:text-[color:var(--accent-success-ui)]`}>
                          {filtro === value && <span aria-hidden="true">✓</span>}{label}
                        </button>)}
                    </div>
                    <p role="status" className={`text-sm ${secundario}`}>{alumnos.length} de {datos.alumnos.length} estudiantes</p>
                  </div>
                </>}
                {!datos.alumnos.length && <p className="text-sm">El grupo no tiene alumnos inscritos.</p>}
                {datos.alumnos.length > 0 && !alumnos.length && <p className="text-sm">No encontramos estudiantes con estos filtros.</p>}
              </div>
              {alumnos.length > 0 && <>
                <div className="divide-y divide-[var(--surface-border)] border-t border-[var(--surface-border)] md:hidden">
                  {alumnos.map(a => {
                    const asistencia = formatAsistencia(a.porcentaje_asistencia, datos.total_clases);
                    return <article key={a.alumno_id} className="space-y-2.5 p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0"><h3 className="break-words font-semibold">{formatNombre(a.nombre)}</h3><p className={`text-xs ${secundario}`}>{a.matricula}</p></div>
                        <p className={`text-sm font-semibold tabular-nums ${tonoAsistencia(asistencia)}`}><span className="sr-only">Asistencia: </span>{asistencia.texto}</p>
                      </div>
                      <dl className="grid grid-cols-2 gap-1.5 min-[365px]:grid-cols-4">
                        {Object.entries({ presente: 'Presente', falta: 'Faltas', retardo: 'Retardos', justificada: 'Justificadas' }).map(([campo, etiqueta]) =>
                          <div key={campo} className="rounded-lg bg-[var(--surface-panel-soft)] px-2 py-1">
                            <dt className={`text-xs ${secundario}`}>{etiqueta}</dt>
                            <dd className={`text-sm font-semibold tabular-nums ${a[campo] ? tonos[campo] : secundario}`}>{a[campo]}</dd>
                          </div>)}
                      </dl>
                      {a.alertas?.length > 0 && <div className="text-sm"><AlertasAlumno alertas={a.alertas} /></div>}
                      {accionesAlumno(a)}
                    </article>;
                  })}
                </div>
                <div role="region" aria-label="Tabla de seguimiento de alumnos" tabIndex={0}
                  className={`hidden max-h-[62vh] overflow-auto border-t border-[var(--surface-border)] md:block ${foco}`}>
                  <table className="w-full min-w-[880px] table-fixed border-separate border-spacing-0 text-left text-sm">
                    <colgroup><col className="w-[22%]" />{Array.from({ length: 4 }, (_, i) => <col key={i} className="w-[7.5%]" />)}
                      <col className="w-[9%]" /><col className="w-[19%]" /><col className="w-[20%]" /></colgroup>
                    <thead className={`sticky top-0 z-10 bg-[var(--surface-panel)] text-xs ${secundario}`}>
                      <tr>{['Alumno', 'Presente', 'Faltas', 'Retardos', 'Justificadas', 'Asistencia', 'Seguimiento', 'Acciones'].map((col, indice) =>
                        <th key={col} scope="col" className={`border-b border-[var(--surface-border)] px-2 py-2.5 first:pl-4 ${indice > 0 && indice < 6 ? 'text-right' : ''} ${indice === 6 ? 'pl-4' : ''}`}>{col}</th>)}</tr>
                    </thead>
                    <tbody>
                      {alumnos.map(a => {
                        const asistencia = formatAsistencia(a.porcentaje_asistencia, datos.total_clases);
                        const celda = 'border-b border-[var(--surface-border)] px-2 py-2';
                        return <tr key={a.alumno_id} className="hover:bg-[var(--surface-panel-soft)]">
                          <th scope="row" className={`${celda} break-words pl-4 font-semibold`}>{formatNombre(a.nombre)}<span className={`block text-xs font-normal ${secundario}`}>{a.matricula}</span></th>
                          {Object.keys(tonos).map(campo => <td key={campo} className={`${celda} text-right tabular-nums`}>
                            <span className={a[campo] ? tonos[campo] : secundario}>{a[campo]}</span>
                          </td>)}
                          <td className={`${celda} text-right font-semibold tabular-nums`} aria-label={asistencia.texto}>
                            <span className={tonoAsistencia(asistencia)}>{asistencia.corto}</span>
                          </td>
                          <td className={`${celda} break-words pl-4 text-xs`}><AlertasAlumno alertas={a.alertas} /></td>
                          <td className={celda}>{accionesAlumno(a)}</td>
                        </tr>;
                      })}
                    </tbody>
                  </table>
                </div>
              </>}
            </section>
            <div className="flex justify-end">
              <button type="button" className={boton} onClick={() => {
                const filtrosHistorial = new URLSearchParams({
                  buscar: `${cargaActual?.actividad_nombre || ''} ${cargaActual?.grupo || ''}`.trim(),
                  vista: 'MATERIA',
                });
                navigate(`/docente/historial-clases?${filtrosHistorial.toString()}`);
              }}>Ver historial de esta materia →</button>
            </div>
          </>
        )}
        {justificacion && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-white">Justificar faltas</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    {justificacion.alumno.nombre} · {cargaActual?.actividad_nombre}
                  </p>
                  <p className="mt-2 text-xs text-blue-300">Aplica únicamente las fechas cubiertas por el justificante que División de Carrera ya validó.</p>
                </div>
                <button onClick={() => setJustificacion(null)} className="text-2xl text-slate-400 hover:text-white">×</button>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-300">
                  Vigencia del justificante: desde
                  <input type="date" value={justificacion.fecha_inicio} onChange={(e) => setJustificacion({ ...justificacion, fecha_inicio: e.target.value, consultado: false })} className="input-dark mt-1" />
                </label>
                <label className="text-sm font-medium text-slate-300">
                  Hasta
                  <input type="date" value={justificacion.fecha_fin} onChange={(e) => setJustificacion({ ...justificacion, fecha_fin: e.target.value, consultado: false })} className="input-dark mt-1" />
                </label>
              </div>
              <button disabled={justificacion.cargando || !justificacion.fecha_inicio || !justificacion.fecha_fin} onClick={buscarFaltas} className="mt-3 rounded-xl border border-blue-500/40 bg-blue-500/10 px-4 py-2 text-sm font-semibold text-blue-300 disabled:opacity-50">
                {justificacion.cargando ? 'Buscando...' : 'Buscar faltas en el periodo'}
              </button>

              {justificacion.error && <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{justificacion.error}</div>}
              {justificacion.consultado && (
                <div className="mt-4 max-h-52 overflow-y-auto rounded-xl border border-white/10">
                  {justificacion.faltas.map((falta) => (
                    <label key={falta.asistencia_id} className="flex cursor-pointer items-center gap-3 border-b border-white/5 px-4 py-3 last:border-0 hover:bg-white/5">
                      <input type="checkbox" checked={justificacion.seleccionadas.includes(falta.asistencia_id)} onChange={() => alternarFalta(falta.asistencia_id)} className="h-4 w-4 accent-blue-600" />
                      <span className="flex-1 text-sm text-white">{falta.fecha}</span>
                      <span className="text-xs text-slate-400">{falta.horario}</span>
                      <span className="rounded-full bg-red-500/15 px-2 py-1 text-xs font-semibold text-red-300">Falta</span>
                    </label>
                  ))}
                  {!justificacion.faltas.length && <p className="p-5 text-center text-sm text-slate-400">No hay faltas de este alumno en el periodo indicado.</p>}
                </div>
              )}

              {justificacion.faltas.length > 0 && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-medium text-slate-300 sm:col-span-2">
                    Motivo indicado en el justificante *
                    <textarea rows={3} value={justificacion.motivo} onChange={(e) => setJustificacion({ ...justificacion, motivo: e.target.value })} className="input-dark mt-1" placeholder="Ej. Incapacidad médica indicada en el justificante." />
                  </label>
                  <label className="text-sm font-medium text-slate-300">
                    Folio o referencia del justificante (si aparece)
                    <input value={justificacion.folio} onChange={(e) => setJustificacion({ ...justificacion, folio: e.target.value })} className="input-dark mt-1" placeholder="Ej. DC-2026-0142" />
                  </label>
                  <div className="flex items-end text-sm text-blue-300">
                    Se justificarán {justificacion.seleccionadas.length} falta(s).
                  </div>
                  <label className="flex items-start gap-3 rounded-xl border border-blue-500/25 bg-blue-500/[0.07] p-3 text-sm text-slate-200 sm:col-span-2">
                    <input type="checkbox" checked={justificacion.documento_validado} onChange={(e) => setJustificacion({ ...justificacion, documento_validado: e.target.checked })} className="mt-0.5 h-4 w-4 shrink-0 accent-blue-500" />
                    <span><b className="block text-blue-300">Confirmo que revisé el justificante validado por División de Carrera</b><span className="mt-1 block text-xs text-slate-400">Las fechas seleccionadas están incluidas en el documento presentado por el alumno.</span></span>
                  </label>
                </div>
              )}

              <div className="mt-6 flex justify-end gap-3">
                <button onClick={() => setJustificacion(null)} className="rounded-xl bg-white/5 px-5 py-2.5 text-sm font-semibold text-slate-300">Cancelar</button>
                <button
                  disabled={justificacion.guardando || !justificacion.seleccionadas.length || justificacion.motivo.trim().length < 5 || !justificacion.documento_validado}
                  onClick={guardarJustificacion}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {justificacion.guardando ? 'Guardando...' : `Aplicar justificante a ${justificacion.seleccionadas.length} falta(s)`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
