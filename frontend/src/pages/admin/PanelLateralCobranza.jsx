import { useEffect, useRef } from 'react';

const boton = 'rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold';

export default function PanelLateral({ titulo, cerrar, permitirCerrar = () => true, acciones, children }) {
  const dialogo = useRef(null);
  useEffect(() => { dialogo.current.showModal(); }, []);

  return <dialog ref={dialogo} onClose={e => { if (!e.currentTarget.open) cerrar(); }}
    onCancel={e => { if (!permitirCerrar()) e.preventDefault(); }} aria-label={titulo}
    className="fixed inset-y-0 left-auto right-0 m-0 h-[100dvh] max-h-none w-full max-w-xl overflow-hidden border-l border-[var(--surface-border)] bg-[var(--dropdown-bg)] text-[color:var(--text-primary)] backdrop:bg-black/50">
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--surface-border)] p-4 sm:px-6">
        <h2 className="text-xl font-bold">{titulo}</h2>
        <button type="button" className={boton} onClick={() => { if (permitirCerrar()) dialogo.current.close(); }}>Cerrar</button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:px-6">{children}</div>
      {acciones && <footer className="flex shrink-0 flex-wrap gap-2 border-t border-[var(--surface-border)] p-4 sm:px-6">{acciones}</footer>}
    </div>
  </dialog>;
}
