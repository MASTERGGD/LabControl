import React, { useState, useEffect, useCallback, useMemo } from 'react';
import AdminLayout from '../../components/AdminLayout';
import api from '../../hooks/useApi';
import SelectDark from '../../components/SelectDark';
import ReporteQuimica from '../../components/ReporteQuimica';
import { useTheme } from '../../context/ThemeContext';

const MESES = ["","Enero","Febrero","Marzo","Abril","Mayo","Junio",
               "Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const DIAS_CORTO = ["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];
const HORAS_LAB  = Array.from({ length: 15 }, (_, i) => i + 7); // 07–21

// ─── Utilidades ──────────────────────────────────────────────────────────────
function pct(actual, anterior) {
  if (!anterior) return null;
  return ((actual - anterior) / anterior * 100).toFixed(0);
}

// ─── Componentes compartidos ──────────────────────────────────────────────────
function StatCard({ emoji, label, value, sub, color = "blue" }) {
  const { themeKey } = useTheme();
  const isDay = themeKey === 'day';
  const palette = {
    blue:   { accent: '#3b82f6', bg: isDay ? '#EFF6FF' : 'rgba(59,130,246,0.07)',  border: 'rgba(59,130,246,0.2)',  text: isDay ? '#2563EB' : '#93c5fd' },
    green:  { accent: '#10b981', bg: isDay ? '#ECFDF5' : 'rgba(16,185,129,0.07)',  border: 'rgba(16,185,129,0.2)',  text: isDay ? '#059669' : '#6ee7b7' },
    yellow: { accent: '#f59e0b', bg: isDay ? '#FFFBEB' : 'rgba(245,158,11,0.07)',  border: 'rgba(245,158,11,0.2)',  text: isDay ? '#D97706' : '#fcd34d' },
    red:    { accent: '#ef4444', bg: isDay ? '#FEF2F2' : 'rgba(239,68,68,0.07)',   border: 'rgba(239,68,68,0.2)',   text: isDay ? '#DC2626' : '#fca5a5' },
    purple: { accent: '#8b5cf6', bg: isDay ? '#F5F3FF' : 'rgba(139,92,246,0.07)',  border: 'rgba(139,92,246,0.2)',  text: isDay ? '#7C3AED' : '#c4b5fd' },
    gray:   { accent: '#475569', bg: isDay ? '#F8FAFC' : 'rgba(255,255,255,0.03)', border: isDay ? '#E2E8F0' : 'rgba(255,255,255,0.08)', text: isDay ? '#64748B' : '#94a3b8' },
  };
  const p = palette[color] || palette.gray;
  return (
    <div style={{
      background: p.bg, border: `1px solid ${p.border}`,
      borderRadius: '0.875rem', padding: '1rem', textAlign: 'center',
      position: 'relative', overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, ${p.accent}, ${p.accent}44)` }}/>
      <p style={{ fontSize: 16, margin: '0 0 4px', opacity: 0.7 }}>{emoji}</p>
      <p style={{ fontSize: 22, fontWeight: 800, color: p.text, margin: 0, fontVariantNumeric: 'tabular-nums' }}>{value}</p>
      <p style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>{label}</p>
      {sub && <p style={{ fontSize: 10, color: '#475569', marginTop: 2 }}>{sub}</p>}
    </div>
  );
}

function Delta({ actual, anterior, labelAnt, invertido = false }) {
  if (anterior == null || anterior === 0) return <span className="text-xs text-[color:var(--text-secondary)]">
    Variación no calculable · periodo anterior sin registros
  </span>;
  const diff = actual - anterior;
  const p    = Math.abs(pct(actual, anterior));
  const sube = diff >= 0;
  const bueno = invertido ? !sube : sube;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold px-2 py-0.5 rounded-full
      ${bueno ? 'bg-green-900/40 text-green-400' : 'bg-red-900/40 text-red-400'}`}>
      {sube ? '▲' : '▼'} {p}% vs {labelAnt}
    </span>
  );
}

// ─── Gráfica comparativa (SVG) ────────────────────────────────────────────────
function GraficaComparativa({ tendencia, cuatActual, cuatAnterior }) {
  const [hovered, setHovered] = React.useState(null);
  if (!tendencia) return null;

  const { actual, anterior } = tendencia;
  const maxValRaw = Math.max(...actual.map(d => d.count), ...anterior.map(d => d.count), 1);
  const maxVal = Math.max(5, Math.ceil(maxValRaw / 5) * 5);
  const anteriorTotal = anterior.reduce((acc, d) => acc + (d.count || 0), 0);

  const H = 150;
  const PAD_L = 42;
  const PAD_R = 22;
  const PAD_T = 26;
  const PAD_B = 30;
  const INNER_H = H - PAD_T - PAD_B;
  const GROUP_W = 84;
  const BWIDTH = 22;
  const W = Math.max(PAD_L + PAD_R + actual.length * GROUP_W, 620);
  const yFor = (v) => PAD_T + INNER_H - (v / maxVal) * INNER_H;
  const barH = (v) => Math.max((v / maxVal) * INNER_H, v > 0 ? 3 : 0);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => Math.round(maxVal * t));

  return (
    <div className="glass p-5">
      <div className="flex items-start justify-between mb-4 flex-wrap gap-3">
        <div>
          <p style={{ margin: 0, fontSize: 10, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.16em' }}>
            Sesiones mes a mes
          </p>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
            Comparativa entre cuatrimestres
            {anteriorTotal === 0 && <span style={{ color: '#64748b' }}> · periodo anterior sin sesiones</span>}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <div style={{ width: 10, height: 10, borderRadius: 2, background: '#3b82f6' }}/>
            <span className="text-slate-300">{cuatActual}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div style={{ width: 10, height: 10, borderRadius: 2, background: 'rgba(100,116,139,0.55)' }}/>
            <span className="text-slate-500">{cuatAnterior}</span>
          </div>
        </div>
      </div>

      <div style={{ overflowX: 'auto', overflowY: 'hidden', position: 'relative', paddingBottom: 2 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: 'block', minWidth: 560 }}>
          <defs>
            <linearGradient id="barActual" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#2563eb" />
            </linearGradient>
            <linearGradient id="barAnterior" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#64748b" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#334155" stopOpacity="0.35" />
            </linearGradient>
          </defs>

          {ticks.map(t => {
            const y = yFor(t);
            return (
              <g key={t}>
                <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y}
                  stroke="#ffffff" strokeOpacity={t === 0 ? 0.12 : 0.07} strokeWidth={1}/>
                <text x={PAD_L - 10} y={y + 3} textAnchor="end" fontSize={10} fill="#64748b">
                  {t}
                </text>
              </g>
            );
          })}

          {actual.map((d, i) => {
            const ant = anterior[i] || { count: 0 };
            const groupX = PAD_L + i * GROUP_W + 14;
            const xAnt = groupX;
            const xAct = groupX + BWIDTH + 8;
            const hAct = barH(d.count);
            const hAnt = barH(ant.count);
            const isHov = hovered === i;
            const topY = Math.min(yFor(d.count), yFor(ant.count));
            const tipX = Math.min(groupX - 8, W - 152);
            const tipY = Math.max(PAD_T - 18, topY - 44);

            return (
              <g key={i} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} style={{ cursor: 'default' }}>
                {isHov && (
                  <rect x={groupX - 9} y={PAD_T - 12} width={BWIDTH * 2 + 34} height={INNER_H + PAD_B + 10}
                    rx={8} fill="rgba(255,255,255,0.045)"/>
                )}

                <rect x={xAnt} y={PAD_T + INNER_H - hAnt} width={BWIDTH} height={hAnt}
                  rx={5} fill="url(#barAnterior)"
                  opacity={hovered !== null && !isHov ? 0.35 : 1}/>

                <rect x={xAct} y={PAD_T + INNER_H - hAct} width={BWIDTH} height={hAct}
                  rx={5} fill="url(#barActual)"
                  style={{ filter: isHov ? 'drop-shadow(0 0 7px rgba(59,130,246,0.75))' : 'drop-shadow(0 0 3px rgba(59,130,246,0.25))' }}
                  opacity={hovered !== null && !isHov ? 0.35 : 1}/>

                {d.count > 0 && (
                  <text x={xAct + BWIDTH / 2} y={PAD_T + INNER_H - hAct - 8}
                    textAnchor="middle" fontSize={11} fill="#dbeafe" fontWeight={800}>
                    {d.count}
                  </text>
                )}
                {ant.count > 0 && (
                  <text x={xAnt + BWIDTH / 2} y={PAD_T + INNER_H - hAnt - 8}
                    textAnchor="middle" fontSize={10} fill="#94a3b8" fontWeight={700}>
                    {ant.count}
                  </text>
                )}

                <text x={groupX + BWIDTH + 4} y={H - 8} textAnchor="middle"
                  fontSize={11} fill={isHov ? '#cbd5e1' : '#64748b'} fontWeight={isHov ? 700 : 500}>
                  {d.nombre.slice(0, 3)}
                </text>

                {isHov && (
                  <g>
                    <rect x={tipX} y={tipY} width={136} height={38} rx={8}
                      fill="rgba(15,23,42,0.92)" stroke="rgba(255,255,255,0.1)" strokeWidth={1}/>
                    <text x={tipX + 68} y={tipY + 15} textAnchor="middle" fontSize={10} fill="#93c5fd" fontWeight={800}>
                      {d.nombre}: {d.count} sesiones
                    </text>
                    <text x={tipX + 68} y={tipY + 29} textAnchor="middle" fontSize={10} fill="#94a3b8">
                      Anterior: {ant.count}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          <line x1={PAD_L} y1={PAD_T + INNER_H} x2={W - PAD_R} y2={PAD_T + INNER_H} stroke="#334155" strokeWidth={1}/>
        </svg>
      </div>
    </div>
  );
}

// --- Heatmap de horas pico ----------------------------------------------------
function HeatmapHorasPico({ datos, cuatrimestre }) {
  if (!datos?.length) return null;

  // Agrupar por (dia, hora)
  const grid = {};
  let maxVal = 1;
  datos.forEach(d => {
    grid[`${d.dia}-${d.hora}`] = d.count;
    if (d.count > maxVal) maxVal = d.count;
  });

  const intensidad = (v) => {
    if (v === 0) return 'rgba(255,255,255,0.02)';
    const t = v / maxVal;
    if (t < 0.25)  return `rgba(59,130,246,${0.15 + t * 0.4})`;
    if (t < 0.5)   return `rgba(59,130,246,${0.35 + t * 0.4})`;
    if (t < 0.75)  return `rgba(99,102,241,${0.5 + t * 0.3})`;
    return `rgba(139,92,246,${0.7 + t * 0.3})`;
  };

  const textColor = (v) => {
    const t = v / maxVal;
    if (t === 0) return '#1e293b';
    return t > 0.4 ? '#e2e8f0' : '#94a3b8';
  };

  return (
    <div className="glass p-5">
      <div className="mb-4">
        <h3 className="font-semibold text-sm">Inicios de sesiones por franja</h3>
        <p className="text-xs text-slate-400 mt-0.5">{cuatrimestre} · mayor intensidad = más sesiones iniciadas en ese bloque</p>
      </div>
      <div className="overflow-x-auto">
        <div style={{ display: 'grid', gridTemplateColumns: `44px repeat(${HORAS_LAB.length}, 1fr)`, gap: 2, minWidth: 520 }}>
          {/* Header horas */}
          <div/>
          {HORAS_LAB.map(h => (
            <div key={h} className="text-center text-slate-500 font-mono pb-1"
                 style={{ fontSize: 10 }}>{String(h).padStart(2,'0')}</div>
          ))}
          {/* Filas días */}
          {DIAS_CORTO.map((dia, di) => (
            <React.Fragment key={di}>
              <div className="flex items-center justify-end pr-2 text-slate-400"
                   style={{ fontSize: 11, fontWeight: 500 }}>{dia}</div>
              {HORAS_LAB.map(h => {
                const v = grid[`${di}-${h}`] || 0;
                return (
                  <div key={h} title={`${dia} ${String(h).padStart(2,'0')}:00 — ${v} sesiones`}
                    style={{
                      height: 22, borderRadius: 4,
                      background: intensidad(v),
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                    <span className="sr-only">{dia} {String(h).padStart(2, '0')}:00 · {v} inicios</span>
                    {v > 0 && (
                      <span style={{ fontSize: 9, color: textColor(v), fontWeight: 600 }}>{v}</span>
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
      {/* Leyenda */}
      <div className="flex items-center gap-3 mt-3 pt-3 border-t border-white/5">
        <span className="text-xs text-slate-500">Intensidad:</span>
        {[0, 0.25, 0.5, 0.75, 1].map(t => (
          <div key={t} className="flex items-center gap-1">
            <div style={{
              width: 14, height: 14, borderRadius: 3,
              background: t === 0
                ? 'rgba(255,255,255,0.04)'
                : t < 0.25 ? 'rgba(59,130,246,0.25)'
                : t < 0.5  ? 'rgba(59,130,246,0.55)'
                : t < 0.75 ? 'rgba(99,102,241,0.7)'
                : 'rgba(139,92,246,0.95)',
            }}/>
            <span className="text-xs text-slate-600">{['0','baja','media','alta','máx'][Math.round(t*4)]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Ranking docentes ─────────────────────────────────────────────────────────
function RankingDocentes({ docentes, cuatrimestre }) {
  const { themeKey } = useTheme();
  const isDay = themeKey === 'day';
  const c = {
    title: isDay ? '#0F172A' : '#f1f5f9',
    text: isDay ? '#1E293B' : '#e2e8f0',
    muted: isDay ? '#64748B' : '#64748b',
    header: isDay ? '#334155' : '#64748b',
    line: isDay ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.08)',
    rowLine: isDay ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.04)',
    hover: isDay ? 'rgba(0,122,83,0.045)' : 'rgba(255,255,255,0.025)',
    track: isDay ? '#E2E8F0' : 'rgba(255,255,255,0.06)',
    normalRankBg: isDay ? '#E2E8F0' : 'rgba(255,255,255,0.06)',
    normalRankText: isDay ? '#334155' : '#475569',
    bar: isDay ? 'linear-gradient(90deg, #007A53, #00A36C)' : 'linear-gradient(90deg, #2563eb, #60a5fa)',
    badgeText: isDay ? '#007A53' : '#93c5fd',
    badgeBg: isDay ? 'rgba(0,122,83,0.10)' : 'rgba(59,130,246,0.1)',
    badgeBorder: isDay ? 'rgba(0,122,83,0.20)' : 'rgba(59,130,246,0.18)',
  };
  if (!docentes?.length) return (
    <div className="glass p-5 flex items-center justify-center">
      <p className="text-slate-500 text-sm">Sin sesiones en {cuatrimestre}</p>
    </div>
  );
  const max = docentes[0]?.sesiones || 1;
  return (
    <div className="glass p-5">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: c.title }}>Utilización del laboratorio por docente</h3>
          <p style={{ margin: '3px 0 0', fontSize: 11, color: '#64748b' }}>{cuatrimestre} · por sesiones impartidas</p>
        </div>
        <span style={{ fontSize: 18 }}>👩‍🏫</span>
      </div>

      {/* Header fila */}
      <div style={{
        display: 'grid', gridTemplateColumns: '26px 1fr 48px',
        gap: '0 10px', padding: '0 4px 8px',
        borderBottom: `1px solid ${c.line}`, marginBottom: 2,
      }}>
        <span/>
        <span style={{ fontSize: 9, fontWeight: 700, color: c.header, textTransform: 'uppercase', letterSpacing: '0.13em' }}>Docente</span>
        <span style={{ fontSize: 9, fontWeight: 700, color: c.header, textTransform: 'uppercase', letterSpacing: '0.13em', textAlign: 'right' }}>Ses.</span>
      </div>

      {docentes.slice(0, 7).map((d, i) => (
        <div key={d.docente_id}
          style={{
            display: 'grid', gridTemplateColumns: '26px 1fr 48px',
            gap: '0 10px', alignItems: 'center',
            padding: '8px 4px',
            borderBottom: `1px solid ${c.rowLine}`,
            borderRadius: 6, transition: 'background 0.15s',
          }}
          onMouseEnter={e => e.currentTarget.style.background = c.hover}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          {/* Medalla de posición */}
          <span style={{
            width: 22, height: 22, borderRadius: '50%', fontSize: 11, fontWeight: 700,
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            background: i === 0 ? '#ca8a04' : i === 1 ? '#64748b' : i === 2 ? '#92400e' : c.normalRankBg,
            color: i < 3 ? '#fff' : c.normalRankText,
          }}>
            {i + 1}
          </span>

          {/* Nombre + horas + barra */}
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: c.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {d.nombre
                ? d.nombre.toLowerCase().replace(/(?:^|\s)\S/g, ch => ch.toUpperCase())
                : '—'}
            </p>
            <p style={{ margin: '2px 0 5px', fontSize: 11, color: c.muted }}>
              {d.horas}h de uso
            </p>
            <div style={{ height: 3, background: c.track, borderRadius: 2, overflow: 'hidden' }}>
              <div style={{
                width: `${(d.sesiones / max) * 100}%`, height: '100%', borderRadius: 2,
                background: i === 0
                  ? 'linear-gradient(90deg, #ca8a04, #fbbf24)'
                  : c.bar,
                transition: 'width 0.7s cubic-bezier(.4,0,.2,1)',
              }}/>
            </div>
          </div>

          {/* Badge sesiones */}
          <span style={{
            fontSize: 13, fontWeight: 700, color: c.badgeText, textAlign: 'right',
            background: c.badgeBg, border: `1px solid ${c.badgeBorder}`,
            padding: '2px 8px', borderRadius: 6, justifySelf: 'end',
          }}>
            {d.sesiones}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Computadoras críticas ────────────────────────────────────────────────────
function ComputadorasCriticas({ pcs }) {
  const { themeKey } = useTheme();
  const isDay = themeKey === 'day';
  const c = {
    title: isDay ? '#0F172A' : '#f1f5f9',
    text: isDay ? '#1E293B' : '#e2e8f0',
    muted: isDay ? '#64748B' : '#64748b',
    header: isDay ? '#334155' : '#64748b',
    line: isDay ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.08)',
    rowLine: isDay ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.04)',
    hover: isDay ? 'rgba(220,38,38,0.045)' : 'rgba(255,255,255,0.025)',
    track: isDay ? '#E2E8F0' : 'rgba(255,255,255,0.06)',
    normalRankBg: isDay ? '#E2E8F0' : 'rgba(255,255,255,0.06)',
    normalRankText: isDay ? '#334155' : '#475569',
    topRankBg: isDay ? '#DC2626' : 'rgba(185,28,28,0.7)',
    topRankText: isDay ? '#FFFFFF' : '#fca5a5',
    badgeText: isDay ? '#B91C1C' : '#fca5a5',
    badgeBg: isDay ? '#FEE2E2' : 'rgba(185,28,28,0.15)',
    badgeBorder: isDay ? '#FCA5A5' : 'rgba(239,68,68,0.2)',
  };
  if (!pcs?.length) return (
    <div className="glass p-5 flex items-center justify-center">
      <p className="text-slate-500 text-sm">Sin incidentes en los últimos 12 meses</p>
    </div>
  );
  const max = pcs[0]?.total || 1;
  return (
    <div className="glass p-5" style={{ '--report-title-color': c.title }}>
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>PCs con más incidentes</h3>
          <p style={{ margin: '3px 0 0', fontSize: 11, color: '#64748b' }}>Últimos 12 meses · candidatas a mantenimiento</p>
        </div>
        <span style={{ fontSize: 18 }}>💻</span>
      </div>

      {/* Header fila */}
      <div style={{
        display: 'grid', gridTemplateColumns: '26px 1fr 54px',
        gap: '0 10px', padding: '0 4px 8px',
        borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: 2,
      }}>
        <span/>
        <span style={{ fontSize: 9, fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.13em' }}>Equipo</span>
        <span style={{ fontSize: 9, fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.13em', textAlign: 'right' }}>Inc.</span>
      </div>

      {pcs.slice(0, 7).map((pc, i) => (
        <div key={pc.computadora_id}
          style={{
            display: 'grid', gridTemplateColumns: '26px 1fr 54px',
            gap: '0 10px', alignItems: 'center',
            padding: '8px 4px',
            borderBottom: '1px solid rgba(255,255,255,0.04)',
            borderRadius: 6, transition: 'background 0.15s',
          }}
          onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.025)'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <span style={{
            width: 22, height: 22, borderRadius: '50%', fontSize: 11, fontWeight: 700,
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            background: i < 3 ? 'rgba(185,28,28,0.7)' : 'rgba(255,255,255,0.06)',
            color: i < 3 ? '#fca5a5' : '#475569',
          }}>
            {i + 1}
          </span>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {(pc.codigo || `PC-${pc.numero}`).replace(/--+/g, '-')}
              </p>
              {pc.abiertos > 0 && (
                <span style={{
                  fontSize: 10, fontWeight: 600, color: '#fca5a5', flexShrink: 0,
                  background: 'rgba(185,28,28,0.25)', border: '1px solid rgba(239,68,68,0.25)',
                  padding: '1px 6px', borderRadius: 4,
                  display: 'flex', alignItems: 'center', gap: 4,
                }}>
                  <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }}/>
                  {pc.abiertos} abiertos
                </span>
              )}
              {pc.prioridad_alta > 0 && <span className="text-xs text-[color:var(--accent-warning-ui)]">
                {pc.prioridad_alta} de prioridad alta
              </span>}
            </div>
            <div style={{ marginTop: 5, height: 3, background: 'rgba(255,255,255,0.06)', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{
                width: `${(pc.total / max) * 100}%`, height: '100%', borderRadius: 2,
                /* Rojo vino suavizado — indicador de métrica, no alarma */
                background: i < 3
                  ? 'linear-gradient(90deg, #7f1d1d, #be3a3a)'
                  : 'linear-gradient(90deg, #4c1111, #7f1d1d)',
                transition: 'width 0.7s cubic-bezier(.4,0,.2,1)',
              }}/>
            </div>
          </div>

          <span style={{
            fontSize: 13, fontWeight: 700, color: '#fca5a5', textAlign: 'right',
            background: 'rgba(185,28,28,0.15)', border: '1px solid rgba(239,68,68,0.2)',
            padding: '2px 8px', borderRadius: 6, justifySelf: 'end',
          }}>
            {pc.total}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Tarjeta de resumen visual (hero KPI) ────────────────────────────────────
function SummaryCard({ label, value, destacado, sub }) {
  return <div className={'min-w-0 rounded-xl border border-[var(--surface-border)] p-3 ' +
    (destacado ? 'bg-emerald-500/10 text-[color:var(--accent-success-ui)]' : 'bg-[var(--surface-panel)]')}>
    <p className="text-sm font-semibold">{label}</p>
    <p className="text-2xl font-bold tabular-nums">{value}</p>
    {sub && <p className="text-xs text-[color:var(--text-secondary)]">{sub}</p>}
  </div>;
}

function MiniMetric({ label, value, sub, tone = 'blue' }) {
  const { themeKey } = useTheme();
  const isDay = themeKey === 'day';
  // Fondo neutro idéntico para todas — solo el número adopta el color del tono
  const numColors = {
    blue:  isDay ? '#1D4ED8' : '#93c5fd',
    green: isDay ? '#047857' : '#6ee7b7',
    amber: isDay ? '#B45309' : '#fbbf24',
    red:   isDay ? '#B91C1C' : '#fca5a5',
    slate: isDay ? '#334155' : '#94a3b8',
  };
  const numColor = numColors[tone] || numColors.blue;
  const cardBg   = isDay ? '#FFFFFF' : 'rgba(30,41,59,0.55)';
  const cardBdr  = isDay ? '#E2E8F0' : 'rgba(255,255,255,0.07)';
  // Label en formato título (no ALL-CAPS)
  const labelFmt = label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
  return (
    <div className="card-lift rounded-xl border px-4 py-3" style={{ background: cardBg, borderColor: cardBdr }}>
      <p className="text-[10px] font-semibold tracking-wide" style={{ color: isDay ? '#64748B' : '#64748B' }}>{labelFmt}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums" style={{ color: numColor }}>{value}</p>
      {sub && <p className="mt-1 text-xs" style={{ color: isDay ? '#4B5563' : '#94a3b8' }}>{sub}</p>}
    </div>
  );
}

// ─── Tarjeta KPI comparativa ─────────────────────────────────────────────────
function KpiComparativo({ emoji, label, actual, anterior, labelAnt, unidad = '', invertido = false }) {
  const delta = anterior > 0 ? pct(actual, anterior) : null;
  const sube  = actual >= anterior;
  const bueno = invertido ? !sube : sube;
  return (
    <div className="glass p-4 rounded-xl">
      <div className="flex items-start justify-between">
        <span className="text-xl">{emoji}</span>
        {delta !== null && (
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full
            ${bueno ? 'bg-green-900/40 text-green-400' : 'bg-red-900/40 text-red-400'}`}>
            {sube ? '▲' : '▼'} {Math.abs(delta)}%
          </span>
        )}
      </div>
      <p className="text-2xl font-bold text-white mt-2">{actual}{unidad}</p>
      <p className="text-xs text-slate-400 mt-0.5">{label}</p>
      <p className="text-xs text-slate-600 mt-1">{anterior}{unidad} en {labelAnt}</p>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// ─── Tab: Reporte Mensual ─────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════
function TabMensual() {
  const { themeKey } = useTheme();
  const isDay = themeKey === 'day';
  const hoy   = new Date();
  const [labs, setLabs]         = useState([]);
  const [labId, setLabId]       = useState('');
  const [mes, setMes]           = useState(hoy.getMonth() + 1);
  const [anio, setAnio]         = useState(hoy.getFullYear());
  const [datos, setDatos]       = useState(null);
  const [cargando, setCargando] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const [error, setError]       = useState('');
  const esQuimico = ['QUIMICA', 'AGROINDUSTRIA'].includes((labs.find(l => String(l.id) === String(labId))?.categoria || '').toUpperCase());

  useEffect(() => {
    api.get('/laboratorios?solo_activos=true')
      .then(r => { setLabs(r.data); if (r.data.length > 0) setLabId(r.data[0].id); })
      .catch(() => {});
  }, []);

  const cargar = useCallback(async () => {
    if (!labId || esQuimico) { setDatos(null); return; }
    setCargando(true); setError('');
    try {
      const { data } = await api.get(`/reportes/mensual?laboratorio_id=${labId}&mes=${mes}&anio=${anio}`);
      setDatos(data);
    } catch { setError('No se pudo cargar el reporte.'); }
    finally { setCargando(false); }
  }, [labId, mes, anio, esQuimico]);

  useEffect(() => { cargar(); }, [cargar]);

  const descargar = async () => {
    if (!labId) return;
    setDescargando(true);
    try {
      const resp = await api.get(
        `/reportes/mensual/excel?laboratorio_id=${labId}&mes=${mes}&anio=${anio}`,
        { responseType: 'blob' }
      );
      const url  = window.URL.createObjectURL(new Blob([resp.data]));
      const link = document.createElement('a');
      const lab  = labs.find(l => l.id === Number(labId));
      link.href  = url;
      link.setAttribute('download', `Reporte_${(lab?.nombre || 'Lab').replace(/ /g,'_')}_${MESES[mes]}_${anio}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch { setError('Error al generar el Excel.'); }
    finally { setDescargando(false); }
  };

  const anios = [];
  for (let y = hoy.getFullYear(); y >= 2024; y--) anios.push(y);

  return (
    <div className="space-y-5">
      {/* Filtros + descarga — todo en una sola fila */}
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs text-slate-400 mb-1">Laboratorio</label>
          <SelectDark value={labId} onChange={v => setLabId(Number(v))} className="min-w-[200px]"
            options={labs.map(l => ({ value: l.id, label: l.nombre }))}/>
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Mes</label>
          <SelectDark value={mes} onChange={v => setMes(Number(v))} className="w-36"
            options={MESES.slice(1).map((m, i) => ({ value: i + 1, label: m }))}/>
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Año</label>
          <SelectDark value={anio} onChange={v => setAnio(Number(v))} className="w-28"
            options={anios.map(y => ({ value: y, label: String(y) }))}/>
        </div>
        {!esQuimico && <button onClick={cargar} disabled={cargando}
          className="flex items-center gap-2 border border-white/15 text-slate-300 hover:bg-white/8 hover:text-white disabled:opacity-50 px-3 py-2 rounded-xl text-sm font-medium transition-colors"
          title="Actualizar">
          {cargando
            ? <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>
            : <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>}
        </button>}
        {/* Descargar Excel en la misma fila — extremo derecho */}
        {!esQuimico && <div className="ml-auto">
          <button onClick={descargar} disabled={descargando || !datos}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>
            {descargando ? 'Generando…' : 'Descargar Excel'}
          </button>
        </div>}
      </div>

      {esQuimico && <ReporteQuimica key={`${labId}-${mes}-${anio}`} laboratorioId={labId} mes={mes} anio={anio}/>}
      {error && !esQuimico && <p className="text-sm text-red-400 bg-red-900/30 border border-red-800 rounded-lg px-4 py-3">{error}</p>}
      {!esQuimico && cargando && !datos && (
        <div className="flex justify-center py-20">
          <svg className="animate-spin w-8 h-8 text-blue-400" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
          </svg>
        </div>
      )}

      {!esQuimico && datos && (
        <div className="space-y-5">
          <div className="glass px-5 py-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">{datos.laboratorio.nombre}</h2>
              <p className="text-slate-400 text-sm">{MESES[datos.periodo.mes]} {datos.periodo.anio} · Capacidad: {datos.laboratorio.capacidad} equipos</p>
            </div>
            <Delta actual={datos.sesiones.total} anterior={datos.comparativa.sesiones_mes_ant}
                   labelAnt={datos.comparativa.mes_ant_nombre}/>
          </div>

          {/* ── Resumen visual ── */}
          {datos.periodo.corte && <p className="text-sm text-[color:var(--text-secondary)]">
            {datos.periodo.futuro ? 'Periodo futuro. Aún no hay actividad al corte.' :
              datos.periodo.parcial ? 'Periodo parcial. Comparación contra el mismo tiempo transcurrido del mes anterior.' :
                'Periodo completo.'} · Corte {new Date(datos.periodo.corte).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })}
          </p>}
          {(datos.sesiones.abiertas > 0 || datos.sesiones.duraciones_por_revisar > 0 || datos.sesiones.incompletas > 0) &&
            <p role="status" className="rounded-xl border border-[var(--surface-border)] bg-amber-500/10 p-3 text-sm">
              Calidad de datos · {datos.sesiones.abiertas} abiertas, {datos.sesiones.duraciones_por_revisar} duraciones por revisar y {datos.sesiones.incompletas} incompletas.
              {' '}{datos.sesiones.horas_estimadas} h estimadas. Consulta el detalle por ID de sesión en Excel.
            </p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SummaryCard
              label="Total de sesiones"
              value={datos.sesiones.total}
              destacado
              sub={`${datos.sesiones.horas_total} h reales de sesiones cerradas`}
            />
            <SummaryCard
              label="Promedio por sesión"
              value={datos.sesiones.promedio_minutos != null
                ? `${datos.sesiones.promedio_minutos} min`
                : '—'}
              sub={`Docentes activos: ${datos.docentes.total}`}
            />
            <SummaryCard
              label="Alumnos únicos con asignación"
              value={datos.alumnos.total_unicos}
              sub={`${datos.alumnos.asistencias ?? 0} asistencias por sesión y matrícula`}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_420px] gap-4">
            <section className="glass p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <p className={`text-sm font-semibold ${isDay ? 'text-slate-900' : 'text-white'}`}>Métricas operativas</p>
                  <p className="text-xs text-[color:var(--text-secondary)]">Actividad del periodo. PCs y activos reflejan el inventario vigente.</p>
                </div>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <MiniMetric label="Docentes activos" value={datos.docentes.total} tone="blue" />
                <MiniMetric label="PCs operativas" value={`${datos.pcs.operativas}/${datos.pcs.total}`} tone="green" />
                <MiniMetric label="PCs en mant." value={datos.pcs.mantenimiento} tone={datos.pcs.mantenimiento > 0 ? 'amber' : 'slate'} />
                <MiniMetric label="Activos op." value={`${datos.activos.operativos}/${datos.activos.total}`} tone="green" />
                <MiniMetric label="Préstamos" value={datos.prestamos.total} sub={`${datos.prestamos.devueltos} devueltos`} tone="blue" />
                <MiniMetric label="Vencidos" value={datos.prestamos.vencidos} tone={datos.prestamos.vencidos > 0 ? 'red' : 'slate'} />
                <MiniMetric label="Incidentes" value={datos.incidentes.total} sub={`${datos.incidentes.reparados} reparados`} tone={datos.incidentes.total > 0 ? 'amber' : 'slate'} />
                <MiniMetric label="Bajas" value={datos.incidentes.baja} tone={datos.incidentes.baja > 0 ? 'red' : 'slate'} />
              </div>
            </section>

            <section className={`card-lift rounded-2xl border p-4 ${
              isDay ? 'bg-white border-slate-200' : 'bg-slate-900/70 border-slate-800'
            }`}>
              <p className={`text-sm font-semibold ${isDay ? 'text-slate-900' : 'text-white'}`}>Atención requerida</p>
              <div className="mt-3 space-y-2">
                {[
                  datos.prestamos.vencidos > 0 && ['Préstamos vencidos', `${datos.prestamos.vencidos} requieren seguimiento`, 'red'],
                  datos.pcs.mantenimiento > 0 && ['Equipos en mantenimiento', `${datos.pcs.mantenimiento} PC pendiente`, 'amber'],
                  datos.incidentes.pendientes > 0 && ['Incidentes pendientes', `${datos.incidentes.pendientes} sin resolver`, 'amber'],
                  (datos.activos.mantenimiento + datos.activos.danados) > 0 && ['Activos dañados / mantenimiento', `${datos.activos.mantenimiento + datos.activos.danados} activo(s)`, 'amber'],
                ].filter(Boolean).map(([title, detail, tone]) => (
                  <div key={title} className={`rounded-xl border px-3 py-2 ${
                    tone === 'red'
                      ? isDay ? 'bg-red-50 border-red-300'   : 'bg-red-950/25 border-red-700/40'
                      : isDay ? 'bg-amber-50 border-amber-300' : 'bg-amber-950/25 border-amber-700/40'
                  }`}>
                    {/* Texto quemado oscuro en modo día para WCAG — texto suave en modo noche */}
                    <p className={`text-sm font-semibold ${
                      tone === 'red'   ? (isDay ? 'text-red-900'   : 'text-red-200')
                                       : (isDay ? 'text-amber-900' : 'text-amber-200')
                    }`}>{title}</p>
                    <p className={`text-xs mt-0.5 ${
                      tone === 'red'   ? (isDay ? 'text-red-800/70'   : 'text-red-300/70')
                                       : (isDay ? 'text-amber-800/70' : 'text-amber-300/70')
                    }`}>{detail}</p>
                  </div>
                ))}
                {datos.prestamos.vencidos === 0 && datos.pcs.mantenimiento === 0 && datos.incidentes.pendientes === 0 && (datos.activos.mantenimiento + datos.activos.danados) === 0 && (
                  <div className={`rounded-xl border px-3 py-3 ${
                    isDay ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-emerald-950/25 border-emerald-700/40 text-emerald-200'
                  }`}>
                    <p className="text-sm font-semibold">Sin alertas críticas</p>
                    <p className="text-xs opacity-80">No hay vencidos, incidentes pendientes ni equipos en mantenimiento.</p>
                  </div>
                )}
              </div>
            </section>
          </div>

          <div className="hidden">
            <p style={{ fontSize: 10, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 12 }}>Actividad del mes</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard emoji="🗓️" label="Sesiones realizadas"  value={datos.sesiones.total}      color="blue"/>
              <StatCard emoji="👩‍🏫" label="Docentes activos"    value={datos.docentes.total}       color="purple"/>
              <StatCard emoji="🎓" label="Alumnos atendidos"   value={datos.alumnos.total_unicos} color="green"/>
              <StatCard emoji="⏱️" label="Horas de uso"        value={`${datos.sesiones.horas_total}h`} color="blue"/>
            </div>
          </div>

          <div className="hidden">
            <p style={{ fontSize: 10, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 12 }}>Estado del equipo</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard emoji="💻" label={`PCs operativas / ${datos.pcs.total}`}   value={datos.pcs.operativas}   color="green"/>
              <StatCard emoji="🔧" label="PCs en mantenimiento"                   value={datos.pcs.mantenimiento} color={datos.pcs.mantenimiento > 0 ? "yellow" : "gray"}/>
              <StatCard emoji="📦" label={`Activos op. / ${datos.activos.total}`} value={datos.activos.operativos} color="green"/>
              <StatCard emoji="⚠️" label="Activos dañados/mant."
                value={datos.activos.mantenimiento + datos.activos.danados}
                color={datos.activos.mantenimiento + datos.activos.danados > 0 ? "yellow" : "gray"}/>
            </div>
          </div>

          <div className="hidden">
            <p style={{ fontSize: 10, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 12 }}>Préstamos e incidentes</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard emoji="📤" label="Préstamos del mes"     value={datos.prestamos.total}    color="blue"/>
              <StatCard emoji="✅" label="Devueltos"              value={datos.prestamos.devueltos} color="green"/>
              <StatCard emoji="🔴" label="Préstamos vencidos"    value={datos.prestamos.vencidos} color={datos.prestamos.vencidos > 0 ? "red" : "gray"}/>
              <StatCard emoji="🛠️" label="Incidentes reportados" value={datos.incidentes.total}   color={datos.incidentes.total > 0 ? "yellow" : "gray"}/>
            </div>
          </div>

          {false && datos.incidentes.total > 0 && (
            <div className="glass p-4">
              <p className={`text-sm font-semibold mb-3 ${isDay ? 'text-slate-800' : 'text-gray-300'}`}>Seguimiento de incidentes</p>
              <div className="flex gap-3 flex-wrap">
                {[["Pendientes", datos.incidentes.pendientes, isDay ? "bg-amber-50 text-amber-800 border-amber-300" : "bg-yellow-900/40 text-yellow-300 border-yellow-700"],
                  ["Reparados",  datos.incidentes.reparados,  isDay ? "bg-emerald-50 text-emerald-800 border-emerald-300" : "bg-green-900/40 text-green-300 border-green-700"],
                  ["Baja",       datos.incidentes.baja,       isDay ? "bg-slate-100 text-slate-700 border-slate-300" : "bg-gray-700 text-gray-300 border-gray-600"],
                ].map(([lbl, val, cls]) => (
                  <div key={lbl} className={`border rounded-lg px-4 py-2 text-center ${cls}`}>
                    <p className="text-xl font-bold">{val}</p>
                    <p className="text-xs">{lbl}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className={`card-lift rounded-xl px-5 py-4 flex items-start gap-3 border ${
            isDay ? 'bg-emerald-50 border-emerald-200' : 'bg-blue-900/20 border-blue-800'
          }`}>
            <span className="text-2xl">📊</span>
            <div>
              <p className={`text-sm font-semibold ${isDay ? 'text-emerald-900' : 'text-blue-200'}`}>El reporte Excel incluye 7 hojas detalladas:</p>
              <p className={`text-xs mt-1 ${isDay ? 'text-emerald-800' : 'text-blue-300'}`}>
                Resumen · Sesiones por docente · Alumnos atendidos · Inicios por franja · Inventario vigente · Préstamos · Incidentes y mantenimiento
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// ─── Tab: Análisis Comparativo ────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════
function TabComparativo() {
  const [labs, setLabs]         = useState([]);
  const [labId, setLabId]       = useState('');
  const [datos, setDatos]       = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError]       = useState('');
  const [mesQuimico, setMesQuimico] = useState(new Date().getMonth() + 1);
  const [anioQuimico, setAnioQuimico] = useState(new Date().getFullYear());
  const esQuimico = ['QUIMICA', 'AGROINDUSTRIA'].includes((labs.find(l => String(l.id) === String(labId))?.categoria || '').toUpperCase());

  useEffect(() => {
    api.get('/laboratorios?solo_activos=true')
      .then(r => { setLabs(r.data); if (r.data.length > 0) setLabId(r.data[0].id); })
      .catch(() => {});
  }, []);

  const cargar = useCallback(async () => {
    if (!labs.length || esQuimico) { setDatos(null); return; }
    setCargando(true); setError('');
    try {
      const params = labId ? `?laboratorio_id=${labId}` : '';
      const { data } = await api.get(`/reportes/comparativo${params}`);
      setDatos(data);
    } catch { setError('No se pudo cargar el análisis comparativo.'); }
    finally { setCargando(false); }
  }, [labId, esQuimico, labs.length]);

  useEffect(() => { cargar(); }, [cargar]);

  if (esQuimico) return <div className="space-y-5">
    <div className="flex flex-wrap gap-3 items-end">
      <label>Laboratorio<SelectDark value={labId} onChange={v => setLabId(Number(v) || '')} options={labs.map(l => ({ value:l.id, label:l.nombre }))}/></label>
      <label>Mes de referencia<SelectDark value={mesQuimico} onChange={v => setMesQuimico(Number(v))} options={MESES.slice(1).map((m,i) => ({value:i+1,label:m}))}/></label>
      <label>Año<input className="input-dark w-28" type="number" min="2000" max="2200" value={anioQuimico} onChange={e => setAnioQuimico(Number(e.target.value))}/></label>
    </div>
    <ReporteQuimica key={`${labId}-${mesQuimico}-${anioQuimico}`} laboratorioId={labId} mes={mesQuimico} anio={anioQuimico} modo="comparativo"/>
  </div>;
  return (
    <div className="space-y-5">
      {/* Filtros — fila compacta */}
      <div className="flex flex-wrap items-end gap-3">
        {labs.length > 1 && (
          <div>
            <label className="block text-xs text-slate-400 mb-1">Laboratorio</label>
            <SelectDark value={labId} onChange={v => setLabId(Number(v) || '')} className="min-w-[200px]"
              options={[{ value: '', label: 'Todos los labs' }, ...labs.map(l => ({ value: l.id, label: l.nombre }))]}/>
          </div>
        )}
        <button onClick={cargar} disabled={cargando}
          className="p-2 rounded-xl border border-white/15 text-slate-400 hover:text-white hover:bg-white/8 disabled:opacity-50 transition-colors"
          title="Actualizar">
          {cargando
            ? <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>
            : <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>}
        </button>
        {datos && (
          <div className="flex items-center gap-2 text-xs text-slate-400 ml-2">
            <span className="px-2.5 py-1 rounded-full border border-blue-700 bg-blue-900/30 text-blue-300 font-semibold">
              {datos.cuatrimestre_actual.nombre}
            </span>
            <span>vs</span>
            <span className="px-2.5 py-1 rounded-full border border-slate-600 bg-white/4 text-slate-400 font-semibold">
              {datos.cuatrimestre_anterior.nombre}
            </span>
          </div>
        )}
      </div>

      {error && <p className="text-sm text-red-400 bg-red-900/30 border border-red-800 rounded-lg px-4 py-3">{error}</p>}
      {cargando && !datos && (
        <div className="flex justify-center py-20">
          <svg className="animate-spin w-8 h-8 text-blue-400" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
          </svg>
        </div>
      )}

      {datos && (
        <div className="space-y-5">

          {/* KPIs comparativos */}
          {datos.corte && <p className="text-sm text-[color:var(--text-secondary)]">
            {datos.corte.futuro ? 'El cuatrimestre seleccionado aún no inicia.' : datos.corte.parcial ?
              'Comparación al mismo tiempo transcurrido del cuatrimestre anterior.' : 'Comparación de cuatrimestres completos.'}
            {' '}Duraciones por revisar en el periodo seleccionado: {datos.corte.duraciones_por_revisar}.
          </p>}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <KpiComparativo emoji="🗓️" label="Sesiones en el cuatrimestre"
              actual={datos.resumen.sesiones_actual}
              anterior={datos.resumen.sesiones_anterior}
              labelAnt={datos.cuatrimestre_anterior.nombre}/>
            <KpiComparativo emoji="🎓" label="Alumnos únicos atendidos"
              actual={datos.resumen.alumnos_actual}
              anterior={datos.resumen.alumnos_anterior}
              labelAnt={datos.cuatrimestre_anterior.nombre}/>
            <KpiComparativo emoji="⏱️" label="Horas reales de sesiones cerradas" unidad="h"
              actual={datos.resumen.horas_actual}
              anterior={datos.resumen.horas_anterior}
              labelAnt={datos.cuatrimestre_anterior.nombre}/>
          </div>

          {/* Gráfica comparativa */}
          <GraficaComparativa
            tendencia={datos.tendencia}
            cuatActual={datos.cuatrimestre_actual.nombre}
            cuatAnterior={datos.cuatrimestre_anterior.nombre}/>

          {/* Heatmap */}
          <HeatmapHorasPico
            datos={datos.horas_pico}
            cuatrimestre={datos.cuatrimestre_actual.nombre}/>

          {/* Docentes + PCs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <RankingDocentes
              docentes={datos.top_docentes}
              cuatrimestre={datos.cuatrimestre_actual.nombre}/>
            <ComputadorasCriticas pcs={datos.computadoras_criticas}/>
          </div>

          {/* Nota interpretativa */}
          <div className="glass p-4 border border-white/5 rounded-xl">
            <p className="text-xs font-semibold text-slate-400 mb-2">📌 Cómo leer este reporte</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-500">
              <p>• <span className="text-slate-400">Gráfica:</span> barras grises = cuatrimestre anterior, azules = actual.</p>
              <p>• <span className="text-slate-400">Mapa:</span> muestra inicios entre las 07:00 y las 21:59, en hora de Ciudad de México.</p>
              <p>• <span className="text-slate-400">Docentes:</span> ordenados por sesiones registradas en el periodo seleccionado.</p>
              <p>• <span className="text-slate-400">Incidencias por PC:</span> últimos 365 días, con independencia del periodo seleccionado.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// ─── Página principal ─────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════
export default function Reportes() {
  const [tab, setTab] = useState('mensual');

  return (
    <AdminLayout>
      {/* Header */}
      <div className="flex items-start justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-white">Reportes</h1>
          <p className="text-slate-400 text-sm mt-0.5">
            {tab === 'mensual' ? 'Informe mensual de actividad por laboratorio' : 'Tendencias y análisis comparativo cuatrimestral'}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-white/4 rounded-xl w-fit mb-6 border border-white/6">
        {[
          { key: 'mensual',     label: '📋 Reporte Mensual' },
          { key: 'comparativo', label: '📈 Análisis Comparativo' },
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all
              ${tab === t.key
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/6'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'mensual'     && <TabMensual/>}
      {tab === 'comparativo' && <TabComparativo/>}
    </AdminLayout>
  );
}
