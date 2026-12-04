import React, { useEffect, useMemo, useRef, useState } from "react";
import { IconoSiga } from "../../components/IconoSiga";
import { useTheme } from "../../context/ThemeContext";
import { formatCarrera, formatNombre } from "../../utils/presentacion";
import { formatDateTimeInMexico, todayISOInMexico } from "../../utils/timezone";

const ESTADOS = {
  SIN_TUTOR: ["Sin tutor", "neutro"],
  ENVIADO: ["Enviado", "ambar"],
  RECIBIDO: ["Visto por el tutor", "ambar"],
  REUNION_SOLICITADA: ["Reunión solicitada", "ambar"],
  EN_SEGUIMIENTO: ["En seguimiento", "azul"],
  CANALIZADO: ["Canalizado a Tutoría", "violeta"],
  ATENDIDO: ["Atendido", "verde"],
  CERRADO: ["Cerrado", "verde"],
  CERRADO_ADMINISTRATIVO: ["Cierre administrativo", "verde"],
  CANCELADO: ["Cancelado", "neutro"],
};
const POR_INICIAR = ["ENVIADO", "RECIBIDO", "REUNION_SOLICITADA"];
const CONCLUIDOS = ["ATENDIDO", "CERRADO", "CERRADO_ADMINISTRATIVO"];
const PRIORIDADES = { ALTA: 0, MEDIA: 1, BAJA: 2 };
const POR_PAGINA = 10;
const INICIALES = { estado: "", texto: "", categoria: "", prioridad: "", tipo: "", desde: "", hasta: "", orden: "recientes" };
const FILTROS = [["", "Todos"], ["atencion", "Requieren atención"], ["seguimiento", "En seguimiento"], ["canalizados", "Canalizados"], ["concluidos", "Concluidos"]];
const COLORES = {
  neutro: ["bg-slate-100 text-slate-700", "bg-slate-700 text-slate-200"],
  ambar: ["bg-amber-100 text-amber-900", "bg-amber-500/15 text-amber-200"],
  azul: ["bg-blue-100 text-blue-900", "bg-blue-500/15 text-blue-200"],
  violeta: ["bg-violet-100 text-violet-900", "bg-violet-500/15 text-violet-200"],
  verde: ["bg-emerald-100 text-emerald-900", "bg-emerald-500/15 text-emerald-200"],
  rojo: ["bg-rose-100 text-rose-900", "bg-rose-500/15 text-rose-200"],
};
const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500";
const BOTON = "min-h-10 rounded-lg px-3 py-2 text-sm font-semibold " + FOCO;
const PRIMARIO = BOTON + " bg-emerald-700 text-white hover:bg-emerald-800";
const TONOS_NUMERO = {
  ambar: ["text-amber-800", "text-amber-200"],
  violeta: ["text-violet-800", "text-violet-200"],
  verde: ["text-emerald-800", "text-emerald-200"],
};
const ICONOS_EVENTO = { registro: "servicio", recepcion: "activo", canalizacion: "prestamo", cierre: "activo" };
const normalizar = valor => String(valor ?? "").trim().normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-MX");
const etiqueta = valor => ({ ACADEMICO: "Académico" }[valor] || formatNombre(String(valor || "").replaceAll("_", " ")));
const fecha = valor => formatDateTimeInMexico(valor, { dateStyle: "medium", timeStyle: "short" });
const prioridad = r => r.prioridad_confirmada ? r.prioridad : "SIN_CONFIRMAR";
const nombrePrioridad = valor => valor === "SIN_CONFIRMAR" ? "Prioridad no confirmada" : `Prioridad ${etiqueta(valor).toLowerCase()}`;
const fechaRegistro = r => {
  if (!r.creado_en) return 0;
  return Date.parse(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(r.creado_en) ? r.creado_en : r.creado_en + "Z") || 0;
};

export function requiereAtencion(r) {
  return POR_INICIAR.includes(r.estado) || r.estado === "EN_SEGUIMIENTO";
}

export function reportesDelPeriodo(reportes, clave) {
  if (!clave) return { reportes, sinPeriodo: 0 };
  let sinPeriodo = 0;
  const seleccionados = reportes.filter(r => {
    const periodo = normalizar(r.grupo_reporte?.periodo || r.periodo);
    if (!periodo) sinPeriodo++;
    return periodo === normalizar(clave);
  });
  return { reportes: seleccionados, sinPeriodo };
}

function coincideEstado(reporte, filtro) {
  switch (filtro) {
    case "atencion": return requiereAtencion(reporte);
    case "seguimiento": return reporte.estado === "EN_SEGUIMIENTO";
    case "canalizados": return reporte.estado === "CANALIZADO";
    case "concluidos": return CONCLUIDOS.includes(reporte.estado);
    default: return true;
  }
}

function consultar(reportes, filtros) {
  const terminos = normalizar(filtros.texto).split(/\s+/).filter(Boolean);
  return reportes.filter(r => {
    if (!coincideEstado(r, filtros.estado)
      || (filtros.categoria && filtros.categoria !== r.categoria)
      || (filtros.prioridad && filtros.prioridad !== prioridad(r))
      || (filtros.tipo && (filtros.tipo === "grupal") !== r.es_reporte_grupal)) return false;
    if (filtros.desde || filtros.hasta) {
      const registro = fechaRegistro(r);
      if (!registro) return false;
      const dia = todayISOInMexico(new Date(registro));
      if ((filtros.desde && dia < filtros.desde) || (filtros.hasta && dia > filtros.hasta)) return false;
    }
    const campos = [r.titulo, r.materia, r.reportado_por];
    if (!r.es_reporte_grupal) campos.push(r.alumno_nombre, r.matricula);
    const texto = normalizar(campos.join(" "));
    return terminos.every(termino => texto.includes(termino));
  }).sort((a, b) => {
    const diferencia = fechaRegistro(b) - fechaRegistro(a) || b.id - a.id;
    if (filtros.orden === "prioridad") {
      return (PRIORIDADES[prioridad(a)] ?? 3) - (PRIORIDADES[prioridad(b)] ?? 3) || diferencia;
    }
    return filtros.orden === "antiguos" ? -diferencia : diferencia;
  });
}

function Campo({ label, children, className = "" }) {
  return <label className={`min-w-0 space-y-1 text-sm font-medium ${className}`}>
    <span className="block">{label}</span>
    {children}
  </label>;
}

function TarjetaReporte({ r, abierto, alternar, claro, superficie, secundario, onEstado, onCerrar, onCanalizar, renderResultado,
  canalizacion, consultarCanalizacion, abrirExpediente, abrirGrupo, errorAccion, accionEnCurso }) {
  const [estado, tono] = ESTADOS[r.estado] || [etiqueta(r.estado), "neutro"];
  const nivel = prioridad(r);
  const tonoPrioridad = { ALTA: "rojo", MEDIA: "ambar" }[nivel] || "neutro";
  const insignia = color => "rounded-full px-2.5 py-1 text-xs font-semibold " + COLORES[color][claro ? 0 : 1];
  const grupo = r.grupo_reporte?.nombre?.split(" · ")[0] || r.grupo;
  const carrera = r.carrera || r.grupo_reporte?.nombre?.split(" · ").slice(1).join(" · ");
  const procesable = requiereAtencion(r);
  const puedeCanalizar = procesable && !r.es_reporte_grupal && r.grupo_tutorado_id && !r.canalizacion_id;
  const acciones = r.acciones_docente || [];
  const eventos = [
    ...(r.creado_en ? [{ id: "registro", label: "Registro del reporte", fecha: r.creado_en, responsable: r.reportado_por }] : []),
    ...(r.recibido_en ? [{ id: "recepcion", label: "Recepción confirmada", fecha: r.recibido_en }] : []),
    ...(r.cerrado_en ? [{ id: "cierre", label: "Cierre registrado", fecha: r.cerrado_en }] : []),
    ...(r.canalizacion_id ? [{ id: "canalizacion", label: "Canalización F-DC-08 registrada", fecha: canalizacion?.fecha_solicitud }] : []),
    ...acciones.flatMap(a => [
      { id: `accion-${a.id}`, label: `Acción docente · ${etiqueta(a.estado)}`, fecha: a.creado_en,
        responsable: [a.solicitada_por && `Solicitó ${a.solicitada_por}`, a.asignada_a && `Asignada a ${a.asignada_a}`, a.fecha_limite && `Límite ${a.fecha_limite}`].filter(Boolean).join(" · "),
        texto: a.instruccion },
      ...(a.atendido_en || a.respuesta ? [{ id: `respuesta-${a.id}`, label: "Respuesta registrada", fecha: a.atendido_en, texto: a.respuesta }] : []),
      ...(a.cancelado_en ? [{ id: `cancelacion-${a.id}`, label: "Cancelación registrada", fecha: a.cancelado_en }] : []),
    ]),
  ].sort((a, b) => (a.fecha ? fechaRegistro({ creado_en: a.fecha }) : Infinity) - (b.fecha ? fechaRegistro({ creado_en: b.fecha }) : Infinity));
  const enlace = `${FOCO} rounded text-xs font-semibold underline underline-offset-4 ${claro ? "text-emerald-800" : "text-emerald-200"}`;
  const panelId = `detalle-reporte-tutoria-${r.id}`;
  const resolucion = useRef(null);
  const [enfocarResolucion, setEnfocarResolucion] = useState(false);
  useEffect(() => {
    if (!abierto || !enfocarResolucion) return;
    resolucion.current?.focus({ preventScroll: true });
    resolucion.current?.scrollIntoView?.({ block: "nearest" });
    setEnfocarResolucion(false);
  }, [abierto, enfocarResolucion]);
  return (
    <article id={`reporte-tutoria-${r.id}`} className={`${superficie} space-y-2.5 rounded-xl border px-4 py-3 sm:px-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {r.categoria && <span className={insignia("neutro")}>{etiqueta(r.categoria)}</span>}
          <span className={insignia(tonoPrioridad)}>{nombrePrioridad(nivel)}</span>
          {r.confidencial && <span className={insignia("neutro")}>Confidencial</span>}
        </div>
        <div className={`flex flex-wrap items-center gap-2 text-xs ${secundario}`}>
          <span className={insignia(tono)}>{estado}</span>
          {r.creado_en && <time dateTime={r.creado_en}>{fecha(r.creado_en)}</time>}
        </div>
      </div>
      <h3 id={`titulo-${panelId}`} className="break-words text-base font-semibold">{r.titulo}</h3>
      <dl className={`grid max-w-[66rem] gap-x-5 gap-y-2 break-words text-sm sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] ${secundario}`}>
        <div>
          <dt className="text-xs">{r.es_reporte_grupal ? "Incidencia grupal" : "Estudiante"}</dt>
          <dd>
            <p className={`font-semibold ${claro ? "text-slate-900" : "text-slate-100"}`}>{r.es_reporte_grupal ? (grupo || "Grupo sin identificar") : formatNombre(r.alumno_nombre || "") || "Sin identificar"}</p>
            <p className="text-xs">{(r.es_reporte_grupal ? [formatCarrera(carrera)] : [r.matricula, grupo, formatCarrera(carrera)]).filter(Boolean).join(" · ")}</p>
            {abrirExpediente && <button type="button" className={`mt-1 ${enlace}`} onClick={abrirExpediente}>Ver expediente del alumno</button>}
            {abrirGrupo && <button type="button" className={`mt-1 ${enlace}`} onClick={abrirGrupo}>Consultar grupo</button>}
          </dd>
        </div>
        <div><dt className="text-xs">Materia</dt><dd className="font-medium">{r.materia || "Sin especificar"}</dd></div>
        <div><dt className="text-xs">Docente que reportó</dt><dd className="font-medium">{r.reportado_por || "Sin identificar"}</dd></div>
      </dl>
      {!abierto && r.detalle && <p className={`line-clamp-3 max-w-[80ch] whitespace-pre-wrap break-words text-sm ${secundario}`}>{r.detalle}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" id={`control-${panelId}`} className={`${BOTON} -ml-2 ${claro ? "text-emerald-800 hover:bg-emerald-50" : "text-emerald-200 hover:bg-emerald-500/10"}`}
          aria-expanded={abierto} aria-controls={panelId} aria-describedby={`titulo-${panelId}`} onClick={alternar}>
          {abierto ? "Ocultar detalle" : r.estado === "EN_SEGUIMIENTO" ? "Continuar seguimiento"
            : POR_INICIAR.includes(r.estado) && r.estado !== "ENVIADO" ? "Atender reporte" : "Ver detalle y seguimiento"} <span aria-hidden="true">{abierto ? "▴" : "▾"}</span>
        </button>
        {!abierto && r.estado === "ENVIADO" && <button type="button" className={PRIMARIO} disabled={accionEnCurso} onClick={() => onEstado(r, "RECIBIDO")}>Confirmar recepción</button>}
        {!abierto && consultarCanalizacion && <button type="button" className={`${BOTON} border border-[var(--surface-border)]`} onClick={consultarCanalizacion}>Consultar canalización</button>}
        {CONCLUIDOS.includes(r.estado) && r.resultado && (
          <button type="button" className={`${BOTON} border border-[var(--surface-border)]`} onClick={() => {
            if (!abierto) alternar();
            setEnfocarResolucion(true);
          }}>Consultar resolución</button>
        )}
      </div>
      {errorAccion && <p role="alert" className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-2 text-sm">{errorAccion}</p>}
      <div id={panelId} hidden={!abierto}>
        {abierto && <div className={`space-y-4 border-t pt-4 ${claro ? "border-slate-200" : "border-slate-700"}`}>
          {r.detalle && <section>
            <h4 className="text-sm font-semibold">Descripción de la situación</h4>
            <p className={`mt-2 max-w-[80ch] whitespace-pre-wrap break-words text-sm leading-relaxed ${secundario}`}>{r.detalle}</p>
          </section>}
          <section>
            <h4 className="text-sm font-semibold">Seguimiento y actuaciones</h4>
            <ol className={`ml-3 mt-2 max-w-[80ch] border-l border-[var(--surface-border)] text-sm ${secundario}`}>
              {eventos.map(evento => <li key={evento.id} className="relative space-y-0.5 pb-3 pl-5 last:pb-0">
                <span className={`absolute -left-3 top-0 grid size-6 place-items-center rounded-full ${COLORES[evento.id === "canalizacion" ? "violeta" : evento.id === "cierre" ? "verde" : "neutro"][claro ? 0 : 1]}`}>
                  <IconoSiga tipo={ICONOS_EVENTO[evento.id] || "actualizar"} />
                </span>
                <p className="font-semibold">{evento.label}</p>
                {evento.fecha && <time className="block text-xs" dateTime={evento.fecha}>{fecha(evento.fecha)}</time>}
                {evento.responsable && <p className="text-xs">{evento.responsable}</p>}
                {evento.texto && <p className="whitespace-pre-wrap break-words">{evento.texto}</p>}
                {evento.id === "canalizacion" && consultarCanalizacion && <button type="button" className={enlace} onClick={consultarCanalizacion}>Consultar canalización</button>}
                {evento.id === "canalizacion" && !consultarCanalizacion && <p className="text-xs">Canalización no disponible para consulta.</p>}
              </li>)}
            </ol>
            {r.resultado && <div ref={resolucion} tabIndex={-1} className={`rounded-xl ${FOCO}`}>{renderResultado(r.resultado)}</div>}
          </section>
          {procesable && <div>
            <h4 className="mb-2 text-sm font-semibold">Acciones disponibles</h4>
            <div className="flex flex-wrap gap-2">
              {r.estado === "ENVIADO" && <button type="button" className={PRIMARIO} disabled={accionEnCurso} onClick={() => onEstado(r, "RECIBIDO")}>Confirmar recepción</button>}
              {POR_INICIAR.includes(r.estado) && <button type="button" className={`${BOTON} border border-current`} disabled={accionEnCurso} onClick={() => onEstado(r, "EN_SEGUIMIENTO")}>Iniciar seguimiento</button>}
              {!r.acciones_docente_pendientes && <button type="button" className={r.estado === "EN_SEGUIMIENTO" ? PRIMARIO : `${BOTON} border border-current`} onClick={() => onCerrar(r)}>Resolver y cerrar</button>}
              {puedeCanalizar && <button type="button" className={`${BOTON} border border-current`} onClick={() => onCanalizar(r)}>Canalizar a Tutoría (F-DC-08)</button>}
            </div>
            {!!r.acciones_docente_pendientes && <p className={`mt-2 text-sm ${secundario}`}>El cierre está disponible cuando se atiendan las acciones pendientes del docente.</p>}
          </div>}
        </div>}
      </div>
    </article>
  );
}

export default function ReportesRecibidos({ reportes, sinPeriodo, estadoConsulta, onReintentar,
  canalizaciones = [], grupos = [], alumnos = [], onAbrirCanalizacion, onAbrirExpediente, onAbrirGrupo,
  retorno, onRestaurado, activo = true, errorAccion, accionEnCurso, ...acciones }) {
  const { theme } = useTheme();
  const claro = theme.isLight;
  const superficie = claro ? "border-slate-200 bg-white" : "border-slate-700 bg-slate-800/60";
  const secundario = claro ? "text-slate-600" : "text-slate-300";
  const control = `min-h-10 w-full rounded-lg border px-3 py-2 text-sm ${superficie} ${FOCO}`;
  const [filtros, setFiltros] = useState(() => retorno?.filtros || INICIALES);
  const [pagina, setPagina] = useState(() => retorno?.pagina || 1);
  const [expandidos, setExpandidos] = useState(() => new Set(retorno?.expandidos));
  const [masFiltros, setMasFiltros] = useState(() => Boolean(retorno?.masFiltros));
  const bandeja = useRef(null);
  function guardarConsulta(reporteId) {
    return { filtros, pagina: actual, expandidos: [...expandidos], masFiltros, reporteId,
      desplazamiento: bandeja.current?.closest("main")?.scrollTop || 0 };
  }
  useEffect(() => {
    if (!retorno || !activo || estadoConsulta !== "listo") return;
    const panel = bandeja.current;
    const principal = panel?.closest("main");
    if (principal) principal.scrollTop = retorno.desplazamiento;
    panel?.querySelector(`[id="control-detalle-reporte-tutoria-${Number(retorno.reporteId)}"]`)?.focus({ preventScroll: true });
    onRestaurado?.();
  }, [retorno, activo, estadoConsulta, onRestaurado]);
  const resultados = useMemo(() => consultar(reportes, filtros), [reportes, filtros]);
  const categorias = useMemo(() => [...new Set(reportes.map(r => r.categoria).filter(Boolean))].sort(), [reportes]);
  const totales = useMemo(() => FILTROS.map(([id]) => reportes.filter(r => coincideEstado(r, id)).length), [reportes]);
  const paginas = Math.max(1, Math.ceil(resultados.length / POR_PAGINA));
  const actual = Math.min(pagina, paginas);
  const visibles = resultados.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA);
  const todosAbiertos = visibles.length > 0 && visibles.every(r => expandidos.has(r.id));
  const cambiar = (campo, valor) => {
    setFiltros(anteriores => ({ ...anteriores, [campo]: valor }));
    setPagina(1);
  };
  const limpiar = () => { setFiltros(INICIALES); setPagina(1); };
  const alternar = (items, abrir) => setExpandidos(anteriores => {
    const siguientes = new Set(anteriores);
    items.forEach(r => abrir ? siguientes.add(r.id) : siguientes.delete(r.id));
    return siguientes;
  });
  const rangoInvalido = filtros.desde && filtros.hasta && filtros.desde > filtros.hasta;
  const adicionalesActivos = ["categoria", "prioridad", "tipo", "desde", "hasta"].filter(campo => filtros[campo]).length;
  return (
    <section ref={bandeja} aria-label="Bandeja de reportes recibidos" className={`mx-auto w-full min-w-0 max-w-[1360px] space-y-3 ${claro ? "text-slate-900" : "text-slate-100"}`}>
      {estadoConsulta === "cargando" && <p role="status" className={`${superficie} rounded-xl border p-4`}>Cargando reportes…</p>}
      {estadoConsulta === "error" && <div className={`${superficie} flex flex-wrap items-center gap-3 rounded-xl border p-4`}>
        <p role="alert">No se pudieron consultar los reportes recibidos.</p>
        <button type="button" className={PRIMARIO} onClick={onReintentar}>Reintentar</button>
      </div>}
      <div hidden={estadoConsulta !== "listo"} className="space-y-3">
        <div role="group" aria-label="Indicadores y acceso rápido a filtros" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--surface-border)] lg:grid-cols-4">
          {[[0, "Reportes recibidos", "neutro"], [1, "Requieren atención", "ambar"], [3, "Canalizados", "violeta"], [4, "Concluidos", "verde"]].map(([indice, label, tono]) => {
            const id = FILTROS[indice][0];
            return <button type="button" key={id} aria-pressed={filtros.estado === id} aria-label={`Filtrar por ${label.toLowerCase()}, ${totales[indice]}`}
              onClick={() => cambiar("estado", id)} className={`min-w-0 border-b-2 px-3 py-2 text-left hover:brightness-95 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-500 sm:px-4 ${claro ? "bg-white" : "bg-slate-900"} ${filtros.estado === id ? "border-emerald-600" : "border-transparent"}`}>
              <span className={`block text-sm ${secundario}`}>{label}</span>
              <span className={`mt-0.5 inline-block text-2xl font-semibold tabular-nums ${totales[indice] ? TONOS_NUMERO[tono]?.[claro ? 0 : 1] || "" : ""}`}>{totales[indice]}</span>
              {indice === 1 && totales[2] > 0 && <span className={`ml-2 text-xs ${secundario}`}>{totales[2]} en seguimiento</span>}
            </button>;
          })}
        </div>
        {sinPeriodo > 0 && <p className={`text-sm ${secundario}`}>Reportes sin periodo identificado fuera del recuento: {sinPeriodo}.</p>}
        {reportes.length > 0 && <div className={`${superficie} space-y-2 rounded-xl border p-3`}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
            {FILTROS.map(([id, label]) => <button key={id} type="button" aria-pressed={filtros.estado === id}
              className={filtros.estado === id ? PRIMARIO : `${BOTON} ${superficie} border`}
              onClick={() => cambiar("estado", id)}>{label}</button>)}
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,auto)]">
            <Campo label="Buscar reportes">
              <input type="search" className={control} placeholder="Estudiante, matrícula, materia, asunto o docente" value={filtros.texto} onChange={e => cambiar("texto", e.target.value)} />
            </Campo>
            <Campo label="Ordenar por">
              <select className={control} value={filtros.orden} onChange={e => cambiar("orden", e.target.value)}>
                <option value="recientes">Más recientes</option><option value="antiguos">Más antiguos</option><option value="prioridad">Prioridad</option>
              </select>
            </Campo>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[var(--surface-border)] pt-1">
            <p role="status" className={`text-sm ${secundario}`}>Mostrando {visibles.length} de {reportes.length} reportes{paginas > 1 && ` · ${resultados.length} coinciden`}</p>
            <div className="flex flex-wrap gap-1">
              <button type="button" aria-expanded={masFiltros} aria-controls="filtros-adicionales-reportes" className={BOTON} onClick={() => setMasFiltros(!masFiltros)}>
                Más filtros{adicionalesActivos > 0 && ` (${adicionalesActivos} activos)`} <span aria-hidden="true">{masFiltros ? "▴" : "▾"}</span>
              </button>
              {Object.keys(filtros).some(campo => filtros[campo] !== INICIALES[campo]) && <button type="button" className={BOTON} onClick={limpiar}>Restablecer consulta</button>}
              {visibles.length > 1 && <button type="button" className={`${BOTON} ${superficie} border`} onClick={() => alternar(visibles, !todosAbiertos)}>
                {todosAbiertos ? "Contraer todos" : "Expandir todos"}{paginas > 1 && " en esta página"}
              </button>}
            </div>
          </div>
          <div id="filtros-adicionales-reportes" hidden={!masFiltros}>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                ["categoria", "Categoría", categorias.map(c => [c, etiqueta(c)])],
                ["prioridad", "Prioridad", [...Object.keys(PRIORIDADES), "SIN_CONFIRMAR"].map(p => [p, nombrePrioridad(p)])],
                ["tipo", "Tipo de reporte", [["individual", "Individual"], ["grupal", "Grupal"]]],
              ].map(([id, label, opciones]) => <Campo key={id} label={label}>
                <select className={control} value={filtros[id]} onChange={e => cambiar(id, e.target.value)}>
                  <option value="">Cualquiera</option>
                  {opciones.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
                </select>
              </Campo>)}
              {[["desde", "Desde"], ["hasta", "Hasta"]].map(([id, label]) => <Campo key={id} label={label}>
                <input type="date" className={control} value={filtros[id]} onChange={e => cambiar(id, e.target.value)} aria-invalid={Boolean(rangoInvalido)} />
              </Campo>)}
            </div>
          </div>
          {rangoInvalido && <p role="alert">La fecha final debe ser igual o posterior a la inicial.</p>}
        </div>}
        {visibles.length === 0 && <p className={`${superficie} rounded-xl border p-5 text-sm`}>
          {reportes.length === 0 ? "No hay reportes recibidos en esta consulta."
            : filtros.estado === "atencion" && totales[1] === 0 ? "No hay reportes que requieran atención."
              : "No hay reportes que coincidan con los filtros."}
        </p>}
        {visibles.map(r => {
          const canalizacion = canalizaciones.find(c => c.id === r.canalizacion_id);
          const grupo = grupos.find(g => g.id === r.grupo_tutorado_id);
          const alumno = !r.es_reporte_grupal && alumnos.find(a => a.id === r.alumno_id);
          return <TarjetaReporte key={r.id} r={r} abierto={expandidos.has(r.id)}
            alternar={() => alternar([r], !expandidos.has(r.id))} claro={claro} superficie={superficie} secundario={secundario}
            canalizacion={canalizacion} consultarCanalizacion={canalizacion && onAbrirCanalizacion ? () => onAbrirCanalizacion(canalizacion.id, guardarConsulta(r.id)) : undefined}
            errorAccion={errorAccion?.id === r.id ? errorAccion.texto : null} accionEnCurso={accionEnCurso === r.id}
            abrirGrupo={r.es_reporte_grupal && grupo && onAbrirGrupo ? () => onAbrirGrupo(grupo) : undefined}
            abrirExpediente={alumno && onAbrirExpediente ? () => onAbrirExpediente(alumno.id, guardarConsulta(r.id)) : undefined} {...acciones} />;
        })}
        {paginas > 1 && <nav aria-label="Paginación de reportes" className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" className={`${BOTON} ${superficie} border disabled:opacity-50`} disabled={actual === 1} onClick={() => setPagina(actual - 1)}>Anterior</button>
          <span className="text-sm" aria-live="polite">Página {actual} de {paginas}</span>
          <button type="button" className={`${BOTON} ${superficie} border disabled:opacity-50`} disabled={actual === paginas} onClick={() => setPagina(actual + 1)}>Siguiente</button>
        </nav>}
      </div>
    </section>
  );
}
