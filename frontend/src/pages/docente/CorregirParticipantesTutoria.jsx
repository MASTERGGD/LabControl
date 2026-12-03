import { useEffect, useRef, useState } from 'react';
import { formatNombre } from '../../utils/presentacion';
import { consultarParticipantes } from './FichaSesionTutoria';

const secundario = 'text-[color:var(--text-secondary)]';
const foco = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';
const boton = `min-h-10 rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold ${foco}`;

export default function CorregirParticipantesTutoria({ registros, participantes, historicos, cancelar, aplicar }) {
  const dialogo = useRef(null);
  const [consulta, setConsulta] = useState('');
  const [seleccion, setSeleccion] = useState(() => new Set(participantes));
  const visibles = consultarParticipantes(registros, consulta, 'todos');
  const anterior = new Set(participantes);
  const agregados = [...seleccion].filter(id => !anterior.has(id)).length;
  const retirados = participantes.filter(id => !seleccion.has(id)).length;

  useEffect(() => {
    const modal = dialogo.current;
    modal.showModal();
    return () => { if (modal.open) modal.close(); };
  }, []);

  return <dialog ref={dialogo} aria-labelledby="tutoria-corregir-titulo" aria-describedby="tutoria-corregir-ayuda"
    onCancel={event => { event.preventDefault(); cancelar(); }}
    className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--dropdown-bg)] p-0 text-[color:var(--text-primary)] shadow-xl backdrop:bg-slate-950/65">
    <div className="flex max-h-[85dvh] flex-col">
      <header className="shrink-0 space-y-2 border-b border-[var(--surface-border)] p-4">
        <h2 id="tutoria-corregir-titulo" className="font-semibold">Corregir participantes</h2>
        <p className={`text-sm ${secundario}`}>Selecciona los estudiantes que deben formar parte de esta tutoría.</p>
        <p id="tutoria-corregir-ayuda" className={`text-xs ${secundario}`}>Cambiar la lista de participantes y registrar una falta son acciones distintas. Los registros ya guardados se protegen para conservar su historial.</p>
        <label className="block text-xs font-medium">Buscar por nombre o matrícula
          <input autoFocus type="search" value={consulta} onChange={e => setConsulta(e.target.value)} className={`input-dark mt-1 w-full ${foco}`} />
        </label>
      </header>
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain px-4">
        {visibles.length ? <ul className="divide-y divide-[var(--surface-border)]">
          {visibles.map(registro => {
            const id = String(registro.alumno_id);
            const protegido = historicos.has(id) || registro.canalizacion_existente;
            return <li key={id}>
              <label className="flex items-start gap-3 py-2">
                <input type="checkbox" checked={seleccion.has(id)} disabled={protegido}
                  onChange={event => {
                    const marcado = event.target.checked;
                    setSeleccion(actual => {
                      const siguiente = new Set(actual);
                      if (marcado) siguiente.add(id);
                      else siguiente.delete(id);
                      return siguiente;
                    });
                  }} className={`mt-1 size-4 shrink-0 accent-emerald-600 ${foco}`} />
                <span className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">
                  {formatNombre(registro.nombre)}
                  <span className={`block text-xs font-normal ${secundario}`}>{registro.matricula}</span>
                  {protegido && <span className={`block text-xs font-normal ${secundario}`}>{registro.canalizacion_existente ? 'Canalización vinculada' : 'Registro histórico protegido'}</span>}
                </span>
              </label>
            </li>;
          })}
        </ul> : <p className={`py-3 text-sm ${secundario}`}>Ningún estudiante coincide con la búsqueda.</p>}
      </div>
      <footer className="shrink-0 space-y-2 border-t border-[var(--surface-border)] p-4">
        <p role="status" className={`text-xs ${secundario}`}>{seleccion.size} seleccionados · {agregados} por agregar · {retirados} por retirar del borrador</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={cancelar} className={boton}>Cancelar</button>
          <button type="button" disabled={!agregados && !retirados} onClick={() => aplicar([...seleccion])}
            className={`${boton} bg-emerald-700 text-[#fff] hover:bg-emerald-800 disabled:opacity-50`}>Aplicar selección</button>
        </div>
      </footer>
    </div>
  </dialog>;
}
