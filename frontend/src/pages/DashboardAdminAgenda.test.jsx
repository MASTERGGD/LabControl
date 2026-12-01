import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { WidgetProximas } from './DashboardAdmin';
jest.mock('../context/ThemeContext',()=>({useTheme:()=>({themeKey:'day'})}));

test('agenda integrada muestra el número de reservaciones junto al título',()=>{
 global.IS_REACT_ACT_ENVIRONMENT=true;
 const container=document.createElement('div');document.body.appendChild(container);const root=createRoot(container);
 try{
  const navegar = jest.fn();
  const primera = {id:1,fecha:'2099-11-04',materia:'Materia ficticia',docente:'Ficticio',hora_ini:'08:00',hora_fin:'09:00'};
  act(()=>root.render(<WidgetProximas integrado navigate={navegar} reservaciones={[
    primera, {...primera, id:2, materia:'Otra materia', hora_ini:'10:00', hora_fin:'11:00'},
  ]}/>));
  expect(container.querySelector('[aria-label="2 próximas reservaciones"]').textContent).toBe('2');
  const filas = container.querySelectorAll('li');
  expect(filas[0].textContent).toContain('Próxima');
  expect(filas[1].textContent).not.toContain('Próxima');
  act(()=>container.querySelector('button').click());
  expect(navegar).toHaveBeenCalledWith('/admin/reservaciones');
 }finally{act(()=>root.unmount());container.remove();}
});
