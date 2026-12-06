import { useState } from 'react';

const normalizar = valor => (valor || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export default function SelectorCompatibilidad({ titulo, opciones, seleccion, cambiar, dibujar }) {
  const [busqueda, setBusqueda] = useState('');
  const visibles = opciones.filter(o => normalizar([o.nombre, o.clave, o.categoria].join(' ')).includes(normalizar(busqueda.trim())));
  return <div className="min-w-0 space-y-2">
    {titulo && <h4 className="font-semibold">{titulo}</h4>}
    <label className="block text-sm">Buscar por nombre, clave o categoría
      <input type="search" className="input-dark mt-1 w-full" value={busqueda} onChange={e => setBusqueda(e.target.value)} />
    </label>
    <p className="text-sm" role="status">Seleccionados: {seleccion.length}</p>
    <div className="max-h-56 overflow-auto rounded-lg border border-[var(--surface-border)]">
      {visibles.map(o => <label key={o.id} className="flex cursor-pointer items-start gap-2 border-b border-[var(--surface-border)] p-2 text-sm">
        <input type="checkbox" className="mt-1" checked={seleccion.includes(o.id)} onChange={e =>
          cambiar(e.target.checked ? [...seleccion, o.id] : seleccion.filter(id => id !== o.id))} />
        <span className="min-w-0 break-words"><strong>{o.nombre}</strong>{dibujar(o)}</span>
      </label>)}
      {!visibles.length && <p className="p-2 text-sm">Sin coincidencias.</p>}
    </div>
  </div>;
}
