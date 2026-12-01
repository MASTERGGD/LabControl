import { MEXICO_TIME_ZONE, weekdayIndexInMexico } from './timezone';

function mismaReserva(a, b) {
  if (!a || !b || a.docente_id !== b.docente_id || a.estado !== b.estado
      || (a.fecha_actividad ?? null) !== (b.fecha_actividad ?? null)) return false;
  return Boolean((a.id != null && a.id === b.id)
    || (a.bloque_reserva_id && a.bloque_reserva_id === b.bloque_reserva_id));
}

function tramosContiguos(a, b) {
  return a.dia_semana === b.dia_semana && a.hora_fin === b.hora_inicio
    && a.hora_inicio < a.hora_fin && b.hora_inicio < b.hora_fin;
}

function unirEnCuadricula(a, b) {
  if (!tramosContiguos(a, b) || a.estado_vista !== b.estado_vista
      || (a.solicitudes_n || 0) !== (b.solicitudes_n || 0)
      || !['MIO', 'OCUPADO', 'LIBRE'].includes(a.estado_vista)) return false;
  const puntualesA = a.reservaciones_puntuales || [];
  const puntualesB = b.reservaciones_puntuales || [];
  if (puntualesA.length !== puntualesB.length
      || !puntualesA.every(reserva => puntualesB.some(otra => mismaReserva(reserva, otra)))) return false;

  if (a.reservacion || b.reservacion) {
    return mismaReserva(a.reservacion, b.reservacion)
      && a.reservacion.laboratorio_id != null
      && a.reservacion.laboratorio_id === b.reservacion.laboratorio_id;
  }
  // Ambos tramos vienen de la disponibilidad de un único laboratorio.
  return puntualesA.length > 0;
}

export function tarjetasDelDia(slots) {
  const tarjetas = [];
  for (const slot of slots) {
    const tramos = tarjetas.at(-1)?.tramos;
    const previo = tramos?.at(-1);
    // TimeGrid inserta una fila de receso antes de las 10:15.
    if (previo && slot.hora_inicio !== '10:15' && unirEnCuadricula(previo, slot)) {
      tramos.push(slot);
    } else {
      tarjetas.push({ slot, tramos: [slot] });
    }
  }
  return tarjetas;
}

export function duracionReservaDesde(slot, slots) {
  const reserva = slot.reservacion;
  if (reserva?.laboratorio_id == null) return null;
  const turnos = [slot];
  const candidatos = slots.filter(otro => otro.dia_semana === slot.dia_semana
    && ['MIO', 'EN_DISPUTA'].includes(otro.estado_vista)
    && otro.reservacion?.laboratorio_id === reserva.laboratorio_id
    && mismaReserva(reserva, otro.reservacion));
  for (let siguiente = candidatos.find(otro => tramosContiguos(turnos.at(-1), otro));
    siguiente; siguiente = candidatos.find(otro => tramosContiguos(turnos.at(-1), otro))) {
    turnos.push(siguiente);
  }
  if (turnos.length === 1) return null;
  const minutos = hora => {
    const [h, m] = hora.split(':').map(Number);
    return h * 60 + m;
  };
  const horaFinGrupo = turnos.at(-1).hora_fin;
  return { total: turnos.length, turnos, horaFinGrupo,
    duracionMin: minutos(horaFinGrupo) - minutos(slot.hora_inicio) };
}
export function tramoParaDetalle({ slot, tramos }, ahora = new Date()) {
  if (slot.estado_vista !== 'MIO' || tramos.length < 2
      || slot.dia_semana !== weekdayIndexInMexico(ahora)) return slot;
  const hora = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: MEXICO_TIME_ZONE,
  }).format(ahora);
  // La tarjeta abarca varios tramos, pero el servidor valida el turno enviado.
  return tramos.find(tramo => tramo.hora_inicio <= hora && hora < tramo.hora_fin)
    || (hora >= tramos.at(-1).hora_fin ? tramos.at(-1) : slot);
}
