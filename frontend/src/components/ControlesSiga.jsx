import { forwardRef, useEffect, useId, useRef, useState } from 'react';

const acento = 'text-[color:var(--accent-success-ui)]';
const variantes = {
  ok: ['bg-emerald-500/10 ' + acento, '✓'],
  neutro: ['bg-slate-500/10 text-[color:var(--text-secondary)]', '−'],
  pendiente: ['bg-amber-500/10 text-[color:var(--accent-warning-ui)]', '!'],
};

export function EstadoSiga({ tono = 'ok', children }) {
  const [estilo, simbolo] = variantes[tono];
  return <span className={'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ' + estilo}>
    <span aria-hidden="true">{simbolo}</span>{children}
  </span>;
}

function normalizar(texto) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-MX');
}

export function Coincidencia({ texto, consulta }) {
  const palabras = [...new Set(normalizar(consulta).trim().split(/\s+/).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  if (!palabras.length) return texto;
  const patron = new RegExp(palabras.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  const partes = [];
  const posiciones = [];
  let indice = 0;
  for (const caracter of texto) {
    for (let i = 0; i < normalizar(caracter).length; i++) posiciones.push(indice);
    indice += caracter.length;
  }
  posiciones.push(texto.length);
  let anterior = 0;
  for (const hallazgo of normalizar(texto).matchAll(patron)) {
    const inicio = posiciones[hallazgo.index];
    const fin = posiciones[hallazgo.index + hallazgo[0].length];
    if (inicio < anterior || fin <= inicio) continue;
    partes.push(texto.slice(anterior, inicio), <mark key={inicio} className="rounded-sm bg-emerald-500/15 text-inherit">{texto.slice(inicio, fin)}</mark>);
    anterior = fin;
  }
  partes.push(texto.slice(anterior));
  return partes;
}

export const CampoBusquedaSiga = forwardRef(function CampoBusquedaSiga({ id, valor, cambiar, etiqueta, ...props }, ref) {
  const generado = useId();
  const inputId = id || generado;
  return <div className="space-y-1">
    <label className="block text-sm font-medium" htmlFor={inputId}>{etiqueta}</label>
    <div className="relative">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        className={'pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 ' + acento}>
        <circle cx="10.8" cy="10.8" r="6" /><path d="m15 15 5 5" />
      </svg>
      <input {...props} id={inputId} ref={ref} type="text" inputMode="search"
        className="input-dark !px-9" value={valor} onChange={e => cambiar(e.target.value)} />
      {valor && <button type="button" aria-label="Limpiar búsqueda" disabled={props.disabled}
        className={'absolute right-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full hover:bg-emerald-500/10 ' + acento}
        onClick={() => {
          cambiar('');
          document.getElementById(inputId)?.focus();
        }}>×</button>}
    </div>
  </div>;
});

export function AutocompleteSiga({ etiqueta, valor, cambiar, opciones, estado, elegir, dibujar, disabled }) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);
  const mostrar = abierto && Boolean(valor.trim());
  const indice = activo < opciones.length ? activo : -1;
  const lista = useRef(null);

  useEffect(() => {
    if (indice >= 0) lista.current?.children[indice]?.scrollIntoView?.({ block: 'nearest' });
  }, [indice]);

  const seleccionar = item => {
    setAbierto(false);
    setActivo(-1);
    elegir(item);
  };

  return <div className="relative">
    <CampoBusquedaSiga id={id} etiqueta={etiqueta} valor={valor} disabled={disabled} autoComplete="off" maxLength={120}
      cambiar={texto => { cambiar(texto); setActivo(-1); setAbierto(true); }}
      role="combobox" aria-autocomplete="list" aria-expanded={mostrar} aria-controls={mostrar ? id + '-lista' : undefined}
      aria-activedescendant={mostrar && indice >= 0 ? id + '-' + indice : undefined}
      onFocus={() => setAbierto(true)} onBlur={() => { setAbierto(false); setActivo(-1); }}
      onKeyDown={e => {
        if (e.key === 'Escape') { setAbierto(false); setActivo(-1); return; }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (mostrar && indice >= 0) seleccionar(opciones[indice]);
          return;
        }
        if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !opciones.length) return;
        e.preventDefault();
        setAbierto(true);
        setActivo(e.key === 'ArrowDown' ? (indice + 1) % opciones.length : indice <= 0 ? opciones.length - 1 : indice - 1);
      }} />
    {mostrar && <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] shadow-lg">
      <p role="status" className="border-b border-[var(--surface-border)] px-3 py-2 text-xs text-[color:var(--text-secondary)]">{estado}</p>
      <ul ref={lista} id={id + '-lista'} role="listbox" aria-label="Coincidencias de alumnos"
        className="max-h-56 divide-y divide-[var(--surface-border)] overflow-y-auto [scrollbar-color:var(--accent-success-ui)_transparent]">
        {opciones.map((item, i) => <li key={item.id} id={id + '-' + i} role="option" aria-selected={indice === i}
          className={'cursor-pointer px-3 py-2.5 ' + (indice === i ? 'bg-emerald-500/15' : 'hover:bg-emerald-500/10')}
          onMouseDown={e => e.preventDefault()} onClick={() => seleccionar(item)}>
          {dibujar(item)}
        </li>)}
      </ul>
      {opciones.length > 0 && <p className="border-t border-[var(--surface-border)] px-3 py-2 text-xs text-[color:var(--text-secondary)]">
        Usa ↑ ↓ para navegar y Enter para seleccionar.
      </p>}
    </div>}
  </div>;
}
