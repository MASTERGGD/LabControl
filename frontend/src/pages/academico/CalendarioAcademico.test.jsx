import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CalendarioAcademico from './CalendarioAcademico';
import api from '../../hooks/useApi';

jest.mock('../../components/AdminLayout', () => ({ children }) => <div>{children}</div>);
jest.mock('../../hooks/useApi', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('../../context/PeriodoContext', () => ({
  usePeriodo: () => ({ periodo: { id: 1, clave: 'SEP-DIC 2026', puede_administrar: true } }),
}));

test('abre las fechas primero y permite filtrar y desplegar las materias de cada docente', async () => {
  const resumen = { clases_abiertas: 0, clases_esperadas: 2, asistencias_registradas: 1, fechas_sin_registro: ['2026-11-24'], fechas_no_impartidas: ['2026-10-15'], detalle_no_impartidas: [{ fecha: '2026-10-15', motivo: 'Reunión de academia', estado_reposicion: 'NO_REQUERIDA' }] };
  const carga = { docente_id: 1, docente: 'Ana de prueba', grupo: '4° A', programa_educativo: 'Ingeniería Industrial', estado: 'PENDIENTE_REVISION', resumen };
  api.get.mockImplementation(url => Promise.resolve({ data: url === '/calendario-academico'
    ? { estado: 'BORRADOR', puede_editar: true, eventos: [] }
    : { estado: 'CONFIRMACION', confirmacion_vigente: true, confirmacion_inicio: '2026-11-25', confirmacion_fin: '2026-11-30', cargas: [
      { ...carga, carga_id: 1, materia: 'Minería de Texto', dia_semana: 1, hora_inicio: '09:00', hora_fin: '10:00' },
      { ...carga, carga_id: 2, materia: 'Bases de Datos', estado: 'CONFIRMADA_DOCENTE' },
      { ...carga, carga_id: 3, materia: 'Minería de Texto', dia_semana: 3, hora_inicio: '12:00', hora_fin: '13:00',
        resumen: { ...resumen, fechas_sin_registro: ['2026-10-22'], detalle_no_impartidas: [] } },
    ] } }));
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const boton = texto => [...host.querySelectorAll('button')].find(b => b.textContent.includes(texto));
  const textoVisible = boton => boton.lastElementChild.textContent;
  const portapapeles = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  try {
    await act(async () => root.render(<CalendarioAcademico />));
    expect(boton('Publicar calendario')).toBeDefined();
    expect(boton('Ana de prueba')).toBeUndefined();
    await act(async () => boton('Cierre académico').click());
    expect(boton('Publicar calendario')).toBeUndefined();
    expect(boton('Ana de prueba').getAttribute('aria-expanded')).toBe('false');
    await act(async () => boton('Ana de prueba').click());
    expect(host.textContent).toContain('Minería de Texto');
    const materia = [...host.querySelectorAll('summary')].filter(item => item.textContent.includes('Minería de Texto'));
    expect(materia).toHaveLength(1);
    expect(materia[0].textContent).toContain('2 horarios');
    expect(materia[0].textContent).toContain('2 sin registro');
    await act(async () => materia[0].click());
    const meses = [...materia[0].parentElement.querySelectorAll('details')];
    expect(meses.find(item => item.firstElementChild.textContent.includes('noviembre')).open).toBe(true);
    expect(meses.find(item => item.firstElementChild.textContent.includes('octubre')).open).toBe(false);
    const noImpartida = materia[0].parentElement.querySelector('time[datetime="2026-10-15"]').closest('li');
    expect(noImpartida.textContent).toContain('09:00–10:00');
    expect(noImpartida.textContent).toContain('No impartida');
    expect(noImpartida.textContent).toContain('Sin reposición');
    expect(materia[0].textContent).toContain('Ingeniería Industrial');
    const copiarMateria = host.querySelector('button[aria-label^="Copiar materia: Minería de Texto"]');
    await act(async () => copiarMateria.click());
    const texto = host.querySelector('textarea[aria-label="Resumen para copiar"]').value;
    expect(texto).toContain('Minería de Texto · 4.º A · Ingeniería Industrial');
    expect(texto).not.toContain('Bases de Datos');
    expect(textoVisible(copiarMateria)).toBe('Copiar materia');
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    jest.useFakeTimers();
    await act(async () => copiarMateria.click());
    expect(writeText).toHaveBeenCalledWith(texto);
    expect(textoVisible(copiarMateria)).toBe('✓ Copiado');
    expect(textoVisible(host.querySelector('button[aria-label^="Copiar materia: Bases de Datos"]'))).toBe('Copiar materia');
    await act(async () => jest.advanceTimersByTime(2000));
    expect(textoVisible(copiarMateria)).toBe('Copiar materia');
    const copiarDocente = host.querySelector('button[aria-label="Copiar resumen para el docente"]');
    await act(async () => copiarDocente.click());
    expect(textoVisible(copiarDocente)).toBe('✓ Copiado');
    expect(textoVisible(copiarMateria)).toBe('Copiar materia');
    await act(async () => jest.advanceTimersByTime(2000));
    expect(textoVisible(copiarDocente)).toBe('Copiar resumen para el docente');
    expect(host.textContent).toContain('Reunión de academia');
    expect(host.textContent).toContain('Por confirmar por el docente');
    expect(host.textContent).toContain('Martes 09:00–10:00');
    expect(host.textContent).toContain('Bases de Datos');
    await act(async () => {
      const filtro = host.querySelector('select');
      filtro.value = 'pendientes';
      filtro.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(host.textContent).toContain('Minería de Texto');
    expect(host.textContent).not.toContain('Bases de Datos');
    await act(async () => boton('Calendario de fechas').click());
    expect(boton('Publicar calendario')).toBeDefined();
    await act(async () => boton('Regularización').click());
    expect(host.textContent).toContain('Solicitudes de regularización');
    expect(host.textContent).not.toContain('Ordenar docentes');
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
    if (portapapeles) Object.defineProperty(navigator, 'clipboard', portapapeles);
    else delete navigator.clipboard;
  }
});


const historicas = [
  { carga_id: 136, docente_id: 7, docente: 'Docente de ejemplo A', materia: 'Sistemas agrícolas',
    dia_semana: 3, hora_inicio: '08:00', hora_fin: '09:45',
    sucesora: { id: 328, materia: 'Sistemas agrícolas II', dia_semana: 4, hora_inicio: '10:00', hora_fin: '11:00' },
    sesiones: [{ id: 1, fecha: '2026-09-03', estado: 'ABIERTA' }] },
  { carga_id: 166, docente_id: 7, docente: 'Docente de ejemplo A', materia: 'Ética profesional',
    dia_semana: 3, hora_inicio: '12:00', hora_fin: '14:00',
    sesiones: [{ id: 2, fecha: '2026-09-24', estado: 'CORRECCION' }] },
  { carga_id: 115, docente_id: 8, docente: 'Docente de ejemplo B', materia: 'Comunicación',
    sesiones: [{ id: 3, fecha: '2026-09-11', estado: 'RESUELTA_ADMINISTRATIVA' }], cierre_administrativo: {} },
];

function datosHistoricos(cierre) {
  return { periodo_id: 1, periodo: 'SEP-DIC 2026', estado: 'CONFIRMACION', puede_administrar: true,
    confirmacion_inicio: '2026-12-14', confirmacion_fin: '2026-12-18', cargas: [],
    operaciones_academicas_activas: 2, operaciones_historicas: historicas, ...cierre };
}

async function renderHistoricas(cierre) {
  api.get.mockImplementation(url => Promise.resolve({ data: url === '/calendario-academico'
    ? { estado: 'PUBLICADO', puede_editar: true, eventos: [] } : datosHistoricos(cierre) }));
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const boton = (texto, contenedor = host) => [...contenedor.querySelectorAll('button')].find(b => b.textContent.includes(texto));
  await act(async () => root.render(<CalendarioAcademico />));
  await act(async () => boton('Cierre académico').click());
  const resumen = texto => [...host.querySelectorAll('summary')].find(s => s.textContent.includes(texto));
  const seccion = resumen('Clases pendientes de asignaciones anteriores').parentElement;
  return { host, root, boton, resumen, seccion };
}

test.each([
  [{ permite_cierre_administrativo: false }, '19 de diciembre de 2026', true],
  [{ estado: 'ACTIVO', confirmacion_fin: null, permite_cierre_administrativo: false }, 'Todavía no hay una fecha definida', true],
  [{ estado: 'CERRADO', permite_cierre_administrativo: false }, 'El cuatrimestre ya está cerrado', false],
  [{ puede_administrar: false, permite_cierre_administrativo: false }, null, false],
])('explica la disponibilidad de las clases anteriores según la respuesta del servidor', async (cierre, texto, aparece) => {
  const { host, root, boton, resumen, seccion } = await renderHistoricas(cierre);
  try {
    expect(seccion.querySelector('summary').textContent).toContain('2 clases pendientes · 1 docente · 2 asignaciones anteriores');
    const docente = resumen('Docente de ejemplo A');
    expect(docente.parentElement.open).toBe(false);
    expect(docente.textContent).toContain('2 clases pendientes');
    expect(resumen('Docente de ejemplo B').textContent).toContain('0 clases pendientes');
    expect(seccion.textContent).toContain('Asignación que la sustituyó #328 · Sistemas agrícolas II · Viernes 10:00–11:00');
    expect(seccion.textContent).toContain('No se identificó una asignación activa que la sustituyera.');
    expect(seccion.textContent).toContain('En corrección');
    expect(seccion.textContent).toContain('Resuelta administrativamente');
    expect(resumen('¿Por qué aparecen estas clases?').parentElement.textContent).toContain('no acredita');
    const aviso = seccion.querySelector('#aviso-resolucion-historica');
    if (texto) expect(aviso.textContent).toContain(texto);
    else expect(aviso).toBeNull();
    const accion = boton('Resolver clases pendientes', seccion);
    if (aparece) expect(accion.disabled).toBe(true);
    else expect(accion).toBeUndefined();
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test.each([[false, [136]], [true, [136, 166]]])('conserva la vista previa y la confirmación de una o varias asignaciones', async (lote, cargas) => {
  const { host, root, boton, seccion } = await renderHistoricas({ permite_cierre_administrativo: true });
  const base = { periodo_id: 1, cargas, motivo: 'Motivo de prueba', historicas: true };
  const vistaPrevia = { vista_previa: 'huella-prueba', cargas: historicas.slice(0, cargas.length).map(fila => ({
    carga_id: fila.carga_id, resumen: { clases_esperadas: 0, fechas_sin_registro: [] }, sesiones_activas: fila.sesiones,
  })) };
  api.post.mockReset().mockResolvedValueOnce({ data: vistaPrevia }).mockResolvedValueOnce({ data: datosHistoricos() });
  try {
    const accion = boton('Resolver clases pendientes', seccion);
    expect(accion.disabled).toBe(false);
    await act(async () => accion.click());
    const dialogo = host.querySelector('[role="dialog"]');
    const checks = dialogo.querySelectorAll('input[type="checkbox"]');
    await act(async () => (lote ? checks[0] : checks[1]).click());
    const motivo = dialogo.querySelector('textarea');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(motivo, base.motivo);
      motivo.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => dialogo.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(api.post).toHaveBeenNthCalledWith(1, '/cierre-academico/cierre-administrativo', { ...base, vista_previa: undefined });
    expect(dialogo.textContent).toContain('no acredita que las clases hayan sido impartidas');
    await act(async () => dialogo.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(api.post).toHaveBeenNthCalledWith(2, '/cierre-academico/cierre-administrativo', { ...base, vista_previa: 'huella-prueba' });
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
