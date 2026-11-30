export default function ContenidoComunicado({ titulo, contenido, emisor, vigencia, adjuntos = [] }) {
  return <div className="space-y-3 text-[color:var(--text-primary)]">
    {(emisor || titulo) && <header>
      {emisor && <p className="text-sm text-[color:var(--text-secondary)]">{emisor}</p>}
      {titulo && <h4 className="text-lg font-bold break-words">{titulo}</h4>}
    </header>}
    <p className="whitespace-pre-line break-words rounded-xl bg-emerald-500/5 p-4 text-sm leading-relaxed">{contenido}</p>
    {vigencia && <p className="text-xs text-[color:var(--text-secondary)]">Vigente hasta el {vigencia}</p>}
    {adjuntos.length > 0 && <ul aria-label="Archivos adjuntos" className="space-y-1 text-sm">
      {adjuntos.map((nombre, indice) => <li key={nombre + '-' + indice} className="break-all">{nombre}</li>)}
    </ul>}
  </div>;
}
