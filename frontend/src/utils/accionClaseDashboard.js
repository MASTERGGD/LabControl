import { MEXICO_TIME_ZONE, todayISOInMexico } from './timezone';

export function minutosEnMexico(ahora) {
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone: MEXICO_TIME_ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(ahora);
  const valor = tipo => Number(partes.find(p => p.type === tipo)?.value);
  return valor('hour') * 60 + valor('minute') + valor('second') / 60;
}

const minutos = texto => {
  const [hora, minuto] = String(texto).split(':').map(Number);
  return hora * 60 + minuto;
};

export function actividadEnHorario(actividades, minutoActual, puedeDestacarse, estaAbierta) {
  const vigentes = actividades.filter(item => puedeDestacarse(item)
    && minutos(item.hora_inicio) <= minutoActual && minutoActual < minutos(item.hora_fin));
  return vigentes.find(estaAbierta) || vigentes[0];
}

export function accionClaseDashboard(item, fecha, ahora = new Date()) {
  if (item.estado === 'NO_LECTIVA' || item.calendario?.requiere_asistencia === false || item.calendario?.permite_iniciar_clase === false) {
    return { texto: 'Ver calendario', path: '/calendario-academico' };
  }
  if (item.practica_id) {
    const nombre = item.incluye_practica === false ? 'sesión' : 'práctica';
    return { texto: item.practica_estado === 'EN_CURSO' ? `Continuar ${nombre}` : item.practica_puede_iniciar ? `Iniciar ${nombre}` : `Ver ${nombre}`, path: item.practica_url };
  }
  if (item.tipo_actividad === 'TUTORIA') {
    return accionTutoria(item, fecha);
  }
  if (item.tipo_actividad && item.tipo_actividad !== 'CLASE') {
    return { texto: 'Ver horario', path: '/docente/horario' };
  }
  if (item.clase_id) {
    return { texto: ['EN_CURSO', 'CORRECCION'].includes(item.estado) ? 'Continuar clase' : 'Ver clase', path: `/docente/clase/${item.clase_id}` };
  }
  const minutoActual = minutosEnMexico(ahora);
  if (fecha === todayISOInMexico(ahora) && ['PROGRAMADA', 'SIN_REGISTRO'].includes(item.estado)
      && minutoActual >= minutos(item.hora_inicio) - 15 && minutoActual <= minutos(item.hora_fin) + 15) {
    return { texto: 'Iniciar clase', iniciar: true };
  }
  return { texto: 'Ver horario', path: '/docente/horario' };
}

export function accionTutoria(item, fecha = todayISOInMexico()) {
  const base = `/docente/mis-tutorados?grupo=${item.grupo_tutorado_id}`;
  if (item.sesion_tutoria_id) return { texto: 'Ver tutoría', path: `${base}&tab=sesiones&sesion=${item.sesion_tutoria_id}` };
  return { texto: 'Registrar tutoría', path: `${base}&accion=sesion&carga=${item.carga_id || item.id}&fecha=${fecha}` };
}
