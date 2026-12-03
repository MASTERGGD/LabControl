import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RegistroSesionTutoria from './RegistroSesionTutoria';
import api from '../../hooks/useApi';
jest.mock('../../hooks/useApi', () => ({ get: jest.fn(), post: jest.fn(), put: jest.fn() }));
jest.mock('../../context/ToastContext', () => ({ useToast: () => ({ toast: jest.fn() }) }));
const grupo = { id: 1, carrera: 'TI', cuatrimestre: 1, grupo: 'A' };
const alumnos = [{ id: 3, nombre: 'Alumno Prueba', matricula: '123' }];

beforeEach(() => { localStorage.clear(); jest.clearAllMocks(); global.IS_REACT_ACT_ENVIRONMENT = true; });

test('abre el horario con fecha y hora precargadas', async () => {
  api.get.mockImplementation(url => Promise.resolve({ data: url.startsWith('/tutoria/programaciones') ? [] : [{ id: 7, fecha_programada: '2026-09-28', hora_inicio: '11:00', duracion_minutos: 60, lugar: 'Aula 1' }] }));
  const container = document.createElement('div'); const root = createRoot(container);
  try {
    await act(async () => root.render(<RegistroSesionTutoria grupo={grupo} alumnos={alumnos} origen={{ carga_docente_id: 7, fecha: '2026-09-28' }} onClose={() => {}} onGuardado={() => {}} />));
    expect(container.querySelector('input[type=date]').value).toBe('2026-09-28');
    expect(container.querySelector('input[type=time]').value).toBe('11:00');
    expect(container.textContent).toContain('Vinculada al horario del 28/9/2026');
  } finally { act(() => root.unmount()); }
});

test('consulta una sesión y permite editar el mismo registro con motivo', async () => {
  const sesion = { id: 9, revision: 1, fecha: '2026-09-28', hora_inicio: '11:00', duracion_minutos: 60, tipo_sesion: 'GRUPAL', categoria: 'ACADEMICO', tema: 'Tema original', carga_docente_id: 7, fecha_programada: '2026-09-28', registros: [{ alumno_id: 3, nombre: 'Alumno Prueba', matricula: '123', asistio: true, comentarios: '' }], historial: [] };
  api.get.mockImplementation(url => Promise.resolve({ data: url.endsWith('/9') ? { ...sesion, revision: 2 } : [] }));
  api.put.mockResolvedValue({ data: { id: 9 } });
  const container = document.createElement('div'); const root = createRoot(container); const onGuardado = jest.fn();
  try {
    await act(async () => root.render(<RegistroSesionTutoria grupo={grupo} alumnos={alumnos} sesion={sesion} onClose={() => {}} onGuardado={onGuardado} />));
    expect(container.querySelector('fieldset, textarea, input[type=checkbox]')).toBeNull();
    expect(container.textContent).toContain('Tutoría grupal');
    await act(async () => [...container.querySelectorAll('button')].find(b => b.textContent === 'Editar tutoría').click());
    expect(container.querySelector('fieldset').disabled).toBe(false);
    const motivo = [...container.querySelectorAll('label')].find(l => l.textContent.includes('Motivo de la corrección')).querySelector('textarea');
    const guardar = [...container.querySelectorAll('button')].find(b => b.textContent === 'Guardar cambios');
    expect(guardar.disabled).toBe(true);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(motivo, 'Corregir descripción');
      motivo.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(guardar.disabled).toBe(true);
    await act(async () => container.querySelector('input[aria-label^=Asistencia]').click());
    const promesa = Promise.withResolvers();
    api.put.mockReturnValueOnce(promesa.promise);
    await act(async () => { guardar.click(); guardar.click(); });
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.put).toHaveBeenCalledWith('/tutoria/sesiones/9', expect.objectContaining({ revision: 1, motivo_cambio: 'Corregir descripción', carga_docente_id: 7,
      registros: [expect.objectContaining({ alumno_id: 3, asistio: false })] }));
    await act(async () => promesa.resolve({ data: { id: 9 } }));
    expect(api.post).not.toHaveBeenCalled();
    expect(onGuardado).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Cambios guardados');
    expect(container.querySelector('h1').textContent).toBe('Tutoría grupal');
  } finally { act(() => root.unmount()); }
});

test('la ficha individual bloqueada muestra notas, canalizaciones e historial en lectura', async () => {
  const sesion = { id: 9, revision: 2, documento_version: '08', fecha: '2026-09-28', tipo_sesion: 'INDIVIDUAL',
    bloqueo_edicion: 'El periodo está cerrado', registros: [
      { alumno_id: 3, nombre: 'Alumno Prueba', matricula: '123', asistio: false, comentarios: 'Nota autorizada',
        requiere_canalizacion: true, canalizacion_existente: true, canalizacion: { motivo: 'Motivo privado' } },
    ], historial: [{ usuario: 'Tutor responsable', fecha: '2026-09-29T16:00:00Z', antes: { tema: 'Original' }, despues: { tema: 'Actualizado' } }] };
  const container = document.createElement('div'); const root = createRoot(container);
  try {
    await act(async () => root.render(<RegistroSesionTutoria grupo={grupo} alumnos={alumnos} sesion={sesion} onClose={() => {}} />));
    expect(container.textContent).toContain('Tutoría individual');
    expect(container.textContent).toContain('No asistió');
    expect(container.textContent).toContain('Canalización vinculada');
    expect(container.textContent).not.toContain('Motivo privado');
    expect(container.textContent).not.toContain('Editar tutoría');
    expect(container.querySelector('textarea, input[type=checkbox]')).toBeNull();
    expect(container.querySelector('tbody details').open).toBe(false);
    expect(container.textContent).toContain('Tutor responsable');
    expect(container.textContent).toContain('Revisión 2');
    expect(api.put).not.toHaveBeenCalled();
    expect(api.get).not.toHaveBeenCalled();
  } finally { act(() => root.unmount()); }
});
