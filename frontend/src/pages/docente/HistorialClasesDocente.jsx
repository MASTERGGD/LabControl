import AgendaPracticasDocente from '../../components/AgendaPracticasDocente';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import api from '../../hooks/useApi';
import { usePeriodo } from '../../context/PeriodoContext';

const POR_PAGINA = 20;
const ESTADOS = {
  CERRADA: { texto: 'Impartida', clase: 'bg-emerald-500/15 text-emerald-400' },
  ABIERTA: { texto: 'En captura', clase: 'bg-blue-500/15 text-blue-400' },
  CORRECCION: { texto: 'En corrección', clase: 'bg-amber-500/15 text-amber-400' },
  CANCELADA: { texto: 'Cancelada', clase: 'bg-slate-500/15 text-slate-300' },
  NO_IMPARTIDA: { texto: 'No impartida', clase: 'bg-amber-500/15 text-amber-300' },
};
const fechaLarga = (fecha) => new Date(`${fecha}T12:00:00`).toLocaleDateString('es-MX', {
  weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
});
const fechaHora = (fecha) => fecha ? new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City',
}).format(new Date(`${fecha}Z`)) : 'Registro anterior';
const asistenciaClase = (clase) => {
  const r = clase.resumen || {};
  const asistieron = (r.presente || 0) + (r.retardo || 0) + (r.justificada || 0);
  return r.total ? Math.round((asistieron / r.total) * 100) : null;
};
const identidadAcademica = (valor) => String(valor || '')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase('es-MX');
const textoCantidad = (cantidad, singular, plural) => `${cantidad} ${cantidad === 1 ? singular : plural}`;

const ESTADO_REPOSICION = {
  NO_REQUERIDA: 'Sin reposición',
  PENDIENTE: 'Reposición pendiente',
  PROGRAMADA: 'Reposición programada',
  EN_CURSO: 'Reposición en curso',
  CANCELADA: 'Reposición cancelada',
};

function estadoReposicion(clase, reposicion) {
  if (reposicion?.estado === 'CERRADA') return 'Clase repuesta';
  if (reposicion?.estado === 'NO_IMPARTIDA') return 'Reposición no impartida';
  return ESTADO_REPOSICION[reposicion?.estado_reposicion || clase.estado_reposicion] || 'Reposición sin definir';
}

function observacionClase(clase) {
  if (clase.estado !== 'NO_IMPARTIDA') return clase.bitacora?.incidencias || clase.observacion_general;
  const motivo = identidadAcademica(clase.motivo_no_impartida);
  const incidencia = clase.bitacora?.incidencias?.trim();
  const notas = identidadAcademica(incidencia) === motivo ? [] : [incidencia];
  const prefijo = /^reposici[oó]n no requerida:\s*/iu;
  for (const linea of (clase.observacion_general || '').split('\n').map(texto => texto.trim()).filter(Boolean)) {
    const valor = identidadAcademica(linea);
    if (valor === 'clase no impartida' || (motivo && (valor === motivo || valor === `clase no impartida: ${motivo}`))) continue;
    if (prefijo.test(linea)) {
      const justificacion = linea.replace(prefijo, '');
      if (justificacion && identidadAcademica(justificacion) !== motivo) notas.push(`Motivo para no reponer: ${justificacion}`);
    } else {
      notas.push(linea);
    }
  }
  return [...new Set(notas.filter(Boolean))].join('\n');
}

function Kpi({ valor, etiqueta, detalle, tono = 'text-white', onClick }) {
  const Tag = onClick ? 'button' : 'article';
  return <Tag type={onClick ? 'button' : undefined} onClick={onClick} className={`glass rounded-2xl p-4 text-left ${onClick ? 'hover:bg-white/[0.05]' : ''}`}><p className={`text-2xl font-bold ${tono}`}>{valor}</p><p className="mt-1 text-sm font-semibold text-slate-300">{etiqueta}</p><p className="mt-1 text-xs text-slate-500">{detalle}</p></Tag>;
}

function Paginacion({ pagina, total, porPagina, onChange }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas <= 1) return null;
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-slate-500">Mostrando {(pagina - 1) * porPagina + 1}–{Math.min(pagina * porPagina, total)} de {total}</p>
      <div className="flex items-center gap-2">
        <button disabled={pagina === 1} onClick={() => onChange(pagina - 1)} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 disabled:opacity-40">Anterior</button>
        <span className="px-2 text-xs font-semibold text-slate-400">Página {pagina} de {paginas}</span>
        <button disabled={pagina === paginas} onClick={() => onChange(pagina + 1)} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 disabled:opacity-40">Siguiente</button>
      </div>
    </div>
  );
}

function FilaClase({ clase, reposicion, abierta, onToggle, onDetalle }) {
  const est = ESTADOS[clase.estado] || { texto: clase.estado, clase: 'bg-slate-500/15 text-slate-400' };
  const r = clase.resumen || {};
  const porcentaje = asistenciaClase(clase);
  const noImpartida = clase.estado === 'NO_IMPARTIDA';
  const motivo = clase.motivo_no_impartida?.trim() || 'Sin motivo registrado';
  const nota = observacionClase(clase);
  const reposicionTexto = noImpartida ? estadoReposicion(clase, reposicion) : null;
  const requiereRevision = Boolean(clase.requiere_revision_clasificacion);
  const grupoNoVinculado = !noImpartida && !clase.carga.grupo;
  const grupoSinReferencia = grupoNoVinculado && !r.total;
  const correcciones = clase.correcciones_asistencia || [];
  const actividades = clase.bitacora?.actividades_realizadas?.trim();
  const trabajoAsignado = clase.bitacora?.tarea_asignada?.trim();
  const temaPendiente = clase.bitacora?.tema_pendiente?.trim();
  const sesionLaboratorio = clase.practicas?.find(p => p.laboratorio_impartido);
  const espacio = sesionLaboratorio
    ? `${sesionLaboratorio.incluye_practica ? 'Práctica' : 'Clase'} · ${sesionLaboratorio.laboratorio_impartido}`
    : clase.carga.espacio_nombre || 'Sin espacio';
  const exportarPdf = async () => {
    const { data, headers } = await api.get(`/docencia/clases/${clase.id}/exportar.pdf`, { responseType: 'blob' });
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(data);
    enlace.download = headers['content-disposition']?.match(/filename="?([^";]+)"?/i)?.[1] || `lista_${clase.fecha}.pdf`;
    enlace.click();
    URL.revokeObjectURL(enlace.href);
  };
  return (
    <article className={`border-b border-white/10 transition last:border-b-0 ${abierta ? 'bg-white/[0.035]' : 'hover:bg-white/[0.025]'}`}>
      <button id={'historial-clase-' + clase.id} type="button" onClick={onToggle} aria-expanded={abierta} className="grid w-full gap-3 px-4 py-3 text-left md:grid-cols-[140px_minmax(190px,0.9fr)_minmax(260px,1.35fr)_110px_180px_28px] md:items-center">
        <div><p className="text-sm font-semibold text-white">{fechaLarga(clase.fecha)}</p><p className="mt-0.5 font-mono text-[11px] text-slate-500">{clase.carga.hora_inicio}–{clase.carga.hora_fin}</p></div>
        <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{clase.carga.actividad_nombre}</p><p className="text-xs text-slate-500">{clase.carga.grupo || (r.total ? `Grupo no vinculado · ${r.total} alumnos en lista` : 'Sin referencia de grupo')} · {espacio}</p></div>
        {noImpartida ? (
          <p className="min-w-0 truncate text-sm text-slate-300 md:col-span-2" title={motivo}>{motivo}</p>
        ) : (
          <>
            <p className="truncate text-sm text-slate-300"><span className="md:hidden text-slate-500">Tema: </span>{clase.bitacora?.tema_impartido || (clase.practicas?.length ? `Práctica: ${clase.practicas[0].practica_titulo}` : 'Sin tema registrado')}</p>
            <div><b className={`text-sm ${porcentaje != null && porcentaje < 80 ? 'text-amber-400' : 'text-emerald-400'}`}>{porcentaje == null ? '—' : `${porcentaje}%`}</b><p className="text-[10px] text-slate-500">{r.total || 0} alumnos</p></div>
          </>
        )}
        <div className="flex flex-wrap gap-1"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${requiereRevision ? 'bg-amber-500/15 text-amber-300' : est.clase}`}>{requiereRevision ? 'Impartida, pero el tema indica que no hubo clase' : est.texto}</span>{grupoNoVinculado && <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${grupoSinReferencia ? 'bg-red-500/15 text-red-300' : 'bg-amber-500/15 text-amber-300'}`}>{grupoSinReferencia ? 'Sin referencia de grupo' : 'Grupo histórico no vinculado'}</span>}{reposicionTexto && <span className="rounded-full bg-slate-500/15 px-2 py-1 text-[10px] font-bold text-slate-300">{reposicionTexto}</span>}{nota && <span className="rounded-full bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-300">Nota</span>}{!!correcciones.length && <span className="rounded-full bg-blue-500/15 px-2 py-1 text-[10px] font-bold text-blue-400">{correcciones.length} corrección{correcciones.length === 1 ? '' : 'es'}</span>}</div>
        <svg className={`h-4 w-4 text-slate-500 transition ${abierta ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m6 9 6 6 6-6"/></svg>
      </button>
      {abierta && (
        <div className="border-t border-white/10 px-4 py-4 md:pl-[162px]">
          {noImpartida ? (
            <dl className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-4 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="font-semibold text-slate-500">Motivo de la clase no impartida</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words font-medium text-slate-200">{motivo}</dd>
              </div>
              <div><dt className="text-slate-500">Reposición</dt><dd className="font-medium text-slate-200">{reposicionTexto}</dd></div>
              <div><dt className="text-slate-500">Periodo</dt><dd className="text-slate-300">{clase.carga.periodo || '—'}</dd></div>
              {nota && <div className="sm:col-span-2"><dt className="text-slate-500">Observación adicional</dt><dd className="whitespace-pre-wrap break-words text-slate-300">{nota}</dd></div>}
            </dl>
          ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_360px_auto] lg:items-start">
            <div className="space-y-2 text-sm"><div className="rounded-xl border border-white/10 bg-white/[0.025] p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Registro de la sesión</p><p className="mt-1 font-medium text-slate-200">{clase.bitacora?.tema_impartido || (clase.practicas?.length ? `Práctica: ${clase.practicas[0].practica_titulo}` : 'Sin tema registrado')}</p></div><p className="text-slate-300"><span className="text-slate-500">Periodo:</span> {clase.carga.periodo || '—'}</p><p className="text-slate-300"><span className="text-slate-500">Cumplimiento de lo planeado para la sesión:</span> {clase.bitacora?.avance_planeacion != null ? `${clase.bitacora.avance_planeacion}%` : 'Sin registrar'}</p>{clase.es_extemporanea && <p className="rounded-lg bg-blue-500/[0.07] p-2 text-blue-200"><span className="font-semibold">Captura extemporánea:</span> {clase.motivo_extemporaneo || 'Sin motivo registrado'}</p>}{requiereRevision && <p className="rounded-lg bg-amber-500/10 p-2 text-amber-200">La sesión está cerrada como impartida, pero el tema registrado indica que no hubo clase. Abre el registro y usa “Marcar no impartida”, o corrige el tema si fue un error de captura.</p>}{grupoNoVinculado && <p className="rounded-lg bg-amber-500/10 p-2 text-amber-200">Esta carga histórica perdió el vínculo formal con el grupo{r.total ? `, aunque conserva ${r.total} alumnos en la lista` : ''}. No significa que los alumnos no tengan grupo.</p>}{nota && <p className="text-amber-300"><span className="font-semibold">Nota:</span> {nota}</p>}</div>
            <div className="grid grid-cols-4 gap-2 text-center">{[['Presentes', r.presente || 0, 'text-emerald-400'], ['Faltas', r.falta || 0, 'text-red-400'], ['Retardos', r.retardo || 0, 'text-amber-400'], ['Justif.', r.justificada || 0, 'text-cyan-400']].map(([label, value, tone]) => <div key={label} className="rounded-xl bg-white/[0.04] px-2 py-2"><b className={`block ${tone}`}>{value}</b><span className="text-[9px] text-slate-500">{label}</span></div>)}</div>
            <div className="flex flex-col gap-2">{clase.practicas?.map(p=><a key={p.practica_id} href={p.practica_url} className="text-sm font-semibold text-blue-400">Ver práctica: {p.practica_titulo}</a>)}<button onClick={onDetalle} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500">Ver registro completo</button><button onClick={exportarPdf} className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300">Descargar lista PDF</button></div>
          </div>
          )}
          {!noImpartida && (actividades || trabajoAsignado || temaPendiente) && (
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {actividades && <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Actividades realizadas</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-300">{actividades}</p></div>}
              {trabajoAsignado && <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-blue-300">Trabajo asignado al grupo</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-200">{trabajoAsignado}</p></div>}
              {temaPendiente && <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Tema para retomar</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-200">{temaPendiente}</p></div>}
            </div>
          )}
          {!!correcciones.length && (
            <div className="mt-4 overflow-hidden rounded-xl border border-blue-500/20 bg-blue-500/[0.04]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-500/15 px-4 py-3">
                <div><p className="text-sm font-semibold text-blue-300">Historial de correcciones</p><p className="text-[11px] text-slate-500">Bitácora independiente de las observaciones académicas de la clase.</p></div>
                <span className="text-xs text-slate-400">Última modificación: {fechaHora(correcciones[0]?.creado_en)}</span>
              </div>
              <div className="divide-y divide-white/10">
                {correcciones.map((correccion) => (
                  <div key={correccion.id} className="grid gap-1 px-4 py-3 text-xs sm:grid-cols-[145px_minmax(160px,1fr)_150px_minmax(180px,1.2fr)] sm:gap-3">
                    <span className="text-slate-500">{fechaHora(correccion.creado_en)}</span>
                    <span className="font-medium text-slate-300">{correccion.alumno || (correccion.tipo === 'APERTURA' ? 'Apertura de corrección' : 'Cambio general')}</span>
                    <span className="text-slate-400">{correccion.estado_anterior && correccion.estado_nuevo ? `${correccion.estado_anterior} → ${correccion.estado_nuevo}` : correccion.tipo}</span>
                    <span className="text-slate-400"><span className="text-slate-500">Motivo:</span> {correccion.motivo}{correccion.docente ? ` · ${correccion.docente}` : ''}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export default function HistorialClasesDocente() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { key } = useLocation();
  const { periodo: periodoGlobal, periodos, cargando: cargandoPeriodo } = usePeriodo();
  const [resultado, setResultado] = useState(null);
  const consulta = params.toString();
  const periodoLocal = params.get('periodo') || '';
  const periodo = periodoLocal || periodoGlobal?.id;
  const busqueda = params.get('buscar') || '';
  const estado = params.get('estado') || 'TODOS';
  const filtroEspecial = params.get('especial') || 'TODAS';
  const desde = params.get('desde') || '';
  const hasta = params.get('hasta') || '';
  const vista = params.get('vista') === 'MATERIA' ? 'MATERIA' : 'CRONOLOGICA';
  const paginaEnUrl = Number(params.get('pagina'));
  const solicitada = Number.isSafeInteger(paginaEnUrl) && paginaEnUrl > 0 ? paginaEnUrl : 1;
  const filtrosActivos = [periodoLocal, estado !== 'TODOS', filtroEspecial !== 'TODAS', desde, hasta].filter(Boolean).length;
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(Boolean(filtrosActivos));
  const [abiertaId, setAbiertaId] = useState(null);
  const [grupoAbierto, setGrupoAbierto] = useState(null);
  const retornoClave = 'siga:historial:retorno:' + key;
  const consultaId = periodo + '|' + consulta;

  function cambiar(cambios) {
    const siguientes = new URLSearchParams(params);
    if (!Object.hasOwn(cambios, 'pagina')) siguientes.delete('pagina');
    for (const [nombre, valor] of Object.entries(cambios)) {
      if (valor) siguientes.set(nombre, valor);
      else siguientes.delete(nombre);
    }
    setAbiertaId(null);
    setGrupoAbierto(null);
    setParams(siguientes, { replace: true });
  }

  useEffect(() => {
    if (cargandoPeriodo || !periodo) return undefined;
    const solicitud = new AbortController();
    const temporizador = window.setTimeout(() => {
      api.get('/docencia/historial/paginado', {
        signal: solicitud.signal,
        params: {
          sin_contexto_periodo: true,
          periodo_id: periodo === 'TODOS' ? undefined : periodo,
          buscar: busqueda, estado: estado === 'TODOS' ? undefined : estado,
          especial: filtroEspecial, desde: desde || undefined, hasta: hasta || undefined,
          vista, pagina: solicitada,
        },
      }).then(({ data }) => {
        if (!solicitud.signal.aborted) setResultado({ consultaId, data });
      }).catch((err) => {
        if (!solicitud.signal.aborted) {
          const detalle = err.response?.data?.detail;
          setResultado({ consultaId, error: typeof detalle === 'string' ? detalle : 'No se pudo cargar el historial de clases.' });
        }
      });
    }, 200);
    return () => {
      window.clearTimeout(temporizador);
      solicitud.abort();
    };
  }, [consultaId, cargandoPeriodo, periodo, busqueda, estado, filtroEspecial, desde, hasta, vista, solicitada]);

  const vigente = resultado?.consultaId === consultaId ? resultado : null;
  const datos = vigente?.data;
  const error = vigente?.error || (!cargandoPeriodo && !periodo
    ? 'Selecciona un periodo en Más filtros para consultar el historial.' : '');
  const cargando = cargandoPeriodo || (!vigente && !error);
  const resumen = datos?.resumen || { total: 0, impartidas: 0, noImpartidas: 0, concluidas: 0, pendientes: 0, asistencia: null };
  const visibles = datos?.elementos || [];
  const pagina = datos?.pagina || solicitada;
  const conteoNoImpartidas = datos?.accesos?.no_impartidas ?? '—';
  const conteoSinTema = datos?.accesos?.sin_tema ?? '—';

  useEffect(() => {
    if (!datos) return undefined;
    const guardado = sessionStorage.getItem(retornoClave);
    if (!guardado) return undefined;
    const retorno = JSON.parse(guardado);
    setAbiertaId(retorno.abiertaId);
    setGrupoAbierto(retorno.grupoAbierto);
    setFiltrosAbiertos(retorno.filtrosAbiertos);
    const cuadro = window.requestAnimationFrame(() => {
      document.getElementById('historial-clase-' + retorno.claseId)?.focus({ preventScroll: true });
      const contenedor = document.querySelector('.siga-main');
      if (contenedor) contenedor.scrollTop = retorno.scroll;
      else window.scrollTo(0, retorno.scroll);
      sessionStorage.removeItem(retornoClave);
    });
    return () => window.cancelAnimationFrame(cuadro);
  }, [datos, retornoClave]);

  function abrirDetalle(claseId) {
    sessionStorage.setItem(retornoClave, JSON.stringify({
      claseId, abiertaId, grupoAbierto, filtrosAbiertos,
      scroll: document.querySelector('.siga-main')?.scrollTop ?? window.scrollY,
    }));
    navigate('/docente/clase/' + claseId, { state: { volverAHistorial: true } });
  }

  const limpiarFiltros = () => cambiar({ buscar: '', periodo: '', estado: '', especial: '', desde: '', hasta: '' });

  return (
    <AdminLayout>
      <main className="mx-auto w-full max-w-7xl space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-400">Actividad académica</p><h1 className="mt-1 text-2xl font-bold text-white">Historial de clases</h1><p className="mt-1 text-sm text-slate-400">Consulta muchas sesiones rápidamente y despliega solo el detalle que necesites.</p></div><button onClick={() => navigate('/docente/horario')} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/5">Ver mi horario</button></header>
      <AgendaPracticasDocente historial/>
      <section className="grid gap-3 sm:grid-cols-3"><Kpi valor={datos ? resumen.total : "—"} etiqueta="Sesiones registradas" detalle={(busqueda || periodo || estado !== 'TODOS' || filtroEspecial !== 'TODAS' || desde || hasta) ? 'Resultado de los filtros activos' : 'Historial disponible'}/><Kpi valor={datos ? `${resumen.concluidas} de ${resumen.total}` : "—"} etiqueta="Capturas concluidas" detalle={resumen.pendientes ? `${resumen.pendientes} sin concluir` : `${resumen.impartidas} ${resumen.impartidas === 1 ? 'impartida' : 'impartidas'} · ${resumen.noImpartidas} ${resumen.noImpartidas === 1 ? 'no impartida' : 'no impartidas'}`} tono={resumen.pendientes ? 'text-amber-400' : 'text-emerald-400'} onClick={resumen.en_captura ? () => cambiar({ estado: 'ABIERTA' }) : undefined}/><Kpi valor={resumen.asistencia == null ? '—' : `${resumen.asistencia}%`} etiqueta="Asistencia acumulada" detalle="En listas de clases impartidas: presentes, retardos y faltas justificadas entre el total de registros." tono={resumen.asistencia != null && resumen.asistencia < 80 ? 'text-amber-400' : 'text-slate-300'}/></section>
      <section className="glass space-y-4 rounded-2xl p-4">
        <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto] lg:items-end">
          <label className="text-xs font-semibold text-slate-400">Buscar materia, grupo o bitácora<input className="input-dark mt-1 w-full" value={busqueda} onChange={(e) => cambiar({ buscar: e.target.value })} placeholder="Ej. Cálculo, proyecto final o tema pendiente"/></label>
          <div className="flex items-center gap-1 rounded-xl bg-white/[0.03] p-1"><button onClick={() => cambiar({ vista: '' })} className={`rounded-lg px-3 py-2 text-xs font-semibold ${vista === 'CRONOLOGICA' ? 'bg-emerald-600 text-white' : 'text-slate-400'}`}>Cronológica</button><button onClick={() => cambiar({ vista: 'MATERIA' })} className={`rounded-lg px-3 py-2 text-xs font-semibold ${vista === 'MATERIA' ? 'bg-emerald-600 text-white' : 'text-slate-400'}`}>Por materia y grupo</button></div>
          <button type="button" onClick={() => setFiltrosAbiertos((valor) => !valor)} aria-expanded={filtrosAbiertos} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/5">Más filtros{filtrosActivos ? ` (${filtrosActivos})` : ''} {filtrosAbiertos ? '↑' : '↓'}</button>
        </div>
        <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-slate-500">Accesos rápidos:</span><button type="button" onClick={() => { cambiar({ estado: estado === 'NO_IMPARTIDA' ? '' : 'NO_IMPARTIDA', especial: '' }); }} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${estado === 'NO_IMPARTIDA' ? 'border-amber-400/40 bg-amber-500/15 text-amber-300' : 'border-white/10 text-slate-400 hover:bg-white/5'}`}>No impartidas ({conteoNoImpartidas})</button><button type="button" onClick={() => { cambiar({ especial: filtroEspecial === 'SIN_TEMA' ? '' : 'SIN_TEMA', estado: '' }); }} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${filtroEspecial === 'SIN_TEMA' ? 'border-amber-400/40 bg-amber-500/15 text-amber-300' : 'border-white/10 text-slate-400 hover:bg-white/5'}`}>Sin tema registrado ({conteoSinTema})</button>{(filtrosActivos || busqueda) && <button type="button" onClick={limpiarFiltros} className="ml-auto text-xs font-semibold text-emerald-400 hover:text-emerald-300">Limpiar filtros</button>}</div>
        {filtrosAbiertos && <div className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2 lg:grid-cols-5"><label className="text-xs font-semibold text-slate-400">Cuatrimestre<select className="input-dark mt-1 w-full" value={periodoLocal} onChange={(e) => cambiar({ periodo: e.target.value })}><option value="">Periodo global{periodoGlobal ? " · " + periodoGlobal.clave : " sin seleccionar"}</option><option value="TODOS">Todos los periodos</option>{periodos.filter((p) => p.id !== periodoGlobal?.id || String(p.id) === periodoLocal).map((p) => <option key={p.id} value={p.id}>{p.clave}</option>)}</select></label><label className="text-xs font-semibold text-slate-400">Estado<select className="input-dark mt-1 w-full" value={estado} onChange={(e) => cambiar({ estado: e.target.value === 'TODOS' ? '' : e.target.value })}><option value="TODOS">Todos los estados</option><option value="CERRADA">Impartidas</option><option value="ABIERTA">En captura</option><option value="CORRECCION">En corrección</option><option value="NO_IMPARTIDA">No impartidas</option><option value="CANCELADA">Canceladas</option></select></label><label className="text-xs font-semibold text-slate-400">Desde<input type="date" className="input-dark themed-date-input mt-1 w-full" value={desde} onChange={(e) => cambiar({ desde: e.target.value })}/></label><label className="text-xs font-semibold text-slate-400">Hasta<input type="date" className="input-dark themed-date-input mt-1 w-full" value={hasta} onChange={(e) => cambiar({ hasta: e.target.value })}/></label><label className="text-xs font-semibold text-slate-400">Mostrar<select className="input-dark mt-1 w-full" value={filtroEspecial} onChange={(e) => cambiar({ especial: e.target.value === 'TODAS' ? '' : e.target.value })}><option value="TODAS">Todas las clases</option><option value="INCIDENCIAS">Con notas</option><option value="EXTEMPORANEAS">Extemporáneas</option><option value="CON_TAREA">Con trabajo asignado</option><option value="CON_PENDIENTE">Con tema para retomar</option><option value="SIN_TEMA">Sin tema registrado</option></select></label></div>}
      </section>
      {error && <p className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400">{error}</p>}
      {cargando ? <div className="glass rounded-2xl p-12 text-center text-sm text-slate-400">Cargando historial…</div> : error ? null : !visibles.length ? <div className="glass rounded-2xl p-12 text-center"><p className="font-semibold text-white">No hay clases con estos filtros</p><p className="mt-1 text-sm text-slate-500">Ajusta los filtros o consulta otro cuatrimestre.</p></div> : vista === 'CRONOLOGICA' ? <section className="glass overflow-hidden rounded-2xl"><div className="hidden grid-cols-[140px_minmax(190px,0.9fr)_minmax(260px,1.35fr)_110px_180px_28px] gap-3 border-b border-white/10 bg-white/[0.03] px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 md:grid"><span>Fecha</span><span>Materia y grupo</span><span>Tema o motivo</span><span>Asistencia</span><span>Estado</span><span/></div>{visibles.map((clase) => <FilaClase key={clase.id} clase={clase} reposicion={clase.reposicion} abierta={abiertaId === clase.id} onToggle={() => setAbiertaId(abiertaId === clase.id ? null : clase.id)} onDetalle={() => abrirDetalle(clase.id)}/>)}</section> : <section className="space-y-3">{visibles.map((grupo) => {
        const { impartidas: cerradas, asistencia } = grupo.resumen;
        const abierto = grupoAbierto === grupo.key;
        return <article key={grupo.key} className="glass overflow-hidden rounded-2xl"><button onClick={() => setGrupoAbierto(abierto ? null : grupo.key)} className="flex w-full flex-col gap-3 p-4 text-left sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-bold text-white">{grupo.nombre}</h2><p className="mt-1 text-xs text-slate-500">{grupo.grupo || 'Inconsistencia: sin grupo asignado'} · {grupo.periodo} · Última sesión: {fechaLarga(grupo.ultima_fecha)} · La asistencia usa solo listas cerradas</p></div><div className="flex flex-wrap items-center gap-2 text-xs"><span className="rounded-lg bg-white/5 px-3 py-2 text-slate-300" title="Incluye todas las sesiones que aparecen en el historial, sin importar su estado">{textoCantidad(grupo.clases.length, 'sesión registrada', 'sesiones registradas')}</span><span className="rounded-lg bg-emerald-500/10 px-3 py-2 text-emerald-400" title="Sesiones cerradas como impartidas">{textoCantidad(cerradas, 'sesión impartida', 'sesiones impartidas')}</span><span className="rounded-lg bg-slate-500/10 px-3 py-2 text-slate-300" title="Porcentaje calculado con las listas de las sesiones impartidas">{asistencia == null ? '—' : `${asistencia}%`} asistencia</span><span className="text-[11px] font-semibold text-slate-500">{abierto ? 'Ocultar sesiones' : 'Ver sesiones'}</span><svg className={`h-4 w-4 text-slate-500 transition ${abierto ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m6 9 6 6 6-6"/></svg></div></button>{abierto && <div className="border-t border-white/10">{grupo.clases.map((clase) => <FilaClase key={clase.id} clase={clase} reposicion={clase.reposicion} abierta={abiertaId === clase.id} onToggle={() => setAbiertaId(abiertaId === clase.id ? null : clase.id)} onDetalle={() => abrirDetalle(clase.id)}/>)}</div>}</article>;
      })}</section>}
      <Paginacion pagina={pagina} total={datos?.total || 0} porPagina={POR_PAGINA} onChange={(p) => { cambiar({ pagina: p }); document.querySelector('.siga-main')?.scrollTo({ top: 0 }); }}/>
    </main></AdminLayout>
  );
}
