import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import HistorialClasesDocente from './HistorialClasesDocente';
import api from '../../hooks/useApi';

jest.mock('../../context/PeriodoContext', () => ({
  usePeriodo: () => ({ periodo: { id: 3, clave: 'SEP-DIC 2026' }, periodos: [], cargando: false }),
}));
jest.mock('../../components/AdminLayout', () => ({ children }) => <div className="siga-main">{children}</div>);
jest.mock('../../components/AgendaPracticasDocente', () => () => null);
jest.mock('../../hooks/useApi', () => ({ get: jest.fn() }));

const motivo = 'Desfile del 20 de noviembre';
const base = {
  id: 1, estado: 'NO_IMPARTIDA', fecha: '2026-11-20', motivo_no_impartida: motivo,
  estado_reposicion: 'NO_REQUERIDA', resumen: { total: 0 },
  carga: { actividad_nombre: 'Minería de Texto', grupo: '7° A', periodo: 'SEP-DIC 2026', hora_inicio: '10:15', hora_fin: '12:00' },
};

let host, root;
beforeEach(() => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.resetAllMocks();
  jest.useRealTimers();
  sessionStorage.clear();
});

function Detalle() {
  const navegar = useNavigate();
  return <button onClick={() => navegar(-1)}>Regresar</button>;
}

async function abrirHistorial(clases, ruta = '/docente/historial-clases', pagina = 1) {
  api.get.mockResolvedValue({ data: {
    elementos: clases, total: pagina * 20, pagina,
    resumen: { total: pagina * 20, impartidas: 0, noImpartidas: 1, concluidas: 1, pendientes: 0, asistencia: null },
    accesos: { no_impartidas: 1, sin_tema: 0 },
  } });
  await act(async () => root.render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/docente/historial-clases" element={<HistorialClasesDocente />} />
        <Route path="/docente/clase/:id" element={<Detalle />} />
      </Routes>
    </MemoryRouter>,
  ));
  await act(async () => jest.advanceTimersByTime(200));
  return host.querySelector('button[aria-expanded="false"].grid');
}

test('prioriza motivo y reposición y omite la nota automática repetida', async () => {
  const fila = await abrirHistorial([{
    ...base, observacion_general: `Clase no impartida\nReposicion no requerida: ${motivo}`,
  }]);
  expect(fila.textContent).toContain(motivo);
  expect(fila.textContent).toContain('Sin reposición');
  expect(fila.textContent).not.toMatch(/Sin tema registrado|0 alumnos|Nota/);
  await act(async () => fila.click());
  const detalle = fila.parentElement.querySelector('dl');
  expect(detalle.textContent).toContain('SEP-DIC 2026');
  expect(detalle.textContent).not.toMatch(/Cumplimiento|Observación adicional/);
  expect(detalle.textContent.split(motivo)).toHaveLength(2);
});

test('conserva una observación distinta y reconoce la reposición vinculada', async () => {
  const reposicion = {
    ...base, id: 2, fecha: '2026-11-27', estado: 'PROGRAMADA',
    es_reposicion: true, clase_origen_id: 1, estado_reposicion: 'PROGRAMADA',
  };
  const fila = await abrirHistorial([{
    ...base, estado_reposicion: 'PENDIENTE',
    observacion_general: `Clase no impartida: ${motivo}\nSe avisó al grupo por el canal institucional.`,
    reposicion,
  }]);
  expect(fila.textContent).toContain('Reposición programada');
  await act(async () => fila.click());
  expect(fila.parentElement.querySelector('dl').textContent).toContain('Se avisó al grupo por el canal institucional.');
});

test('consulta el periodo global y restaura filtros, página, fila, foco y desplazamiento al volver', async () => {
  const fila = await abrirHistorial([{ ...base, estado: 'CERRADA' }], '/docente/historial-clases?buscar=Miner%C3%ADa&pagina=2', 2);
  expect(api.get).toHaveBeenLastCalledWith('/docencia/historial/paginado', expect.objectContaining({
    params: expect.objectContaining({ periodo_id: 3, buscar: 'Minería', pagina: 2 }),
  }));
  await act(async () => fila.click());
  host.querySelector('.siga-main').scrollTop = 420;
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Ver registro completo').click());
  await act(async () => host.querySelector('button').click());
  await act(async () => jest.advanceTimersByTime(200));
  await act(async () => jest.advanceTimersByTime(32));
  expect(host.querySelector('#historial-clase-1').getAttribute('aria-expanded')).toBe('true');
  expect(document.activeElement.id).toBe('historial-clase-1');
  expect(host.querySelector('.siga-main').scrollTop).toBe(420);
  expect(host.querySelector('input').value).toBe('Minería');
  expect(api.get.mock.calls.at(-1)[1].params.pagina).toBe(2);
});

test('solicita todos los periodos sin inyectar el periodo global', async () => {
  await abrirHistorial([base], '/docente/historial-clases?periodo=TODOS');
  expect(api.get.mock.calls.at(-1)[1].params).toEqual(expect.objectContaining({
    periodo_id: undefined, sin_contexto_periodo: true,
  }));
});

test('conserva tema, asistencia y avance de una clase impartida', async () => {
  const fila = await abrirHistorial([{
    ...base, estado: 'CERRADA', motivo_no_impartida: null,
    resumen: { total: 10, presente: 9 }, bitacora: { tema_impartido: 'Evaluación', avance_planeacion: 80 },
  }]);
  expect(fila.textContent).toContain('Evaluación');
  expect(fila.textContent).toContain('90%');
  await act(async () => fila.click());
  expect(fila.parentElement.textContent).toContain('80%');
});
