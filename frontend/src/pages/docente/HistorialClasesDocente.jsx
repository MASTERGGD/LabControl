import { IconoSiga } from '../../components/IconoSiga';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import api from '../../hooks/useApi';
import { usePeriodo } from '../../context/PeriodoContext';

const POR_PAGINA = 20;
const ESTADOS = {
  CERRADA: { texto: 'Impartida', clase: 'bg-emerald-500/15 text-[color:var(--accent-success-ui)]' },
  ABIERTA: { texto: 'En captura', clase: 'bg-blue-500/15 text-blue-300 [.theme-day_&]:text-blue-800' },
  RESUELTA_ADMINISTRATIVA: { texto: 'Resuelta administrativamente', clase: 'bg-slate-500/15 text-slate-300 [.theme-day_&]:text-slate-800' },
  CORRECCION: { texto: 'En corrección', clase: 'bg-amber-500/15 text-[color:var(--accent-warning-ui)]' },
  NO_IMPARTIDA: { texto: 'No impartida', clase: 'bg-amber-500/15 text-[color:var(--accent-warning-ui)]' },
};
const fechaLarga = fecha => new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-MX', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}).replaceAll(' de ', ' ').replace(/^./u, letra => letra.toLocaleUpperCase('es-MX'));
const secundario = 'text-[color:var(--text-secondary)]';
const superficie = 'rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)]';
const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)]';
const boton = `inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[var(--surface-border)] px-3 py-1.5 text-sm font-semibold hover:bg-[var(--surface-panel-soft)] disabled:opacity-50 ${foco}`;
const verde = 'text-[color:var(--accent-success-ui)]';
const ambar = 'text-[color:var(--accent-warning-ui)]';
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

function Kpi({ valor, etiqueta, detalle, icono, tono = '', onClick }) {
  const Tag = onClick ? 'button' : 'article';
  return <Tag type={onClick ? 'button' : undefined} onClick={onClick} className={`min-w-0 bg-[var(--surface-panel)] px-4 py-3 text-left ${onClick ? `hover:bg-[var(--surface-panel-soft)] ${foco}` : ''}`}>
    <p className={`flex items-center gap-2 text-sm font-semibold ${secundario}`}><IconoSiga tipo={icono} />{etiqueta}</p>
    <p className={`text-2xl font-bold tabular-nums ${tono}`}>{valor}</p>
    <p className={`text-xs ${secundario}`}>{detalle}</p>
  </Tag>;
}

function Flecha({ abierta }) {
  return <svg aria-hidden="true" className={`size-4 shrink-0 motion-safe:transition-transform ${abierta ? 'rotate-180' : ''}`}
    fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m6 9 6 6 6-6" /></svg>;
}

function TablaSesiones({ clases, reposiciones, abiertaId, setAbiertaId, abrirRegistro, agrupada }) {
  const columnas = [agrupada ? 'Fecha y horario' : 'Fecha', agrupada ? 'Espacio' : 'Materia y grupo',
    'Tema o motivo', 'Asistencia', 'Estado', 'Detalle'];
  return <div role="region" aria-label="Tabla de sesiones de clase" tabIndex={0}
    className={`overflow-x-auto ${agrupada ? '' : 'md:max-h-[64vh] md:overflow-auto'} ${foco}`}>
    <table role="table" className="block w-full border-separate border-spacing-0 text-left md:table md:min-w-[790px] md:table-fixed">
      <colgroup><col className="w-[15%]" /><col className={agrupada ? 'w-[15%]' : 'w-[23%]'} /><col className={agrupada ? 'w-[35%]' : 'w-[27%]'} />
        <col className="w-[11%]" /><col className="w-[18%]" /><col className="w-[6%]" /></colgroup>
      <thead className={`sr-only md:not-sr-only md:sticky md:top-0 md:z-10 md:table-header-group md:bg-[var(--surface-panel)] ${secundario}`}>
        <tr>{columnas.map(col =>
          <th key={col} scope="col" className="border-b border-[var(--surface-border)] px-3 py-2.5 text-xs">{col}</th>)}</tr>
      </thead>
      <tbody role="rowgroup" className="block md:table-row-group">
        {clases.map(clase => <FilaClase key={clase.id} clase={clase} reposicion={reposiciones.get(clase.id)} agrupada={agrupada}
          abierta={abiertaId === clase.id} onToggle={() => setAbiertaId(abiertaId === clase.id ? null : clase.id)}
          onDetalle={() => abrirRegistro(clase.id)} />)}
      </tbody>
    </table>
  </div>;
}

function Paginacion({ pagina, total, porPagina, onChange }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--surface-border)] px-3 py-2.5 sm:px-4">
      <p className="text-xs text-slate-500">Mostrando {(pagina - 1) * porPagina + 1}–{Math.min(pagina * porPagina, total)} de {total}</p>
      <div className="flex items-center gap-2">
        <button disabled={pagina === 1} onClick={() => onChange(pagina - 1)} className={boton}>Anterior</button>
        <span className="px-2 text-xs font-semibold text-slate-400">Página {pagina} de {paginas}</span>
        <button disabled={pagina === paginas} onClick={() => onChange(pagina + 1)} className={boton}>Siguiente</button>
      </div>
    </div>
  );
}

function FilaClase({ clase, reposicion, abierta, onToggle, onDetalle, agrupada }) {
  const resumenTema = useRef(null);
  const [temaRecortado, setTemaRecortado] = useState(false);
  useEffect(() => {
    const texto = resumenTema.current;
    if (!agrupada || !abierta || !texto) return;
    const medir = () => setTemaRecortado(texto.scrollHeight > texto.clientHeight + 1);
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const observador = new ResizeObserver(medir);
    observador.observe(texto);
    return () => observador.disconnect();
  }, [agrupada, abierta]);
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
    enlace.download = headers['content-disposition']?.match(/filename="?([^";]+)"?/i)?.[1] || `registro_asistencia_${clase.fecha}.pdf`;
    enlace.click();
    URL.revokeObjectURL(enlace.href);
  };
  const tema = clase.bitacora?.tema_impartido || (clase.practicas?.length ? `Práctica: ${clase.practicas[0].practica_titulo}` : 'Sin tema registrado');
  const detalleId = `detalle-clase-${clase.id}`;
  const celda = 'px-3 md:border-b md:border-[var(--surface-border)] md:py-2.5';
  return (
    <>
      <tr role="row" className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-y-2 border-b border-[var(--surface-border)] py-3 md:table-row md:border-0 md:py-0 ${abierta ? 'bg-[var(--surface-panel-soft)]' : agrupada ? 'bg-[var(--surface-panel)] hover:bg-[var(--surface-panel-soft)]' : 'hover:bg-[var(--surface-panel-soft)]'}`}>
        <td role="cell" className={`${celda} col-start-1 row-start-1`}>
          <time dateTime={clase.fecha} className="block whitespace-nowrap text-sm font-semibold">{fechaLarga(clase.fecha)}</time>
          <span className={`block text-xs tabular-nums ${secundario}`}>{clase.carga.hora_inicio}–{clase.carga.hora_fin} h</span>
        </td>
        <td role="cell" className={`${celda} col-span-2 min-w-0 break-words md:table-cell`}>
          {agrupada ? <p className={`text-sm ${secundario}`}>{espacio}</p> : <>
            <p className="text-sm font-semibold">{clase.carga.actividad_nombre}</p>
            <p className={`text-xs ${secundario}`}>{clase.carga.grupo || (r.total ? `Grupo no vinculado · ${r.total} alumnos en lista` : 'Sin referencia de grupo')} · {espacio}</p>
          </>}
        </td>
        <td role="cell" className={`${celda} col-span-2 min-w-0 md:table-cell`}>
          <p ref={resumenTema} className={`line-clamp-2 break-words text-sm ${secundario}`} title={noImpartida ? motivo : tema}>{noImpartida ? motivo : tema}</p>
        </td>
        <td role="cell" className={`${celda} col-start-1`}>
          {noImpartida ? <span className={`text-xs ${secundario}`}>No aplica</span> : <>
            <b className={`text-sm tabular-nums ${porcentaje == null ? secundario : porcentaje < 80 ? ambar : verde}`}>{porcentaje == null ? '—' : `${porcentaje}%`}</b>
            <p className={`text-xs ${secundario}`}>{textoCantidad(r.total || 0, 'alumno', 'alumnos')}</p>
          </>}
        </td>
        <td role="cell" className={`${celda} col-span-2 md:table-cell`}>
          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${est.clase}`}>{est.texto}</span>
          <div className={`space-y-0.5 text-xs ${secundario}`}>
            {requiereRevision && <p className={ambar}>Impartida, pero el tema indica que no hubo clase</p>}
            {grupoNoVinculado && <p>{grupoSinReferencia ? 'Sin referencia de grupo' : 'Grupo histórico no vinculado'}</p>}
            {reposicionTexto && <p>{reposicionTexto}</p>}
            {nota && <p>Nota</p>}
            {!!correcciones.length && <p className="flex items-center gap-1"><IconoSiga tipo="actualizar" />
              {textoCantidad(correcciones.length, 'corrección', 'correcciones')}</p>}
          </div>
        </td>
        <td role="cell" className={`${celda} col-start-2 row-start-1 text-right md:!px-1`}>
          <button type="button" aria-expanded={abierta} aria-controls={detalleId}
            aria-label={`${abierta ? 'Contraer' : 'Expandir'} sesión de ${clase.carga.actividad_nombre}, ${fechaLarga(clase.fecha)}, ${clase.carga.hora_inicio}`}
            onClick={onToggle} className={`${boton} min-w-10 px-2 ${secundario}`}>
            <Flecha abierta={abierta} />
          </button>
        </td>
      </tr>
      {abierta && <tr role="row" className="block md:table-row">
        <td role="cell" colSpan={6} id={detalleId} className={`block min-w-0 border-b border-[var(--surface-border)] bg-[var(--surface-panel-soft)] px-3 py-4 md:table-cell md:px-5 ${agrupada ? 'border-l-4 border-l-[var(--accent-success-ui)]' : ''}`}>
          {agrupada ? <div className="space-y-3">
            <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h4 className="text-base font-semibold">Detalle de la sesión</h4>
              {clase.carga.periodo && <p className={`text-xs ${secundario}`}>Periodo: {clase.carga.periodo}</p>}
            </header>
            {noImpartida ? <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2"><dt className="font-semibold">Motivo de la clase no impartida</dt>
                <dd className={`whitespace-pre-wrap break-words ${secundario}`}>{motivo}</dd></div>
              <div><dt className="font-semibold">Reposición</dt><dd className={secundario}>{reposicionTexto}</dd></div>
              {nota && <div className="sm:col-span-2"><dt className="font-semibold">Observación adicional</dt>
                <dd className={`whitespace-pre-wrap break-words ${secundario}`}>{nota}</dd></div>}
            </dl> : <>
              <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                <div className="min-w-0 space-y-2 text-sm">
                  {temaRecortado && <div><h5 className="font-semibold">Tema registrado</h5><p className={`whitespace-pre-wrap break-words ${secundario}`}>{tema}</p></div>}
                  <p className={secundario}>Cumplimiento de lo planeado: <strong>{clase.bitacora?.avance_planeacion != null ? `${clase.bitacora.avance_planeacion}%` : 'Sin registrar'}</strong></p>
                  {clase.es_extemporanea && <div className={`flex items-start gap-2 ${secundario}`}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="mt-0.5 size-4 shrink-0">
                      <circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" />
                    </svg>
                    <div className="min-w-0"><p className="font-semibold">Captura extemporánea</p>
                      {clase.motivo_extemporaneo && <p className="whitespace-pre-wrap break-words">{clase.motivo_extemporaneo}</p>}</div>
                  </div>}
                  {requiereRevision && <p className={ambar}>La sesión está cerrada como impartida, pero el tema registrado indica que no hubo clase. Abre el registro y usa “Marcar no impartida”, o corrige el tema si fue un error de captura.</p>}
                  {grupoNoVinculado && <p className={secundario}>Esta carga histórica perdió el vínculo formal con el grupo{r.total ? `, aunque conserva ${r.total} alumnos en la lista` : ''}. No significa que los alumnos no tengan grupo.</p>}
                  {nota && <p className={`whitespace-pre-wrap break-words ${secundario}`}><strong>Nota:</strong> {nota}</p>}
                </div>
                <section aria-label="Resumen de asistencia">
                  <h5 className="text-sm font-semibold">Resumen de asistencia</h5>
                  <dl className="mt-1 grid grid-cols-2 gap-y-1 border-y border-[var(--surface-border)] py-2 min-[420px]:grid-cols-4">
                    {[
                      ['Presentes', r.presente || 0, verde], ['Faltas', r.falta || 0, 'text-red-300 [.theme-day_&]:text-red-800'],
                      ['Retardos', r.retardo || 0, ambar], ['Justificadas', r.justificada || 0, 'text-blue-300 [.theme-day_&]:text-blue-800'],
                    ].map(([etiqueta, cantidad, tono]) =>
                      <div key={etiqueta} className="flex flex-col px-2">
                        <dt className={`order-last text-xs ${secundario}`}>{etiqueta}</dt>
                        <dd className={`text-lg font-semibold tabular-nums ${cantidad > 0 ? tono : secundario}`}>{cantidad}</dd>
                      </div>)}
                  </dl>
                </section>
              </div>
              {(actividades || trabajoAsignado || temaPendiente) && <dl className="grid gap-3 border-t border-[var(--surface-border)] pt-2 text-sm lg:grid-cols-3">
                {[['Actividades realizadas', actividades], ['Trabajo asignado al grupo', trabajoAsignado], ['Tema para retomar', temaPendiente]]
                  .filter(([, contenido]) => contenido).map(([etiqueta, contenido]) => <div key={etiqueta}>
                    <dt className="font-semibold">{etiqueta}</dt><dd className={`whitespace-pre-wrap break-words ${secundario}`}>{contenido}</dd>
                  </div>)}
              </dl>}
            </>}
          </div> : noImpartida ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="font-semibold text-[color:var(--text-secondary)]">Motivo de la clase no impartida</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words font-medium text-slate-200">{motivo}</dd>
              </div>
              <div><dt className="text-[color:var(--text-secondary)]">Reposición</dt><dd className="font-medium text-slate-200">{reposicionTexto}</dd></div>
              <div><dt className="text-[color:var(--text-secondary)]">Periodo</dt><dd className="text-[color:var(--text-secondary)]">{clase.carga.periodo || '—'}</dd></div>
              {nota && <div className="sm:col-span-2"><dt className="text-[color:var(--text-secondary)]">Observación adicional</dt><dd className="whitespace-pre-wrap break-words text-[color:var(--text-secondary)]">{nota}</dd></div>}
            </dl>
          ) : (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(220px,0.65fr)_auto] lg:items-start">
            <div className="space-y-2 text-sm"><div><h4 className="text-sm font-semibold">Registro de la sesión</h4><p className="mt-1 whitespace-pre-wrap break-words font-medium text-slate-200">{tema}</p></div><p className="text-[color:var(--text-secondary)]"><span className="text-[color:var(--text-secondary)]">Periodo:</span> {clase.carga.periodo || '—'}</p><p className="text-[color:var(--text-secondary)]"><span className="text-[color:var(--text-secondary)]">Cumplimiento de lo planeado para la sesión:</span> {clase.bitacora?.avance_planeacion != null ? `${clase.bitacora.avance_planeacion}%` : 'Sin registrar'}</p>{clase.es_extemporanea && <p className="rounded-lg bg-blue-500/[0.07] p-2 text-blue-200"><span className="font-semibold">Captura extemporánea:</span> {clase.motivo_extemporaneo || 'Sin motivo registrado'}</p>}{requiereRevision && <p className="rounded-lg bg-amber-500/10 p-2 text-amber-200">La sesión está cerrada como impartida, pero el tema registrado indica que no hubo clase. Abre el registro y usa “Marcar no impartida”, o corrige el tema si fue un error de captura.</p>}{grupoNoVinculado && <p className="rounded-lg bg-amber-500/10 p-2 text-amber-200">Esta carga histórica perdió el vínculo formal con el grupo{r.total ? `, aunque conserva ${r.total} alumnos en la lista` : ''}. No significa que los alumnos no tengan grupo.</p>}{nota && <p className="text-amber-300"><span className="font-semibold">Nota:</span> {nota}</p>}</div>
            <div className="grid grid-cols-4 gap-2 text-center">{[['Presentes', r.presente || 0, 'text-emerald-400'], ['Faltas', r.falta || 0, 'text-red-400'], ['Retardos', r.retardo || 0, 'text-amber-400'], ['Justif.', r.justificada || 0, 'text-cyan-400']].map(([label, value, tone]) => <div key={label} className="rounded-xl bg-white/[0.04] px-2 py-2"><b className={`block ${tone}`}>{value}</b><span className="text-xs text-[color:var(--text-secondary)]">{label}</span></div>)}</div>
            <div className="flex flex-col gap-2">{clase.practicas?.map(p=><a key={p.practica_id} href={p.practica_url} className="text-sm font-semibold text-blue-400">Ver práctica: {p.practica_titulo}</a>)}<button onClick={onDetalle} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500">Ver registro completo</button><button onClick={exportarPdf} className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-[color:var(--text-secondary)]">Descargar asistencia PDF</button></div>
          </div>
          )}
          {!agrupada && !noImpartida && (actividades || trabajoAsignado || temaPendiente) && (
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {actividades && <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3"><p className="text-xs font-bold uppercase tracking-wider text-[color:var(--text-secondary)]">Actividades realizadas</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-[color:var(--text-secondary)]">{actividades}</p></div>}
              {trabajoAsignado && <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-3"><p className="text-xs font-bold uppercase tracking-wider text-blue-300">Trabajo asignado al grupo</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-200">{trabajoAsignado}</p></div>}
              {temaPendiente && <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3"><p className="text-xs font-bold uppercase tracking-wider text-amber-300">Tema para retomar</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-200">{temaPendiente}</p></div>}
            </div>
          )}
          {!!correcciones.length && (
            <div className={agrupada ? 'mt-3 border-t border-[var(--surface-border)]' : 'mt-4 overflow-hidden rounded-xl border border-blue-500/20 bg-blue-500/[0.04]'}>
              <div className={`flex flex-wrap items-center justify-between gap-2 border-b ${agrupada ? 'border-[var(--surface-border)] py-2' : 'border-blue-500/15 px-4 py-3'}`}>
                <div><p className={`text-sm font-semibold ${agrupada ? '' : 'text-blue-300'}`}>Historial de correcciones</p><p className="text-[11px] text-[color:var(--text-secondary)]">Bitácora independiente de las observaciones académicas de la clase.</p></div>
                <span className="text-xs text-[color:var(--text-secondary)]">Última modificación: {fechaHora(correcciones[0]?.creado_en)}</span>
              </div>
              <div className="divide-y divide-white/10">
                {correcciones.map((correccion) => (
                  <div key={correccion.id} className={`grid gap-1 text-xs lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,0.75fr)_minmax(0,1.2fr)] sm:gap-3 ${agrupada ? 'break-words py-2' : 'px-4 py-3'}`}>
                    <span className="text-[color:var(--text-secondary)]">{fechaHora(correccion.creado_en)}</span>
                    <span className="font-medium text-[color:var(--text-secondary)]">{correccion.alumno || (correccion.tipo === 'APERTURA' ? 'Apertura de corrección' : 'Cambio general')}</span>
                    <span className="text-[color:var(--text-secondary)]">{correccion.estado_anterior && correccion.estado_nuevo ? `${correccion.estado_anterior} → ${correccion.estado_nuevo}` : correccion.tipo}</span>
                    <span className="text-[color:var(--text-secondary)]"><span className="text-[color:var(--text-secondary)]">Motivo:</span> {correccion.motivo}{correccion.docente ? ` · ${correccion.docente}` : ''}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {agrupada && !noImpartida && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--surface-border)] pt-3">
            {clase.practicas?.map(p => <a key={p.practica_id} href={p.practica_url} className={`break-words text-sm font-semibold ${verde} ${foco}`}>Ver práctica: {p.practica_titulo}</a>)}
            <div className="ml-auto flex flex-wrap justify-end gap-2">
              <button type="button" onClick={exportarPdf} className={boton}><IconoSiga tipo="descarga" />Descargar asistencia PDF</button>
              <button type="button" onClick={onDetalle} className={`${boton} bg-emerald-700 text-[#fff] hover:bg-emerald-800`}>Ver registro completo</button>
            </div>
          </div>}
        </td></tr>}
    </>
  );
}

const columnasGrupo = 'sm:grid-cols-[minmax(0,1fr)_5.75rem_5.75rem_5.75rem_2.5rem]';
const fechaUltimaSesion = fecha => new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-MX', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}).replaceAll(' de ', ' ');

function GrupoHistorial({ grupo, abierto, alternar, mostrarPeriodo, mostrarTabla }) {
  const detalleId = useId();
  const impartidas = grupo.clases.filter(c => c.estado === 'CERRADA' && !c.motivo_no_impartida);
  const registros = impartidas.reduce((total, c) => total + (c.resumen?.total || 0), 0);
  const asistieron = impartidas.reduce((total, c) => total + (c.resumen?.presente || 0) + (c.resumen?.retardo || 0) + (c.resumen?.justificada || 0), 0);
  const asistencia = registros ? Math.round((asistieron / registros) * 100) : null;
  const fecha = grupo.clases[0].fecha;
  const cifras = [
    ['Registradas', grupo.clases.length, ''],
    ['Impartidas', impartidas.length, verde],
    ['Asistencia', asistencia == null ? '—' : `${asistencia}%`, secundario],
  ];

  return <article>
    <button type="button" aria-expanded={abierto} aria-controls={detalleId} onClick={alternar}
      className={`grid w-full grid-cols-[repeat(3,minmax(0,1fr))_2.5rem] items-center gap-x-3 gap-y-2 px-3 py-2.5 text-left hover:bg-[var(--surface-panel-soft)] sm:gap-y-0 sm:px-4 ${columnasGrupo} ${foco} ${abierto ? 'border-b border-[var(--surface-border)] bg-emerald-500/[0.08]' : ''}`}>
      <span className="col-span-3 min-w-0 sm:col-span-1">
        <span className="block break-words font-semibold">{grupo.nombre}</span>
        <span className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${secundario}`}>
          {grupo.grupo || <span className={`inline-flex items-center gap-1 font-semibold ${ambar}`}>
            <IconoSiga tipo="incidente" />Sin grupo asignado
          </span>}
          {mostrarPeriodo && <span>· {grupo.periodo || 'Sin periodo registrado'}</span>}
          <span>· Última sesión: <time dateTime={fecha}>{fechaUltimaSesion(fecha)}</time></span>
        </span>
      </span>
      {cifras.map(([etiqueta, valor, color]) => <span key={etiqueta} className="row-start-2 min-w-0 sm:row-start-auto sm:text-right">
        <span className={`block text-xs ${secundario} sm:sr-only`}>{etiqueta}</span>
        <span className={`font-semibold tabular-nums ${color}`}>{valor}</span>
      </span>)}
      <span className={`col-start-4 row-start-1 grid size-9 place-items-center justify-self-end rounded-lg border border-[var(--surface-border)] sm:col-start-5 ${secundario}`}>
        <span className="sr-only">{abierto ? 'Ocultar sesiones' : 'Ver sesiones'}</span><Flecha abierta={abierto} />
      </span>
    </button>
    <div id={detalleId} hidden={!abierto}>{abierto && mostrarTabla(grupo.clases, true)}</div>
  </article>;
}

export default function HistorialClasesDocente() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { periodo: periodoGlobal } = usePeriodo();
  const [clases, setClases] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [reintento, setReintento] = useState(0);
  const [busqueda, setBusqueda] = useState(() => searchParams.get('buscar') || '');
  const [periodo, setPeriodo] = useState('TODOS');
  const [estado, setEstado] = useState('TODOS');
  const [filtroEspecial, setFiltroEspecial] = useState('TODAS');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [vista, setVista] = useState(() => searchParams.get('vista') === 'MATERIA' ? 'MATERIA' : 'CRONOLOGICA');
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [abiertaId, setAbiertaId] = useState(null);
  const [grupoAbierto, setGrupoAbierto] = useState(null);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError('');
    api.get('/docencia/historial')
      .then(({ data }) => { if (vigente) setClases(data); })
      .catch(() => { if (vigente) setError('No se pudo cargar el historial de clases.'); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [reintento]);
  useEffect(() => { setPagina(1); setAbiertaId(null); setGrupoAbierto(null); }, [busqueda, periodo, estado, filtroEspecial, desde, hasta, vista]);

  const reposicionesPorClase = useMemo(() => new Map(clases
    .filter(clase => clase.es_reposicion && clase.clase_origen_id && clase.estado_reposicion !== 'CANCELADA' && clase.estado !== 'CANCELADA')
    .map(clase => [clase.clase_origen_id, clase])), [clases]);
  const periodos = useMemo(() => [...new Set(clases.map((c) => c.carga.periodo).filter(Boolean))], [clases]);
  const conteoNoImpartidas = useMemo(() => clases.filter((c) => c.estado === 'NO_IMPARTIDA').length, [clases]);
  const conteoSinTema = useMemo(() => clases.filter((c) => c.estado !== 'NO_IMPARTIDA' && !c.bitacora?.tema_impartido).length, [clases]);
  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase('es');
    return clases.filter((clase) => {
      const coincide = !texto || `${clase.carga.actividad_nombre} ${clase.carga.grupo || ''} ${clase.carga.carrera || ''} ${clase.bitacora?.tema_impartido || ''} ${clase.bitacora?.actividades_realizadas || ''} ${clase.bitacora?.tarea_asignada || ''} ${clase.bitacora?.tema_pendiente || ''} ${clase.motivo_no_impartida || ''}`.toLocaleLowerCase('es').includes(texto);
      const especial = filtroEspecial === 'TODAS'
        || (filtroEspecial === 'INCIDENCIAS' && observacionClase(clase))
        || (filtroEspecial === 'EXTEMPORANEAS' && clase.es_extemporanea)
        || (filtroEspecial === 'CON_TAREA' && Boolean(clase.bitacora?.tarea_asignada?.trim()))
        || (filtroEspecial === 'CON_PENDIENTE' && Boolean(clase.bitacora?.tema_pendiente?.trim()))
        || (filtroEspecial === 'SIN_TEMA' && clase.estado !== 'NO_IMPARTIDA' && !clase.bitacora?.tema_impartido);
      return coincide && especial && (periodo === 'TODOS' || clase.carga.periodo === periodo) && (estado === 'TODOS' || clase.estado === estado) && (!desde || clase.fecha >= desde) && (!hasta || clase.fecha <= hasta);
    });
  }, [clases, busqueda, periodo, estado, filtroEspecial, desde, hasta]);

  const resumen = useMemo(() => {
    const impartidas = filtradas.filter((c) => c.estado === 'CERRADA').length;
    const noImpartidas = filtradas.filter((c) => c.estado === 'NO_IMPARTIDA').length;
    const impartidasConLista = filtradas.filter((c) => c.estado === 'CERRADA');
    const alumnos = impartidasConLista.reduce((t, c) => t + (c.resumen?.total || 0), 0);
    const presentes = impartidasConLista.reduce((t, c) => t + (c.resumen?.presente || 0) + (c.resumen?.retardo || 0) + (c.resumen?.justificada || 0), 0);
    return { impartidas, noImpartidas, concluidas: impartidas + noImpartidas, pendientes: filtradas.filter(clase => ['ABIERTA', 'CORRECCION'].includes(clase.estado)).length, asistencia: alumnos ? Math.round((presentes / alumnos) * 100) : null };
  }, [filtradas]);
  const grupos = useMemo(() => Object.values(filtradas.reduce((acc, clase) => {
    // Una materia puede tener varias cargas u horarios internos. Para el docente
    // deben formar un solo bloque cuando la identidad académica visible coincide.
    const key = [clase.carga.actividad_nombre, clase.carga.grupo, clase.carga.periodo]
      .map(identidadAcademica)
      .join('::');
    if (!acc[key]) acc[key] = {
      key,
      nombre: clase.carga.actividad_nombre,
      grupo: clase.carga.grupo,
      periodo: clase.carga.periodo,
      clases: [],
    };
    acc[key].clases.push(clase);
    return acc;
  }, {})).map((grupo) => ({
    ...grupo,
    clases: [...grupo.clases].sort((a, b) => `${b.fecha} ${b.carga.hora_inicio || ''}`.localeCompare(`${a.fecha} ${a.carga.hora_inicio || ''}`)),
  })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-MX') || (a.grupo || '').localeCompare(b.grupo || '', 'es-MX')), [filtradas]);
  const fuente = vista === 'CRONOLOGICA' ? filtradas : grupos;
  const visibles = fuente.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const mostrarPeriodoGrupos = grupos.some(grupo => !periodoGlobal?.clave || grupo.periodo !== periodoGlobal.clave);
  const filtrosActivos = [periodo !== 'TODOS', estado !== 'TODOS', filtroEspecial !== 'TODAS', Boolean(desde), Boolean(hasta)].filter(Boolean).length;
  const limpiarFiltros = () => {
    setBusqueda(''); setPeriodo('TODOS'); setEstado('TODOS'); setFiltroEspecial('TODAS'); setDesde(''); setHasta('');
  };

  const hayFiltros = filtrosActivos > 0 || Boolean(busqueda.trim());
  const filtrosRapidos = [
    ['Todas', 'TODOS', 'TODAS'],
    ['Impartidas', 'CERRADA', 'TODAS'],
    [`No impartidas (${conteoNoImpartidas})`, 'NO_IMPARTIDA', 'TODAS'],
    [`Sin tema registrado (${conteoSinTema})`, 'TODOS', 'SIN_TEMA'],
  ];
  const claveTabla = JSON.stringify([pagina, busqueda, periodo, estado, filtroEspecial, desde, hasta]);
  const mostrarTabla = (sesiones, agrupada = false) => <TablaSesiones key={claveTabla} clases={sesiones} reposiciones={reposicionesPorClase} agrupada={agrupada}
    abiertaId={abiertaId} setAbiertaId={setAbiertaId} abrirRegistro={id => navigate(`/docente/clase/${id}`)} />;
  return (
    <AdminLayout>
      <div className="mx-auto w-full min-w-0 max-w-[1440px] space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Historial de clases</h1>
            <p className={`mt-1 text-sm ${secundario}`}>Consulta tus sesiones registradas, asistencia y actividades académicas.</p>
          </div>
          <nav aria-label="Navegación del historial" className="flex flex-wrap gap-2">
            <button type="button" className={boton} onClick={() => navigate('/docente/horario')}><IconoSiga tipo="calendario" />Mi horario</button>
            <button type="button" className={boton} onClick={() => navigate('/docente/practicas-laboratorio?vista=HISTORIAL')}><IconoSiga tipo="recibo" />Historial de laboratorio</button>
          </nav>
        </header>
        {!error && !cargando && <section aria-label="Resumen de sesiones" className="grid gap-px rounded-xl border border-[var(--surface-border)] bg-[var(--surface-border)] sm:grid-cols-3">
          <Kpi valor={filtradas.length} etiqueta="Sesiones registradas" icono="calendario" detalle={hayFiltros ? 'Resultado de los filtros activos' : 'Historial disponible'} />
          <Kpi valor={`${resumen.concluidas} de ${filtradas.length}`} etiqueta="Capturas concluidas" icono="activo"
            detalle={`${textoCantidad(resumen.impartidas, 'impartida', 'impartidas')} · ${textoCantidad(resumen.noImpartidas, 'no impartida', 'no impartidas')}${resumen.pendientes ? ` · ${textoCantidad(resumen.pendientes, 'pendiente', 'pendientes')}` : ''}`}
            tono={resumen.pendientes ? ambar : verde} onClick={resumen.pendientes ? () => setEstado('ABIERTA') : undefined} />
          <Kpi valor={resumen.asistencia == null ? '—' : `${resumen.asistencia}%`} etiqueta="Asistencia acumulada" icono="total"
            detalle="Solo clases impartidas con lista" tono={resumen.asistencia == null ? secundario : resumen.asistencia < 80 ? ambar : verde} />
        </section>}
        <section aria-labelledby="sesiones-historial" className={`${superficie} min-w-0`}>
          <div className="space-y-3 p-3 sm:px-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="sesiones-historial" className="text-lg font-semibold">Sesiones de clase</h2>
              <div role="group" aria-label="Modo de visualización" className="inline-flex flex-wrap gap-1 rounded-xl bg-[var(--surface-panel-soft)] p-1">
                {[['CRONOLOGICA', 'Cronológica'], ['MATERIA', 'Por materia y grupo']].map(([valor, label]) =>
                  <button key={valor} type="button" aria-pressed={vista === valor} onClick={() => setVista(valor)}
                    className={`min-h-9 rounded-lg px-2.5 text-sm font-semibold ${foco} ${vista === valor ? 'bg-emerald-700 text-[#fff]' : secundario}`}>
                    {label}
                  </button>)}
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-2.5">
              <label className="min-w-0 flex-1 basis-60 text-sm font-medium sm:max-w-lg">Buscar materia, grupo o bitácora
                <input type="search" className={`input-dark mt-1 block h-10 w-full ${foco}`} value={busqueda}
                  onChange={e => setBusqueda(e.target.value)} placeholder="Buscar materia, grupo o tema…" />
              </label>
              <button type="button" onClick={() => setFiltrosAbiertos(valor => !valor)} aria-expanded={filtrosAbiertos}
                aria-controls="filtros-historial" className={boton}><Flecha abierta={filtrosAbiertos} />Más filtros{filtrosActivos ? ` (${filtrosActivos})` : ''}</button>
              {hayFiltros && <button type="button" onClick={limpiarFiltros} className={`${boton} ${verde}`}>Limpiar filtros</button>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="group" aria-label="Filtros rápidos" className="flex flex-wrap gap-1.5">
                {filtrosRapidos.map(([label, estadoFiltro, especial]) => {
                  const activo = estado === estadoFiltro && filtroEspecial === especial;
                  return <button key={label} type="button" aria-pressed={activo}
                    onClick={() => { setEstado(activo ? 'TODOS' : estadoFiltro); setFiltroEspecial(activo ? 'TODAS' : especial); }}
                    className={`min-h-9 rounded-full border px-3 py-1 text-sm font-semibold ${foco} ${activo
                      ? `border-emerald-500/40 bg-emerald-500/10 ${verde}` : `border-[var(--surface-border)] hover:bg-[var(--surface-panel-soft)] ${secundario}`}`}>
                    {activo && <span aria-hidden="true">✓ </span>}{label}
                  </button>;
                })}
              </div>
              {!error && !cargando && <p role="status" className={`text-sm ${secundario}`}>{hayFiltros
                ? `${filtradas.length} de ${clases.length} sesiones en el historial disponible`
                : textoCantidad(clases.length, 'sesión en el historial disponible', 'sesiones en el historial disponible')}</p>}
            </div>
            {filtrosAbiertos && <div id="filtros-historial" className="grid gap-3 border-t border-[var(--surface-border)] pt-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="min-w-0 text-sm font-medium">Cuatrimestre<select className={`input-dark mt-1 w-full ${foco}`} value={periodo} onChange={e => setPeriodo(e.target.value)}><option value="TODOS">Todos los periodos</option>{periodos.map(p => <option key={p}>{p}</option>)}</select></label>
              <label className="min-w-0 text-sm font-medium">Estado<select className={`input-dark mt-1 w-full ${foco}`} value={estado} onChange={e => setEstado(e.target.value)}><option value="TODOS">Todos los estados</option><option value="CERRADA">Impartidas</option><option value="ABIERTA">En captura</option><option value="CORRECCION">En corrección</option><option value="NO_IMPARTIDA">No impartidas</option><option value="RESUELTA_ADMINISTRATIVA">Resueltas administrativamente</option></select></label>
              <label className="min-w-0 text-sm font-medium">Desde<input type="date" className={`input-dark themed-date-input mt-1 w-full ${foco}`} value={desde} onChange={e => setDesde(e.target.value)} /></label>
              <label className="min-w-0 text-sm font-medium">Hasta<input type="date" className={`input-dark themed-date-input mt-1 w-full ${foco}`} value={hasta} onChange={e => setHasta(e.target.value)} /></label>
              <label className="min-w-0 text-sm font-medium">Mostrar<select className={`input-dark mt-1 w-full ${foco}`} value={filtroEspecial} onChange={e => setFiltroEspecial(e.target.value)}><option value="TODAS">Todas las clases</option><option value="INCIDENCIAS">Con notas</option><option value="EXTEMPORANEAS">Extemporáneas</option><option value="CON_TAREA">Con trabajo asignado</option><option value="CON_PENDIENTE">Con tema para retomar</option><option value="SIN_TEMA">Sin tema registrado</option></select></label>
            </div>}
            {clases.length === 500 && !error && !cargando && <p className={`text-xs ${secundario}`}>La consulta actual abarca las 500 sesiones más recientes.</p>}
          </div>
          <div className="border-t border-[var(--surface-border)]">
            {error ? <div className="space-y-2 p-4">
              <p role="alert" className="font-semibold text-red-300 [.theme-day_&]:text-red-800">{error}</p>
              <button type="button" className={boton} onClick={() => setReintento(n => n + 1)}><IconoSiga tipo="actualizar" />Reintentar</button>
            </div> : cargando ? <p role="status" className={`p-4 text-sm ${secundario}`}>Cargando historial…</p> : !fuente.length ?
              <div className="p-5">
                <p className="font-semibold">{!clases.length ? 'Aún no tienes sesiones registradas' : busqueda.trim() ? 'No encontramos sesiones que coincidan con tu búsqueda' : 'No hay clases con estos filtros'}</p>
                {!!clases.length && <p className={`mt-1 text-sm ${secundario}`}>Ajusta o limpia los filtros para ampliar la consulta.</p>}
              </div> : vista === 'CRONOLOGICA' ? mostrarTabla(visibles) : <div className="divide-y divide-[var(--surface-border)]">
                <p className={`flex items-center gap-2 px-3 py-2 text-xs sm:px-4 ${secundario}`}>
                  <IconoSiga tipo="servicio" />La asistencia usa solo listas cerradas.
                </p>
                <div aria-hidden="true" className={`hidden items-center gap-3 bg-[var(--surface-panel-soft)] px-4 py-2 text-xs font-semibold sm:grid ${columnasGrupo} ${secundario}`}>
                  <span>Materia y grupo</span><span className="text-right">Registradas</span>
                  <span className="text-right">Impartidas</span><span className="text-right">Asistencia</span><span />
                </div>
                {visibles.map(grupo => <GrupoHistorial key={grupo.key} grupo={grupo} abierto={grupoAbierto === grupo.key}
                  alternar={() => setGrupoAbierto(grupoAbierto === grupo.key ? null : grupo.key)}
                  mostrarPeriodo={mostrarPeriodoGrupos} mostrarTabla={mostrarTabla} />)}
              </div>}
          </div>
          {!error && !cargando && <Paginacion pagina={pagina} total={fuente.length} porPagina={POR_PAGINA}
            onChange={p => { setPagina(p); setAbiertaId(null); }} />}
        </section>
      </div>
    </AdminLayout>
  );
}
