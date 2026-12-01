/**
 * TimeGrid — componente de cuadrícula semanal compartida
 *
 * Props:
 *   dias        {number[]}         — índices de días a mostrar (0=Lunes…5=Sábado)
 *   horas       {string[]}         — hora_inicio ordenada, ej. ['08:00','09:00',...]
 *   horaFinMap  {Record<string,string>} — { '08:00':'09:00', '09:00':'09:45', ... }
 *   renderCell  {(dia, hora) => ReactNode} — contenido de cada celda
 *   showBreak   {boolean}          — mostrar fila de receso 9:45→10:15 (default true)
 */

import React from 'react';

const DIAS_LABEL = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

// La cuadrícula representa periodos, no una línea de tiempo proporcional.
// Mantener una altura fija evita que un turno largo de un solo día deforme toda la semana.
const ROW_PX = 80;

// Estilos compartidos
const BG_DARK    = 'var(--timegrid-bg, rgb(2 6 23))';
const BORDER_ROW = 'var(--timegrid-row-border, rgba(255,255,255,0.04))';
const BORDER_COL = 'var(--timegrid-col-border, rgba(255,255,255,0.05))';
const BORDER_HDR = 'var(--timegrid-header-border, rgba(255,255,255,0.07))';

export default function TimeGrid({
  dias,
  horas,
  horaFinMap = {},
  renderCell,
  showBreak = true,
  compacto = false,
  extensiones,
}) {
  return (
    <div className={'time-grid ' + (compacto ? 'max-h-[65dvh] overflow-auto' : 'overflow-x-auto')}
      role={compacto ? 'region' : undefined} aria-label={compacto ? 'Cuadrícula semanal' : undefined}
      tabIndex={compacto ? 0 : undefined}>
      {/* border-separate + spacing:0 es necesario para que sticky funcione en Safari/Chrome */}
      <table
        className={'w-full text-sm ' + (compacto ? 'min-w-[58rem]' : '')}
        style={{
          borderCollapse: 'separate',
          borderSpacing: 0,
          background: BG_DARK,
          tableLayout: 'fixed',
        }}
      >
        {/* ── Cabecera de días ── */}
        <thead className={compacto ? 'sticky top-0 z-30' : undefined} style={compacto ? { background: BG_DARK } : undefined}>
          <tr>
            {/* Esquina */}
            <th
              className="sticky left-0 z-20"
              style={{
                background: BG_DARK,
                borderBottom: `1px solid ${BORDER_HDR}`,
                borderRight: `1px solid ${BORDER_COL}`,
                width: '76px',
                minWidth: '76px',
                padding: '10px 12px',
              }}
            >
              <span className={'text-xs font-semibold uppercase tracking-wider ' + (extensiones ? 'text-[color:var(--text-primary)]' : 'text-slate-600')}>Hora</span>
            </th>

            {/* Día por día */}
            {dias.map(d => (
              <th
                key={d}
                style={{
                  borderBottom: `1px solid ${BORDER_HDR}`,
                  borderRight: `1px solid ${BORDER_COL}`,
                  padding: '10px 8px',
                  minWidth: '110px',
                  textAlign: 'center',
                }}
              >
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  {DIAS_LABEL[d]}
                </span>
              </th>
            ))}
          </tr>
        </thead>

        {/* ── Cuerpo ── */}
        <tbody>
          {horas.map(hora => {
            const hFin  = horaFinMap[hora];
            const rowH  = compacto ? 64 : ROW_PX;

            return (
              <React.Fragment key={hora}>

                {/* Fila de receso entre 09:45 y 10:15 */}
                {showBreak && hora === '10:15' && (
                  <tr>
                    <td
                      colSpan={dias.length + 1}
                      style={{
                        padding: 0,
                        background: 'rgba(255,255,255,0.03)',
                        borderTop:    '1px dashed rgba(255,255,255,0.08)',
                        borderBottom: '1px dashed rgba(255,255,255,0.08)',
                      }}
                    >
                      <div className="flex items-center justify-center gap-2 px-3 py-1 text-slate-500 text-[11px] font-medium tracking-widest uppercase">
                        <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.07)' }} />
                        <span>{!compacto && '☕ '}Receso · 9:45 – 10:15</span>
                        <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.07)' }} />
                      </div>
                    </td>
                  </tr>
                )}

                {/* Fila de horario */}
                <tr>
                  {/* Columna de hora — sticky */}
                  <td
                    className="sticky left-0 z-10"
                    style={{
                      background: BG_DARK,
                      borderTop:   `1px solid ${BORDER_ROW}`,
                      borderRight: `1px solid ${BORDER_COL}`,
                      borderBottom: 'none',
                      height: `${rowH}px`,
                      width: '76px',
                      minWidth: '76px',
                      verticalAlign: 'middle',
                      padding: '0 12px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span className={'block font-mono text-xs font-semibold leading-tight ' + (extensiones ? 'text-[color:var(--text-primary)]' : 'text-slate-400')}>
                      {hora}
                    </span>
                    {hFin && (
                      <span className={'mt-0.5 block font-mono text-xs leading-tight ' + (extensiones ? 'text-[color:var(--text-secondary)]' : 'text-slate-600')}>
                        {hFin}
                      </span>
                    )}
                  </td>

                  {/* Celdas de contenido */}
                  {dias.map(dia => {
                    const extension = extensiones?.[dia]?.[hora];
                    if (extension === 0) return null;
                    return (
                    <td
                      key={dia}
                      rowSpan={extension > 1 ? extension : undefined}
                      style={{
                        borderTop:   `1px solid ${BORDER_ROW}`,
                        borderRight: `1px solid ${BORDER_COL}`,
                        borderBottom: 'none',
                        height: `${rowH * (extension || 1)}px`,
                        verticalAlign: 'top',
                        padding: '4px 6px',
                      }}
                    >
                      {renderCell(dia, hora)}
                    </td>
                    );
                  })}
                </tr>
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
