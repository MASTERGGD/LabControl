import DatosSolicitud from '../../components/DatosSolicitud';
import { useEffect, useRef, useState } from 'react';
import { estiloPrograma } from '../../utils/presentacionSiga';

export function reunirPendientesCierre(cargas, capturas) {
  const clave = (cargaId, fecha) => `${cargaId}/${fecha}`;
  const disponibles = new Map(capturas.map(item => [clave(item.carga_id, item.fecha), item]));
  const filas = new Map();
  for (const carga of cargas) {
    const base = {
      cargaId: carga.carga_id, materia: carga.materia, grupo: carga.grupo, programa: carga.programa_educativo,
      hora_inicio: carga.hora_inicio, hora_fin: carga.hora_fin,
    };
    const sesiones = new Map((carga.resumen.sesiones || []).map(sesion => [sesion.fecha, sesion]));
    const bloqueada = ['CONFIRMADA_DOCENTE', 'CERRADA_ADMINISTRATIVA'].includes(carga.estado);
    const vencidas = new Set(carga.resumen.fechas_captura_vencida || []);
    const fechas = new Set(carga.resumen.fechas_sin_registro || []);
    for (const captura of capturas) {
      if (captura.carga_id === carga.carga_id && !bloqueada) fechas.add(captura.fecha);
    }
    for (const fecha of fechas) {
      const id = clave(carga.carga_id, fecha);
      const captura = bloqueada ? null : disponibles.get(id);
      filas.set(id, {
        ...base, id, fecha, captura, sesion: sesiones.get(fecha), documentada: carga.estado === 'CERRADA_ADMINISTRATIVA', vencida: vencidas.has(fecha),
        estado: captura ? 'Sin registro' : carga.estado === 'CERRADA_ADMINISTRATIVA' ? 'Faltante documentado · carga resuelta' : bloqueada ? 'Carga resuelta · sin registro'
          : sesiones.has(fecha) ? 'Registro sin asistencia' : vencidas.has(fecha) ? 'Pasaron los 7 días para capturar esta sesión' : 'Captura no habilitada · revisa la carga y el calendario',
      });
    }
    for (const sesion of carga.resumen.sesiones || []) {
      if (!['ABIERTA', 'CORRECCION'].includes(sesion.estado)) continue;
      const id = clave(carga.carga_id, sesion.fecha);
      filas.set(id, {
        ...base, ...sesion, id, sesion,
        estado: sesion.estado === 'CORRECCION' ? 'En corrección' : 'Clase abierta',
      });
    }
    for (const revision of carga.revisiones_sesion || []) {
      const id = clave(carga.carga_id, revision.fecha);
      const fila = filas.get(id);
      filas.set(id, {
        ...base, ...fila, id, fecha: revision.fecha, revision,
        estado: ESTADOS_REVISION[revision.estado] || fila?.estado,
      });
    }
  }
  return [...filas.values()].sort((a, b) =>
    a.fecha.localeCompare(b.fecha) || (a.hora_inicio || '').localeCompare(b.hora_inicio || ''));
}

const ESTADOS_REVISION = {
  EN_REVISION: 'En revisión por División',
  ESPERA_DOCENTE: 'División solicitó información',
  AUTORIZADA: 'Captura autorizada',
  AUTORIZACION_PROGRAMADA: 'Captura programada',
  AUTORIZACION_VENCIDA: 'Autorización vencida',
  RESUELTA_ADMINISTRATIVA: 'Resuelta administrativamente',
  CAPTURA_INICIADA: 'Captura iniciada',
  REGULARIZADA: 'Regularizada',
  NO_CORRESPONDIA: 'La sesión no correspondía',
  SIN_EVIDENCIA: 'Revisión concluida sin registro',
};
const resuelta = item => item.documentada || ['REGULARIZADA', 'NO_CORRESPONDIA', 'SIN_EVIDENCIA', 'RESUELTA_ADMINISTRATIVA'].includes(item.revision?.estado);
const puedeResponder = item => ['ESPERA_DOCENTE', 'AUTORIZACION_VENCIDA'].includes(item.revision?.estado);

const puedeAtender = item => Boolean(item.captura || puedeResponder(item) || ['ABIERTA', 'CORRECCION'].includes(item.sesion?.estado));
const PAGINA = 15;
const enSeguimiento = item => ['EN_REVISION', 'ESPERA_DOCENTE', 'AUTORIZADA', 'AUTORIZACION_PROGRAMADA', 'AUTORIZACION_VENCIDA'].includes(item.revision?.estado);
const diaLocal = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Mexico_City' });
const fechaJornada = new Intl.DateTimeFormat('es-MX', { dateStyle: 'full', timeZone: 'UTC' });
const horaLocal = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' });

function programaVisible(programa) {
  return programa.split(/(\([A-ZÁÉÍÓÚÜÑ0-9-]{2,}\)|\b(?:IA|IDGS|IITID)\b)/u)
    .map((parte, indice) => indice % 2 ? parte : estiloPrograma(parte)).join('');
}

function plazoVisible(item, ahora) {
  const vence = Date.parse(item.captura?.vence_en);
  const vencido = (!item.captura && (item.vencida || item.revision?.estado === 'AUTORIZACION_VENCIDA')) ||
    (Number.isFinite(vence) && vence <= ahora);
  if (!vencido && !Number.isFinite(vence)) return null;
  const dias = vencido ? null : (Date.parse(diaLocal.format(vence)) - Date.parse(diaLocal.format(ahora))) / 86400000;
  const tono = vencido ? 'font-medium text-red-300 [.theme-day_&]:text-red-800'
    : dias <= 2 ? 'font-medium text-[color:var(--accent-warning-ui)]' : 'text-[color:var(--text-secondary)]';
  return <p className={`flex items-start gap-1.5 ${tono}`}>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      className="mt-0.5 size-4 shrink-0"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
    {vencido ? <span>Plazo vencido · Requiere revisión</span> : <span>
      {dias === 0 ? 'Vence hoy' : dias === 1 ? '1 día disponible' : `${dias} días disponibles`}
      {' · '}<time dateTime={item.captura.vence_en}>{horaLocal.format(vence)}</time>
    </span>}
  </p>;
}
const ESTILO_ACCION = 'min-h-11 rounded-full px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)]';

function RegularizarSesion({ item, solicitarRevision }) {
  const [motivo, setMotivo] = useState('');
  const [peticion, setPeticion] = useState('');
  const [categoria, setCategoria] = useState('');
  const esRespuesta = item.revision?.estado === 'ESPERA_DOCENTE';
  const motivoPrevio = item.revision?.motivo_previo;
  const reutilizaMotivo = item.revision?.estado === 'AUTORIZACION_VENCIDA' && Boolean(motivoPrevio);
  const puedeEnviar = esRespuesta ? motivo.trim().length >= 5
    : Boolean(peticion && (reutilizaMotivo || categoria) && (categoria !== 'OTRO' || motivo.trim()));
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async evento => {
    evento.preventDefault();
    if (!puedeEnviar || enviando) return;
    setEnviando(true);
    setError('');
    try {
      await solicitarRevision(item, esRespuesta ? motivo.trim() : {
        categoria: reutilizaMotivo ? null : categoria, tramite: peticion, observaciones: motivo.trim(),
      });
      setMotivo('');
      setPeticion('');
    } catch (e) {
      setError(e.response?.data?.detail || 'No se pudo enviar la solicitud.');
    } finally {
      setEnviando(false);
    }
  };
  const [copia, setCopia] = useState('');
  const texto = [
    'Consulta para regularizar una sesión',
    [item.materia, item.grupo, item.programa].filter(Boolean).join(' · '),
    [item.fecha, item.hora_inicio && `${item.hora_inicio}–${item.hora_fin}`].filter(Boolean).join(' · '),
    item.estado,
  ].join('\n');
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopia('copiado');
    } catch {
      setCopia('manual');
    }
  };
  return <details className="w-full rounded-lg border border-amber-500/30 sm:w-auto sm:max-w-md">
    <summary className="cursor-pointer px-3 py-2 text-xs font-semibold">{solicitarRevision
      ? esRespuesta ? 'Responder solicitud' : 'Solicitar revisión a División'
      : 'Ver cómo regularizar'}</summary>
    <div className="space-y-2 px-3 pb-3 text-xs">
      {solicitarRevision ? <form onSubmit={enviar} className="space-y-2">
        {!esRespuesta && <p className="text-slate-500">SIGA incluye la materia, el grupo, la fecha y el horario de esta sesión.</p>}
        {motivoPrevio && <div className="rounded-lg border p-2">
          <p className="font-semibold">Motivo ya registrado</p>
          <p className="whitespace-pre-line">{motivoPrevio}</p>
        </div>}
        {!esRespuesta && !reutilizaMotivo && <label className="block">Motivo reportado
          <select required className="input-dark mt-1 w-full" value={categoria} onChange={e => setCategoria(e.target.value)}>
            <option value="">Selecciona un motivo</option>
            <option value="IMPARTIDA">Clase impartida sin registro</option>
            <option value="CAMBIO_HORARIO">Cambio de horario</option>
            <option value="NO_IMPARTIDA">Clase no impartida</option>
            <option value="SIN_EVIDENCIA">Sin evidencia suficiente</option>
            <option value="OTRO">Otro motivo</option>
          </select>
        </label>}
        {!esRespuesta && <label className="block">Solicitud
          <select required className="input-dark mt-1 w-full" value={peticion} onChange={e => setPeticion(e.target.value)}>
            <option value="">Selecciona una solicitud</option>
            <option value="AUTORIZAR_CAPTURA">Autorización de captura</option>
            <option value="REVISAR_SESION">Revisión de la sesión</option>
          </select>
        </label>}
        <label className="block">{esRespuesta ? 'Respuesta para División' : categoria === 'OTRO' ? 'Observaciones' : 'Observaciones (opcionales)'}
          <textarea required={esRespuesta || categoria === 'OTRO'} minLength={esRespuesta ? 5 : undefined}
            maxLength={esRespuesta ? 1800 : 900} value={motivo} onChange={e => setMotivo(e.target.value)}
            className="input-dark mt-1 w-full" rows={3}
            placeholder={esRespuesta ? undefined : 'Puedes indicar qué evidencia tienes u otros detalles.'} />
        </label>
        {error && <p role="alert" className="text-red-600">{typeof error === 'string' ? error : 'Revisa la información de la solicitud.'}</p>}
        <button type="submit" disabled={enviando || !puedeEnviar} className="rounded bg-emerald-700 px-3 py-1.5 font-semibold text-white disabled:opacity-50">Enviar a División</button>
      </form> : <p>Pasaron los 7 días para capturar esta sesión. Comparte los datos de esta sesión con División de Carrera para que revise cómo procede.</p>}
      <button type="button" onClick={copiar} className="rounded border px-2 py-1 font-semibold">Copiar datos de la sesión</button>
      {copia === 'copiado' && <p role="status">Datos copiados.</p>}
      {copia === 'manual' && <textarea aria-label="Datos de la sesión para copiar" className="input-dark w-full" rows={4}
        readOnly value={texto} onFocus={e => e.target.select()} />}
    </div>
  </details>;
}

export default function PendientesCierre({ filas, seleccionarPendiente, abrirClase, completa = false, verTodos, volver, solicitarRevision,
  consulta = 'lista', reintentar, ahora = Date.now(), ocupado = false }) {
  const [filtro, setFiltro] = useState('');
  const [materia, setMateria] = useState('');
  const [pagina, setPagina] = useState(0);
  const tituloRef = useRef(null);
  const pendientes = filas.filter(item => !resuelta(item));
  const atendibles = pendientes.filter(puedeAtender);
  const requierenRevision = pendientes.filter(item => (item.vencida && !item.captura) || enSeguimiento(item));
  const ordenadas = [...filas].sort((a, b) =>
    a.fecha.localeCompare(b.fecha) || (a.hora_inicio || '').localeCompare(b.hora_inicio || ''));
  const totalResueltas = filas.length - pendientes.length;
  const estadoInicial = atendibles.length ? 'accionables' : 'todas';
  const estado = filtro || estadoInicial;
  const alDia = consulta === 'lista' && pendientes.length === 0 && estado !== 'resueltas';
  const historial = estado === 'resueltas';
  useEffect(() => {
    if (completa) tituloRef.current?.focus();
  }, [completa, historial]);
  const coincidencias = ordenadas.filter(item => {
    if (estado === 'accionables' && !puedeAtender(item)) return false;
    if (estado === 'vencidas' && ((!item.vencida && item.revision?.estado !== 'AUTORIZACION_VENCIDA') || item.captura || resuelta(item))) return false;
    if (estado === 'en-revision' && !enSeguimiento(item)) return false;
    if (estado === 'resueltas' && !resuelta(item)) return false;
    if (estado === 'todas' && resuelta(item)) return false;
    return `${item.materia} ${item.grupo || ''} ${item.programa || ''}`.toLocaleLowerCase('es-MX').includes(materia.trim().toLocaleLowerCase('es-MX'));
  });
  const paginaActual = Math.min(pagina, Math.max(0, Math.ceil(coincidencias.length / PAGINA) - 1));
  const desde = paginaActual * PAGINA;
  const visibles = coincidencias.slice(desde, desde + PAGINA);
  const jornadas = new Map();
  const totalesPorFecha = new Map();
  for (const item of coincidencias) totalesPorFecha.set(item.fecha, (totalesPorFecha.get(item.fecha) || 0) + 1);
  for (const item of visibles) {
    if (!jornadas.has(item.fecha)) jornadas.set(item.fecha, []);
    jornadas.get(item.fecha).push(item);
  }
  const titulo = completa ? <h1 ref={tituloRef} tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none">
    {historial ? 'Revisiones resueltas' : 'Mis pendientes'}
  </h1> : <h2 className="font-semibold">Mis pendientes</h2>;
  const cambiarVista = vista => {
    setFiltro(vista);
    setMateria('');
    setPagina(0);
  };

  return <section className={completa ? 'mx-auto w-full max-w-5xl space-y-4 xl:space-y-5' : 'mt-4 rounded-2xl border border-amber-500/20'}>
    {completa && <nav aria-label="Ruta de navegación" className="flex flex-wrap items-center gap-2 text-sm text-[color:var(--text-secondary)]">
      <button type="button" onClick={volver} className="rounded font-medium underline-offset-4 hover:underline focus-visible:outline-2">Mi horario docente</button>
      <span aria-hidden="true">/</span><span aria-current="page">{historial ? 'Revisiones resueltas' : 'Mis pendientes'}</span>
    </nav>}
    <header className={`flex flex-wrap items-center justify-between gap-3 ${completa ? '' : 'px-4 py-3'}`}>
      <div>
        {titulo}
        {completa && !historial && <p className="mt-1 text-[color:var(--text-secondary)]">Consulta y regulariza tus sesiones de clase</p>}
        {!completa && !alDia && <p className="text-sm text-[color:var(--text-secondary)]">{pendientes.length} {pendientes.length === 1 ? 'sesión' : 'sesiones'} por atender · {atendibles.length} para resolver ahora</p>}
      </div>
      {completa
        ? <button type="button" className={`${ESTILO_ACCION} inline-flex items-center gap-2 border border-[var(--surface-border)] hover:bg-[var(--surface-panel-soft)]`}
          onClick={historial ? () => cambiarVista('') : volver}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4"><path d="m12 5-7 7 7 7M5 12h14" /></svg>{historial ? 'Volver a Mis pendientes' : 'Volver a Mi horario'}
        </button>
        : <button type="button" className="rounded-lg border px-3 py-2 text-sm font-semibold" onClick={verTodos}>Ver pendientes</button>}
    </header>
    {completa && consulta === 'cargando' && <p role="status" className="rounded-xl bg-[var(--surface-panel-soft)] p-4">Cargando pendientes…</p>}
    {completa && consulta === 'error' && <div className="rounded-xl border border-[var(--surface-border)] p-4">
      <p role="alert">No se pudieron consultar los pendientes. Comprueba tu conexión e inténtalo de nuevo.</p>
      <button type="button" className={`${ESTILO_ACCION} mt-2 border border-[var(--surface-border)]`} onClick={reintentar}>Reintentar</button>
    </div>}
    {completa && consulta === 'lista' && !historial && <dl className="grid grid-cols-3 divide-x divide-[var(--surface-border)] rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)]">
      {[['Por atender', pendientes.length], ['Puedo resolver ahora', atendibles.length, true], ['Requieren revisión', requierenRevision.length]].map(([etiqueta, cantidad, destacar]) =>
        <div key={etiqueta} className={`flex min-w-0 flex-col gap-1 px-2 py-2.5 sm:px-4 ${destacar ? 'bg-emerald-500/10 text-[color:var(--accent-success-ui)]' : ''}`}>
          <dt className={`order-last text-xs font-medium leading-tight sm:text-sm ${destacar ? '' : 'text-[color:var(--text-secondary)]'}`}>{etiqueta}</dt>
          <dd className="text-xl font-semibold tabular-nums sm:text-2xl">{cantidad}</dd>
        </div>)}
    </dl>}
    {completa && consulta === 'lista' && !alDia && <div className="space-y-3 border-b border-[var(--surface-border)] pb-4">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <label className="w-full text-sm font-medium md:max-w-sm">Buscar materia, grupo o programa
          <span className="relative mt-1 block">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="pointer-events-none absolute left-3 top-3 size-5 text-[color:var(--text-secondary)]"><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 5 5" /></svg>
            <input type="search" className="input-dark h-11 w-full !pl-10 focus-visible:outline-2 focus-visible:outline-[color:var(--accent-success-ui)]"
              value={materia} onChange={e => { setMateria(e.target.value); setPagina(0); }} />
          </span>
        </label>
        {!historial && <label className="w-full text-sm font-medium md:max-w-60">Estado del pendiente
          <select className="input-dark mt-1 h-11 w-full focus-visible:outline-2 focus-visible:outline-[color:var(--accent-success-ui)]" value={estado} onChange={e => { setFiltro(e.target.value); setPagina(0); }}>
            <option value="accionables">Puedo resolver ahora</option>
            <option value="vencidas">Plazo vencido</option>
            <option value="en-revision">Solicitudes en seguimiento</option>
            <option value="todas">Todos los pendientes</option>
            <option value="resueltas">Revisiones resueltas</option>
          </select>
        </label>}
        {(materia || estado !== estadoInicial) && !historial && <button type="button" className={`${ESTILO_ACCION} self-start border border-[var(--surface-border)] md:self-auto`}
          onClick={() => cambiarVista('')}>Limpiar filtros</button>}
        {historial && materia && <button type="button" className={ESTILO_ACCION} onClick={() => cambiarVista('resueltas')}>Limpiar búsqueda</button>}
      </div>
      <p role="status" className="text-sm text-[color:var(--text-secondary)]">{coincidencias.length} {coincidencias.length === 1 ? 'resultado' : 'resultados'}</p>
    </div>}
    {completa && alDia && <div className="mx-4 mt-3 flex flex-wrap items-center gap-x-5 gap-y-4 rounded-2xl bg-emerald-500/10 p-5 sm:p-7">
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-xl font-semibold">✓</span>
      <div className="min-w-0 flex-1 basis-52">
        <h2 className="text-lg font-semibold">Estás al día</h2>
        <p className="mt-1 text-sm">No tienes sesiones pendientes por atender.</p>
      </div>
      {totalResueltas > 0 && <button type="button" className={`${ESTILO_ACCION} bg-emerald-500/20 text-[color:var(--text-primary)] hover:bg-emerald-500/30`}
        onClick={() => cambiarVista('resueltas')}>Ver revisiones resueltas ({totalResueltas})</button>}
    </div>}
    {completa && consulta === 'lista' && !alDia && !visibles.length && <p className="rounded-xl border border-[var(--surface-border)] p-4 text-sm">No encontramos sesiones que coincidan con tu búsqueda</p>}
    {completa && consulta === 'lista' && !alDia && [...jornadas].map(([fecha, sesiones]) => <section key={fecha} aria-label={fechaJornada.format(new Date(fecha))}>
      <h2 className="mb-2 flex flex-wrap items-baseline gap-x-2 text-base font-semibold sm:text-lg">
        <time dateTime={fecha}>{fechaJornada.format(new Date(fecha)).replace(/^./u, letra => letra.toLocaleUpperCase('es-MX'))}</time>
        <span className="text-sm font-medium normal-case text-[color:var(--text-secondary)]">· {totalesPorFecha.get(fecha)} {totalesPorFecha.get(fecha) === 1 ? 'sesión' : 'sesiones'}</span>
      </h2>
      <ul className="space-y-2">
        {sesiones.map(item => <li key={item.id} className="grid items-start gap-2.5 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-4 sm:px-4 2xl:py-3">
        <div className="min-w-0 space-y-1 break-words text-sm">
          <h3 className="text-base font-semibold sm:text-lg">{item.materia}{item.grupo && ` · ${item.grupo}`}</h3>
          {item.hora_inicio && <p className="font-medium tabular-nums">{item.hora_inicio}{item.hora_fin && `–${item.hora_fin}`}</p>}
          {item.programa && <p className="text-[color:var(--text-secondary)]">{programaVisible(item.programa)}</p>}
          {item.estado && <p className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${item.estado === 'Sin registro'
            ? 'bg-amber-500/10 text-[color:var(--accent-warning-ui)]' : 'bg-[var(--surface-panel-soft)]'}`}>{item.estado}</p>}
          {item.revision?.estado === 'AUTORIZACION_PROGRAMADA' && <p className="text-xs">Disponible desde {new Date(item.revision.autorizada_desde).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })}</p>}
          {!resuelta(item) && plazoVisible(item, ahora)}
        </div>
        {item.captura
          ? <button type="button" aria-haspopup="dialog" disabled={ocupado} className={`${ESTILO_ACCION} justify-self-start bg-emerald-700 text-[#fff] enabled:hover:bg-emerald-800 enabled:active:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50`} onClick={() => seleccionarPendiente(item.captura)}>{item.captura.autorizada ? 'Regularizar sesión' : 'Resolver sesión'}</button>
          : item.sesion ? <button type="button" className={`${ESTILO_ACCION} justify-self-start border border-[var(--surface-border)]`} onClick={() => abrirClase(item.sesion.id)}>
            {item.sesion.estado === 'ABIERTA' ? 'Continuar clase' : item.sesion.estado === 'CORRECCION' ? 'Ir a corregir' : 'Ver registro'}
          </button> : !resuelta(item) && (puedeResponder(item) || (item.vencida && !item.revision)) && <RegularizarSesion item={item}
              solicitarRevision={solicitarRevision} />}
        {item.revision && <details className="w-full rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm sm:col-span-full">
          <summary className="cursor-pointer font-semibold">Ver solicitud #{item.revision.id}</summary>
          <ol className="mt-2 space-y-2 border-l pl-3">
            {(item.revision.historial || []).map((evento, indice) => <li key={indice}>
              <p className="text-xs"><strong>{evento.autor}</strong> · {new Date(evento.fecha).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })}</p>
              <DatosSolicitud evento={evento} />
            </li>)}
          </ol>
        </details>}
      </li>)}
      </ul>
    </section>)}
    {completa && consulta === 'lista' && coincidencias.length > PAGINA && <div className="flex flex-wrap items-center gap-3 border-t px-4 py-3 text-sm">
      <span>{desde + 1}–{Math.min(desde + PAGINA, coincidencias.length)} de {coincidencias.length}</span>
      <button type="button" disabled={!paginaActual} className="rounded border px-2 py-1 disabled:opacity-50" onClick={() => setPagina(paginaActual - 1)}>Anterior</button>
      <button type="button" disabled={desde + PAGINA >= coincidencias.length} className="rounded border px-2 py-1 disabled:opacity-50" onClick={() => setPagina(paginaActual + 1)}>Siguiente</button>
    </div>}
  </section>;
}
