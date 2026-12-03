import { formatDateInMexico, todayISOInMexico } from "../../utils/timezone";
import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import api from "../../hooks/useApi";
import { useToast } from "../../context/ToastContext";
import { useTheme } from "../../context/ThemeContext";
import AdminLayout from "../../components/AdminLayout";
import { IconoSiga } from "../../components/IconoSiga";
import MiGrupoTutorados from "./MiGrupoTutorados";
import SelectDark from "../../components/SelectDark";
import RegistroSesionTutoria from "./RegistroSesionTutoria";
import { formatCarrera, formatNombre } from "../../utils/presentacion";

// ─── Constantes ───────────────────────────────────────────────────────────────
const toTitleCase = formatNombre;

function formatoTextoReporte(valor) {
  const texto = String(valor || "").trim();
  if (!/[A-ZÁÉÍÓÚÜÑ]/u.test(texto) || /[a-záéíóúüñ]/u.test(texto)) return texto;
  const codigos = new Map();
  let indice = 0;
  const protegido = texto.replace(/\b(?:UTC\d+[A-Z]?|F-DC-\d+|UTECAN|SIGA|PIT)\b/gi, token => {
    const clave = `zzcodigoprotegido${indice++}zz`;
    codigos.set(clave, token);
    return clave;
  });
  let legible = protegido.toLocaleLowerCase("es-MX")
    .replace(/(^|[.!?]\s+)([a-záéíóúüñ])/gu, (_, separador, letra) => separador + letra.toLocaleUpperCase("es-MX"));
  for (const [clave, codigo] of codigos) legible = legible.replaceAll(clave, codigo);
  return legible;
}

const necesitaExpandirTexto = valor => String(valor || "").length > 180 || String(valor || "").split(/\r?\n/).length > 3;

const ESTADO_CAN = {
  PENDIENTE:      { label: "Pendiente de atención",      cls: "text-red-400" },
  EN_SEGUIMIENTO: { label: "Seguimiento abierto", cls: "text-amber-400" },
  ATENDIDA:       { label: "Atendida · sin pendientes",       cls: "text-emerald-400" },
};
const ESTADO_REPORTE = {
  SIN_TUTOR: "Sin tutor", ENVIADO: "Enviado", RECIBIDO: "Visto por el tutor",
  REUNION_SOLICITADA: "Reunión solicitada",
  EN_SEGUIMIENTO: "En seguimiento", CANALIZADO: "Canalizado a Tutoría", ATENDIDO: "Atendido",
  CERRADO: "Cerrado", CERRADO_ADMINISTRATIVO: "Cierre administrativo",
};

function seccionesResultado(texto) {
  const valor = String(texto || '').replace(/^\s*Resultado\s*:\s*/i, '').trim();
  const patron = /\b(Objetivo(?: de (?:la )?intervención)?|Seguimiento)\s*:/gi;
  const coincidencias = [...valor.matchAll(patron)];
  if (!coincidencias.length) return [{ titulo: 'Resultado de la atención', texto: valor }];

  const partes = [];
  const inicial = valor.slice(0, coincidencias[0].index).trim();
  if (inicial) partes.push({ titulo: 'Resultado de la atención', texto: inicial });
  coincidencias.forEach((coincidencia, indice) => {
    const inicio = coincidencia.index + coincidencia[0].length;
    const fin = coincidencias[indice + 1]?.index ?? valor.length;
    const contenido = valor.slice(inicio, fin).trim();
    if (contenido) {
      const titulo = /^Objetivo/i.test(coincidencia[1]) ? 'Objetivo de la intervención' : 'Seguimiento';
      partes.push({ titulo, texto: contenido });
    }
  });
  return partes.length ? partes : [{ titulo: 'Resultado de la atención', texto: valor }];
}

function ResultadoAtencion({ texto }) {
  const { themeKey } = useTheme();
  const isDay = themeKey === 'day';
  const secciones = seccionesResultado(texto);
  return (
    <section className={`mt-5 max-w-[80ch] rounded-xl border p-4 sm:p-5 ${isDay ? 'border-emerald-200 bg-emerald-50/80' : 'border-emerald-500/20 bg-emerald-500/[0.07]'}`} aria-label="Resultado de la atención">
      <div className="space-y-5">
        {secciones.map((seccion, indice) => (
          <div key={`${seccion.titulo}-${indice}`} className={indice ? `border-t pt-4 ${isDay ? 'border-emerald-200' : 'border-emerald-500/15'}` : ''}>
            <h4 className={`text-sm font-semibold ${isDay ? 'text-emerald-800' : 'text-emerald-300'}`}>{seccion.titulo}</h4>
            <p className={`mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed ${isDay ? 'text-slate-700' : 'text-slate-200'}`}>{formatoTextoReporte(seccion.texto)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const CATEGORIAS_F09 = {
  BAJA: "🚪 Baja escolar", VULNERABILIDAD_ACADEMICA: "📚 Vulnerabilidad académica",
  APOYO_PSICOPEDAGOGICO: "🧠 Apoyo psicopedagógico", VULNERABILIDAD_ECONOMICA: "💰 Vulnerabilidad económica",
  PADRE_MADRE: "👨‍👩‍👧 Padre/Madre de familia", EMBARAZADA: "🤰 Embarazada",
  ADICCIONES: "⚠️ Adicciones", ENFERMEDAD: "🏥 Enfermedad diagnosticada", TRABAJA: "💼 Trabaja",
};

// ─── Modal Nueva Canalización (F-DC-08) ───────────────────────────────────────
function ModalCanalizar({ alumnos, grupoId, alumnoInicial, onClose, onGuardado }) {
  const { toast: showToast } = useToast();
  const [alumnoId, setAlumnoId] = useState(alumnoInicial || alumnos[0]?.id || "");
  const [tipos, setTipos] = useState({ tipo_psicologico: false, tipo_pedagogico: false, tipo_personal: false, tipo_medico: false });
  const [modalidad, setModalidad] = useState("INDIVIDUAL");
  const [motivo, setMotivo] = useState("");
  const [loading, setLoading] = useState(false);

  const toggle = k => setTipos(t => ({ ...t, [k]: !t[k] }));

  const submit = async () => {
    if (!motivo.trim()) { showToast("El motivo es requerido", "error"); return; }
    setLoading(true);
    try {
      await api.post("/tutoria/canalizaciones", {
        alumno_id: Number(alumnoId), grupo_tutorado_id: grupoId,
        ...tipos, modalidad, motivo,
      });
      showToast("Canalización F-DC-08 registrada", "success");
      onGuardado();
    } catch (e) {
      showToast(e.response?.data?.detail || "Error al canalizar", "error");
    } finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-white">🔔 Nueva Canalización (F-DC-08)</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-xl">✕</button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Alumno *</label>
            <SelectDark
              value={alumnoId}
              onChange={setAlumnoId}
              options={alumnos.map(a => ({
                value: a.id,
                label: toTitleCase(a.nombre),
                sublabel: a.matricula,
              }))}
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-2 block">Tipo de atención</label>
            <div className="flex gap-4">
              {[["tipo_psicologico","Psicológico"],["tipo_pedagogico","Pedagógico"],["tipo_personal","Personal"],["tipo_medico","🏥 Médico"]].map(([k, l]) => (
                <label key={k} className={`flex items-center gap-1.5 text-sm cursor-pointer ${k === "tipo_medico" ? "text-rose-300" : "text-slate-300"}`}>
                  <input type="checkbox" checked={tipos[k]} onChange={() => toggle(k)}
                    className={k === "tipo_medico" ? "accent-rose-500" : "accent-blue-500"} /> {l}
                </label>
              ))}
            </div>
            {tipos.tipo_medico && (
              <p className="text-xs text-rose-300 bg-rose-900/20 border border-rose-700/30 rounded-lg px-3 py-2 mt-2">
                🏥 Esta canalización aparecerá como pendiente en el panel del médico para que la atienda directamente.
              </p>
            )}
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Modalidad</label>
            <SelectDark
              value={modalidad}
              onChange={setModalidad}
              options={[
                { value: 'INDIVIDUAL', label: 'Individual' },
                { value: 'GRUPAL',     label: 'Grupal'     },
              ]}
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Motivo de canalización *</label>
            <textarea rows={3} value={motivo} onChange={e => setMotivo(e.target.value)}
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm resize-none"
              placeholder="Describe el motivo que fundamenta la canalización…" />
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <button onClick={onClose} className="btn-ghost px-4 py-2 text-sm">Cancelar</button>
          <button onClick={submit} disabled={loading} className="btn-blue px-5 py-2 text-sm">
            {loading ? "Enviando…" : "Registrar canalización"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Informe Bimestral (F-DC-09) ─────────────────────────────────────────────
function InformeBimestral({ grupo }) {
  const { toast: showToast } = useToast();
  const [bimestre, setBimestre] = useState(1);
  const [informe, setInforme] = useState(null);
  const [textos, setTextos] = useState({ principal_problematica: "", sugerencias: "" });
  const [loading, setLoading] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/tutoria/grupos/${grupo.id}/informe/${bimestre}`);
      setInforme(data);
      setTextos({ principal_problematica: data.principal_problematica || "", sugerencias: data.sugerencias || "" });
    } catch { showToast("Error al cargar informe", "error"); }
    finally { setLoading(false); }
  }, [grupo.id, bimestre]);

  useEffect(() => { cargar(); }, [cargar]);

  const guardarTextos = async () => {
    setGuardando(true);
    try {
      await api.put(`/tutoria/informes/${informe.id}/textos`, textos);
      showToast("Borrador guardado", "success");
    } catch { showToast("Error al guardar", "error"); }
    finally { setGuardando(false); }
  };

  const enviar = async () => {
    try {
      await api.post(`/tutoria/informes/${informe.id}/enviar`);
      showToast("Informe F-DC-09 enviado al responsable de tutoría", "success");
      cargar();
    } catch (e) { showToast(e.response?.data?.detail || "Error al enviar", "error"); }
  };

  const exportarPDF = async () => {
    try {
      const resp = await api.get(`/tutoria/informes/${informe.id}/pdf`, { responseType: "blob" });
      const url  = URL.createObjectURL(new Blob([resp.data], { type: "application/pdf" }));
      const a    = document.createElement("a");
      a.href     = url;
      a.download = `F-DC-09_${informe.periodo}_B${informe.bimestre}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { showToast("Error al generar el PDF", "error"); }
  };

  if (loading) return <p className="text-slate-400 text-sm py-8 text-center">Cargando informe…</p>;
  if (!informe) return null;

  const ESTADO_COLOR = { BORRADOR: "text-slate-400", ENVIADO: "text-blue-400", RECIBIDO: "text-emerald-400" };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex gap-2">
          {[1, 2].map(b => (
            <button key={b} onClick={() => setBimestre(b)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                bimestre === b ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-400 hover:text-white"
              }`}>
              Bimestre {b}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {informe.documento_codigo && (
            <span className="text-xs text-slate-500">{informe.documento_codigo} v{informe.documento_version}</span>
          )}
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
            informe.estado === 'BORRADOR'
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              : informe.estado === 'ENVIADO'
              ? 'border-blue-500/40 bg-blue-500/10 text-blue-300'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
          }`}>{informe.estado}</span>
          <button onClick={exportarPDF}
            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-xs text-white font-medium">
            📥 Exportar F-DC-09
          </button>
          {informe.estado === "BORRADOR" && (
            <button onClick={enviar}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs text-white font-medium">
              📤 Enviar al responsable
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {[
          [informe.matricula_inicial, "Matrícula inicial (B1)"],
          [informe.matricula_final, "Matrícula actual (B2)"],
        ].map(([v, l]) => (
          <div key={l} className="bg-slate-800/60 border border-slate-700 rounded-xl p-3 text-center">
            <p className="text-xl font-bold text-white">{v}</p>
            <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>{l}</p>
          </div>
        ))}
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-3">
          <p className="text-xs mb-1" style={{ color: '#9CA3AF' }}>Sesiones por mes</p>
          <div className="flex gap-2 justify-between">
            {[informe.sesiones_mes1, informe.sesiones_mes2, informe.sesiones_mes3, informe.sesiones_mes4].map((n, i) => (
              <div key={i} className="text-center">
                <p className={`text-lg font-bold ${n > 0 ? 'text-white' : 'text-slate-600'}`}>{n}</p>
                <p className="text-xs" style={{ color: '#6B7280' }}>Mes {i + 1}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {informe.detalles_auto?.length > 0 && (
        <div>
          <p className="text-sm font-medium text-white mb-2">📊 Categorías detectadas del perfil socioeconómico</p>
          <div className="space-y-2">
            {Object.entries(
              informe.detalles_auto.reduce((acc, d) => {
                if (!acc[d.categoria]) acc[d.categoria] = [];
                acc[d.categoria].push(d);
                return acc;
              }, {})
            ).map(([cat, items]) => (
              <div key={cat} className="bg-slate-800/40 border border-slate-700/40 rounded-xl p-3">
                <p className="text-xs font-medium text-slate-300 mb-1">{CATEGORIAS_F09[cat] || cat}</p>
                {items.map((item, i) => (
                  <p key={i} className="text-xs text-slate-400">
                    · {item.alumno} ({item.matricula}){item.detalle ? ` — ${item.detalle}` : ""}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        {[
          ["principal_problematica", "Principal problemática del grupo observada", "Describe la principal problemática observada…"],
          ["sugerencias", "Sugerencias para trabajo individual/grupal", "Estrategias sugeridas para el siguiente bimestre…"],
        ].map(([key, label, ph]) => (
          <div key={key}>
            <label className="text-sm font-medium text-white mb-1 block">{label}</label>
            <textarea rows={3} value={textos[key]}
              onChange={e => setTextos(t => ({ ...t, [key]: e.target.value }))}
              disabled={informe.estado !== "BORRADOR"}
              className="w-full bg-slate-900/60 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm resize-none placeholder-slate-500 focus:outline-none focus:border-blue-500/60 disabled:opacity-50"
              placeholder={ph} />
          </div>
        ))}
        {informe.estado === "BORRADOR" && (
          <button onClick={guardarTextos} disabled={guardando}
            className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-sm text-white disabled:opacity-50">
            {guardando ? "Guardando…" : "💾 Guardar borrador"}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Tab: Agenda ("Lo que debo hacer") ───────────────────────────────────────
function TabAgenda({ pendientes, grupos, onRegistrarSesion, onCanalizar }) {
  if (!pendientes) return <p className="text-slate-400 text-sm text-center py-12">Cargando agenda…</p>;

  const { sesiones_vencidas = [], sesiones_proximas = [],
          alumnos_riesgo = [], canalizaciones_pendientes = [],
          informes_borrador = [], informes_en_curso = [], resumen = {} } = pendientes;

  const todo = sesiones_vencidas.length + alumnos_riesgo.length +
               sesiones_proximas.length + canalizaciones_pendientes.length +
               informes_borrador.length;

  if (todo === 0) return <div className="space-y-4 py-8">
    <div className="text-center py-8">
      <p className="text-emerald-500 text-2xl font-bold">✓</p>
      <p className="text-white font-semibold text-lg">Todo al día</p>
      <p className="text-slate-400 text-sm mt-1">No tienes pendientes urgentes esta semana.</p>
    </div>
    {informes_en_curso.map(inf => <div key={inf.informe_id} className="rounded-xl border border-blue-500/25 bg-blue-500/[0.07] p-4">
      <p className="text-sm font-semibold text-blue-300">Bimestre {inf.bimestre} en curso</p>
      <p className="mt-1 text-sm text-slate-300">{inf.grupo_label} · el F-DC-09 todavía no está pendiente.</p>
      {inf.fecha_cierre && <p className="mt-1 text-xs text-slate-500">Disponible para revisión al cierre del {new Date(`${inf.fecha_cierre}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}.</p>}
    </div>)}
  </div>;

  const Section = ({ emoji, title, color, children }) => (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span>{emoji}</span>
        <h3 className={`text-sm font-semibold ${color}`}>{title}</h3>
      </div>
      {children}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Resumen rápido */}
      <div className="flex gap-3">
        {resumen.urgente > 0 && (
          <div className="flex-1 bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-red-400">{resumen.urgente}</p>
            <p className="text-xs text-red-300 mt-0.5">Urgente</p>
          </div>
        )}
        {resumen.pendiente > 0 && (
          <div className="flex-1 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-amber-400">{resumen.pendiente}</p>
            <p className="text-xs text-amber-300 mt-0.5">Pendiente</p>
          </div>
        )}
      </div>

      {/* Sesiones vencidas */}
      {sesiones_vencidas.length > 0 && (
        <Section emoji="🚨" title="Sesiones programadas vencidas" color="text-red-400">
          {sesiones_vencidas.map(s => (
            <div key={s.id} className="bg-red-900/10 border border-red-500/30 rounded-xl p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-white font-medium">{s.grupo_label}</p>
                <p className="text-xs text-red-300">
                  Programada: {formatDateInMexico(s.fecha_programada)}
                  {s.dias_atraso > 0 && <span className="ml-2 font-semibold">· {s.dias_atraso} días de atraso</span>}
                </p>
                {s.objetivo && <p className="text-xs text-slate-400 mt-0.5">{s.objetivo}</p>}
              </div>
              <button onClick={() => onRegistrarSesion(s.grupo_id)}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs text-white font-medium">
                📋 Registrar
              </button>
            </div>
          ))}
        </Section>
      )}

      {/* Alumnos de riesgo sin seguimiento */}
      {alumnos_riesgo.length > 0 && (
        <Section emoji="🔴" title="Alumnos con vulnerabilidad alta sin seguimiento" color="text-red-400">
          <p className="text-xs text-slate-500">El Responsable de Tutoría asignará el estado de seguimiento; tú puedes canalizarlos si lo ves necesario.</p>
          {alumnos_riesgo.map(a => (
            <div key={a.alumno_id} className="bg-red-900/10 border border-red-500/30 rounded-xl p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-white font-medium">{a.nombre}</p>
                <p className="text-xs text-slate-400">{a.matricula} · {a.grupo_label}</p>
              </div>
              <button onClick={() => onCanalizar()}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-xs text-white font-medium">
                🔔 Canalizar
              </button>
            </div>
          ))}
        </Section>
      )}

      {/* Sesiones próximas */}
      {sesiones_proximas.length > 0 && (
        <Section emoji="📅" title="Sesiones programadas esta semana" color="text-blue-400">
          {sesiones_proximas.map(s => (
            <div key={s.id} className="bg-blue-900/10 border border-blue-500/30 rounded-xl p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-white font-medium">{s.grupo_label}</p>
                <p className="text-xs text-blue-300">
                  {formatDateInMexico(s.fecha_programada, { weekday: "long", day: "numeric", month: "long" })}
                  <span className="ml-2 text-slate-400">· {s.tipo_sesion}</span>
                </p>
                {s.objetivo && <p className="text-xs text-slate-400 mt-0.5">{s.objetivo}</p>}
              </div>
              <button onClick={() => onRegistrarSesion(s.grupo_id)}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs text-white font-medium">
                📋 Registrar
              </button>
            </div>
          ))}
        </Section>
      )}

      {/* Canalizaciones sin movimiento */}
      {canalizaciones_pendientes.length > 0 && (
        <Section emoji="🔔" title="Canalizaciones sin respuesta (≥5 días)" color="text-amber-400">
          {canalizaciones_pendientes.map(c => (
            <div key={c.can_id} className="bg-amber-900/10 border border-amber-500/30 rounded-xl p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm text-white font-medium">{c.alumno_nombre}
                    <span className="text-slate-400 text-xs ml-1">({c.alumno_matricula})</span>
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{c.motivo_corto}</p>
                  {c.tipos?.length > 0 && (
                    <div className="flex gap-1 mt-1 flex-wrap">
                      {c.tipos.map(t => (
                        <span key={t} className="text-xs px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300">{t}</span>
                      ))}
                    </div>
                  )}
                </div>
                <span className="shrink-0 text-xs text-amber-400 font-medium">{c.dias}d</span>
              </div>
            </div>
          ))}
          <p className="text-xs text-slate-500 mt-1">El Responsable de Tutoría es quien atiende las canalizaciones.</p>
        </Section>
      )}

      {/* Informes en borrador */}
      {informes_borrador.length > 0 && (
        <Section emoji="📋" title="Informes F-DC-09 pendientes de envío" color="text-slate-300">
          {informes_borrador.map(inf => (
            <div key={inf.informe_id} className="bg-slate-800/60 border border-slate-600/40 rounded-xl p-3">
              <p className="text-sm text-white font-medium">{inf.grupo_label}</p>
              <p className="text-xs text-slate-400">{inf.periodo} · Bimestre {inf.bimestre}</p>
              <p className="text-xs text-blue-400 mt-1">Ve a la pestaña "Informe Bimestral" para revisar y enviar.</p>
            </div>
          ))}
        </Section>
      )}
    </div>
  );
}

// ─── Tab: Sesiones ────────────────────────────────────────────────────────────
function TabSesiones({ grupoId, onVer }) {
  const [sesiones, setSesiones] = useState([]);
  const [programadas, setProgramadas] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!grupoId) return;
    setLoading(true);
    Promise.all([
      api.get(`/tutoria/sesiones?grupo_tutorado_id=${grupoId}`),
      api.get(`/tutoria/programaciones?grupo_id=${grupoId}`),
    ]).then(([s, p]) => {
      setSesiones(s.data);
      setProgramadas(p.data);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [grupoId]);

  if (loading) return <p className="text-slate-400 text-sm text-center py-8">Cargando sesiones…</p>;

  const prog_vencidas = programadas.filter(p => p.estado === "PROGRAMADA" && p.fecha_programada < todayISOInMexico());
  const prog_futuras  = programadas.filter(p => p.estado === "PROGRAMADA" && p.fecha_programada >= todayISOInMexico());
  const prog_ok       = programadas.filter(p => p.estado === "REALIZADA");

  return (
    <div className="space-y-6">
      {/* Resumen */}
      <div className="grid grid-cols-3 gap-3">
        {[
          [sesiones.length, "Sesiones registradas", "text-emerald-400"],
          [prog_vencidas.length, "Programadas vencidas", "text-red-400"],
          [prog_futuras.length, "Próximas programadas", "text-blue-400"],
        ].map(([v, l, c]) => (
          <div key={l} className="bg-slate-800/60 border border-slate-700 rounded-xl p-3 text-center">
            <p className={`text-2xl font-bold ${v === 0 ? 'text-slate-500' : c}`}>{v}</p>
            <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>{l}</p>
          </div>
        ))}
      </div>

      {/* Programaciones vencidas */}
      {prog_vencidas.length > 0 && (
        <div>
          <p className="text-xs text-red-400 font-medium uppercase tracking-wide mb-2">🚨 Programadas vencidas</p>
          <div className="space-y-2">
            {prog_vencidas.map(p => (
              <div key={p.id} className="bg-red-900/10 border border-red-500/30 rounded-xl px-4 py-2.5 flex justify-between items-center">
                <div>
                  <p className="text-sm text-white">{formatDateInMexico(p.fecha_programada)}
                    <span className="text-slate-400 text-xs ml-2">· {p.tipo_sesion}</span>
                  </p>
                  {p.objetivo && <p className="text-xs text-slate-400">{p.objetivo}</p>}
                </div>
                <span className="text-xs text-red-400 font-medium">
                  {Math.floor((new Date() - new Date(p.fecha_programada)) / 86400000)}d de atraso
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sesiones registradas */}
      {sesiones.length > 0 && (
        <div>
          <p className="text-xs text-emerald-400 font-medium uppercase tracking-wide mb-2">✅ Sesiones registradas</p>
          <div className="space-y-2">
            {sesiones.map(s => (
              <div key={s.id} className="bg-slate-800/60 border border-slate-700/50 rounded-xl px-4 py-3">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-sm font-medium text-white">
                      {formatDateInMexico(s.fecha, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">{s.tipo_sesion} · {s.carga_docente_id ? "Tutoría del horario registrada" : "Sesión registrada"}</p><button onClick={() => onVer(s.id)} className="mt-2 text-sm font-semibold text-emerald-400 underline">Ver tutoría / Editar</button>
                  </div>
                  <div className="text-right text-xs">
                    <p className="text-emerald-400 font-medium">{s.asistentes} asistentes</p>
                    {s.con_canalizacion > 0 && <p className="text-amber-400">{s.con_canalizacion} canalizaciones</p>}
                  </div>
                </div>
                {s.observaciones_generales && (
                  <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">{s.observaciones_generales}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {sesiones.length === 0 && prog_vencidas.length === 0 && (
        <div className="text-center py-8">
          <p className="text-slate-400 text-sm">No hay sesiones registradas aún.</p>
          <p className="text-xs mt-1" style={{ color: '#9CA3AF' }}>
            Usa el botón "Registrar Sesión" del encabezado para capturar tu primera sesión F-DC-07.
          </p>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  PÁGINA PRINCIPAL
// ═══════════════════════════════════════════════════════════════════════════════
const panelGrupo = "rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)]";
const textoSecundario = "text-[color:var(--text-secondary)]";
const focoGrupo = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)]";

export default function MisTutorados() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { state } = useLocation();
  const { toast: showToast } = useToast();
  const [grupos, setGrupos] = useState([]);
  const [grupoSel, setGrupoSel] = useState(null);
  const [alumnos, setAlumnos] = useState([]);
  const [canalizaciones, setCanalizaciones] = useState([]);
  const [reportesTutor, setReportesTutor] = useState([]);
  const [reportesExpandidos, setReportesExpandidos] = useState(() => new Set());
  const [pendientes, setPendientes] = useState(null);
  const [tab, setTab] = useState(() => {
    const solicitado = searchParams.get("tab");
    return ["agenda", "alumnos", "sesiones", "informe", "reportes", "canalizaciones"].includes(solicitado) ? solicitado : "agenda";
  });
  const [sesionEditar, setSesionEditar] = useState(null);
  const [origenHorario, setOrigenHorario] = useState(null);
  const [modal, setModal] = useState(null); // null | "sesion" | "canalizar"
  const [estadoGrupos, setEstadoGrupos] = useState("cargando");
  const [estadoAlumnos, setEstadoAlumnos] = useState("cargando");
  const [intentoGrupos, setIntentoGrupos] = useState(0);
  const [intentoAlumnos, setIntentoAlumnos] = useState(0);
  const consultasGrupo = useRef(new Map(state?.consultaTutorados ? [[state.consultaTutorados.grupoId, state.consultaTutorados]] : []));
  const consultaGrupo = consultasGrupo.current.get(grupoSel?.id);
  const totalAtencion = alumnos.filter(a => a.requiere_atencion).length;
  const [mostrarAvisoCriterios, setMostrarAvisoCriterios] = useState(
    () => localStorage.getItem("siga_aviso_criterios_riesgo_v1") !== "cerrado"
  );
  const [canalizarAlumnoId, setCanalizarAlumnoId] = useState(null);
  const [registrarGrupoId, setRegistrarGrupoId] = useState(null);
  const [atenderReporte, setAtenderReporte] = useState(null);
  const [resultadoReporte, setResultadoReporte] = useState("");
  const [canalizarReporte, setCanalizarReporte] = useState(null);
  const [formCanalizarReporte, setFormCanalizarReporte] = useState({
    tipo_psicologico: false, tipo_pedagogico: true, tipo_personal: false,
    modalidad: "INDIVIDUAL", motivo: "",
  });

  const cargarReportesTutor = useCallback(async () => {
    try {
      const { data } = await api.get("/tutoria/reportes-tutor?bandeja=RECIBIDOS");
      setReportesTutor(data);
    } catch { setReportesTutor([]); }
  }, []);

  const cargarPendientes = useCallback(async () => {
    try {
      const { data } = await api.get("/tutoria/mis-pendientes");
      setPendientes(data);
    } catch { setPendientes({ sesiones_vencidas: [], sesiones_proximas: [], alumnos_riesgo: [], canalizaciones_pendientes: [], informes_borrador: [], informes_en_curso: [], resumen: {} }); }
  }, []);

  useEffect(() => {
    let vigente = true;
    setEstadoGrupos("cargando");
    api.get("/tutoria/grupos").then(({ data }) => {
      if (!vigente) return;
      setGrupos(data);
      setEstadoGrupos("lista");
      if (data.length > 0) {
        const solicitado = Number(searchParams.get("grupo"));
        const seleccionado = data.find((grupo) => grupo.id === solicitado) || data[0];
        setGrupoSel(seleccionado);
      }
    }).catch(() => { if (vigente) setEstadoGrupos("error"); });
    return () => { vigente = false; };
  }, [intentoGrupos]);

  useEffect(() => {
    cargarPendientes();
    cargarReportesTutor();
  }, [cargarPendientes, cargarReportesTutor]);

  useEffect(() => {
    if (!grupoSel) return;
    let vigente = true;
    setEstadoAlumnos("cargando");
    api.get(`/tutoria/grupos/${grupoSel.id}/alumnos`)
      .then(({ data }) => {
        if (!vigente) return;
        setAlumnos(data);
        setEstadoAlumnos("lista");
        if (searchParams.get('sesion')) {
          abrirSesion(Number(searchParams.get('sesion')));
          navigate(`/docente/mis-tutorados?grupo=${grupoSel.id}&tab=sesiones`, { replace: true });
        }

        if (searchParams.get("accion") === "sesion" || registrarGrupoId === grupoSel.id) {
          setSesionEditar(null);
          setOrigenHorario(searchParams.get('carga') ? { carga_docente_id: Number(searchParams.get('carga')), fecha: searchParams.get('fecha') || todayISOInMexico() } : null);
          setModal("sesion");
          setRegistrarGrupoId(null);
          navigate(`/docente/mis-tutorados?grupo=${grupoSel.id}&tab=sesiones`, { replace: true });
        }
      })
      .catch(() => { if (vigente) setEstadoAlumnos("error"); });
    api.get("/tutoria/canalizaciones")
      .then(({ data }) => setCanalizaciones(data))
      .catch(() => {});
    return () => { vigente = false; };
  }, [grupoSel, registrarGrupoId, intentoAlumnos]);

  const abrirSesion = async id => {
    try {
      const { data } = await api.get(`/tutoria/sesiones/${id}`);
      setSesionEditar(data); setOrigenHorario(null); setModal('sesion');
    } catch { showToast('No se pudo abrir la tutoría', 'error'); }
  };

  const urgentes = pendientes?.resumen?.urgente || 0;
  const canPend  = canalizaciones.filter(c => c.estado === "PENDIENTE").length;
  const reportesPend = reportesTutor.filter(r => ["ENVIADO", "RECIBIDO", "REUNION_SOLICITADA", "EN_SEGUIMIENTO"].includes(r.estado)).length;
  if (grupos.length === 0) return (
    <AdminLayout>
      <div className={`mx-auto max-w-[1500px] p-4 ${panelGrupo}`}>
        {estadoGrupos === "cargando" ? <p role="status">Cargando grupos tutorados…</p>
          : estadoGrupos === "error" ? <p role="alert">No se pudieron consultar los grupos tutorados. <button type="button"
            className={`ml-2 font-semibold underline ${focoGrupo}`} onClick={() => setIntentoGrupos(n => n + 1)}>Reintentar</button></p>
          : <p>No tienes grupos tutorados asignados. Contacta al Responsable de Tutoría.</p>}
      </div>
    </AdminLayout>
  );

  const TABS = [
    { id: "agenda",         label: "Agenda",         badge: urgentes > 0 ? urgentes : null,  badgeColor: "bg-red-500" },
    { id: "alumnos",        label: "Mi Grupo",        badge: null },
    { id: "sesiones",       label: "Tutorías",        badge: null },
    { id: "informe",        label: "Informe F-DC-09", badge: null },
    { id: "reportes",       label: "Reportes recibidos", badge: reportesPend || null, badgeColor: "bg-red-500" },
    { id: "canalizaciones", label: "Canalizaciones",  badge: canPend > 0 ? canPend : null, badgeColor: "bg-amber-500" },
  ];

  const onRegistrarSesion = (grupoId) => {
    if (grupoId && grupoSel?.id !== grupoId) {
      const g = grupos.find(x => x.id === grupoId);
      if (g) {
        setRegistrarGrupoId(grupoId);
        setGrupoSel(g);
        return;
      }
    }
    setModal("sesion");
  };

  const recargarTodo = () => {
    setModal(null); setSesionEditar(null); setOrigenHorario(null); setTab("sesiones");
    cargarPendientes();
    api.get("/tutoria/grupos").then(({ data }) => {
      setGrupos(data);
      const updated = data.find(g => g.id === grupoSel?.id);
      if (updated) setGrupoSel(updated);
    });
    api.get("/tutoria/canalizaciones").then(({ data }) => setCanalizaciones(data)).catch(() => {});
    cargarReportesTutor();
  };

  const cambiarEstadoReporte = async (reporte, estado, resultado = null) => {
    try {
      await api.put(`/tutoria/reportes-tutor/${reporte.id}/estado`, { estado, resultado });
      showToast(`Reporte marcado como ${estado.toLowerCase().replaceAll("_", " ")}`, "success");
      setAtenderReporte(null);
      setResultadoReporte("");
      cargarReportesTutor();
    } catch (err) {
      showToast(err.response?.data?.detail || "No se pudo actualizar el reporte", "error");
    }
  };

  const convertirEnCanalizacion = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/tutoria/reportes-tutor/${canalizarReporte.id}/canalizar`, formCanalizarReporte);
      showToast("Reporte convertido en canalización F-DC-08", "success");
      setCanalizarReporte(null);
      setFormCanalizarReporte({ tipo_psicologico: false, tipo_pedagogico: true, tipo_personal: false, modalidad: "INDIVIDUAL", motivo: "" });
      recargarTodo();
    } catch (err) {
      showToast(err.response?.data?.detail || "No se pudo canalizar el reporte", "error");
    }
  };

  if (modal === "sesion" && grupoSel) {
    return (
      <AdminLayout>
        <RegistroSesionTutoria
          key={sesionEditar?.id || "nueva"}
          sesion={sesionEditar}
          origen={origenHorario}
          grupo={grupoSel}
          alumnos={alumnos}
          onClose={() => { setModal(null); setSesionEditar(null); setOrigenHorario(null); }}
          onGuardado={recargarTodo}
        />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className={`mx-auto w-full min-w-0 text-[color:var(--text-primary)] ${tab === "alumnos" ? "max-w-[1500px]" : ""}`}>
        {/* Encabezado */}
        <div className="flex items-start justify-between mb-4 flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold">Mis tutorados</h1>
            <p className={`text-sm ${textoSecundario}`}>Gestiona el seguimiento y acompañamiento académico de tu grupo.</p>
            <p className={`mt-1 text-xs ${textoSecundario}`}>Programa Institucional de Tutorías · P-DC-02 v08</p>
          </div>
          {grupoSel && (
            <div className="flex gap-2 flex-wrap">
              <button onClick={() => setModal("sesion")}
                className={`inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-[#fff] hover:bg-emerald-800 ${focoGrupo}`}>
                <span aria-hidden="true" className="text-lg leading-none">+</span> Registrar sesión
              </button>
            </div>
          )}
        </div>

        {/* Selector de grupo */}
        {grupos.length > 1 && (
          <div className="flex gap-2 mb-4 flex-wrap">
            {grupos.map(g => (
              <button key={g.id} onClick={() => setGrupoSel(g)}
                className={`px-3 py-1.5 rounded-lg text-sm border transition-all ${
                  grupoSel?.id === g.id
                    ? "bg-blue-600 border-blue-500 text-white"
                    : "border-slate-600 text-slate-400 hover:text-white"
                }`}>
                <span title={g.carrera}>{formatCarrera(g.carrera)}</span> · {g.grupo} · {g.periodo}
              </button>
            ))}
          </div>
        )}

        <div className={`mb-3 grid gap-2 ${tab === "alumnos" ? "xl:grid-cols-2" : ""}`}>
        {grupoSel && <div className={`${panelGrupo} grid items-start gap-3 px-4 py-3 sm:grid-cols-2`}>
          <div>
            <p className="font-semibold">Grupo {grupoSel.cuatrimestre}° {grupoSel.grupo}</p>
            <p className={`text-xs ${textoSecundario}`}><span title={grupoSel.carrera}>{formatCarrera(grupoSel.carrera)}</span> · {grupoSel.periodo}</p>
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold"><IconoSiga tipo="calendario" />Tutoría semanal</p>
            <p className={`mt-0.5 text-xs ${textoSecundario}`}>{grupoSel.horarios_tutoria?.length
              ? grupoSel.horarios_tutoria.map(h => `${h.dia} ${h.hora_inicio}–${h.hora_fin}`).join(' · ')
              : grupoSel.sesiones_programadas ? `${grupoSel.sesiones_programadas} sesiones programadas · Sin horario semanal en carga docente` : 'Sin horario de tutoría en la carga docente'}</p>
          </div>
        </div>}
        {grupoSel && tab === "alumnos" && <section aria-label="Indicadores del grupo" className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--surface-border)] sm:grid-cols-3">
          {[
            ["Estudiantes asignados", grupoSel.total_alumnos, "alumno"],
            ["Sesiones de tutoría realizadas", grupoSel.sesiones_realizadas || 0, "calendario"],
            ["Requieren atención", estadoAlumnos === "lista" ? totalAtencion : null, "incidente"],
          ].map(([etiqueta, valor, icono]) => <div key={etiqueta} className="flex items-center justify-between gap-3 bg-[var(--surface-panel)] px-4 py-2.5 sm:block">
            <p className={`flex items-center gap-1.5 text-xs font-medium ${textoSecundario}`}><IconoSiga tipo={icono} />{etiqueta}</p>
            <p className={`text-xl font-bold tabular-nums sm:mt-0.5 ${icono === "incidente" && valor > 0 ? "text-[color:var(--accent-warning-ui)]" : ""}`}>{valor ?? "—"}</p>
          </div>)}
        </section>}
        </div>

        <div className={`${panelGrupo} mb-4 overflow-x-auto px-2`}>
          <div role="tablist" aria-label="Secciones de Mis tutorados" className="flex min-w-max">
            {TABS.map((t, indice) => (
              <button key={t.id} type="button" role="tab" id={`tutorados-tab-${t.id}`}
                aria-selected={tab === t.id} aria-controls={`tutorados-panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1}
                onClick={() => setTab(t.id)} onKeyDown={e => {
                  const n = TABS.length;
                  const posicion = { ArrowRight: (indice + 1) % n, ArrowLeft: (indice + n - 1) % n, Home: 0, End: n - 1 }[e.key];
                  if (posicion === undefined) return;
                  e.preventDefault();
                  const destino = TABS[posicion].id;
                  setTab(destino);
                  document.getElementById(`tutorados-tab-${destino}`)?.focus();
                }}
                className={`flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm focus-visible:outline-offset-[-3px] ${focoGrupo} ${tab === t.id
                  ? "border-[var(--accent-success-ui)] font-semibold text-[color:var(--accent-success-ui)]"
                  : `border-transparent font-medium ${textoSecundario} hover:bg-[var(--surface-panel-soft)]`}`}>
                {t.label}{t.badge && <span className="rounded-full border border-[var(--surface-border)] px-1.5 text-xs tabular-nums">{t.badge}</span>}
              </button>
            ))}
          </div>
        </div>
        {TABS.filter(t => t.id !== tab).map(t => <div key={t.id} hidden role="tabpanel" id={`tutorados-panel-${t.id}`} aria-labelledby={`tutorados-tab-${t.id}`} />)}
        <div role="tabpanel" tabIndex={0} id={`tutorados-panel-${tab}`} aria-labelledby={`tutorados-tab-${tab}`}>

        {/* ── AGENDA ── */}
        {tab === "agenda" && (
          <TabAgenda
            pendientes={pendientes}
            grupos={grupos}
            onRegistrarSesion={onRegistrarSesion}
            onCanalizar={() => setModal("canalizar")}
          />
        )}

        {tab === "alumnos" && grupoSel && <MiGrupoTutorados key={grupoSel.id}
          alumnos={alumnos} carga={estadoAlumnos} consulta={consultaGrupo} aviso={mostrarAvisoCriterios}
          guardarConsulta={consulta => consultasGrupo.current.set(grupoSel.id, consulta)}
          reintentar={() => setIntentoAlumnos(n => n + 1)}
          cerrarAviso={() => { localStorage.setItem("siga_aviso_criterios_riesgo_v1", "cerrado"); setMostrarAvisoCriterios(false); }}
          abrirExpediente={(alumnoId, asistencia, consulta) => navigate(
            `/expediente-academico?alumno=${alumnoId}${asistencia ? '&tab=asistencia' : ''}`,
            { state: { consultaTutorados: { ...consulta, grupoId: grupoSel.id } } },
          )} />}

        {/* ── SESIONES ── */}
        {tab === "sesiones" && grupoSel && (
          <TabSesiones grupoId={grupoSel.id} onVer={abrirSesion} />
        )}

        {/* ── INFORME BIMESTRAL ── */}
        {tab === "informe" && grupoSel && (
          <InformeBimestral grupo={grupoSel} />
        )}

        {tab === "reportes" && (
          <div className="space-y-3">
            {reportesTutor.length > 0 && (
              <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/60 bg-slate-800/40 px-4 py-3">
                <p className="text-sm text-slate-300">
                  <span className="font-semibold text-white">{reportesTutor.length}</span>{' '}
                  {reportesTutor.length === 1 ? 'reporte recibido' : 'reportes recibidos'}
                  <span className="ml-2 text-xs text-slate-500">Abre cada reporte para consultar el detalle y el seguimiento.</span>
                </p>
                <button
                  type="button"
                  onClick={() => setReportesExpandidos(actuales => (
                    reportesTutor.every(reporte => actuales.has(reporte.id))
                      ? new Set()
                      : new Set(reportesTutor.map(reporte => reporte.id))
                  ))}
                  className="rounded-lg border border-emerald-500/30 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/10"
                >
                  {reportesTutor.every(reporte => reportesExpandidos.has(reporte.id)) ? 'Contraer todos' : 'Expandir todos'}
                </button>
              </div>
            )}
            {reportesTutor.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-500">No tienes reportes de docentes pendientes o históricos.</p>
            )}
            {reportesTutor.map(r => (
              <article key={r.id} className={`mx-auto w-full max-w-6xl rounded-xl border p-4 shadow-sm transition-colors ${r.prioridad === "ALTA" ? "border-red-500/30 bg-red-500/[0.07]" : "border-slate-700/60 bg-slate-800/60 hover:border-slate-500/70"}`}>
                <button
                  type="button"
                  aria-expanded={reportesExpandidos.has(r.id)}
                  aria-controls={`detalle-reporte-tutoria-${r.id}`}
                  onClick={() => setReportesExpandidos(actuales => {
                    const siguientes = new Set(actuales);
                    if (siguientes.has(r.id)) siguientes.delete(r.id);
                    else siguientes.add(r.id);
                    return siguientes;
                  })}
                  className="flex w-full flex-wrap items-start justify-between gap-4 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 focus-visible:outline-offset-4"
                >
                  <span className="min-w-0 flex-1 space-y-1.5">
                    <span className="flex flex-wrap gap-2 text-[11px] font-semibold">
                      <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-blue-300">{r.categoria}</span>
                      <span className={`rounded-full px-2 py-0.5 ${r.prioridad_confirmada && r.prioridad === "ALTA" ? "bg-red-500/20 text-red-300" : "bg-white/5 text-slate-400"}`}>{r.prioridad_confirmada ? `Prioridad ${toTitleCase(r.prioridad)}` : "Prioridad no confirmada"}</span>
                      {r.confidencial && <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-purple-300">Confidencial</span>}
                    </span>
                    <span className="mt-2 block text-base font-semibold leading-snug text-white">{formatoTextoReporte(r.titulo)}</span>
                    <span className="block text-sm font-medium text-slate-200">{formatoTextoReporte(r.alumno_nombre)}{r.es_reporte_grupal ? ` · Grupo ${r.grupo || 'sin identificar'}` : ` · ${r.matricula}`}</span>
                    <span className="block text-xs text-slate-400">{formatoTextoReporte(r.materia || "Materia no especificada")} · Reportó: {formatoTextoReporte(r.reportado_por)}</span>
                    {!reportesExpandidos.has(r.id) && r.detalle && <span className="block max-w-[80ch] text-sm leading-relaxed text-slate-300"><span className="line-clamp-3 whitespace-pre-wrap">{formatoTextoReporte(r.detalle)}</span>{necesitaExpandirTexto(r.detalle) && <span className="mt-1 inline-block text-xs font-semibold text-emerald-300">Leer más</span>}</span>}
                    {reportesExpandidos.has(r.id) && r.detalle && necesitaExpandirTexto(r.detalle) && <span className="block max-w-[80ch] text-xs font-semibold text-emerald-300">Leer menos</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-3 self-start sm:pl-3">
                    <span className="text-right">
                      <span className="block text-xs font-semibold text-amber-300">{ESTADO_REPORTE[r.estado] || toTitleCase(r.estado)}</span>
                      <span className="mt-1 block text-xs text-slate-500">{r.creado_en ? new Date(r.creado_en).toLocaleString("es-MX") : ""}</span>
                    </span>
                    <span className={`grid h-8 w-8 place-items-center rounded-full border border-white/10 text-slate-300 transition-transform ${reportesExpandidos.has(r.id) ? 'rotate-180 bg-white/10' : ''}`} aria-hidden="true">⌄</span>
                  </span>
                </button>
                <div id={`detalle-reporte-tutoria-${r.id}`} hidden={!reportesExpandidos.has(r.id)} className="mt-4 border-t border-white/10 pt-4">
                  {reportesExpandidos.has(r.id) && <>
                    {r.detalle && <p className="max-w-[80ch] whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-300">{formatoTextoReporte(r.detalle)}</p>}
                    {r.resultado && <ResultadoAtencion texto={r.resultado} />}
                  </>}
                </div>
                {reportesExpandidos.has(r.id) && <>
                <div className="mt-4 grid grid-cols-4 gap-1 text-center text-[10px]">
                  {[["Enviado", true], ["Visto", Boolean(r.recibido_en)], ["Seguimiento", ["REUNION_SOLICITADA", "EN_SEGUIMIENTO", "CANALIZADO", "ATENDIDO", "CERRADO"].includes(r.estado)], ["Resuelto", ["ATENDIDO", "CERRADO", "CERRADO_ADMINISTRATIVO"].includes(r.estado)]].map(([etiqueta, completo]) => <div key={etiqueta}><div className={"mb-1 h-1 rounded-full " + (completo ? "bg-emerald-500" : "bg-slate-700")} /><span className={completo ? "text-emerald-400" : "text-slate-600"}>{etiqueta}</span></div>)}
                </div>
                {!["ATENDIDO", "CERRADO", "CERRADO_ADMINISTRATIVO", "CANALIZADO"].includes(r.estado) && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                    {r.estado === "ENVIADO" && <button onClick={() => cambiarEstadoReporte(r, "RECIBIDO")} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold">Confirmar recepción</button>}
                    {["ENVIADO", "RECIBIDO", "REUNION_SOLICITADA"].includes(r.estado) && <button onClick={() => cambiarEstadoReporte(r, "EN_SEGUIMIENTO")} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold">Iniciar seguimiento</button>}
                    <button onClick={() => { setAtenderReporte(r); setResultadoReporte(""); }} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold">Resolver y cerrar</button>
                    {!r.es_reporte_grupal && <button onClick={() => { setCanalizarReporte(r); setFormCanalizarReporte(p => ({ ...p, motivo: r.detalle || r.titulo })); }} className="rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold">Canalizar a Tutoría (F-DC-08)</button>}
                  </div>
                )}
                </>}
              </article>
            ))}
          </div>
        )}

        {/* ── CANALIZACIONES ── */}
        {tab === "canalizaciones" && (
          <div className="space-y-3">
            {canalizaciones.length === 0 && (
              <p className="text-slate-500 text-sm text-center py-8">No has levantado canalizaciones.</p>
            )}
            {canalizaciones.map(c => (
              <div key={c.id} className="bg-slate-800/60 border border-slate-700/50 rounded-xl p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <p className="font-medium text-white">
                      {c.alumno_nombre} <span className="text-slate-400 text-sm">({c.alumno_matricula})</span>
                    </p>
                    <div className="flex gap-2 flex-wrap mt-1">
                      {c.tipos?.map(t => (
                        <span key={t} className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300">{t}</span>
                      ))}
                      <span className="text-xs text-slate-500">· {c.modalidad}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{c.motivo}</p>
                    {c.descripcion_atencion && (
                      <p className="text-xs text-emerald-300 mt-1">Último avance: {c.descripcion_atencion}</p>
                    )}
                    {(c.institucion_destino || c.plan_seguimiento || c.proxima_revision) && <div className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-2 text-xs text-slate-300">
                      {c.institucion_destino && <p>Institución: <span className="font-medium text-white">{c.institucion_destino}</span></p>}
                      {c.plan_seguimiento && <p className="mt-1">Siguiente paso: {c.plan_seguimiento}</p>}
                      {c.proxima_revision && <p className="mt-1 font-semibold text-amber-300">Próxima revisión: {formatDateInMexico(c.proxima_revision)}</p>}
                    </div>}
                    {c.historial_seguimiento?.length > 0 && <details className="mt-2 text-xs">
                      <summary className="cursor-pointer text-blue-300">Historial de avances ({c.historial_seguimiento.length})</summary>
                      <div className="mt-2 space-y-2 border-l border-slate-600 pl-3">{c.historial_seguimiento.map(item => <div key={item.id}>
                        <p className="font-medium text-slate-200">{formatDateInMexico(item.fecha_registro)} · {item.tipo_servicio} · {item.registrado_por || "Responsable de Tutoría"}</p>
                        <p className="text-slate-400">{item.resumen}</p>
                        {item.institucion_destino && <p className="text-slate-400">Institución: {item.institucion_destino}</p>}
                        {item.proxima_revision && <p className="text-amber-300">Próxima revisión: {formatDateInMexico(item.proxima_revision)}{item.plan_seguimiento ? ` · ${item.plan_seguimiento}` : ""}</p>}
                      </div>)}</div>
                    </details>}
                  </div>
                  <div className="text-right">
                    <p className={`text-xs font-medium ${ESTADO_CAN[c.estado]?.cls}`}>
                      {ESTADO_CAN[c.estado]?.label}
                    </p>
                    {c.estado === "EN_SEGUIMIENTO" && c.proxima_revision && <p className="mt-1 text-xs text-amber-300">Revisión {formatDateInMexico(c.proxima_revision)}</p>}

                    <p className="text-xs text-slate-500 mt-1">
                      {c.fecha_solicitud ? formatDateInMexico(c.fecha_solicitud) : ""}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modales */}
        </div>

        {modal === "canalizar" && grupoSel && (
          <ModalCanalizar alumnos={alumnos} grupoId={grupoSel.id} alumnoInicial={canalizarAlumnoId}
            onClose={() => { setModal(null); setCanalizarAlumnoId(null); }}
            onGuardado={recargarTodo} />
        )}
        {atenderReporte && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-4" onMouseDown={() => setAtenderReporte(null)}>
            <form onSubmit={(e) => { e.preventDefault(); cambiarEstadoReporte(atenderReporte, "CERRADO", resultadoReporte); }} onMouseDown={e => e.stopPropagation()} className="glass w-full max-w-lg rounded-2xl">
              <div className="border-b border-white/10 p-5">
                <h2 className="font-semibold">Resolver reporte</h2>
                <p className="mt-1 text-xs text-slate-400">{atenderReporte.alumno_nombre} · {atenderReporte.titulo}</p>
              </div>
              <div className="p-5">
                <label className="text-sm text-slate-300">Resultado de la atención *
                  <textarea required minLength={3} rows={5} value={resultadoReporte} onChange={e => setResultadoReporte(e.target.value)} className="input-dark mt-1" placeholder="Entrevista, acuerdos y seguimiento realizado" />
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-white/10 p-4">
                <button type="button" onClick={() => setAtenderReporte(null)} className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300">Cancelar</button>
                <button className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold">Cerrar reporte</button>
              </div>
            </form>
          </div>
        )}
        {canalizarReporte && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-4" onMouseDown={() => setCanalizarReporte(null)}>
            <form onSubmit={convertirEnCanalizacion} onMouseDown={e => e.stopPropagation()} className="glass w-full max-w-lg rounded-2xl">
              <div className="border-b border-white/10 p-5">
                <h2 className="font-semibold">Generar canalización F-DC-08</h2>
                <p className="mt-1 text-xs text-slate-400">El reporte conservará el vínculo con la canalización institucional.</p>
              </div>
              <div className="space-y-4 p-5">
                <div className="flex flex-wrap gap-4 text-sm">
                  {[["tipo_pedagogico", "Pedagógica"], ["tipo_psicologico", "Psicológica"], ["tipo_personal", "Personal"]].map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={formCanalizarReporte[key]} onChange={e => setFormCanalizarReporte({ ...formCanalizarReporte, [key]: e.target.checked })} />{label}</label>
                  ))}
                </div>
                <label className="block text-sm text-slate-300">Motivo *
                  <textarea required minLength={5} rows={5} value={formCanalizarReporte.motivo} onChange={e => setFormCanalizarReporte({ ...formCanalizarReporte, motivo: e.target.value })} className="input-dark mt-1" />
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-white/10 p-4">
                <button type="button" onClick={() => setCanalizarReporte(null)} className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300">Cancelar</button>
                <button className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold">Crear F-DC-08</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
