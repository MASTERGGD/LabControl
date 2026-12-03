import { useState } from 'react';
import { IconoSiga } from '../../components/IconoSiga';
import { formatCarrera, formatNombre } from '../../utils/presentacion';
import { formatDateInMexico, formatDateTimeInMexico } from '../../utils/timezone';

const panel = 'rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)]';
const secundario = 'text-[color:var(--text-secondary)]';
const verde = 'text-[color:var(--accent-success-ui)]';
const ambar = 'text-[color:var(--accent-warning-ui)]';
const foco = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)]';
const normalizar = valor => String(valor ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-MX');
const tieneNota = registro => Boolean(registro.comentarios?.trim());
const camposHistorial = {
  fecha: 'Fecha realizada', hora_inicio: 'Hora', duracion_minutos: 'Duración', lugar: 'Lugar',
  tipo_sesion: 'Tipo de sesión', categoria: 'Categoría', categoria_otro: 'Otra categoría', tema: 'Tema',
  acciones_preventivas: 'Acuerdos y acciones', observaciones_generales: 'Observaciones',
  motivo_extraordinaria: 'Motivo extraordinario', registros: 'Participantes y seguimiento',
};

function valorHistorial(campo, valor) {
  if (campo === 'registros') return (valor || []).map(r => `${formatNombre(r.nombre)}: ${r.asistio ? 'asistió' : 'faltó'}${r.comentarios ? ` · ${r.comentarios}` : ''}${r.requiere_canalizacion ? ' · con canalización' : ''}`).join('; ') || 'Sin dato';
  if (campo === 'fecha') return formatDateInMexico(valor);
  return String(valor || 'Sin dato');
}

export function consultarParticipantes(registros, consulta, filtro) {
  const palabras = normalizar(consulta).trim().split(/\s+/).filter(Boolean);
  return registros.filter(registro => {
    const criterios = {
      presentes: registro.asistio, ausentes: !registro.asistio,
      notas: tieneNota(registro), canalizaciones: registro.requiere_canalizacion,
    };
    const texto = normalizar(`${registro.nombre} ${registro.matricula ?? ''}`);
    return (criterios[filtro] ?? true) && palabras.every(palabra => texto.includes(palabra));
  });
}

function HistorialSesion({ sesion }) {
  const historial = sesion.historial || [];
  return <details className={panel}>
    <summary className={`cursor-pointer rounded-xl px-4 py-3 font-semibold ${foco}`}>Historial de cambios ({historial.length})</summary>
    <div className="space-y-3 border-t border-[var(--surface-border)] p-4">
      <p className={`text-xs ${secundario}`}>
        {[sesion.revision != null && `Revisión ${sesion.revision}`, sesion.documento_version && `F-DC-07 v${sesion.documento_version}`,
          sesion.creado_en && `Creada el ${formatDateTimeInMexico(sesion.creado_en)}`].filter(Boolean).join(' · ')}
      </p>
      {historial.length ? <ol className="divide-y divide-[var(--surface-border)]">
        {historial.map((h, i) => <li key={i} className="space-y-1 py-3">
          <p className="text-sm font-semibold">{h.usuario} <span className={`text-xs font-normal ${secundario}`}>· {formatDateTimeInMexico(h.fecha)}</span></p>
          {h.motivo && <p className={`whitespace-pre-wrap text-sm ${secundario}`}>{h.motivo}</p>}
          <dl className="space-y-2 text-xs">
            {Object.entries(camposHistorial).filter(([campo]) => JSON.stringify(h.antes?.[campo]) !== JSON.stringify(h.despues?.[campo])).map(([campo, etiqueta]) => (
              <div key={campo}><dt className="font-semibold">{etiqueta}</dt>
                <dd className={`whitespace-pre-wrap ${secundario}`}>Antes: {valorHistorial(campo, h.antes?.[campo])}</dd>
                <dd className={`whitespace-pre-wrap ${secundario}`}>Después: {valorHistorial(campo, h.despues?.[campo])}</dd>
              </div>
            ))}
          </dl>
        </li>)}
      </ol> : <p className={`text-sm ${secundario}`}>Aún no hay modificaciones registradas.</p>}
    </div>
  </details>;
}

export default function FichaSesionTutoria({ grupo, sesion, onClose, onEditar, tituloRef }) {
  const [consulta, setConsulta] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const registros = sesion.registros || [];
  const visibles = consultarParticipantes(registros, consulta, filtro);
  const fecha = formatDateInMexico(sesion.fecha, { dateStyle: 'long' });
  const tipo = sesion.tipo_sesion === 'INDIVIDUAL' ? 'Individual' : 'Grupal';
  const categoria = { ACADEMICO: 'Académico', PERSONAL: 'Personal', OTRO: sesion.categoria_otro || 'Otro' }[sesion.categoria] || sesion.categoria;
  const datos = [
    ['Fecha realizada', fecha], ['Fecha programada original', sesion.fecha_programada && formatDateInMexico(sesion.fecha_programada, { dateStyle: 'long' })],
    ['Hora de inicio', sesion.hora_inicio?.slice(0, 5)], ['Duración', sesion.duracion_minutos != null && `${sesion.duracion_minutos} min`],
    ['Lugar', sesion.lugar], ['Tipo de tutoría', tipo], ['Categoría', categoria],
  ];
  const indicadores = [
    ['Participantes', registros.length, 'alumno'], ['Asistieron', registros.filter(r => r.asistio).length, 'activo'],
    ['Participantes con nota', registros.filter(tieneNota).length, 'servicio'],
    ['Participantes con canalización', registros.filter(r => r.requiere_canalizacion).length, 'incidente'],
  ];

  return <div className="mx-auto w-full max-w-[1300px] space-y-4 pb-5 text-[color:var(--text-primary)] [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <button type="button" onClick={onClose} className={`mb-3 text-sm ${secundario} hover:underline ${foco}`}>← Volver a Mis tutorados</button>
        <p className={`text-xs font-semibold ${verde}`}>F-DC-07 · Consulta de tutoría</p>
        <h1 ref={tituloRef} tabIndex={-1} className="mt-1 text-2xl font-bold sm:text-3xl">Tutoría {tipo.toLocaleLowerCase('es-MX')}</h1>
        <p className={`mt-1 text-sm ${secundario}`}>{[fecha, `Grupo ${grupo.cuatrimestre}° ${grupo.grupo}`, formatCarrera(grupo.carrera), grupo.periodo].filter(Boolean).join(' · ')}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className={`rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold ${verde}`}>Registrada</span>
          {sesion.carga_docente_id && <span className={`inline-flex items-center gap-1.5 text-xs ${secundario}`}><IconoSiga tipo="calendario" />Vinculada al horario docente</span>}
          {!sesion.carga_docente_id && sesion.programacion_id && <span className={`inline-flex items-center gap-1.5 text-xs ${secundario}`}><IconoSiga tipo="calendario" />Vinculada a una programación</span>}
        </div>
      </div>
      {!sesion.bloqueo_edicion && <button type="button" onClick={onEditar} className={`inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-[#fff] hover:bg-emerald-800 ${foco}`}><IconoSiga tipo="servicio" />Editar tutoría</button>}
    </header>
    {sesion.bloqueo_edicion && <p className={`${panel} flex items-start gap-2 px-4 py-3 text-sm ${ambar}`}><IconoSiga tipo="candado" />{sesion.bloqueo_edicion}</p>}

    <section aria-label="Indicadores de la tutoría" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--surface-border)] md:grid-cols-4">
      {indicadores.map(([nombre, valor, icono]) => <div key={nombre} className="bg-[var(--surface-panel)] p-3">
        <p className={`flex items-center gap-2 text-xs font-medium ${secundario}`}><IconoSiga tipo={icono} />{nombre}</p>
        <p className={`mt-1 text-xl font-bold tabular-nums ${valor && icono === 'activo' ? verde : ''}`}>{valor}</p>
      </div>)}
    </section>

    <section className={`${panel} space-y-3 p-4`}>
      <h2 className="font-semibold">Información general</h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
        {datos.map(([nombre, valor]) => <div key={nombre} className="min-w-0">
          <dt className={`text-xs font-medium ${secundario}`}>{nombre}</dt>
          <dd className={`mt-0.5 text-sm ${valor ? '' : secundario}`}>{valor || 'Sin dato registrado'}</dd>
        </div>)}
      </dl>
    </section>

    <section className={`${panel} space-y-3 p-4`}>
      <h2 className="font-semibold">Desarrollo de la tutoría</h2>
      <dl className="max-w-[78ch] space-y-3">
        {[
          ['Tema tratado', sesion.tema], ['Acciones preventivas acordadas', sesion.acciones_preventivas],
          ['Observaciones generales', sesion.observaciones_generales],
        ].map(([nombre, valor]) => <div key={nombre}>
          <dt className="text-sm font-medium">{nombre}</dt>
          <dd className={`mt-0.5 whitespace-pre-wrap text-sm leading-relaxed ${secundario}`}>{valor?.trim() ? valor : 'Sin información registrada.'}</dd>
        </div>)}
      </dl>
    </section>

    <section className={panel}>
      <header className="space-y-2 border-b border-[var(--surface-border)] p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Participantes y asistencia</h2>
          <p role="status" className={`text-xs ${secundario}`}>Mostrando {visibles.length} de {registros.length} participantes</p>
        </div>
        {registros.length > 0 && <div className="flex flex-wrap items-end gap-3">
          <label className="w-full text-xs font-semibold sm:max-w-xs">Buscar por nombre o matrícula
            <input type="search" value={consulta} onChange={e => setConsulta(e.target.value)} className={`input-dark mt-1 w-full ${foco}`} />
          </label>
          <label className="text-xs font-semibold">Filtrar participantes
            <select value={filtro} onChange={e => setFiltro(e.target.value)} className={`input-dark mt-1 block ${foco}`}>
              <option value="todos">Todos</option><option value="presentes">Asistieron</option><option value="ausentes">No asistieron</option>
              <option value="notas">Con nota</option><option value="canalizaciones">Con canalización</option>
            </select>
          </label>
        </div>}
      </header>
      {visibles.length > 0 ? <table className="block w-full text-left text-sm sm:table sm:table-fixed">
        <thead className={`sr-only bg-[var(--surface-panel-soft)] text-xs ${secundario} sm:not-sr-only`}>
          <tr>{[['Estudiante', 'w-[34%]'], ['Asistencia', 'w-[17%]'], ['Nota individual', 'w-[29%]'], ['Canalización', 'w-[20%]']]
            .map(([nombre, ancho]) => <th scope="col" key={nombre} className={`${ancho} px-4 py-2 font-semibold`}>{nombre}</th>)}</tr>
        </thead>
        <tbody className="block divide-y divide-[var(--surface-border)] sm:table-row-group">
          {visibles.map(r => <tr key={r.alumno_id} className="grid grid-cols-2 gap-x-2 gap-y-1 px-4 py-3 sm:table-row sm:align-top">
            <th scope="row" className="col-span-2 text-left font-medium sm:px-4 sm:py-2.5">{formatNombre(r.nombre)}<span className={`block text-xs font-normal ${secundario}`}>{r.matricula}</span></th>
            <td className="sm:px-4 sm:py-2.5"><span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${r.asistio ? `bg-emerald-500/10 ${verde}` : 'bg-red-500/10 text-red-300 [.theme-day_&]:text-red-800'}`}><IconoSiga tipo={r.asistio ? 'activo' : 'incidente'} />{r.asistio ? 'Asistió' : 'No asistió'}</span></td>
            <td className={`col-start-1 row-start-3 sm:px-4 sm:py-2.5 ${secundario}`}>{tieneNota(r) ? <details>
              <summary className={`cursor-pointer rounded text-sm font-medium ${verde} ${foco}`}>Ver nota individual</summary>
              <p className="mt-1 whitespace-pre-wrap text-sm">{r.comentarios}</p>
            </details> : 'Sin nota'}</td>
            <td className={`col-start-2 row-start-2 sm:px-4 sm:py-2.5 ${r.requiere_canalizacion ? ambar : secundario}`}>
              {r.canalizacion_existente ? 'Canalización vinculada' : r.requiere_canalizacion ? 'Canalización indicada' : 'Sin canalización'}
            </td>
          </tr>)}
        </tbody>
      </table> : <p className={`p-4 text-sm ${secundario}`}>{registros.length ? 'Ningún participante coincide con la consulta.' : 'No hay participantes registrados.'}</p>}
    </section>

    <HistorialSesion sesion={sesion} />
  </div>;
}
