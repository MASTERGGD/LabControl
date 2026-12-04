import { useState } from 'react';
import { formatDateInMexico, formatDateTimeInMexico } from '../../utils/timezone';
import { formatNombre } from '../../utils/presentacion';

export const FOCO_TUTOR = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';
export const ACCION_TUTOR = `inline-flex min-h-10 items-center rounded-lg px-3 py-2 text-sm font-semibold ${FOCO_TUTOR}`;
export const PANEL_TUTOR = 'min-w-0 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)]';
const SECUNDARIO = 'text-[color:var(--text-secondary)]';
const ENLACE = `rounded py-1 text-sm font-semibold underline underline-offset-4 ${FOCO_TUTOR}`;
const TONOS = {
  ROJO: 'bg-red-500/10 text-red-700',
  AMARILLO: 'bg-amber-500/15 text-amber-800',
  VERDE: 'bg-emerald-500/10 text-emerald-800',
  GRIS: 'bg-slate-500/10 text-[color:var(--text-secondary)]',
};
const TONOS_NOCHE = { ROJO: 'text-red-300', AMARILLO: 'text-amber-200', VERDE: 'text-emerald-200', GRIS: '' };
const RIESGO = {
  ROJO: 'Riesgo alto', AMARILLO: 'Requiere atención', VERDE: 'Seguimiento regular', GRIS: 'Información insuficiente',
};
const MATERIA = {
  RIESGO_ALTO: ['Riesgo alto', 'ROJO', 0],
  RIESGO_MEDIO: ['Riesgo medio', 'AMARILLO', 1],
  REGULAR: ['Regular', 'VERDE', 2],
  BASE_INSUFICIENT: ['Muestra insuficiente', 'GRIS', 3],
  SIN_DATOS: ['Sin datos', 'GRIS', 4],
};
const fmt = fecha => formatDateInMexico(fecha, { dateStyle: 'medium' });
const pct = valor => valor == null ? '—' : `${valor}%`;
const cantidad = (n, singular, plural = `${singular}s`) => `${n} ${n === 1 ? singular : plural}`;
const tieneAsistencia = materia => materia.asistencias_registradas > 0;
const esRiesgo = materia => materia.estado === 'RIESGO_ALTO' || materia.estado === 'RIESGO_MEDIO';
const estadoMateria = m => tieneAsistencia(m) ? MATERIA[m.estado] || MATERIA.SIN_DATOS : MATERIA.SIN_DATOS;

function Estado({ nivel = 'GRIS', claro, children }) {
  const tonos = claro ? TONOS[nivel] : `bg-slate-500/15 ${TONOS_NOCHE[nivel]}`;
  return <span className={`inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${tonos}`}>{children}</span>;
}

export function EncabezadoExpedienteTutor({ data, claro, buscar, volver, ir, prepararPdf }) {
  const { alumno, vigencia, grupo_academico: grupo, tutoria, resumen } = data;
  const nivel = vigencia?.inscrito ? resumen.semaforo : 'GRIS';
  return (
    <header className={`${PANEL_TUTOR} p-4 sm:p-5`}>
      <button type="button" onClick={volver} className={ENLACE}>← Volver a Mis tutorados</button>
      <div className="mt-3 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
        <div className="min-w-0">
          <p className={`text-sm font-semibold ${SECUNDARIO}`}>Expediente de tutoría</p>
          <h1 className="mt-1 break-words text-2xl font-bold sm:text-3xl">{formatNombre(alumno.nombre)}</h1>
          <p className={`mt-1 break-words text-sm ${SECUNDARIO}`}>
            {[alumno.matricula, grupo?.carrera, grupo && `${grupo.cuatrimestre}° ${grupo.grupo}`, vigencia?.periodo].filter(Boolean).join(' · ')}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            {vigencia?.inscrito && <p className={`text-sm ${SECUNDARIO}`}>Tutor: {formatNombre(tutoria.tutor_nombre || '') || 'Sin tutor asignado'}</p>}
            <Estado nivel={nivel in RIESGO ? nivel : 'GRIS'} claro={claro}>{vigencia?.inscrito ? RIESGO[nivel] || RIESGO.GRIS : 'Sin seguimiento vigente'}</Estado>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {vigencia?.inscrito && <>
              <button type="button" onClick={() => ir('tutoria')} className={`${ACCION_TUTOR} bg-emerald-700 text-white hover:bg-emerald-800`}>{tutoria.puede_gestionar ? 'Revisar mi tutoría' : 'Consultar tutoría'}</button>
              <button type="button" onClick={() => ir('acuerdos')} className={`${ACCION_TUTOR} border border-[var(--surface-border)]`}>Revisar acuerdos</button>
            </>}
            <button type="button" onClick={prepararPdf} className={`${ACCION_TUTOR} ${SECUNDARIO}`}>Preparar PDF</button>
          </div>
        </div>
        {buscar}
      </div>
    </header>
  );
}

function Indicadores({ resumen, reciente }) {
  const indicadores = [
    ['Asistencia global observada', pct(resumen.asistencia_global)],
    ['Materias en riesgo', resumen.materias_inscritas ? `${resumen.materias_riesgo} de ${resumen.materias_inscritas}` : '—'],
    ['Asistencia en 7 días', pct(reciente?.porcentaje)],
    ['Acuerdos pendientes', resumen.acuerdos_pendientes],
    ['Reportes abiertos', resumen.reportes_abiertos],
    ['Canalizaciones activas', resumen.canalizaciones_activas],
  ];
  return <dl aria-label="Indicadores del periodo" className={`${PANEL_TUTOR} grid grid-cols-2 gap-px overflow-hidden bg-[var(--surface-border)] sm:grid-cols-3 xl:grid-cols-6`}>
    {indicadores.map(([label, valor]) => <div key={label} className="flex min-w-0 flex-col justify-between gap-1 bg-[var(--surface-panel)] px-3 py-3 sm:px-4">
      <dt className={`text-sm ${SECUNDARIO}`}>{label}</dt>
      <dd className="text-xl font-bold tabular-nums">{valor ?? '—'}</dd>
    </div>)}
  </dl>;
}

function Accion({ ir, tab, detalle, children }) {
  return <button type="button" className={ENLACE} onClick={() => ir(tab, detalle)}>{children}</button>;
}

function comparacion(variacion) {
  if (variacion == null) return '';
  if (variacion === 0) return 'Igual a la asistencia global';
  return `${Math.abs(variacion)} puntos porcentuales ${variacion < 0 ? 'por debajo' : 'por encima'} de la global`;
}

function Prioridades({ resumen, reciente, ir }) {
  const tendencia = resumen.tendencias_asistencia;
  const motivos = (resumen.semaforo === 'ROJO' || resumen.semaforo === 'AMARILLO') ? resumen.razones_semaforo || [] : [];
  const alerta = resumen.alerta_inmediata;
  const filas = motivos.map(texto => [
    texto.replace(/\(s\)/g, '').replace(/(\d+) (materia|acuerdo|reporte)(?=\s)/g, (_, n, nombre) => cantidad(Number(n), nombre))
      .replace(/(\d+) (acuerdos?) vencido\b/g, (_, n, nombre) => `${n} ${nombre} ${n === '1' ? 'vencido' : 'vencidos'}`)
      .replace(/(\d+ reportes?)(.*) abierto\b/g, (_, sujeto, resto) => `${sujeto}${resto} ${sujeto.startsWith('1 ') ? 'abierto' : 'abiertos'}`),
    /acuerdo/i.test(texto) ? 'acuerdos' : /reporte/i.test(texto) ? 'tutoria' : /materia/i.test(texto) ? 'materias' : 'asistencia',
  ]);
  if (['ROJO', 'AMARILLO'].includes(alerta?.nivel)) {
    filas.push(...(alerta.razones || []).map(texto => [texto, 'asistencia']));
  }
  if (reciente?.porcentaje != null && tendencia.variacion_7_dias_vs_global < 0) {
    filas.push([`Asistencia en 7 días: ${pct(reciente.porcentaje)}, ${comparacion(tendencia.variacion_7_dias_vs_global)}.`, 'asistencia']);
  }
  if (resumen.acuerdos_pendientes > 0 && !motivos.some(texto => /acuerdo/i.test(texto))) {
    filas.push([cantidad(resumen.acuerdos_pendientes, 'acuerdo pendiente', 'acuerdos pendientes'), 'acuerdos']);
  }
  if (resumen.reportes_abiertos > 0 && !motivos.some(texto => /reporte/i.test(texto))) {
    filas.push([cantidad(resumen.reportes_abiertos, 'reporte abierto', 'reportes abiertos'), 'tutoria']);
  }
  if (resumen.canalizaciones_activas > 0) {
    filas.push([cantidad(resumen.canalizaciones_activas, 'canalización activa', 'canalizaciones activas'), 'tutoria', 'Consultar canalizaciones', 'canalizaciones']);
  }
  const accesos = { asistencia: 'Consultar asistencia', acuerdos: 'Revisar acuerdos', tutoria: 'Consultar tutoría', materias: 'Ver materias' };
  const grupos = new Map();
  filas.forEach(fila => {
    const id = fila[3] || fila[1];
    if (!grupos.has(id)) grupos.set(id, []);
    grupos.get(id).push(fila);
  });
  return <section className={`${PANEL_TUTOR} p-4 sm:p-5`}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-3"><h2 className="font-bold">Atención prioritaria</h2><Accion ir={ir} tab="timeline">Ver historial →</Accion></div>
    {filas.length ? <ul className="mt-2 divide-y divide-[var(--surface-border)]">
      {[...grupos].map(([id, motivosGrupo]) => {
        const [, tab, accion, detalle] = motivosGrupo[0];
        return <li key={id} className="flex flex-wrap items-start justify-between gap-x-4 py-2 text-sm">
          <div className="min-w-0 space-y-1">{motivosGrupo.map(([texto]) => <p key={texto} className="break-words">{texto}</p>)}</div>
          <Accion ir={ir} tab={tab} detalle={detalle}>{accion || accesos[tab]}</Accion>
        </li>;
      })}
    </ul> : <p className={`mt-2 text-sm ${SECUNDARIO}`}>{resumen.semaforo === 'VERDE'
      ? 'Sin situaciones prioritarias en los registros disponibles.'
      : 'Información insuficiente para determinar situaciones prioritarias.'}</p>}
  </section>;
}

function AsistenciaReciente({ resumen, global, ir }) {
  const datos = resumen.tendencias_asistencia;
  const ventanas = [
    ['Global', { ...global, porcentaje: resumen.asistencia_global }, null],
    ['Últimos 30 días', datos?.ultimos_30_dias, datos?.variacion_30_dias_vs_global],
    ['Últimos 7 días', datos?.ultimos_7_dias, datos?.variacion_7_dias_vs_global],
  ];
  return <section className={`${PANEL_TUTOR} p-4 sm:p-5`}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-3"><h2 className="font-bold">Asistencia observada</h2><Accion ir={ir} tab="asistencia">Ver análisis →</Accion></div>
    <p className={`mt-1 text-sm ${SECUNDARIO}`}>{datos?.fecha_referencia ? `Ventanas con corte al ${fmt(datos.fecha_referencia)}.` : 'Sin fecha de referencia disponible.'} Escala común de 0 a 100%.</p>
    <div className="mt-3 space-y-3">
      {ventanas.map(([label, fila, variacion], indice) => {
        const disponible = (indice === 0 || datos?.calculable) && fila?.porcentaje != null;
        return <div key={label}>
          <div className="flex items-baseline justify-between gap-2 text-sm font-semibold"><span>{label}</span><span className="tabular-nums">{disponible ? pct(fila.porcentaje) : '—'}</span></div>
          {disponible && <div aria-hidden="true" className="my-1 h-2 overflow-hidden rounded-full bg-slate-500/20"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${fila.porcentaje}%` }} /></div>}
          <p className={`text-sm ${SECUNDARIO}`}>{fila?.registros != null && `${cantidad(fila.registros, 'registro')} · `}
            {disponible ? `${cantidad(fila.falta, 'falta')} · ${cantidad(fila.retardo, 'retardo')}` : 'Información insuficiente'}
          </p>
          {disponible && variacion != null && <p className={`text-sm ${SECUNDARIO}`}>{comparacion(variacion)}</p>}
        </div>;
      })}
    </div>
    <p className={`mt-3 border-t border-[var(--surface-border)] pt-2 text-xs ${SECUNDARIO}`}>La cifra global usa listas cerradas. Las ventanas recientes pueden incluir registros de listas aún abiertas.</p>
  </section>;
}

function Cobertura({ resumen, materias, global }) {
  const calidad = resumen.calidad_datos;
  const conDatos = materias.filter(tieneAsistencia).length;
  const cerradas = materias.reduce((total, m) => total + (m.clases_registradas || 0), 0);
  const pendientes = materias.reduce((total, m) => total + (m.sin_registro || 0), 0);
  const abiertas = materias.reduce((total, m) => total + (m.clases_abiertas || 0), 0);
  const sinDatos = materias.filter(m => !tieneAsistencia(m));
  return <section className={`${PANEL_TUTOR} space-y-3 p-4 sm:p-5`}>
    <h2 className="font-bold">Cobertura de información académica</h2>
    <dl className="space-y-2 text-sm">
      <div><dt className={SECUNDARIO}>Materias con asistencia</dt><dd className="font-semibold">{materias.length ? `${conDatos} de ${materias.length}` : '—'}</dd></div>
      <div><dt className={SECUNDARIO}>Clases cerradas con registro del alumno</dt><dd className="font-semibold">{cerradas ? `${global.registros} de ${cerradas}` : '—'}</dd></div>
      {!!pendientes && <div><dt className={SECUNDARIO}>Clases cerradas sin captura del alumno</dt><dd>{pendientes}</dd></div>}
      {!!abiertas && <div><dt className={SECUNDARIO}>Listas abiertas o en corrección</dt><dd>{abiertas}</dd></div>}
      <div><dt className={SECUNDARIO}>Última clase registrada</dt><dd>{fmt(calidad?.ultima_clase)}</dd></div>
      <div><dt className={SECUNDARIO}>Última actualización de asistencia</dt><dd>{formatDateTimeInMexico(calidad?.ultima_actualizacion_asistencia, { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
    </dl>
    {!!sinDatos.length && <p className="break-words text-sm"><strong>Materias sin asistencia registrada:</strong> {sinDatos.map(m => m.materia).join(', ')}.</p>}
    {resumen.clases_con_asistencia != null && resumen.minimo_clases_semaforo != null && <p className={`text-sm ${SECUNDARIO}`}>
      Para evaluar la asistencia global en el semáforo académico se requieren al menos {resumen.minimo_clases_semaforo} registros en listas cerradas.
    </p>}
    <p className={`text-xs ${SECUNDARIO}`}>Los indicadores reflejan los registros disponibles. El total mostrado corresponde a clases cerradas registradas.</p>
  </section>;
}

function Panorama({ materias, claro, FaltasDetalle, ir }) {
  const [filtro, setFiltro] = useState('todas');
  const ordenadas = [...materias].filter(m => filtro === 'todas' || (filtro === 'riesgo' ? esRiesgo(m) : !tieneAsistencia(m)))
    .sort((a, b) => estadoMateria(a)[2] - estadoMateria(b)[2]
      || (a.porcentaje_asistencia ?? Infinity) - (b.porcentaje_asistencia ?? Infinity)
      || a.materia.localeCompare(b.materia, 'es-MX'));
  const columnas = ['Materia', 'Docente', 'Clases y cobertura', 'Asistencia', 'Faltas', 'Consecutivas', 'Estado', 'Detalle'];
  return <section className={`${PANEL_TUTOR} overflow-hidden`}>
    <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
      <div><h2 className="font-bold">Panorama académico por materia</h2><p className={`text-sm ${SECUNDARIO}`} role="status">{ordenadas.length} de {materias.length} materias</p></div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar materias">
        {[['todas', 'Todas'], ['riesgo', 'En riesgo'], ['sin', 'Sin datos']].map(([id, texto]) =>
          <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)} className={`${ACCION_TUTOR} border ${filtro === id ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-[var(--surface-border)]'}`}>{texto}</button>)}
      </div>
    </div>
    {ordenadas.length ? <div className={`overflow-x-auto ${FOCO_TUTOR}`} role="region" tabIndex={0} aria-label="Tabla de materias">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className={`bg-slate-500/10 ${SECUNDARIO}`}><tr>{columnas.map(columna => <th key={columna} scope="col" className="px-3 py-2.5">{columna}</th>)}</tr></thead>
        <tbody className="divide-y divide-[var(--surface-border)]">
          {ordenadas.map(m => {
            const conDatos = tieneAsistencia(m);
            const [estado, tono] = estadoMateria(m);
            return <tr key={m.clave}>
              <th scope="row" className="px-3 py-3 font-semibold">{m.materia}</th>
              <td className={`px-3 py-3 ${SECUNDARIO}`}>{m.docente || '—'}</td>
              <td className="px-3 py-3">
                <p className="font-medium">{m.clases_registradas ? `${m.asistencias_registradas} de ${m.clases_registradas} cerradas con registro` : 'Sin clases cerradas'}</p>
                {!!m.sin_registro && <p className={`text-xs ${SECUNDARIO}`}>{m.sin_registro} sin captura</p>}
                {!!m.clases_abiertas && <p className={`text-xs ${SECUNDARIO}`}>{cantidad(m.clases_abiertas, 'lista abierta', 'listas abiertas')}</p>}
              </td>
              <td className="px-3 py-3 tabular-nums">{conDatos && m.estado !== 'BASE_INSUFICIENT' ? pct(m.porcentaje_asistencia) : '—'}</td>
              <td className="px-3 py-3">{conDatos ? <FaltasDetalle materia={m} /> : '—'}</td>
              <td className="px-3 py-3 tabular-nums">{conDatos ? m.faltas_consecutivas ?? '—' : '—'}</td>
              <td className="px-3 py-3"><Estado nivel={tono} claro={claro}>{estado}</Estado></td>
              <td className="px-3 py-3">{conDatos ? <button type="button" className={ENLACE} onClick={() => ir('asistencia', m.clave)} aria-label={`Ver asistencia de ${m.materia}`}>Ver asistencia</button> : '—'}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </div> : <p className={`px-5 pb-5 text-sm ${SECUNDARIO}`}>{materias.length ? 'No hay materias que coincidan con este filtro.' : 'Sin materias disponibles en el periodo.'}</p>}
  </section>;
}

function SeguimientoReciente({ data, ir }) {
  const { tutoria, acuerdos } = data;
  const candidatos = [
    ...(tutoria.sesiones || []).map(s => [s.fecha, 'Sesión de tutoría', s.asistio == null ? 'Registrada' : s.asistio ? 'Asistió' : 'No asistió', 'tutoria']),
    ...(tutoria.reportes || []).map(r => [r.creado_en, 'Reporte docente', r.estado, 'tutoria']),
    ...(tutoria.canalizaciones || []).map(c => [c.fecha_solicitud, 'Canalización', c.estado, 'tutoria']),
  ].filter(([fecha]) => fecha).sort((a, b) => b[0].localeCompare(a[0]));
  const filas = [...new Map(candidatos.reverse().map(item => [item[1], item])).values()]
    .sort((a, b) => b[0].localeCompare(a[0]));
  if (!filas.length && !acuerdos?.length) return null;
  return <section className={`${PANEL_TUTOR} p-4 sm:p-5`}>
    <h2 className="font-bold">Seguimiento reciente</h2>
    <ul className="mt-2 divide-y divide-[var(--surface-border)]">
      {filas.map(([fecha, tipo, estado, tab]) => <li key={tipo} className="flex flex-wrap items-center justify-between gap-x-3 py-1.5 text-sm">
        <span>{tipo} · {formatNombre((estado || 'Registrado').replaceAll('_', ' '))} · <time dateTime={fecha}>{fmt(fecha.slice(0, 10))}</time></span>
        <Accion ir={ir} tab={tab} detalle={tipo === 'Canalización' ? 'canalizaciones' : undefined}>Ver en Tutoría</Accion>
      </li>)}
      {!!acuerdos?.length && <li className="py-1.5"><Accion ir={ir} tab="acuerdos">Consultar acuerdos</Accion></li>}
    </ul>
  </section>;
}

export default function ResumenExpedienteTutor({ data, claro, ir, FaltasDetalle }) {
  const { resumen, materias } = data;
  if (!data.vigencia?.inscrito) return <section className={`${PANEL_TUTOR} p-5`}>
    <h2 className="font-bold">Inscripción del periodo</h2>
    <p className={`mt-1 text-sm ${SECUNDARIO}`}>{data.vigencia?.mensaje || 'Sin inscripción activa en el periodo consultado.'}</p>
    <Accion ir={ir} tab="trayectoria">Consultar trayectoria</Accion>
  </section>;
  const tasas = resumen.tendencias_asistencia;
  const reciente = tasas?.calculable ? tasas.ultimos_7_dias : null;
  const global = materias.reduce((total, m) => ({
    registros: total.registros + (m.asistencias_registradas || 0),
    falta: total.falta + (m.falta || 0),
    retardo: total.retardo + (m.retardo || 0),
  }), { registros: 0, falta: 0, retardo: 0 });
  return <div className="space-y-4">
    <Indicadores resumen={resumen} reciente={reciente} />
    <Prioridades resumen={resumen} reciente={reciente} ir={ir} />
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <AsistenciaReciente resumen={resumen} global={global} ir={ir} />
      <Cobertura resumen={resumen} materias={materias} global={global} />
    </div>
    <Panorama materias={materias} claro={claro} FaltasDetalle={FaltasDetalle} ir={ir} />
    <SeguimientoReciente data={data} ir={ir} />
  </div>;
}
