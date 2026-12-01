import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import Horarios from './Horarios';
import api from '../../hooks/useApi';
jest.mock('../../hooks/useApi',()=>({get:jest.fn(),post:jest.fn()}));
jest.mock('../../components/AdminLayout',()=>({children})=><div>{children}</div>);
let mockUsuario={rol:'ADMIN'};
jest.mock('../../context/AuthContext',()=>({useAuth:()=>({usuario:mockUsuario})}));
jest.mock('../../context/ThemeContext',()=>({useTheme:()=>({themeKey:'day'})}));
let mockPeriodo;
jest.mock('../../context/PeriodoContext',()=>({usePeriodo:()=>mockPeriodo}));
jest.mock('../../components/SelectDark',()=>()=>null);
let root,container;
beforeEach(()=>{mockUsuario={rol:'ADMIN'};mockPeriodo={periodo:{clave:'SEP-DIC 2026'}};global.IS_REACT_ACT_ENVIRONMENT=true;container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);window.history.replaceState({},'', '/');});
afterEach(()=>{act(()=>root.unmount());container.remove();});
const render=()=>act(async()=>root.render(<MemoryRouter><Horarios/></MemoryRouter>));
const button=text=>[...container.querySelectorAll('button')].find(b=>b.textContent.trim()===text);
test('representa un turno largo una sola vez y conserva el periodo sabatino',async()=>{
 mockUsuario={rol:'LAB_ADMIN',laboratorio_id:4};
 const horario={id:1,dia_semana:0,hora_inicio:'14:00',hora_fin:'15:00',activo:true};
 api.get.mockImplementation(url=>Promise.resolve({data:url.startsWith('/laboratorios')?[{id:4,nombre:'Prueba'}]:[
   horario,{...horario,id:2,dia_semana:5,hora_inicio:'14:15'},
   {...horario,id:3,dia_semana:1,reservado:true,reservacion:{id:22,materia:'Materia de prueba'}},
   {...horario,id:4,dia_semana:1,hora_inicio:'15:00',hora_fin:'16:00',reservado:true,reservacion:{id:23,materia:'Materia de prueba'}},
 ]}));
 await render();
 const lunes=container.querySelectorAll('button[aria-label="Lunes, 14:00–15:00, Disponible"]');
 expect(lunes).toHaveLength(1);
 expect(lunes[0].closest('td').rowSpan).toBe(2);
 expect(container.querySelector('button[aria-label="Sábado, 14:15–15:00, Disponible"]')).not.toBeNull();
 expect(container.querySelectorAll('button[aria-label$="Reservado, Materia de prueba"]')).toHaveLength(2);
 expect(container.textContent).not.toContain('Continuación');
 expect(container.querySelector('[role="progressbar"]').getAttribute('aria-valuenow')).toBe('50');
});
test('consulta el periodo global y desactiva cambios en periodos cerrados',async()=>{
 mockUsuario={rol:'LAB_ADMIN',laboratorio_id:4};
 mockPeriodo={periodo:{clave:'MAY–AGO 2026'},esHistorico:true,esCerrado:true};
 api.get.mockImplementation(url=>Promise.resolve({data:url.startsWith('/laboratorios')?[{id:4,nombre:'Prueba'}]:[]}));
 await render();
 expect(api.get).toHaveBeenCalledWith(expect.stringContaining('cuatrimestre=MAY-AGO-2026'));
 expect(button('Nuevo turno').disabled).toBe(true);
 expect(container.textContent).toContain('Solo consulta');
 mockPeriodo={periodo:{clave:'SEP-DIC 2026'},esHistorico:true,esPreparacion:true};
 await render();
 expect(api.get).toHaveBeenCalledWith(expect.stringContaining('cuatrimestre=SEP-DIC-2026'));
 expect(button('Nuevo turno').disabled).toBe(false);
});
test('sin laboratorio no ofrece carga masiva ni creación',async()=>{
 api.get.mockResolvedValue({data:[]});await render();
 expect(container.textContent).toContain('No tienes laboratorios activos disponibles');
 expect(button('Nuevo turno').disabled).toBe(true);expect(button('Carga masiva').disabled).toBe(true);
 expect(button('Crear con carga masiva')).toBeUndefined();expect(api.post).not.toHaveBeenCalled();
});
test('un laboratorio del enlace no disponible requiere selección',async()=>{
 window.history.replaceState({},'', '/admin/horarios?laboratorio_id=4');api.get.mockResolvedValue({data:[{id:5,nombre:'Laboratorio de prueba'}]});await render();
 expect(container.textContent).toContain('Selecciona un laboratorio disponible');expect(api.get).toHaveBeenCalledTimes(1);
});
test('la carga masiva conserva la pantalla ante validación 422',async()=>{
 api.get.mockImplementation(url=>Promise.resolve({data:url.startsWith('/laboratorios')?[{id:4,nombre:'Laboratorio de prueba'}]:[]}));
 api.post.mockRejectedValue({response:{data:{detail:[{loc:['body','laboratorio_id'],msg:'Campo requerido',type:'missing'}]}}});
 await render();await act(async()=>button('Crear con carga masiva').click());
 await act(async()=>container.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(container.textContent).toContain('laboratorio_id: Campo requerido');expect(container.textContent).toContain('Carga masiva de horarios');
});


test.each(['RESPONSABLE_LAB','DOCENTE'])('gestión de Química respeta modo %s',async rol=>{
 mockUsuario={rol,laboratorio_id:4};
 api.get.mockImplementation(url=>Promise.resolve({data:url.startsWith('/laboratorios')?[{id:4,nombre:'Química ficticia',categoria:'QUIMICA'}]:url.includes('/gestion/agenda')?{practicas:[],bloqueos:[]}:[]}));
 await render();
 expect(container.textContent.includes('Administrar disponibilidad y reservaciones')).toBe(rol==='RESPONSABLE_LAB');
 if(rol==='RESPONSABLE_LAB') expect(container.textContent.indexOf('Horarios')).toBeLessThan(container.textContent.indexOf('Administrar disponibilidad y reservaciones'));
});


test.each(['SUPER_ADMIN','LAB_ADMIN','RESPONSABLE_LAB'])('turno de Química ofrece bloqueo por fechas para %s',async rol=>{
 mockUsuario={rol,laboratorio_id:rol==='SUPER_ADMIN'?null:4};
 api.get.mockImplementation(url=>Promise.resolve({data:url.startsWith('/laboratorios')?[{id:4,nombre:'Química ficticia',categoria:'QUIMICA'}]:url.includes('/gestion/agenda')?{practicas:[],bloqueos:[]}:[{id:10,dia_semana:0,hora_inicio:'10:15',hora_fin:'11:00',activo:true,reservado:false,bloqueado:false}]}));
 await render();await act(async()=>container.querySelector('button[aria-label*="10:15–11:00, Disponible"]').click());
 expect(container.querySelector('[aria-label="Administrar turno de laboratorio"]')).not.toBeNull();
 expect(button('Editar horario semanal')).toBeDefined();
 await act(async()=>button('Bloquear disponibilidad').click());
 expect(container.querySelector('[role="dialog"]')).toBeNull();
 const form=container.querySelector('[aria-label="Bloquear disponibilidad"]');
 expect(form.closest('details').open).toBe(true);
 expect(form.querySelector('[name="hora_inicio"]').value).toBe('10:15');
 expect(form.querySelector('[name="hora_fin"]').value).toBe('11:00');
 expect(new Date(form.querySelector('[name="desde"]').value+'T12:00:00Z').getUTCDay()).toBe(1);
 expect(container.textContent).not.toContain('Bloquear turno institucional');
 expect(api.post).not.toHaveBeenCalled();
});

test('el responsable no administra un laboratorio distinto del asignado',async()=>{
 mockUsuario={rol:'RESPONSABLE_LAB',laboratorio_id:8};
 api.get.mockImplementation(url=>Promise.resolve({data:url.startsWith('/laboratorios')?[{id:4,nombre:'Química ficticia',categoria:'QUIMICA'}]:[]}));
 await render();expect(container.textContent).not.toContain('Administrar disponibilidad y reservaciones');
 expect(button('Administrar')).toBeUndefined();
});


test.each(['SUPER_ADMIN','RESPONSABLE_LAB'])('reserva ocupada abre el bloqueo por fechas para %s',async rol=>{
 mockUsuario={rol,laboratorio_id:4};
 api.get.mockImplementation(url=>Promise.resolve({data:url.startsWith('/laboratorios')?[{id:4,nombre:'Química ficticia',categoria:'QUIMICA'}]:url.includes('/gestion/agenda')?{practicas:[],bloqueos:[]}:[{id:10,dia_semana:0,hora_inicio:'10:15',hora_fin:'11:00',activo:true,reservado:true,bloqueado:false,reservacion:{id:12,estado:'PROGRAMADA',materia:'Materia ficticia',grupo:'A',docente_nombre:'Docente ficticio'}}]}));
 await render();
 const celda=container.querySelector('button[aria-label*="Reservado, Materia ficticia"]');
 await act(async()=>celda.click());
 const bloquear=[...container.querySelectorAll('button')].find(b=>b.textContent.includes('Bloquear este turno'));
 expect(bloquear).toBeDefined();await act(async()=>bloquear.click());
 const f=container.querySelector('[aria-label="Bloquear disponibilidad"]');
 expect(f.closest('details').open).toBe(true);
 expect(f.querySelector('[name="hora_inicio"]').value).toBe('10:15');
 expect(api.post).not.toHaveBeenCalled();
});
