const iconos = {
  alumno: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  servicio: 'M9 5H5v16h14V5h-4M9 9h6M9 13h6M9 17h4M9 3h6v4H9Z',
  pago: 'M3 6h18v12H3zM7 12h.01M17 12h.01M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  activo: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm-4-10 3 3 5-6',
  edificio: 'M3 21h18M6 21V5h8v16m0-11h4v11M9 9h2m-2 4h2m-2 4h2',
  recibo: 'M5 3l2 1 2-1 3 1 3-1 2 1 2-1v18l-2-1-2 1-3-1-3 1-2-1-2 1zm4 5h6m-6 4h6m-6 4h3',
  impresora: 'M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7zM17 11h1',
  descarga: 'M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5',
  candado: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
  total: 'M4 20h16M7 16v-4m5 4V8m5 8V4',
  sesion: 'M8 5v14l11-7-11-7Z',
  pc: 'M4 4h16v12H4zM8 20h8m-4-4v4',
  calendario: 'M4 6h16v14H4zM8 3v6m8-6v6M4 11h16',
  prestamo: 'M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4',
  incidente: 'm12 3 10 18H2zM12 9v4m0 3v1',
  actualizar: 'M20 7v5h-5M4 17v-5h5m-4-3a8 8 0 0 1 13-3l2 2M4 16l2 2a8 8 0 0 0 13-3',
};

export function IconoSiga({ tipo }) {
  return <svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={iconos[tipo]} /></svg>;
}
