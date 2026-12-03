import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import ContextoAlumnoDocente from '../../components/ContextoAlumnoDocente';
import { IconoSiga } from '../../components/IconoSiga';
import api from '../../hooks/useApi';

const FORM_INICIAL = {
  tipo: 'OBSERVACION', titulo: '', detalle: '', calificacion: '',
  estado: 'REGISTRADO', fecha_limite: '', fecha_revision: '', categoria_reporte: 'ACADEMICO',
  prioridad_reporte: 'MEDIA', confidencial: false,
};
const PESTANAS = [
  ['RESUMEN', 'Resumen'],
  ['PENDIENTES', 'Abiertos'],
  ['OBSERVACION', 'Observaciones'],
  ['ACUERDO', 'Historial de acuerdos'],
  ['TUTORIA', 'Tutoría'],
  ['ASISTENCIA', 'Asistencia'],
];
const foco = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)]';
const botonPrimario = `inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-[#fff] hover:bg-emerald-800 disabled:opacity-50 ${foco}`;
const tipos = { OBSERVACION: 'Observación', ACUERDO: 'Acuerdo', TUTORIA: 'Tutoría', CALIFICACION: 'Calificación' };
const etiquetaEstado = estado => estado && estado.toLocaleLowerCase('es-MX').replaceAll('_', ' ');
const mensajeError = (error, alternativo) => {
  const detalle = error.response?.data?.detail;
  if (typeof detalle === 'string') return detalle;
  if (Array.isArray(detalle)) return detalle.map(item => item.msg).filter(Boolean).join('. ') || alternativo;
  return alternativo;
};

const fechaTexto = (valor, incluirHora = true) => {
  if (!valor) return '—';
  const opciones = incluirHora
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' };
  return new Intl.DateTimeFormat('es-MX', opciones).format(new Date(valor));
};

export default function FichaAlumnoDocente() {
  const { cargaId, alumnoId } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const dialogoRegistro = useRef(null);
  const [datos, setDatos] = useState(null);
  const [contexto, setContexto] = useState(null);
  const [form, setForm] = useState(FORM_INICIAL);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [errorCarga, setErrorCarga] = useState('');
  const [errorRegistro, setErrorRegistro] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [pestana, setPestana] = useState('RESUMEN');
  const [modalRegistro, setModalRegistro] = useState(false);
  const [modalAtencion, setModalAtencion] = useState(null);
  const [guardandoAtencion, setGuardandoAtencion] = useState(false);
  const [periodoFecha, setPeriodoFecha] = useState('TODOS');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [estadoAsistencia, setEstadoAsistencia] = useState('TODOS');
  const [paginaAsistencia, setPaginaAsistencia] = useState(1);
  const [exportandoAsistencia, setExportandoAsistencia] = useState(false);

  const cargar = useCallback(async () => {
    setErrorCarga('');
    try {
      const [fichaRes, contextoRes] = await Promise.all([
        api.get(`/docencia/seguimiento/${cargaId}/alumnos/${alumnoId}`),
        api.get(`/docencia/seguimiento/${cargaId}/alumnos/${alumnoId}/contexto`),
      ]);
      setDatos(fichaRes.data);
      setContexto(contextoRes.data);
      setError('');
    } catch (err) {
      setErrorCarga(mensajeError(err, 'No se pudo cargar el expediente.'));
    }
  }, [cargaId, alumnoId]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    if (modalRegistro) dialogoRegistro.current?.showModal();
  }, [modalRegistro]);

  const cambiarPestanaConTeclado = (e, indice) => {
    const ultimo = PESTANAS.length - 1;
    const destino = { ArrowRight: (indice + 1) % PESTANAS.length, ArrowLeft: (indice + ultimo) % PESTANAS.length, Home: 0, End: ultimo }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    const [valor] = PESTANAS[destino];
    setPestana(valor);
    document.getElementById(`expediente-tab-${valor}`)?.focus();
  };

  const guardar = async (e) => {
    e.preventDefault();
    setErrorRegistro('');
    setGuardando(true);
    try {
      const { data } = await api.post(`/docencia/seguimiento/${cargaId}/alumnos/${alumnoId}/registros`, {
        ...form,
        calificacion: form.tipo === 'CALIFICACION' ? Number(form.calificacion) : null,
        fecha_limite: form.tipo === 'ACUERDO' && form.fecha_limite ? form.fecha_limite : null,
        fecha_revision: ['ACUERDO', 'TUTORIA'].includes(form.tipo) && form.fecha_revision
          ? form.fecha_revision : null,
        estado: ['ACUERDO', 'TUTORIA'].includes(form.tipo) ? 'PENDIENTE' : 'REGISTRADO',
      });
      setForm(FORM_INICIAL);
      dialogoRegistro.current?.close();
      setModalRegistro(false);
      setPestana(form.tipo === 'CALIFICACION' ? 'RESUMEN' : form.tipo);
      setMensaje(data.mensaje || 'Seguimiento registrado.');
      cargar();
    } catch (err) {
      setErrorRegistro(mensajeError(err, 'No se pudo guardar el seguimiento.'));
    } finally {
      setGuardando(false);
    }
  };

  const cerrarSeguimiento = async (e) => {
    e.preventDefault();
    if (!modalAtencion?.resultado.trim()) return;
    setGuardandoAtencion(true);
    try {
      await api.patch(`/docencia/seguimiento/registros/${modalAtencion.registro.id}`, {
        estado: modalAtencion.estado,
        resultado_atencion: modalAtencion.resultado.trim(),
        fecha_limite: modalAtencion.estado === 'REPROGRAMADO' ? modalAtencion.fecha_limite : null,
        fecha_revision: modalAtencion.estado === 'REPROGRAMADO' ? modalAtencion.fecha_revision : null,
      });
      setModalAtencion(null);
      cargar();
    } catch (err) {
      setError(err.response?.data?.detail || 'No se pudo actualizar el seguimiento.');
    } finally {
      setGuardandoAtencion(false);
    }
  };

  const descargarResumenAsistencia = async () => {
    setExportandoAsistencia(true);
    try {
      const { data, headers } = await api.get(
        `/docencia/seguimiento/${cargaId}/alumnos/${alumnoId}/asistencia.pdf`,
        {
          responseType: 'blob',
          params: {
            periodo_fecha: periodoFecha === 'PERSONALIZADO' ? 'TODOS' : periodoFecha,
            fecha_desde: fechaDesde || undefined,
            fecha_hasta: fechaHasta || undefined,
            estado: estadoAsistencia,
          },
        },
      );
      const url = URL.createObjectURL(data);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = headers['content-disposition']?.match(/filename="?([^";]+)"?/i)?.[1] || 'resumen_asistencia.pdf';
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err.response?.data?.detail || 'No se pudo generar el reporte de asistencia.');
    } finally {
      setExportandoAsistencia(false);
    }
  };

  const registrosFiltrados = useMemo(() => {
    if (!datos) return [];
    const ahora = new Date();
    const limite30 = new Date(ahora);
    limite30.setDate(limite30.getDate() - 30);
    return datos.registros.filter((registro) => {
      const fecha = new Date(registro.creado_en);
      if (periodoFecha === '30_DIAS' && fecha < limite30) return false;
      if (fechaDesde && fecha < new Date(`${fechaDesde}T00:00:00`)) return false;
      if (fechaHasta && fecha > new Date(`${fechaHasta}T23:59:59`)) return false;
      return true;
    });
  }, [datos, periodoFecha, fechaDesde, fechaHasta]);

  const asistenciasFiltradas = useMemo(() => {
    if (!datos) return [];
    const ahora = new Date();
    const limite30 = new Date(ahora);
    limite30.setDate(limite30.getDate() - 30);
    return datos.asistencias.filter((asistencia) => {
      const fecha = new Date(`${asistencia.fecha}T12:00:00`);
      if (periodoFecha === '30_DIAS' && fecha < limite30) return false;
      if (fechaDesde && asistencia.fecha < fechaDesde) return false;
      if (fechaHasta && asistencia.fecha > fechaHasta) return false;
      if (estadoAsistencia !== 'TODOS' && asistencia.estado !== estadoAsistencia) return false;
      return true;
    });
  }, [datos, periodoFecha, fechaDesde, fechaHasta, estadoAsistencia]);

  useEffect(() => { setPaginaAsistencia(1); }, [periodoFecha, fechaDesde, fechaHasta, estadoAsistencia, alumnoId, cargaId]);

  const asistenciasPorPagina = 10;
  const totalPaginasAsistencia = Math.max(1, Math.ceil(asistenciasFiltradas.length / asistenciasPorPagina));
  const asistenciasVisibles = asistenciasFiltradas.slice(
    (paginaAsistencia - 1) * asistenciasPorPagina,
    paginaAsistencia * asistenciasPorPagina,
  );
  const resumenAsistenciaFiltrada = ['PRESENTE', 'FALTA', 'RETARDO', 'JUSTIFICADA'].reduce((resumen, estado) => ({
    ...resumen,
    [estado]: asistenciasFiltradas.filter((asistencia) => asistencia.estado === estado).length,
  }), {});
  const horariosAsistencia = new Set(asistenciasFiltradas
    .map(({ hora_inicio, hora_fin }) => hora_inicio && hora_fin ? `${hora_inicio}–${hora_fin}` : null)
    .filter(Boolean));
  const mostrarHorarioAsistencia = horariosAsistencia.size > 1;
  const horarioComun = horariosAsistencia.size === 1 && asistenciasFiltradas.every(a => a.hora_inicio && a.hora_fin)
    ? [...horariosAsistencia][0] : null;

  const calificaciones = datos?.registros.filter((r) => r.tipo === 'CALIFICACION' && r.calificacion != null) || [];
  const promedio = calificaciones.length
    ? (calificaciones.reduce((total, r) => total + r.calificacion, 0) / calificaciones.length).toFixed(1)
    : '—';
  const estadosActivos = ['PENDIENTE', 'REPROGRAMADO'];
  const pendientes = datos?.registros.filter((r) => ['ACUERDO', 'TUTORIA'].includes(r.tipo) && estadosActivos.includes(r.estado)) || [];
  const acuerdosPorRevisar = pendientes.filter((r) => r.tipo === 'ACUERDO');
  const reportesEnTutoria = pendientes.filter((r) => r.tipo === 'TUTORIA');
  const hoyISO = new Date().toISOString().slice(0, 10);
  const pendientesOrdenados = [...pendientes].sort((a, b) =>
    (a.tipo === 'ACUERDO' ? 0 : 1) - (b.tipo === 'ACUERDO' ? 0 : 1)
    || (a.fecha_revision || '9999').localeCompare(b.fecha_revision || '9999'));
  const registrosPestana = pestana === 'PENDIENTES'
    ? pendientesOrdenados
    : registrosFiltrados.filter((r) => r.tipo === pestana && !pendientes.includes(r));
  const abiertosPestana = pendientesOrdenados.filter(r => r.tipo === pestana);
  const tieneFiltroTemporal = periodoFecha === '30_DIAS' || Boolean(fechaDesde || fechaHasta);
  const tieneMovimientos = datos?.registros.some(r => !estadosActivos.includes(r.estado));
  const pendientesVencidos = pendientes.filter((r) => r.fecha_revision && r.fecha_revision < hoyISO);
  const pendientesHoy = pendientes.filter((r) => r.fecha_revision === hoyISO);
  const actividadReciente = registrosFiltrados.filter((r) => !estadosActivos.includes(r.estado)).slice(0, 4);

  const tarjetaRegistro = (r) => (
    <article key={r.id} className="rounded-lg border border-[var(--surface-border)] p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xs font-semibold text-[color:var(--accent-success-ui)]">{tipos[r.tipo] || r.tipo}</span>
          {r.tipo === 'OBSERVACION' && <span className="ml-2 rounded-full border border-slate-500/30 px-2 py-0.5 text-[10px] text-slate-400" title="Solo tú puedes consultar esta nota; no fue enviada a Tutoría.">Solo para ti</span>}
          <h3 className="font-semibold text-white">{r.titulo}</h3>
        </div>
        <div className="shrink-0 text-right">
          {r.calificacion != null && <p className="text-xl font-bold text-white">{r.calificacion}</p>}
          <p className="text-xs text-slate-500">{fechaTexto(r.creado_en)}</p>
        </div>
      </div>
      {r.detalle && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-400">{r.detalle}</p>}
      {r.resultado_atencion && <p className="mt-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"><b>Resultado:</b> {r.resultado_atencion}</p>}
      {r.fecha_limite && <p className="mt-2 text-xs text-slate-400">Compromiso del alumno: {fechaTexto(`${r.fecha_limite}T12:00:00`, false)}</p>}
      {r.fecha_revision && (
        <p className="mt-2 text-xs font-medium text-blue-400">Revisar el {fechaTexto(`${r.fecha_revision}T12:00:00`, false)}</p>
      )}
      {['ACUERDO', 'TUTORIA'].includes(r.tipo) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2 py-1 text-xs ${estadosActivos.includes(r.estado) ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>{r.estado.replaceAll('_', ' ')}</span>
          {estadosActivos.includes(r.estado) && r.tipo === 'ACUERDO' && <button onClick={() => setModalAtencion({ registro: r, estado: 'CUMPLIDO', resultado: '', fecha_limite: '', fecha_revision: '' })} className="text-xs font-semibold text-emerald-400">Registrar resultado</button>}
          {r.estado === 'PENDIENTE' && r.tipo === 'TUTORIA' && <span className="text-xs text-blue-300">Enviado al tutor del grupo</span>}
        </div>
      )}
    </article>
  );

  const tarjetaPendiente = (r) => {
    const vencido = r.fecha_revision && r.fecha_revision < hoyISO;
    const paraHoy = r.fecha_revision === hoyISO;
    return (
      <article key={r.id} className="rounded-lg border border-[var(--surface-border)] p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[color:var(--text-secondary)]">{tipos[r.tipo] || r.tipo}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${vencido ? 'bg-red-500/15 text-red-300' : paraHoy ? 'bg-amber-500/15 text-amber-200' : 'bg-white/5 text-slate-400'}`}>
                {vencido ? 'VENCIDO' : paraHoy ? 'PARA HOY' : 'PENDIENTE'}
              </span>
            </div>
            <h3 className="mt-1 font-semibold text-white">{r.titulo}</h3>
            {r.detalle && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-400">{r.detalle}</p>}
            <time className="mt-1 block text-xs text-slate-500" dateTime={r.creado_en}>{fechaTexto(r.creado_en)}</time>
          </div>
          <div className="shrink-0 text-right text-xs">
            {r.fecha_limite && <p className="text-slate-500">Límite: {fechaTexto(`${r.fecha_limite}T12:00:00`, false)}</p>}
            {r.fecha_revision && <p className={`font-medium ${vencido ? 'text-red-300' : 'text-slate-500'}`}>Revisión: {fechaTexto(`${r.fecha_revision}T12:00:00`, false)}</p>}
          </div>
        </div>
        {r.tipo === 'ACUERDO'
          ? <button onClick={() => setModalAtencion({ registro: r, estado: 'CUMPLIDO', resultado: '', fecha_limite: '', fecha_revision: '' })} className="mt-3 text-xs font-semibold text-emerald-400 hover:text-emerald-300">Registrar resultado →</button>
          : <p className="mt-3 text-xs font-semibold text-blue-300">Pendiente de atención por el tutor →</p>}
      </article>
    );
  };

  return (
    <AdminLayout>
      <div className="mx-auto w-full min-w-0 max-w-[1300px] space-y-4 [overflow-wrap:anywhere]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <button onClick={() => navigate(`/docente/seguimiento?carga=${cargaId}`, { state: { consultaGrupo: state?.consultaGrupo } })} className={`mb-3 rounded text-sm text-[color:var(--text-secondary)] hover:underline ${foco}`}>← Volver a Seguimiento de grupos</button>
            {datos && <p className="mb-1 text-xs font-semibold text-[color:var(--accent-success-ui)]">Expediente académico</p>}
            <h1 className="text-2xl font-bold leading-tight text-[color:var(--text-primary)] sm:text-3xl">{datos?.alumno.nombre || 'Expediente académico'}</h1>
            {datos && <p className="text-sm text-slate-400">{datos.alumno.matricula} · {datos.carga.actividad_nombre} · {datos.carga.grupo}</p>}
          </div>
          {datos && <button type="button" aria-haspopup="dialog" onClick={() => { setErrorRegistro(''); setModalRegistro(true); }} className={`${botonPrimario} shrink-0 self-start sm:self-end`}><span aria-hidden="true" className="text-lg leading-none">+</span> Registrar seguimiento</button>}
        </div>

        {errorCarga && <div role="alert" className="rounded-lg border border-red-500/40 p-3 text-sm text-red-300">
          {errorCarga} <button type="button" onClick={cargar} className={`ml-1 font-semibold underline ${foco}`}>Reintentar</button>
        </div>}
        {!datos && !errorCarga && <p role="status" className="text-sm text-slate-400">Cargando expediente…</p>}
        {error && <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
        {mensaje && <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{mensaje}</div>}
        {datos && (
          <>
            <section aria-label="Indicadores académicos" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--surface-border)] sm:grid-cols-5">
              {[
                ['Asistencia', datos.resumen.porcentaje_asistencia == null ? '—' : `${datos.resumen.porcentaje_asistencia}%`, 'activo'],
                ['Faltas', datos.resumen.falta, 'calendario'],
                ['Retardos', datos.resumen.retardo, 'sesion'],
                ['Promedio', promedio, 'total'],
              ].map(([label, value, icono]) => <div key={label} className="bg-[var(--surface-panel)] p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--text-secondary)]"><IconoSiga tipo={icono} />{label}</p>
                <p className={`mt-1 text-xl font-semibold tabular-nums ${label === 'Asistencia' && datos.resumen.porcentaje_asistencia === 100 ? 'text-[color:var(--accent-success-ui)]' : 'text-[color:var(--text-primary)]'}`}>{value}</p>
                {label === 'Promedio' && promedio === '—' && <p className="text-xs text-[color:var(--text-secondary)]">Sin calificaciones registradas</p>}
              </div>)}
              <button type="button" onClick={() => setPestana('PENDIENTES')} className={`col-span-2 bg-[var(--surface-panel)] p-3 text-left hover:bg-[var(--surface-panel-soft)] focus-visible:outline-offset-[-3px] sm:col-span-1 ${foco}`}>
                <p className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--text-secondary)]"><IconoSiga tipo="servicio" />Seguimientos abiertos</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-[color:var(--text-primary)]">{pendientes.length}</p>
                <p className="mt-1 text-[11px] text-slate-500">{acuerdosPorRevisar.length} acuerdo{acuerdosPorRevisar.length === 1 ? '' : 's'} · {reportesEnTutoria.length} en Tutoría</p>
              </button>
            </section>

            <section className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] px-4 py-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[color:var(--text-primary)]">Contexto y acompañamiento institucional</h2>
                  <p className="mt-1 text-xs text-[color:var(--text-secondary)]">Consulta limitada a la información autorizada para el seguimiento docente.</p>
                </div>
                <ContextoAlumnoDocente
                  cargaId={cargaId}
                  alumnoId={alumnoId}
                  nombre={datos.alumno.nombre}
                  contexto={contexto}
                  permitirNota={false}
                  onEnviada={(data) => { setMensaje(data.mensaje); cargar(); }}
                />
              </div>
              <p className="mt-2 text-xs text-[color:var(--text-secondary)]"><strong>Tutor asignado</strong> · {contexto?.tutor_asignado || 'Sin tutor asignado'}</p>
            </section>

            {datos.alertas?.length > 0 && (
              <section className={`rounded-2xl border p-4 ${datos.alertas.some((a) => a.nivel === 'ALTO') ? 'border-red-500/30 bg-red-500/10' : 'border-amber-500/30 bg-amber-500/10'}`}>
                <h2 className={`font-semibold ${datos.alertas.some((a) => a.nivel === 'ALTO') ? 'text-red-300' : 'text-amber-300'}`}>Requiere atención</h2>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  {datos.alertas.map((alerta) => <div key={alerta.tipo}><p className="text-sm font-semibold text-white">{alerta.mensaje}</p><p className="text-xs text-slate-300">{alerta.accion}</p></div>)}
                </div>
              </section>
            )}

            <section className="min-w-0 overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)]">
              <div className="overflow-x-auto border-b border-[var(--surface-border)] px-2">
                <div role="tablist" aria-label="Secciones del expediente" className="flex min-w-max">
                  {PESTANAS.map(([valor, label], indice) => {
                    const cantidad = valor === 'ASISTENCIA'
                      ? datos.asistencias.length
                      : valor === 'RESUMEN'
                        ? null
                        : valor === 'PENDIENTES'
                          ? pendientes.length
                        : datos.registros.filter((r) => r.tipo === valor).length;
                    return (
                      <button key={valor} type="button" role="tab" id={`expediente-tab-${valor}`} aria-controls={`expediente-panel-${valor}`}
                        aria-selected={pestana === valor} tabIndex={pestana === valor ? 0 : -1}
                        onClick={() => setPestana(valor)} onKeyDown={e => cambiarPestanaConTeclado(e, indice)}
                        className={`border-b-2 px-3 py-3 text-sm font-medium focus-visible:outline-offset-[-3px] ${foco} ${pestana === valor ? 'border-[var(--accent-success-ui)] !font-semibold text-[color:var(--accent-success-ui)]' : 'border-transparent text-[color:var(--text-secondary)] hover:bg-[var(--surface-panel-soft)]'}`}>
                        {label}{cantidad != null && <span className="ml-1.5 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px]">{cantidad}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
              {PESTANAS.filter(([valor]) => valor !== pestana).map(([valor]) => (
                <div key={valor} hidden role="tabpanel" id={`expediente-panel-${valor}`} aria-labelledby={`expediente-tab-${valor}`} />
              ))}

              <div role="tabpanel" id={`expediente-panel-${pestana}`} aria-labelledby={`expediente-tab-${pestana}`} tabIndex={0}>
              {pestana !== 'PENDIENTES' && <div className="flex flex-wrap items-end gap-3 border-b border-[var(--surface-border)] px-4 py-2.5">
                <label className="text-xs font-semibold text-slate-400">Periodo
                  <select value={periodoFecha} onChange={(e) => { setPeriodoFecha(e.target.value); setFechaDesde(''); setFechaHasta(''); }} className="input-dark mt-1">
                    <option value="TODOS">Todo el periodo</option>
                    <option value="30_DIAS">Últimos 30 días</option>
                    <option value="PERSONALIZADO">Rango personalizado</option>
                  </select>
                </label>
                {periodoFecha === 'PERSONALIZADO' && <><label className="text-xs font-semibold text-slate-400">Desde
                  <input type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} className="input-dark mt-1" />
                </label>
                <label className="text-xs font-semibold text-slate-400">Hasta
                  <input type="date" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} className="input-dark mt-1" />
                </label></>}
                {pestana === 'ASISTENCIA' && <label className="text-xs font-semibold text-slate-400">Estado
                  <select value={estadoAsistencia} onChange={(e) => setEstadoAsistencia(e.target.value)} className="input-dark mt-1">
                    <option value="TODOS">Todos los estados</option>
                    <option value="PRESENTE">Presentes</option>
                    <option value="FALTA">Faltas</option>
                    <option value="RETARDO">Retardos</option>
                    <option value="JUSTIFICADA">Justificadas</option>
                  </select>
                </label>}
                {(periodoFecha !== 'TODOS' || (pestana === 'ASISTENCIA' && estadoAsistencia !== 'TODOS')) && <button type="button" onClick={() => { setFechaDesde(''); setFechaHasta(''); setPeriodoFecha('TODOS'); if (pestana === 'ASISTENCIA') setEstadoAsistencia('TODOS'); }} className={`mb-1 rounded text-xs font-semibold text-[color:var(--accent-success-ui)] ${foco}`}>Limpiar filtros</button>}
              </div>}

              <div className="p-4 sm:p-5">
                {pestana === 'RESUMEN' && (
                  <div className="space-y-6">
                    <section>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="font-semibold text-white">Seguimientos abiertos</h2>
                          <p className="mt-0.5 text-xs text-slate-500">Acuerdos que debes revisar y reportes que están en manos de Tutoría.</p>
                        </div>
                        {!!pendientes.length && <button onClick={() => setPestana('PENDIENTES')} className="text-xs font-semibold text-emerald-400">Ver todos ({pendientes.length}) →</button>}
                      </div>
                      {!!pendientes.length && (
                        <div className="mb-3 flex flex-wrap gap-2 text-xs">
                          {!!pendientesVencidos.length && <span className="rounded-full bg-red-500/15 px-3 py-1.5 font-semibold text-red-300">{pendientesVencidos.length} vencido{pendientesVencidos.length === 1 ? '' : 's'}</span>}
                          {!!pendientesHoy.length && <span className="rounded-full bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-300">{pendientesHoy.length} para hoy</span>}
                          <span className="rounded-full bg-white/5 px-3 py-1.5 text-slate-400">Tú revisas {acuerdosPorRevisar.length}</span>
                          <span className="rounded-full bg-blue-500/10 px-3 py-1.5 text-blue-300">Tutoría atiende {reportesEnTutoria.length}</span>
                        </div>
                      )}
                      <div className="grid gap-3 lg:grid-cols-3">
                        {pendientesOrdenados.slice(0, 3).map(tarjetaPendiente)}
                        {!pendientes.length && <div className="flex items-start gap-2 rounded-lg border border-[var(--surface-border)] p-3 text-sm text-[color:var(--text-secondary)] lg:col-span-3">
                          <IconoSiga tipo="activo" /><div><p className="font-semibold text-[color:var(--text-primary)]">Sin seguimientos pendientes</p><p className="mt-0.5 text-xs">No tienes acuerdos por revisar ni reportes pendientes de atención por Tutoría.</p></div>
                        </div>}
                      </div>
                    </section>

                    <section className="border-t border-white/10 pt-5">
                      <div className="mb-3">
                        <h2 className="font-semibold text-white">Últimos movimientos</h2>
                      </div>
                      <ol className="divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.02]">
                        {actividadReciente.map((r) => (
                          <li key={r.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <p className="text-xs text-[color:var(--text-secondary)]">{tipos[r.tipo] || r.tipo}{r.estado && <> · <span className="capitalize">{etiquetaEstado(r.estado)}</span></>}</p>
                              <p className="text-sm font-semibold text-[color:var(--text-primary)]">{r.titulo}</p>
                              {r.detalle && <p className="mt-0.5 whitespace-pre-wrap text-xs text-slate-500">{r.detalle}</p>}
                            </div>
                            <time className="shrink-0 text-xs text-slate-500">{fechaTexto(r.creado_en)}</time>
                          </li>
                        ))}
                        {!actividadReciente.length && <li className="px-4 py-3 text-sm text-slate-400">{tieneFiltroTemporal && tieneMovimientos ? 'No hay movimientos en el rango seleccionado.' : 'Aún no hay movimientos registrados.'}</li>}
                      </ol>
                    </section>
                  </div>
                )}
                {pestana === 'ASISTENCIA' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                      <p className="text-xs text-slate-400">{asistenciasFiltradas.length} sesiones{horarioComun && <> · Horario {horarioComun}</>}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => setEstadoAsistencia('FALTA')} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${estadoAsistencia === 'FALTA' ? 'border-red-500/40 bg-red-500/10 text-red-300' : 'border-white/10 text-slate-300'}`}>Ver faltas</button>
                        <button type="button" onClick={() => setEstadoAsistencia('TODOS')} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${estadoAsistencia === 'TODOS' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-white/10 text-slate-300'}`}>Todas</button>
                        <button type="button" onClick={descargarResumenAsistencia} disabled={!asistenciasFiltradas.length || exportandoAsistencia} className={botonPrimario}><IconoSiga tipo="descarga" />{exportandoAsistencia ? 'Generando PDF…' : 'Descargar reporte PDF'}</button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-emerald-500/10 px-3 py-1.5 font-semibold text-emerald-400">{resumenAsistenciaFiltrada.PRESENTE || 0} presentes</span>
                      <span className="rounded-full bg-red-500/10 px-3 py-1.5 font-semibold text-red-400">{resumenAsistenciaFiltrada.FALTA || 0} faltas</span>
                      <span className="rounded-full bg-amber-500/10 px-3 py-1.5 font-semibold text-amber-400">{resumenAsistenciaFiltrada.RETARDO || 0} retardos</span>
                      <span className="rounded-full bg-blue-500/10 px-3 py-1.5 font-semibold text-blue-400">{resumenAsistenciaFiltrada.JUSTIFICADA || 0} justificadas</span>
                      <span className="rounded-full bg-white/5 px-3 py-1.5 text-slate-400">{asistenciasFiltradas.length} sesiones</span>
                    </div>

                    <div className="hidden overflow-hidden rounded-xl border border-white/10 lg:block">
                      <div className={`grid ${mostrarHorarioAsistencia ? 'grid-cols-[150px_120px_120px_minmax(0,1fr)]' : 'grid-cols-[170px_130px_minmax(0,1fr)]'} bg-white/[0.035] px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500`}>
                        <span>Fecha</span>{mostrarHorarioAsistencia && <span>Horario</span>}<span>Estado</span><span>Registro de la sesión</span>
                      </div>
                      <div className="divide-y divide-white/10">
                        {asistenciasVisibles.map((asistencia) => (
                          <div key={asistencia.clase_id || `${asistencia.fecha}-${asistencia.hora_inicio}`} className={`grid ${mostrarHorarioAsistencia ? 'grid-cols-[150px_120px_120px_minmax(0,1fr)]' : 'grid-cols-[170px_130px_minmax(0,1fr)]'} items-start px-4 py-3 text-sm hover:bg-white/[0.025]`}>
                            <span className="font-medium text-slate-300">{fechaTexto(`${asistencia.fecha}T12:00:00`, false)}</span>
                            {mostrarHorarioAsistencia && <span className="text-slate-400">{asistencia.hora_inicio && asistencia.hora_fin ? `${asistencia.hora_inicio}–${asistencia.hora_fin}` : '—'}</span>}
                            <span><span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${asistencia.estado === 'PRESENTE' ? 'bg-emerald-500/10 text-emerald-400' : asistencia.estado === 'FALTA' ? 'bg-red-500/10 text-red-400' : asistencia.estado === 'RETARDO' ? 'bg-amber-500/10 text-amber-400' : 'bg-blue-500/10 text-blue-400'}`}>{asistencia.estado}</span></span>
                            <div className="space-y-1 text-xs text-slate-400">
                              <p><b className="text-slate-300">Tema:</b> {asistencia.tema_impartido || 'Sin tema registrado'}</p>
                              {asistencia.actividades_realizadas && <p><b className="text-slate-300">Actividad:</b> {asistencia.actividades_realizadas}</p>}
                              {asistencia.tarea_asignada && <p><b className="text-slate-300">Trabajo:</b> {asistencia.tarea_asignada}</p>}
                              {asistencia.tema_pendiente && <p><b className="text-amber-300">Para retomar:</b> {asistencia.tema_pendiente}</p>}
                              {asistencia.observacion && <p><b className="text-slate-300">Nota:</b> {asistencia.observacion}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2 lg:hidden">
                      {asistenciasVisibles.map((asistencia) => (
                        <article key={asistencia.clase_id || `${asistencia.fecha}-${asistencia.hora_inicio}`} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div><p className="text-sm font-medium text-slate-300">{fechaTexto(`${asistencia.fecha}T12:00:00`, false)}</p>{mostrarHorarioAsistencia && <p className="mt-0.5 text-xs text-slate-500">{asistencia.hora_inicio && asistencia.hora_fin ? `${asistencia.hora_inicio}–${asistencia.hora_fin}` : 'Horario no disponible'}</p>}</div>
                            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${asistencia.estado === 'PRESENTE' ? 'bg-emerald-500/10 text-emerald-400' : asistencia.estado === 'FALTA' ? 'bg-red-500/10 text-red-400' : asistencia.estado === 'RETARDO' ? 'bg-amber-500/10 text-amber-400' : 'bg-blue-500/10 text-blue-400'}`}>{asistencia.estado}</span>
                          </div>
                          <div className="mt-2 space-y-1 text-xs text-slate-400"><p><b className="text-slate-300">Tema:</b> {asistencia.tema_impartido || 'Sin tema registrado'}</p>{asistencia.actividades_realizadas && <p><b className="text-slate-300">Actividad:</b> {asistencia.actividades_realizadas}</p>}{asistencia.tarea_asignada && <p><b className="text-slate-300">Trabajo:</b> {asistencia.tarea_asignada}</p>}{asistencia.tema_pendiente && <p><b className="text-amber-300">Para retomar:</b> {asistencia.tema_pendiente}</p>}</div>
                          {asistencia.observacion && <p className="mt-2 border-t border-white/10 pt-2 text-xs text-slate-400">{asistencia.observacion}</p>}
                        </article>
                      ))}
                    </div>

                    {!asistenciasFiltradas.length && <div className="rounded-lg border border-[var(--surface-border)] p-3 text-sm text-slate-400">{datos.asistencias.length ? 'No hay sesiones con los filtros seleccionados.' : 'Aún no hay sesiones de asistencia registradas.'}</div>}
                    {asistenciasFiltradas.length > asistenciasPorPagina && (
                      <div className="flex flex-col gap-2 border-t border-white/10 pt-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                        <span>Mostrando {(paginaAsistencia - 1) * asistenciasPorPagina + 1}–{Math.min(paginaAsistencia * asistenciasPorPagina, asistenciasFiltradas.length)} de {asistenciasFiltradas.length}</span>
                        <div className="flex items-center gap-2">
                          <button disabled={paginaAsistencia === 1} onClick={() => setPaginaAsistencia((pagina) => Math.max(1, pagina - 1))} className="rounded-lg border border-white/10 px-3 py-2 font-semibold text-slate-300 disabled:opacity-40">Anterior</button>
                          <span className="px-2">Página {paginaAsistencia} de {totalPaginasAsistencia}</span>
                          <button disabled={paginaAsistencia === totalPaginasAsistencia} onClick={() => setPaginaAsistencia((pagina) => Math.min(totalPaginasAsistencia, pagina + 1))} className="rounded-lg border border-white/10 px-3 py-2 font-semibold text-slate-300 disabled:opacity-40">Siguiente</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {!['RESUMEN', 'ASISTENCIA'].includes(pestana) && (
                  <div className="space-y-3">
                    {pestana === 'PENDIENTES' && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3">
                          <p className="text-sm font-semibold text-amber-200">Acuerdos abiertos · {acuerdosPorRevisar.length}</p>
                          <p className="mt-1 text-xs text-slate-400">Tú registras el resultado cuando llegue la fecha de revisión.</p>
                        </div>
                        <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-3">
                          <p className="text-sm font-semibold text-blue-200">Reportes en Tutoría · {reportesEnTutoria.length}</p>
                          <p className="mt-1 text-xs text-slate-400">El tutor asignado los atiende y cierra; aquí puedes consultar su estado.</p>
                        </div>
                      </div>
                    )}
                    {abiertosPestana.length > 0 && <section aria-label="Registros abiertos" className="space-y-2">
                      <h2 className="text-sm font-semibold">Abiertos · {abiertosPestana.length}</h2>
                      {abiertosPestana.map(tarjetaPendiente)}
                    </section>}
                    {abiertosPestana.length > 0 && registrosPestana.length > 0 && <h2 className="pt-2 text-sm font-semibold">Historial</h2>}
                    {pestana === 'PENDIENTES' ? registrosPestana.map(tarjetaPendiente) : registrosPestana.map(tarjetaRegistro)}
                    {!registrosPestana.length && !abiertosPestana.length && <p className="rounded-lg border border-[var(--surface-border)] p-3 text-sm text-slate-400">{pestana === 'PENDIENTES' ? 'Sin seguimientos pendientes.' : tieneFiltroTemporal && datos.registros.some(r => r.tipo === pestana) ? 'No hay registros de esta sección en el rango seleccionado.' : 'Aún no hay registros en esta sección.'}</p>}
                  </div>
                )}
              </div>
              </div>
            </section>
          </>
        )}
      </div>

      {modalAtencion && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm" onMouseDown={() => !guardandoAtencion && setModalAtencion(null)}>
          <form onSubmit={cerrarSeguimiento} onMouseDown={(e) => e.stopPropagation()} className="glass w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl">
            <header className="flex items-start justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h2 className="font-semibold text-white">Revisar acuerdo</h2>
                <p className="mt-1 text-xs text-slate-400">Registra qué ocurrió y conserva la trazabilidad.</p>
              </div>
              <button type="button" disabled={guardandoAtencion} onClick={() => setModalAtencion(null)} className="text-2xl text-slate-400">×</button>
            </header>
            <div className="space-y-4 p-5">
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-4">
                <p className="text-xs font-bold text-amber-300">{modalAtencion.registro.tipo}</p>
                <p className="mt-1 font-semibold text-white">{modalAtencion.registro.titulo}</p>
                {modalAtencion.registro.detalle && <p className="mt-1 text-sm text-slate-400">{modalAtencion.registro.detalle}</p>}
              </div>
              <label className="block text-sm text-slate-300">
                Resultado del acuerdo *
                <select value={modalAtencion.estado} onChange={(e) => setModalAtencion({ ...modalAtencion, estado: e.target.value })} className="input-dark mt-1">
                  <option value="CUMPLIDO">Cumplido</option>
                  <option value="CUMPLIDO_PARCIAL">Cumplido parcialmente</option>
                  <option value="NO_CUMPLIDO">No cumplido</option>
                  <option value="REPROGRAMADO">Reprogramar seguimiento</option>
                  <option value="CERRADO">Cerrar por otra causa</option>
                </select>
              </label>
              {modalAtencion.estado === 'REPROGRAMADO' && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-sm text-slate-300">Nueva fecha límite *
                  <input required type="date" value={modalAtencion.fecha_limite} onChange={(e) => setModalAtencion({ ...modalAtencion, fecha_limite: e.target.value })} className="input-dark mt-1" />
                </label>
                <label className="text-sm text-slate-300">Nueva revisión *
                  <input required type="date" min={modalAtencion.fecha_limite} value={modalAtencion.fecha_revision} onChange={(e) => setModalAtencion({ ...modalAtencion, fecha_revision: e.target.value })} className="input-dark mt-1" />
                </label>
              </div>}
              <label className="block text-sm text-slate-300">
                Resultado o acuerdo alcanzado *
                <textarea
                  required
                  minLength={3}
                  maxLength={2000}
                  rows={4}
                  autoFocus
                  value={modalAtencion.resultado}
                  onChange={(e) => setModalAtencion({ ...modalAtencion, resultado: e.target.value })}
                  className="input-dark mt-1"
                  placeholder="Ej. Se habló con el estudiante y se acordó revisar su avance el próximo viernes."
                />
              </label>
              <p className="text-xs text-slate-500">El resultado permanecerá en el historial. Reprogramar conserva el acuerdo pendiente con nuevas fechas.</p>
            </div>
            <footer className="flex flex-col-reverse gap-2 border-t border-white/10 px-5 py-4 sm:flex-row sm:justify-end">
              <button type="button" disabled={guardandoAtencion} onClick={() => setModalAtencion(null)} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300">Cancelar</button>
              <button disabled={guardandoAtencion || modalAtencion.resultado.trim().length < 3} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {guardandoAtencion ? 'Guardando…' : 'Guardar resultado'}
              </button>
            </footer>
          </form>
        </div>
      )}

      {modalRegistro && (
        <dialog ref={dialogoRegistro} aria-labelledby="expediente-registro-titulo"
          onCancel={e => { e.preventDefault(); if (!guardando) { dialogoRegistro.current.close(); setModalRegistro(false); } }}
          className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] text-[color:var(--text-primary)] shadow-xl backdrop:bg-slate-950/65">
          <form onSubmit={guardar}>
            <header className="flex items-start justify-between gap-3 border-b border-[var(--surface-border)] px-4 py-3 sm:px-5">
              <div className="min-w-0"><h2 id="expediente-registro-titulo" className="font-semibold">Registrar seguimiento</h2><p className="mt-1 break-words text-xs text-[color:var(--text-secondary)]">{datos.alumno.nombre}</p></div>
              <button type="button" aria-label="Cerrar formulario" disabled={guardando} onClick={() => { dialogoRegistro.current.close(); setModalRegistro(false); }} className={`size-9 shrink-0 rounded-lg text-2xl ${foco}`}>×</button>
            </header>
            <div className="p-4 sm:p-5">
              {errorRegistro && <p role="alert" className="mb-3 rounded-lg border border-red-500/40 p-2 text-sm text-red-300">{errorRegistro}</p>}
              <label className="block text-sm text-slate-300">Tipo de seguimiento
                <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value, calificacion: '', fecha_limite: '', fecha_revision: '' })} className="input-dark mt-1">
                  <option value="OBSERVACION">Nota personal de clase</option>
                  <option value="CALIFICACION">Evaluación / calificación</option>
                  <option value="ACUERDO">Acuerdo con el alumno</option>
                  <option value="TUTORIA">Enviar reporte al tutor del grupo</option>
                </select>
              </label>
              {form.tipo === 'OBSERVACION' && <div className="mt-3 rounded-xl border border-slate-500/20 bg-slate-500/[0.06] p-3 text-xs text-slate-400"><b>Visibilidad: solo para ti.</b> Se guardará en el historial de esta materia, sin alertar ni enviar información al tutor.</div>}
              <label className="mt-3 block text-sm text-slate-300">Título (obligatorio)
                <input required value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="input-dark mt-1" placeholder={form.tipo === 'CALIFICACION' ? 'Ej. Primer parcial' : 'Resumen breve'} />
              </label>
              {form.tipo === 'CALIFICACION' && <label className="mt-3 block text-sm text-slate-300">Calificación (obligatoria)
                <input required type="number" min="0" max="10" step="0.1" value={form.calificacion} onChange={(e) => setForm({ ...form, calificacion: e.target.value })} className="input-dark mt-1" />
                <span className="mt-1 block text-xs text-slate-500">Esta evaluación se mostrará en el expediente como evidencia académica interna; no es necesario adjuntar fotos ni documentos.</span>
              </label>}
              {form.tipo === 'TUTORIA' && (
                <div className="mt-3 space-y-3 rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-3">
                  <p className="text-xs text-blue-200"><b>Reporte formal y trazable.</b> Se enviará al tutor asignado al grupo. Si aún no existe tutor, llegará al Responsable de Tutoría.</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="text-sm text-slate-300">Categoría
                      <select value={form.categoria_reporte} onChange={(e) => setForm({ ...form, categoria_reporte: e.target.value })} className="input-dark mt-1">
                        <option value="ACADEMICO">Académico</option>
                        <option value="ASISTENCIA">Asistencia</option>
                        <option value="CONDUCTA">Conducta</option>
                        <option value="PERSONAL">Personal</option>
                        <option value="OTRO">Otro</option>
                      </select>
                    </label>
                    <label className="text-sm text-slate-300">Prioridad
                      <select value={form.prioridad_reporte} onChange={(e) => setForm({ ...form, prioridad_reporte: e.target.value })} className="input-dark mt-1">
                        <option value="BAJA">Baja</option>
                        <option value="MEDIA">Media</option>
                        <option value="ALTA">Alta</option>
                      </select>
                    </label>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-slate-300">
                    <input type="checkbox" checked={form.confidencial} onChange={(e) => setForm({ ...form, confidencial: e.target.checked })} />
                    Contiene información sensible
                  </label>
                </div>
              )}
              {form.tipo === 'ACUERDO' && <label className="mt-3 block text-sm text-slate-300">Fecha límite del compromiso (obligatoria)
                <input required type="date" value={form.fecha_limite} onChange={(e) => setForm({ ...form, fecha_limite: e.target.value })} className="input-dark mt-1" />
              </label>}
              {['ACUERDO', 'TUTORIA'].includes(form.tipo) && <label className="mt-3 block text-sm text-slate-300">Fecha de revisión (obligatoria)
                <input required type="date" min={form.tipo === 'ACUERDO' ? form.fecha_limite : undefined} value={form.fecha_revision} onChange={(e) => setForm({ ...form, fecha_revision: e.target.value })} className="input-dark mt-1" />
              </label>}
              <label className="mt-3 block text-sm text-slate-300">Detalle (opcional)
                <textarea value={form.detalle} onChange={(e) => setForm({ ...form, detalle: e.target.value })} rows={4} className="input-dark mt-1" placeholder="Evidencia, acción acordada o contexto académico" />
              </label>
            </div>
            <footer className="flex flex-col-reverse gap-2 border-t border-[var(--surface-border)] px-4 py-3 sm:flex-row sm:justify-end sm:px-5">
              <button type="button" disabled={guardando} onClick={() => { dialogoRegistro.current.close(); setModalRegistro(false); }} className={`rounded-lg border border-[var(--surface-border)] px-4 py-2 text-sm ${foco}`}>Cancelar</button>
              <button disabled={guardando} className={botonPrimario}>{guardando ? 'Guardando…' : form.tipo === 'TUTORIA' ? 'Crear y enviar reporte' : form.tipo === 'OBSERVACION' ? 'Guardar nota privada' : 'Guardar'}</button>
            </footer>
          </form>
        </dialog>
      )}
    </AdminLayout>
  );
}
