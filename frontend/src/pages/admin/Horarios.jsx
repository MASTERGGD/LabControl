import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import AdminLayout from '../../components/AdminLayout';
import TimeGrid from '../../components/TimeGrid';
import SelectDark from '../../components/SelectDark';
import api from '../../hooks/useApi';
import GestionDisponibilidadLaboratorio from '../../components/GestionDisponibilidadLaboratorio';
import AccionesTurnoLaboratorio from '../../components/AccionesTurnoLaboratorio';
import { IconoSiga } from '../../components/IconoSiga';
import { getApiErrorMessage } from '../../utils/apiError';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { usePeriodo } from '../../context/PeriodoContext';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const HORAS = [
  '07:00','08:00','09:00','09:45',
  '10:00','10:15','11:00','12:00',
  '13:00','13:45','14:00','14:15','15:00','16:00',
  '17:00','18:00','19:00','20:00',
];

const ESTADOS_CUMPLIMIENTO = [
  { value: 'IMPARTIDA', label: 'Impartida', color: '#86efac' },
  { value: 'NO_ASISTIO', label: 'No asistió', color: '#fca5a5' },
  { value: 'CANCELADA_TARDIA', label: 'Cancelada tarde', color: '#fdba74' },
];

// Períodos oficiales UTECAN (para mostrar en el modal)
const PERIODOS_UTECAN = [
  { n: 1, inicio: '08:00', fin: '09:00' },
  { n: 2, inicio: '09:00', fin: '09:45' },
  { n: 3, inicio: '10:15', fin: '11:00', receso: ['09:45', '10:15'] },
  { n: 4, inicio: '11:00', fin: '12:00' },
  { n: 5, inicio: '12:00', fin: '13:00' },
  { n: 6, inicio: '13:00', fin: '14:00' },
  { n: 7, inicio: '14:00', fin: '15:00' },
  { n: 8, inicio: '15:00', fin: '16:00' },
];
const PERIODOS_SABATINOS = [
  ...PERIODOS_UTECAN.slice(0, 5),
  { n: 6, inicio: '13:00', fin: '13:45' },
  { n: 7, inicio: '14:15', fin: '15:00', receso: ['13:45', '14:15'] },
  { n: 8, inicio: '15:00', fin: '16:00' },
  { n: 9, inicio: '16:00', fin: '17:00' },
  { n: 10, inicio: '17:00', fin: '18:00' },
];

function construirCuadricula(horarios) {
  const dias = DIAS.map((_, dia) => {
    const turnos = horarios.filter(h => h.dia_semana === dia);
    const plantilla = dia === 5 ? PERIODOS_SABATINOS : PERIODOS_UTECAN;
    const huecos = plantilla.flatMap(p => [
      { inicio: p.inicio, fin: p.fin },
      ...(p.receso ? [{ inicio: p.receso[0], fin: p.receso[1], receso: true }] : []),
    ]).filter(p => !turnos.some(h => h.hora_inicio < p.fin && h.hora_fin > p.inicio));
    return [...turnos.map(slot => ({ inicio: slot.hora_inicio, fin: slot.hora_fin, slot })), ...huecos];
  });
  const limites = [...new Set(dias.flatMap(celdas => celdas.flatMap(celda => [celda.inicio, celda.fin])))].sort();
  const horas = limites.slice(0, -1);
  const finales = Object.fromEntries(horas.map((hora, i) => [hora, limites[i + 1]]));
  const extensiones = dias.map(celdas => {
    const extensionesDia = {};
    for (const celda of celdas) {
      const inicio = limites.indexOf(celda.inicio);
      const fin = limites.indexOf(celda.fin);
      extensionesDia[celda.inicio] = fin - inicio;
      for (const hora of limites.slice(inicio + 1, fin)) extensionesDia[hora] = 0;
    }
    return extensionesDia;
  });
  return { horas, finales, extensiones, celdas: dias.map(dia => Object.fromEntries(dia.map(celda => [celda.inicio, celda]))) };
}

// ─── Modal horario individual ──────────────────────────────────────────────────

const superficieHorario = 'rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-3 text-[color:var(--text-primary)]';
const textoSecundario = 'text-xs text-[color:var(--text-secondary)]';
const botonHorario = 'inline-flex items-center gap-2 rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold transition-colors hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)] disabled:opacity-50';
const botonPrimarioHorario = botonHorario + ' bg-emerald-700 !text-white';
const estadosTurno = {
  disponible: { etiqueta: 'Disponible', tono: 'bg-emerald-500/10 text-[color:var(--accent-success-ui)]', icono: 'activo' },
  reservado: { etiqueta: 'Reservado', tono: 'bg-[rgba(59,130,246,0.12)]', icono: 'calendario' },
  bloqueado: { etiqueta: 'Bloqueado', tono: 'bg-violet-500/10', icono: 'candado' },
  sinTurno: { etiqueta: 'Sin turno habilitado', tono: 'bg-[var(--surface-panel-soft)] text-[color:var(--text-secondary)]', icono: 'servicio' },
};

function estadoTurno(slot) {
  if (slot?.bloqueado) return 'bloqueado';
  if (slot?.reservado) return 'reservado';
  return slot?.activo ? 'disponible' : 'sinTurno';
}

function DialogoTurno({ titulo, children, onClose, ocupado = false }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} aria-label={titulo} onCancel={e => { e.preventDefault(); if (!ocupado) onClose(); }}
    className={superficieHorario + ' m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-auto !p-4 shadow-xl backdrop:bg-black/50'}>
    <header className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--surface-border)] pb-2">
      <h2 className="text-lg font-bold">{titulo}</h2>
      <button type="button" className={botonHorario} onClick={onClose} disabled={ocupado} aria-label="Cerrar diálogo">×</button>
    </header>
    {children}
  </dialog>;
}

function ModalHorario({ labId, laboratorio, cuatrimestre, slot, onClose, onSave, preselect }) {
  const esEdicion = !!slot;
  const [form, setForm] = useState({
    laboratorio_id: labId,
    cuatrimestre:   cuatrimestre,
    dia_semana:     slot?.dia_semana ?? preselect?.dia_semana ?? 0,
    hora_inicio:    slot?.hora_inicio ?? preselect?.hora_inicio ?? '08:00',
    hora_fin:       slot?.hora_fin    ?? preselect?.hora_fin    ?? '09:00',
    activo:         slot?.activo      ?? true,
  });
  const [error, setError]         = useState('');
  const [loading, setLoading]     = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);

  const handleEliminar = async () => {
    setEliminando(true);
    try {
      await api.delete(`/horarios/${slot.id}`);
      onSave();
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo eliminar'));
      setEliminando(false);
      setConfirmarEliminar(false);
    }
  };

  const handleChange = (e) => {
    const val = e.target.name === 'dia_semana' ? Number(e.target.value)
              : e.target.name === 'activo' ? e.target.checked
              : e.target.value;
    setForm({ ...form, [e.target.name]: val });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!labId) { setError('Selecciona un laboratorio antes de crear turnos'); return; }
    if (form.hora_fin <= form.hora_inicio) {
      setError('La hora de fin debe ser posterior a la de inicio');
      return;
    }
    setLoading(true);
    try {
      if (esEdicion) {
        await api.put(`/horarios/${slot.id}`, {
          dia_semana: form.dia_semana,
          hora_inicio: form.hora_inicio,
          hora_fin: form.hora_fin,
          activo: form.activo,
        });
      } else {
        await api.post('/horarios', form);
      }
      onSave();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Error al guardar'));
    } finally {
      setLoading(false);
    }
  };

  return <DialogoTurno titulo={esEdicion ? 'Editar turno semanal' : 'Nuevo turno semanal'} onClose={onClose} ocupado={loading || eliminando}>
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="rounded-xl bg-[var(--surface-panel-soft)] p-3">
        <p className="font-semibold">{laboratorio}</p><p className={textoSecundario}>Periodo {cuatrimestre}</p>
      </div>
      <fieldset disabled={loading || eliminando || confirmarEliminar} className="space-y-3">
        <label className="block text-sm font-medium">Día de la semana
          <select className="input-dark mt-1" name="dia_semana" value={form.dia_semana} onChange={handleChange}>
            {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          {[['hora_inicio', 'Hora de inicio'], ['hora_fin', 'Hora de término']].map(([campo, etiqueta]) =>
            <label key={campo} className="block text-sm font-medium">{etiqueta}
              <select className="input-dark mt-1" name={campo} value={form[campo]} onChange={handleChange}>
                {[...new Set([...HORAS, form[campo]])].sort().filter(h =>
                  campo !== 'hora_fin' || h > form.hora_inicio || h === form.hora_fin).map(h => <option key={h}>{h}</option>)}
              </select>
            </label>)}
        </div>
        {esEdicion && <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="activo" checked={form.activo} onChange={handleChange} className="size-4 accent-emerald-700" />
          {form.activo ? 'Turno habilitado' : 'Turno deshabilitado'}
        </label>}
      </fieldset>
      <p className={textoSecundario + ' rounded-xl border border-[var(--surface-border)] p-2'}>
        El turno se repite cada semana del periodo seleccionado. Si hay reservaciones activas, gestiónalas antes de modificar la disponibilidad.
      </p>
      {error && <p role="alert" className="rounded-lg border border-red-500/30 p-2 text-sm">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={botonHorario} onClick={onClose} disabled={loading || eliminando}>Cancelar</button>
        <button type="submit" className={botonPrimarioHorario} disabled={loading || eliminando || confirmarEliminar}>
          {loading ? 'Guardando…' : esEdicion ? 'Guardar cambios' : 'Crear turno'}
        </button>
      </div>
      {esEdicion && !slot.reservado && <div className="space-y-2 border-t border-[var(--surface-border)] pt-3">
        {confirmarEliminar ? <>
          <p role="status" className="text-sm">¿Eliminar el turno semanal del {DIAS[slot.dia_semana]} de {slot.hora_inicio} a {slot.hora_fin}?</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={botonHorario} disabled={eliminando} onClick={() => setConfirmarEliminar(false)}>Conservar turno</button>
            <button type="button" className={botonHorario + ' bg-red-700 !text-white'} disabled={eliminando} onClick={handleEliminar}>
              {eliminando ? 'Eliminando…' : 'Confirmar eliminación'}
            </button>
          </div>
        </> : <button type="button" className={botonHorario + ' text-red-600 [body:not(.theme-day)_&]:text-red-300'} disabled={loading}
          onClick={() => setConfirmarEliminar(true)}>Eliminar turno</button>}
      </div>}
    </form>
  </DialogoTurno>;
}


function ModalBulk({ labId, cuatrimestre, onClose, onSave }) {
  const [dias, setDias]           = useState([0, 1, 2, 3, 4]);
  const [horaInicio, setHoraInicio] = useState('08:00');
  const [horaFin, setHoraFin]       = useState('16:00');
  const [loading, setLoading]     = useState(false);
  const [resultado, setResultado] = useState(null);
  const [error, setError]         = useState('');

  const jornadas = [
    { id: 'escolarizada', nombre: 'Jornada escolarizada', detalle: 'Lun–Vie · 08:00–16:00', dias: [0, 1, 2, 3, 4], inicio: '08:00', fin: '16:00' },
    { id: 'sabatina', nombre: 'Jornada sabatina', detalle: 'Sábado · 08:00–18:00', dias: [5], inicio: '08:00', fin: '18:00' },
  ];
  const jornadaSeleccionada = jornadas.find(jornada =>
    jornada.inicio === horaInicio && jornada.fin === horaFin
    && jornada.dias.length === dias.length && jornada.dias.every(dia => dias.includes(dia))
  );
  const aplicarJornada = jornada => {
    setDias([...jornada.dias]);
    setHoraInicio(jornada.inicio);
    setHoraFin(jornada.fin);
    setError('');
  };

  const toggleDia = (d) => setDias(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d].sort());

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!labId) { setError('Selecciona un laboratorio antes de crear turnos'); return; }
    if (dias.length === 0) { setError('Selecciona al menos un día'); return; }
    if (horaFin <= horaInicio) { setError('La hora de fin debe ser posterior a la de inicio'); return; }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/horarios/bulk', {
        laboratorio_id: labId,
        cuatrimestre,
        dias,
        hora_inicio: horaInicio,
        hora_fin: horaFin,
      });
      setResultado(data);
      onSave();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Error en carga masiva'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="glass w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="titulo-carga-horarios">
        <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
          <div><h3 id="titulo-carga-horarios" className="font-semibold text-white">Carga masiva de horarios</h3><p className="mt-1 text-xs text-slate-400">{cuatrimestre} · Disponibilidad del laboratorio</p></div>
          <button disabled={loading} onClick={onClose} aria-label="Cerrar carga masiva" className="text-slate-400 hover:text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        {!resultado ? (
          <form onSubmit={handleSubmit} className="p-6">
            <fieldset disabled={loading} className="space-y-5 disabled:opacity-60">
            <div>
              <p className="mb-2 text-sm font-semibold text-white">Jornada de trabajo</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {jornadas.map(jornada => <button key={jornada.id} type="button" aria-pressed={jornadaSeleccionada?.id === jornada.id} onClick={() => aplicarJornada(jornada)}
                  className={`rounded-xl border p-3 text-left transition-colors ${jornadaSeleccionada?.id === jornada.id ? 'border-emerald-500 bg-emerald-500/10 text-emerald-400' : 'border-white/10 bg-white/5 text-slate-400 hover:border-emerald-500/50'}`}>
                  <span className="block text-sm font-semibold">{jornada.nombre}</span>
                  <span className="mt-1 block text-xs">{jornada.detalle}</span>
                </button>)}
              </div>
              <p className="mt-2 text-xs text-slate-400">{jornadaSeleccionada ? 'Días y horas preseleccionados. Puedes ajustarlos antes de crear los turnos.' : 'Horario personalizado: se usarán los días y horas que seleccionaste.'}</p>
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-2">Días de la semana</label>
              <div className="flex gap-2 flex-wrap">
                {DIAS.map((d, i) => (
                  <button key={i} type="button" onClick={() => toggleDia(i)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors
                      ${dias.includes(i)
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-gray-700 border-gray-600 text-slate-400 hover:text-white'}`}>
                    {d.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Hora inicio</label>
                <SelectDark
                  value={horaInicio}
                  onChange={valor => { setHoraInicio(valor); if (horaFin <= valor) setHoraFin(HORAS.find(h => h > valor) || ''); setError(''); }}
                  options={HORAS.slice(0, -1).map(h => ({ value: h, label: h }))}
                />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Hora fin</label>
                <SelectDark
                  value={horaFin}
                  onChange={setHoraFin}
                  options={HORAS.filter(h => h > horaInicio).map(h => ({ value: h, label: h }))}
                />
              </div>
            </div>
            <div className="bg-white/5 rounded-lg p-3 text-sm text-slate-400">
              Creará <strong className="text-white">{dias.length}</strong> turno(s) de{' '}
              <strong className="text-white">{horaInicio} – {horaFin}</strong> para{' '}
              {dias.map(d => DIAS[d].slice(0, 3)).join(', ')}
              <p className="mt-2 text-xs">Un turno de disponibilidad por día; no crea clases ni reservas. Para ambas jornadas, realiza una carga por cada una.</p>
            </div>
            {error && <p className="text-sm text-red-400 bg-red-900/30 border border-red-800 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex gap-3">
              <button type="button" onClick={onClose}
                className="flex-1 bg-gray-700 hover:bg-gray-600 text-white rounded-lg py-2.5 text-sm font-medium transition-colors">
                Cancelar
              </button>
              <button type="submit" disabled={loading || !dias.length || !horaFin || horaFin <= horaInicio}
                className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white rounded-lg py-2.5 text-sm font-semibold transition-colors">
                {loading ? 'Creando...' : `Crear ${dias.length} turno(s)`}
              </button>
            </div>
            </fieldset>
          </form>
        ) : (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 bg-green-900/40 rounded-full flex items-center justify-center mx-auto">
              <svg className="w-6 h-6 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"/>
              </svg>
            </div>
            <div>
              <p className="text-white font-semibold">{resultado.creados} turno(s) creado(s)</p>
              {resultado.omitidos > 0 && <p className="text-yellow-400 text-sm mt-1">{resultado.omitidos} omitidos (ya existían)</p>}
            </div>
            <button onClick={onClose}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white rounded-lg py-2.5 text-sm font-semibold transition-colors">
              Listo
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Modal: Cargar períodos UTECAN ────────────────────────────────────────────

function ModalPeriodosUtecan({ labId, cuatrimestre, onClose, onSave }) {
  const [dias, setDias]       = useState([0, 1, 2, 3, 4]);
  const [loading, setLoading] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [error, setError]     = useState('');

  const periodosVisibles = dias.includes(5)
    ? PERIODOS_SABATINOS
    : PERIODOS_UTECAN;
  const totalTurnos = dias.reduce((total, dia) => total + (dia === 5 ? 10 : 8), 0);

  const toggleDia = (d) => setDias(prev =>
    prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d].sort()
  );

  const handleCargar = async () => {
    if (!labId) { setError('Selecciona un laboratorio antes de crear turnos'); return; }
    if (dias.length === 0) { setError('Selecciona al menos un día'); return; }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/horarios/periodos-utecan', {
        laboratorio_id: labId,
        cuatrimestre,
        dias,
      });
      setResultado(data);
      onSave();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Error al cargar períodos'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="glass w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-white">Cargar períodos UTECAN</h3>
            <p className="text-xs text-slate-400 mt-0.5">Lun–Vie: 8 turnos hasta las 16:00 · Sábado: 10 turnos hasta las 18:00</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        {!resultado ? (
          <div className="p-6 space-y-5">
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={loading} onClick={() => setDias([0, 1, 2, 3, 4])} className="rounded-lg border border-emerald-500/30 px-3 py-2 text-xs font-semibold text-emerald-400">Escolarizada · Lun–Vie</button>
              <button type="button" disabled={loading} onClick={() => setDias([5])} className="rounded-lg border border-emerald-500/30 px-3 py-2 text-xs font-semibold text-emerald-400">Sabatina · Sábado</button>
              <button type="button" disabled={loading} onClick={() => setDias([0, 1, 2, 3, 4, 5])} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-400">Ambas jornadas</button>
            </div>
            {/* Preview de períodos */}
            <div>
              <p className="text-xs text-slate-400 font-medium mb-2 uppercase tracking-wide">Períodos que se crearán</p>
              <div className="bg-slate-950/60 rounded-xl border border-gray-700 overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/5">
                      <th className="text-left px-3 py-2 text-slate-500 font-medium">Período</th>
                      <th className="text-left px-3 py-2 text-slate-500 font-medium">Inicio</th>
                      <th className="text-left px-3 py-2 text-slate-500 font-medium">Fin</th>
                      <th className="text-left px-3 py-2 text-slate-500 font-medium">Duración</th>
                    </tr>
                  </thead>
                  <tbody>
                    {periodosVisibles.map((p, i) => (
                      <React.Fragment key={p.n}>
                        {p.receso && (
                          <tr className="bg-amber-900/20">
                            <td colSpan={4} className="px-3 py-1.5 text-amber-500 text-xs italic">
                              ☕ Receso {p.receso[0]} – {p.receso[1]}
                            </td>
                          </tr>
                        )}
                        <tr className={i % 2 === 0 ? '' : 'bg-gray-800/40'}>
                          <td className="px-3 py-2 text-white font-medium">P{p.n}{p.n > 8 && <span className="ml-1 text-[10px] text-emerald-400">Solo sábado</span>}</td>
                          <td className="px-3 py-2 text-gray-300">{p.inicio}</td>
                          <td className="px-3 py-2 text-gray-300">{p.fin}</td>
                          <td className="px-3 py-2 text-slate-400">
                            {(() => {
                              const [h1, m1] = p.inicio.split(':').map(Number);
                              const [h2, m2] = p.fin.split(':').map(Number);
                              const mins = (h2 * 60 + m2) - (h1 * 60 + m1);
                              return `${mins} min`;
                            })()}
                          </td>
                        </tr>
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Selección de días */}
            <div>
              <p className="text-xs text-slate-400 font-medium mb-2 uppercase tracking-wide">¿Qué días aplicar?</p>
              <div className="flex gap-2 flex-wrap">
                {DIAS.map((d, i) => (
                  <button key={i} type="button" disabled={loading} aria-pressed={dias.includes(i)} onClick={() => toggleDia(i)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors
                      ${dias.includes(i)
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-gray-700 border-gray-600 text-slate-400 hover:text-white'}`}>
                    {d.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-blue-900/20 border border-blue-800/50 rounded-lg px-4 py-3 text-xs text-blue-300">
              Se crearán hasta <strong>{totalTurnos}</strong> turnos para <strong>{cuatrimestre}</strong>.
              Cada bloque será un turno independiente. Se omitirán los turnos existentes o que se solapen; no se dividirán ni borrarán horarios guardados.
            </div>

            {error && <p className="text-sm text-red-400 bg-red-900/30 border border-red-800 rounded-lg px-3 py-2">{error}</p>}

            <div className="flex gap-3">
              <button type="button" onClick={onClose}
                className="flex-1 bg-gray-700 hover:bg-gray-600 text-white rounded-lg py-2.5 text-sm font-medium transition-colors">
                Cancelar
              </button>
              <button type="button" onClick={handleCargar} disabled={loading || dias.length === 0}
                className="flex-1 bg-green-600 hover:bg-green-500 disabled:bg-green-900 disabled:opacity-50 text-white rounded-lg py-2.5 text-sm font-semibold transition-colors">
                {loading ? 'Creando períodos…' : `✓ Cargar ${totalTurnos} turnos`}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 text-center space-y-4">
            <div className="w-14 h-14 bg-green-900/40 rounded-full flex items-center justify-center mx-auto text-3xl">
              ✅
            </div>
            <div>
              <p className="text-white font-semibold text-lg">{resultado.creados} períodos creados</p>
              {resultado.omitidos > 0 && (
                <p className="text-yellow-400 text-sm mt-1">{resultado.omitidos} existentes o solapados (omitidos)</p>
              )}
            </div>
            <button onClick={onClose}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white rounded-lg py-2.5 text-sm font-semibold transition-colors">
              Listo
            </button>
          </div>
        )}
      </div>
    </div>
  );
}


// ─── Página principal ──────────────────────────────────────────────────────────

// ─── Motivos predefinidos de bloqueo ──────────────────────────────────────────
const MOTIVOS_BLOQUEO = [
  { icon: '🎓', label: 'Reunión de academia' },
  { icon: '🔧', label: 'Mantenimiento del laboratorio' },
  { icon: '📅', label: 'Evento institucional' },
  { icon: '🏫', label: 'Actividad escolar' },
  { icon: '🚫', label: 'Día no hábil' },
  { icon: '📝', label: 'Otro' },
];

// ─── Modal Bloquear Slot ───────────────────────────────────────────────────────

function ModalBloquear({ slot, onClose, onBloqueado }) {
  const { themeKey } = useTheme();
  const isDay = themeKey === 'day';
  const [motivoId, setMotivoId]       = useState(null);
  const [motivoCustom, setMotivoCustom] = useState('');
  const [cancelarRes, setCancelarRes] = useState(true);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');

  const motivoSeleccionado = motivoId !== null ? MOTIVOS_BLOQUEO[motivoId] : null;
  const motivoFinal = motivoSeleccionado
    ? (motivoId === MOTIVOS_BLOQUEO.length - 1 && motivoCustom.trim()
        ? motivoCustom.trim()
        : motivoSeleccionado.label)
    : '';

  const handleBloquear = async () => {
    if (!motivoFinal) { setError('Selecciona o describe el motivo del bloqueo'); return; }
    setLoading(true);
    setError('');
    try {
      await api.post(`/horarios/${slot.id}/bloquear`, {
        motivo: motivoFinal,
        cancelar_reservacion: cancelarRes,
      });
      onBloqueado();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Error al bloquear'));
      setLoading(false);
    }
  };

  const DIAS_NOMBRE = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className={`w-full max-w-sm shadow-2xl rounded-2xl overflow-hidden ${isDay ? 'bg-white border border-slate-200' : 'glass'}`}>
        <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: `1px solid ${isDay ? '#e2e8f0' : 'rgba(255,255,255,0.05)'}` }}>
          <div>
            <h3 className={`font-semibold ${isDay ? 'text-slate-950' : 'text-white'}`}>🔒 Bloquear turno institucional</h3>
            <p className={`text-xs mt-0.5 ${isDay ? 'text-slate-600' : 'text-slate-400'}`}>
              {DIAS_NOMBRE[slot.dia_semana]} · {slot.hora_inicio}–{slot.hora_fin}
            </p>
          </div>
          <button onClick={onClose} className={isDay ? 'text-slate-500 hover:text-slate-950' : 'text-slate-400 hover:text-white'}>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Motivo */}
          <div>
            <p className={`text-xs mb-2 ${isDay ? 'text-slate-700 font-medium' : 'text-slate-400'}`}>¿Motivo del bloqueo?</p>
            <div className="grid grid-cols-2 gap-2">
              {MOTIVOS_BLOQUEO.map((m, i) => (
                <button key={i} type="button" onClick={() => { setMotivoId(i); setMotivoCustom(''); }}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm text-left transition-all
                    ${motivoId === i
                      ? isDay
                        ? 'border-purple-500 bg-purple-50 text-purple-950 shadow-sm'
                        : 'border-purple-500 bg-purple-900/40 text-purple-200'
                      : isDay
                        ? 'border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400 hover:bg-white'
                        : 'border-gray-600 text-gray-300 hover:border-gray-500 hover:bg-white/5'}`}>
                  <span>{m.icon}</span>
                  <span className="leading-tight text-xs">{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Campo libre si eligió "Otro" */}
          {motivoId === MOTIVOS_BLOQUEO.length - 1 && (
            <div>
              <label className={`block text-xs mb-1 ${isDay ? 'text-slate-700 font-medium' : 'text-slate-400'}`}>Describe el motivo</label>
              <input value={motivoCustom} onChange={e => setMotivoCustom(e.target.value)}
                placeholder="Ej: Visita de supervisión..."
                className={`w-full px-4 py-2.5 rounded-xl border focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm ${isDay ? 'bg-white border-slate-300 text-slate-950 placeholder:text-slate-400' : 'input-dark text-white'}`}/>
            </div>
          )}

          {/* Cancelar reservación existente */}
          {slot.reservado && (
            <button type="button" onClick={() => setCancelarRes(v => !v)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-sm transition-all
                ${cancelarRes
                  ? isDay ? 'border-red-300 bg-red-50 text-red-900' : 'border-red-500 bg-red-900/30 text-red-200'
                  : isDay ? 'border-slate-300 text-slate-600 hover:border-slate-400' : 'border-gray-600 text-slate-400 hover:border-gray-500'}`}>
              <span className="text-base">{cancelarRes ? '❌' : '⬜'}</span>
              <span className="flex-1 text-left">
                <span className="font-medium block">Cancelar la reservación existente</span>
                <span className="text-xs opacity-70">
                  {cancelarRes ? 'La reservación del docente será cancelada' : 'La reservación se mantiene (solo bloquea nuevas)'}
                </span>
              </span>
            </button>
          )}

          {error && <p className="text-sm text-red-400 bg-red-900/30 border border-red-800 rounded-lg px-3 py-2">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button onClick={onClose}
              className={`flex-1 rounded-lg py-2.5 text-sm font-medium transition-colors ${isDay ? 'bg-slate-100 hover:bg-slate-200 text-slate-900' : 'bg-gray-700 hover:bg-gray-600 text-white'}`}>
              Cancelar
            </button>
            <button onClick={handleBloquear} disabled={loading || !motivoFinal}
              className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition-colors ${
                loading || !motivoFinal
                  ? isDay ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-gray-600 text-slate-400 cursor-not-allowed shadow-none'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
              }`}>
              {loading ? 'Bloqueando...' : '🔒 Bloquear turno'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Drawer detalle de reservación (panel lateral) ───────────────────────────
function DrawerDetalleReservacion({ slot, onClose, onCancelada, esSuperAdmin, puedeBloquear, onBloquear, soloConsulta, esPreparacion }) {
  const r = slot.reservacion;
  const [cancelando, setCancelando]       = useState(false);
  const [motivoCancelacion,setMotivoCancelacion]=useState('');
  const [confirmar, setConfirmar]         = useState(false);
  const [error, setError]                 = useState('');
  const [estadoCumplimiento, setEstadoCumplimiento] = useState('IMPARTIDA');
  const [motivoCumplimiento, setMotivoCumplimiento] = useState('');
  const [marcando, setMarcando]           = useState(false);
  // Resolver requerimiento
  const [req, setReq]                     = useState(r?.requerimiento ?? null);
  const [resolviendoReq, setResolviendoReq] = useState(false);
  const [notaAdmin, setNotaAdmin]         = useState('');
  const [mostrarNotaReq, setMostrarNotaReq] = useState(false);
  const DIAS_NOMBRE = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];

  const handleCancelar = async () => {
    setCancelando(true); setError('');
    try {
      await api.delete(`/horarios/reservaciones/${r.id}`,{data:{motivo:motivoCancelacion.trim()}});
      onCancelada();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Error al cancelar'));
      setCancelando(false); setConfirmar(false);
    }
  };

  const handleResolverReq = async (estado) => {
    if (!req) return;
    setResolviendoReq(true);
    try {
      const { data } = await api.put(`/horarios/requerimientos/${req.id}/resolver`, {
        estado,
        nota_admin: notaAdmin.trim() || undefined,
      });
      setReq(data);
      setMostrarNotaReq(false);
      setNotaAdmin('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Error al resolver requerimiento'));
    } finally { setResolviendoReq(false); }
  };

  const handleMarcarEstado = async () => {
    setMarcando(true); setError('');
    try {
      await api.post(`/horarios/reservaciones/${r.id}/marcar-estado`, {
        estado: estadoCumplimiento,
        motivo: motivoCumplimiento.trim() || undefined,
      });
      onCancelada();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Error al marcar estado'));
    } finally {
      setMarcando(false);
    }
  };

  // Badge de estado con rayas para EN_DISPUTA
  const estadoBadge = r?.estado === 'PROGRAMADA'
    ? <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">● Programada</span>
    : r?.estado === 'EN_DISPUTA'
    ? <span className="slot-disputa text-[11px] font-semibold px-2 py-0.5 rounded-full text-amber-400">⚡ En disputa</span>
    : <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-500/15 text-slate-400 border border-slate-500/30">{r?.estado}</span>;

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40" onClick={onClose} />
      <div
        className="fixed right-0 top-0 h-full w-full max-w-sm z-50 overflow-y-auto"
        style={{
          background: 'linear-gradient(180deg,#0d1b2e,#0f172a)',
          borderLeft: '1px solid rgba(255,255,255,0.07)',
          boxShadow: '-20px 0 60px rgba(0,0,0,0.5)',
          animation: 'slideInRight .25s ease',
        }}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 px-5 py-4 flex items-center gap-3"
             style={{ background:'rgba(13,27,46,0.95)', backdropFilter:'blur(12px)', borderBottom:'1px solid rgba(255,255,255,0.06)' }}>
          <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-white text-sm">Turno reservado</p>
            <p className="text-xs text-slate-500">{DIAS_NOMBRE[slot.dia_semana]} · {slot.hora_inicio}–{slot.hora_fin}</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Info reservación */}
          <div className="glass-sm rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Estado</span>
              {estadoBadge}
            </div>
            {r && (
              <>
                <div>
                  <p className="text-xs text-slate-500 mb-0.5">Materia</p>
                  <p className="text-white font-bold">{r.materia}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Grupo</p>
                    <p className="text-slate-200 text-sm">{r.grupo}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Docente</p>
                    <p className="text-slate-200 text-sm">{r.docente_nombre}</p>
                  </div>
                </div>
                {r.cuatrimestre && (
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Cuatrimestre</p>
                    <p className="text-slate-400 text-xs">{r.cuatrimestre}</p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* ── Requerimientos del docente (panel admin) ── */}
          {!soloConsulta && !esPreparacion && r?.estado !== 'IMPARTIDA' && (
            <div className="rounded-xl p-4 space-y-3" style={{ background:'rgba(15,23,42,0.65)', border:'1px solid rgba(255,255,255,0.08)' }}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">Cumplimiento docente</p>
                  <p className="text-xs text-slate-500 mt-0.5">Registra el resultado de este turno</p>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full border border-white/10 text-slate-400">{r?.estado}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {ESTADOS_CUMPLIMIENTO.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setEstadoCumplimiento(opt.value)}
                    className="py-2 rounded-lg text-xs font-semibold transition-all"
                    style={{
                      color: estadoCumplimiento === opt.value ? '#020617' : opt.color,
                      background: estadoCumplimiento === opt.value ? opt.color : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${estadoCumplimiento === opt.value ? opt.color : 'rgba(255,255,255,0.08)'}`,
                    }}>
                    {opt.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={motivoCumplimiento}
                onChange={e => setMotivoCumplimiento(e.target.value)}
                placeholder="Nota opcional"
                className="input-dark w-full text-sm resize-none"
              />
              <button
                type="button"
                onClick={handleMarcarEstado}
                disabled={marcando}
                className="w-full py-2.5 rounded-xl text-sm font-semibold transition-all disabled:opacity-50"
                style={{ background:'linear-gradient(135deg,#2563eb,#4f46e5)', color:'#fff' }}>
                {marcando ? 'Guardando...' : 'Marcar estado'}
              </button>
            </div>
          )}

          {req && (() => {
            const items = Array.isArray(req.items) ? req.items : [];
            const ESTADO_STYLE = {
              PENDIENTE:      { bg:'rgba(234,179,8,0.08)',  border:'rgba(234,179,8,0.28)',  text:'#fde68a', label:'⏳ Pendiente' },
              CONFIRMADO:     { bg:'rgba(34,197,94,0.08)',  border:'rgba(34,197,94,0.28)',  text:'#86efac', label:'✅ Confirmado' },
              RECHAZADO:      { bg:'rgba(239,68,68,0.08)',  border:'rgba(239,68,68,0.28)',  text:'#fca5a5', label:'❌ Rechazado' },
              DOCENTE_PROVEE: { bg:'rgba(99,102,241,0.10)', border:'rgba(99,102,241,0.32)', text:'#c4b5fd', label:'💾 Docente provee' },
            };
            const st = ESTADO_STYLE[req.estado] || ESTADO_STYLE.PENDIENTE;
            return (
              <div className="rounded-xl p-4 space-y-3" style={{ background: st.bg, border: `1px solid ${st.border}` }}>
                {/* Header */}
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: st.text }}>
                    <span>📋</span> Requerimientos del docente
                  </p>
                  <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                    style={{ background: st.bg, color: st.text, border: `1px solid ${st.border}` }}>
                    {st.label}
                  </span>
                </div>

                {/* Items */}
                {items.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {items.map(item => (
                      <span key={item} className="text-xs px-2 py-0.5 rounded-full font-medium"
                        style={{ background:'rgba(234,179,8,0.12)', color:'#fde68a', border:'1px solid rgba(234,179,8,0.25)' }}>
                        {item}
                      </span>
                    ))}
                  </div>
                )}
                {req.descripcion && <p className="text-xs text-slate-300 italic leading-relaxed">"{req.descripcion}"</p>}

                {/* Tiene instalador */}
                {req.tiene_instalador && (
                  <p className="text-xs text-indigo-300 flex items-center gap-1.5">
                    <span>💾</span> El docente <strong>tiene el instalador</strong> y puede compartirlo
                  </p>
                )}

                {/* Urgente */}
                {req.urgente && (
                  <p className="text-xs text-red-400 font-bold flex items-center gap-1.5">
                    <span>🔴</span> URGENTE — clase en menos de 3 días hábiles
                  </p>
                )}

                {/* Nota del admin anterior */}
                {req.nota_admin && (
                  <div className="bg-white/5 rounded-lg px-3 py-2">
                    <p className="text-xs text-slate-400">Tu nota:</p>
                    <p className="text-xs text-slate-200 italic mt-0.5">"{req.nota_admin}"</p>
                  </div>
                )}

                {/* Botones de acción — solo si no está resuelto */}
                {!soloConsulta && req.estado === 'PENDIENTE' && (
                  <div className="space-y-2 pt-1">
                    {/* Campo de nota opcional */}
                    {mostrarNotaReq ? (
                      <textarea
                        rows={2}
                        placeholder="Nota para el docente (opcional)…"
                        value={notaAdmin}
                        onChange={e => setNotaAdmin(e.target.value)}
                        className="w-full text-xs rounded-lg px-3 py-2 resize-none focus:outline-none"
                        style={{ background:'rgba(15,23,42,0.7)', border:'1px solid rgba(255,255,255,0.1)', color:'#e2e8f0' }}
                      />
                    ) : (
                      <button onClick={() => setMostrarNotaReq(true)}
                        className="text-xs text-slate-500 hover:text-slate-300 transition-colors flex items-center gap-1">
                        <span>✏️</span> Agregar nota para el docente
                      </button>
                    )}
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => handleResolverReq('CONFIRMADO')}
                        disabled={resolviendoReq}
                        className="py-2 rounded-lg text-xs font-semibold transition-all disabled:opacity-50"
                        style={{ background:'rgba(34,197,94,0.15)', border:'1px solid rgba(34,197,94,0.35)', color:'#86efac' }}>
                        ✅ Confirmar
                      </button>
                      <button
                        onClick={() => handleResolverReq('DOCENTE_PROVEE')}
                        disabled={resolviendoReq}
                        className="py-2 rounded-lg text-xs font-semibold transition-all disabled:opacity-50"
                        style={{ background:'rgba(99,102,241,0.12)', border:'1px solid rgba(99,102,241,0.32)', color:'#c4b5fd' }}>
                        💾 Docente provee
                      </button>
                      <button
                        onClick={() => handleResolverReq('RECHAZADO')}
                        disabled={resolviendoReq}
                        className="py-2 rounded-lg text-xs font-semibold transition-all disabled:opacity-50"
                        style={{ background:'rgba(239,68,68,0.10)', border:'1px solid rgba(239,68,68,0.28)', color:'#fca5a5' }}>
                        ❌ Rechazar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Info estado EN_DISPUTA */}
          {r?.estado === 'EN_DISPUTA' && (
            <div className="slot-disputa rounded-xl p-4">
              <p className="text-amber-400 font-semibold text-sm flex items-center gap-2">
                <span>⚡</span> Conflicto de horario
              </p>
              <p className="text-xs text-amber-200/70 mt-1 leading-relaxed">
                Dos docentes solicitaron este horario. Requiere resolución del administrador.
              </p>
            </div>
          )}

          {error && <p className="text-sm text-red-400 bg-red-950/50 border border-red-800/50 rounded-xl px-3 py-2">{error}</p>}

          {/* Acciones */}
          <div className="space-y-2 pb-4">
            {!soloConsulta && (esSuperAdmin || puedeBloquear) && (
              <button onClick={onBloquear}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all
                           bg-violet-600/20 hover:bg-violet-600 text-violet-400 hover:text-white border border-violet-500/30 hover:border-violet-500">
                🔒 Bloquear este turno
              </button>
            )}
            <button onClick={onClose} className="btn-ghost w-full">Cerrar</button>
            {!soloConsulta && (!confirmar ? (
              <button onClick={() => setConfirmar(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all
                           bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-500/20 hover:border-red-500/40">
                🗑 Cancelar reservación
              </button>
            ) : (
              <div className="glass-sm rounded-xl p-3 space-y-2">
                <p className="text-xs text-center text-slate-400">
                  ¿Confirmar cancelación de <strong className="text-white">{r?.docente_nombre}</strong>?
                </p>
                <div className="flex gap-2">
                  <button onClick={() => setConfirmar(false)} className="btn-ghost flex-1 py-2 text-xs">No, volver</button>
                  <label className="block text-sm">Motivo<input className="input-dark w-full" value={motivoCancelacion} onChange={e=>setMotivoCancelacion(e.target.value)}/></label><button onClick={handleCancelar} disabled={cancelando||motivoCancelacion.trim().length<5}
                    className="flex-1 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-xl py-2 text-xs font-semibold transition-all">
                    {cancelando ? 'Cancelando…' : 'Sí, cancelar'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Modal detalle de reservación (admin) — ALIAS PARA COMPATIBILIDAD ─────────

// ─── Modal detalle de bloqueo ──────────────────────────────────────────────────

function ModalDetalleBloqueo({ slot, onClose, onDesbloqueado, soloConsulta }) {
  const b = slot.bloqueo;
  const [desbloqueando, setDesbloqueando] = useState(false);
  const [error, setError]                 = useState('');
  const DIAS_NOMBRE = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];

  const handleDesbloquear = async () => {
    setDesbloqueando(true);
    setError('');
    try {
      await api.delete(`/horarios/${slot.id}/bloquear`);
      onDesbloqueado();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Error al desbloquear'));
      setDesbloqueando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="glass w-full max-w-sm shadow-2xl">
        <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
          <h3 className="font-semibold text-white">🔒 Turno bloqueado</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div className="bg-purple-900/30 border border-purple-700/50 rounded-xl p-4 space-y-3">
            <div className="text-xs text-purple-300 font-medium uppercase tracking-wide">
              {DIAS_NOMBRE[slot.dia_semana]} · {slot.hora_inicio}–{slot.hora_fin}
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Motivo</p>
              <p className="text-white font-semibold">{b.motivo}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Bloqueado por</p>
              <p className="text-gray-300">{b.creado_por}</p>
            </div>
            {b.fecha_creacion && (
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Fecha</p>
                <p className="text-slate-400 text-sm">
                  {new Date(b.fecha_creacion).toLocaleDateString('es-MX', { day:'2-digit', month:'short', year:'numeric' })}
                </p>
              </div>
            )}
          </div>

          {error && <p className="text-sm text-red-400 bg-red-900/30 border border-red-800 rounded-lg px-3 py-2">{error}</p>}

          <div className="flex gap-3">
            <button onClick={onClose}
              className="flex-1 bg-gray-700 hover:bg-gray-600 text-white rounded-lg py-2.5 text-sm font-medium transition-colors">
              Cerrar
            </button>
            {!soloConsulta && <button onClick={handleDesbloquear} disabled={desbloqueando}
              className="flex-1 bg-purple-700 hover:bg-purple-600 disabled:opacity-60 text-white rounded-lg py-2.5 text-sm font-semibold transition-colors">
              {desbloqueando ? 'Desbloqueando...' : '🔓 Desbloquear'}
            </button>}
          </div>
        </div>
      </div>
    </div>
  );
}


export default function Horarios() {
  const { usuario }                   = useAuth();
  const esSuperAdmin                  = usuario?.rol === 'SUPER_ADMIN';
  const [labs, setLabs]               = useState([]);
  const [labSeleccionado, setLabSeleccionado] = useState('');
  const { periodo, esHistorico, esPreparacion, esCerrado, cargando: cargandoPeriodo } = usePeriodo();
  const cuatrimestre = periodo?.clave?.trim().toUpperCase().replace(/\s*[-–—]\s*|\s+/g, '-') ?? '';
  const soloConsulta = !cuatrimestre || esCerrado || (esHistorico && !esPreparacion);
  const [horarios, setHorarios]       = useState([]);
  const [loading, setLoading]         = useState(false);
  const [errorHorarios, setErrorHorarios] = useState('');
  const [modalNuevo, setModalNuevo]     = useState(false);
  const [modalBulk, setModalBulk]       = useState(false);
  const [modalUtecan, setModalUtecan]   = useState(false);
  const [slotEditar, setSlotEditar]     = useState(null);
  const [slotDetalle, setSlotDetalle]   = useState(null);   // reservado
  const [slotAcciones, setSlotAcciones] = useState(null);
  const [solicitudBloqueo, setSolicitudBloqueo] = useState(null);
  const [slotBloquear, setSlotBloquear] = useState(null);   // abrir modal bloquear
  const [slotBloqueo, setSlotBloqueo]   = useState(null);   // ver detalle bloqueo
  // Drag-select state
  const [isDragging, setIsDragging]     = useState(false);
  const [dragStartKey, setDragStartKey] = useState(null);
  const [selectedCells, setSelectedCells] = useState(new Set());
  const omitirClicArrastre = useRef(false);
  const consultaHorarios = useRef(0);

  const laboratorio = labs.find(lab => Number(lab.id) === Number(labSeleccionado));
  const laboratorioValido = Boolean(laboratorio);
  const esQuimica = ['QUIMICA','AGROINDUSTRIA'].includes((laboratorio?.categoria || '').toUpperCase());
  const puedeGestionarQuimica = !soloConsulta && laboratorioValido && esQuimica && (esSuperAdmin || (['LAB_ADMIN','RESPONSABLE_LAB'].includes(usuario?.rol) && Number(usuario?.laboratorio_id)===Number(labSeleccionado)));
  const puedeEditar = !soloConsulta && (esSuperAdmin || (usuario?.rol === 'LAB_ADMIN' && Number(usuario.laboratorio_id) === Number(labSeleccionado)));
  useEffect(() => {
    setSlotAcciones(null); setSolicitudBloqueo(null); setSlotDetalle(null); setSlotEditar(null); setSlotBloquear(null); setSlotBloqueo(null);
    setModalNuevo(false); setModalBulk(false); setModalUtecan(false);
  }, [labSeleccionado, cuatrimestre, soloConsulta]);
  const abrirBloqueoDisponibilidad = slot => {
    setIsDragging(false);setSelectedCells(new Set());setSlotAcciones(null);
    setSolicitudBloqueo({...slot,laboratorio_id:Number(labSeleccionado)});
  };
  const [errorLabs, setErrorLabs] = useState('');
  const [cargandoLabs, setCargandoLabs] = useState(true);

  // Cargar labs al inicio
  useEffect(() => {
    api.get('/laboratorios?solo_activos=true').then(({ data }) => {
      setLabs(data);
      const solicitado = new URLSearchParams(window.location.search).get('laboratorio_id');
      const elegido = solicitado ? data.find(lab => String(lab.id) === solicitado) : data[0];
      setLabSeleccionado(elegido?.id || '');
    }).catch(err => setErrorLabs(getApiErrorMessage(err, 'No se pudieron cargar los laboratorios')))
      .finally(() => setCargandoLabs(false));
  }, []);

  const cargarHorarios = useCallback(async () => {
    const consulta = ++consultaHorarios.current;
    setErrorHorarios('');
    if (!laboratorioValido || !cuatrimestre) { setHorarios([]); setLoading(false); return; }
    setLoading(true);
    try {
      const { data } = await api.get(
        `/horarios?laboratorio_id=${labSeleccionado}&cuatrimestre=${encodeURIComponent(cuatrimestre)}&solo_activos=true`
      );
      if (consulta === consultaHorarios.current) setHorarios(data);
    } catch (err) {
      if (consulta === consultaHorarios.current) setErrorHorarios(getApiErrorMessage(err, 'No se pudieron cargar los horarios.'));
    } finally {
      if (consulta === consultaHorarios.current) setLoading(false);
    }
  }, [labSeleccionado, cuatrimestre, laboratorioValido]);

  useEffect(() => { cargarHorarios(); }, [cargarHorarios]);
  // Drag-select: end on mouseup anywhere
  // esSuperAdmin se incluye en deps para que el closure siempre lea el valor actual
  useEffect(() => {
    const onMouseUp = () => {
      // Capa 1: Super admin nunca usa arrastre para crear — su click abre modal de bloqueo
      if (isDragging && selectedCells.size > 1 && puedeEditar && !esSuperAdmin && !puedeGestionarQuimica) {
        omitirClicArrastre.current = true;
        window.setTimeout(() => { omitirClicArrastre.current = false; }, 0);
        // Extract hour range from selected cells
        const keys = Array.from(selectedCells);
        const horas = [...new Set(keys.map(k => k.split('|')[0]))].sort();
        const dias  = [...new Set(keys.map(k => parseInt(k.split('|')[1])))].sort();
        if (horas.length > 0 && dias.length === 1) {
          // Single-day drag: open quick create modal for that day+range
          const horaInicio = horas[0];
          const diaNum     = dias[0];
          const ultimaHora = horas[horas.length - 1];
          const horaFin = horarios.find(turno => turno.dia_semana === diaNum && turno.hora_inicio === ultimaHora)?.hora_fin ??
            (diaNum === 5 ? PERIODOS_SABATINOS : PERIODOS_UTECAN).find(periodo => periodo.inicio === ultimaHora)?.fin;
          if (horaFin) {
          setSlotEditar(null);
          // Pre-fill modal
          setModalNuevo({ preselect: { dia_semana: diaNum, hora_inicio: horaInicio, hora_fin: horaFin } });
          }
        }
      }
      setIsDragging(false);
      setSelectedCells(new Set());
      setDragStartKey(null);
    };
    document.addEventListener('mouseup', onMouseUp);
    return () => document.removeEventListener('mouseup', onMouseUp);
  }, [horarios, isDragging, selectedCells, esSuperAdmin, puedeEditar, puedeGestionarQuimica]);


  const { horas, finales, extensiones, celdas } = construirCuadricula(horarios);
  const disponibles = horarios.filter(h => estadoTurno(h) === 'disponible').length;
  const reservados = horarios.filter(h => estadoTurno(h) === 'reservado').length;
  const bloqueados = horarios.filter(h => estadoTurno(h) === 'bloqueado').length;
  const ocupacion = disponibles + reservados ? Math.round(reservados / (disponibles + reservados) * 100) : null;

  return (
    <AdminLayout>
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Horarios de laboratorio</h1>
          <p className={textoSecundario}>Disponibilidad semanal del cuatrimestre por laboratorio.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={botonHorario} disabled={!laboratorioValido || soloConsulta} onClick={() => setModalUtecan(true)}><IconoSiga tipo="calendario" />Plantilla UTECAN</button>
          <button type="button" className={botonHorario} disabled={!laboratorioValido || soloConsulta} onClick={() => setModalBulk(true)}>Carga masiva</button>
          <button type="button" className={botonPrimarioHorario} disabled={!laboratorioValido || soloConsulta} onClick={() => setModalNuevo(true)}>Nuevo turno</button>
        </div>
      </header>

      <div className={superficieHorario + ' mb-3 flex flex-wrap items-end gap-3'}>
        <div className="w-full max-w-sm sm:min-w-52">
          <p className={textoSecundario}>Laboratorio</p>
          <SelectDark value={labSeleccionado} onChange={v => setLabSeleccionado(Number(v))}
            options={labs.map(l => ({ value: l.id, label: l.nombre }))} />
        </div>
        <div className="rounded-lg border border-[var(--surface-border)] px-3 py-1.5">
          <p className={textoSecundario}>Periodo global</p>
          <p className="text-sm font-semibold">{periodo?.clave || 'Sin periodo seleccionado'}{periodo && soloConsulta && ' · Solo consulta'}</p>
        </div>
      </div>

      {puedeGestionarQuimica && <GestionDisponibilidadLaboratorio key={labSeleccionado} laboratorioId={labSeleccionado}
        turnoSeleccionado={solicitudBloqueo} onActualizado={cargarHorarios} />}
      {cargandoLabs || cargandoPeriodo || loading ? <p role="status" className={superficieHorario}>Consultando horarios…</p> :
      errorLabs || errorHorarios || !cuatrimestre || !laboratorioValido ? <p role="alert" className={superficieHorario}>
        {errorLabs || errorHorarios || (!cuatrimestre ? 'Selecciona un periodo escolar en la barra superior.' : labs.length ? 'Selecciona un laboratorio disponible para consultar sus horarios.' :
          'No tienes laboratorios activos disponibles. Solicita revisar tu asignación.')}
      </p> : <>
        {horarios.length === 0 && <div className={superficieHorario + ' mb-3 flex flex-wrap items-center justify-between gap-2'}>
          <p className={textoSecundario}>No hay turnos habilitados en este periodo.</p>
          {!soloConsulta && <button type="button" className={botonHorario} onClick={() => setModalBulk(true)}>Crear con carga masiva</button>}
        </div>}
        <dl className={superficieHorario + ' mb-3 grid grid-cols-2 gap-3 lg:grid-flow-col lg:auto-cols-fr'}>
          <div><dt className={textoSecundario}>Turnos disponibles</dt><dd className="text-lg font-bold tabular-nums">{disponibles}</dd></div>
          <div><dt className={textoSecundario}>Turnos reservados</dt><dd className="text-lg font-bold tabular-nums">{reservados}</dd></div>
          {bloqueados > 0 && <div><dt className={textoSecundario}>Turnos bloqueados</dt><dd className="text-lg font-bold tabular-nums">{bloqueados}</dd></div>}
          <div className="col-span-2 lg:col-span-1"><dt className={textoSecundario}>Ocupación de turnos</dt><dd className="text-lg font-bold tabular-nums">{ocupacion === null ? '—' : ocupacion + '%'}</dd>
            {ocupacion !== null && <dd className="my-1"><div role="progressbar" aria-label="Ocupación de turnos" aria-valuenow={ocupacion}
              className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-border)]">
              <div className="h-full rounded-full bg-emerald-600" style={{ width: ocupacion + '%' }} />
            </div></dd>}
            <dd className={textoSecundario}>Reservados ÷ (disponibles + reservados). Excluye bloqueados.</dd></div>
        </dl>
        <section className={superficieHorario + ' !p-0'}>
          <ul aria-label="Leyenda de estados" className="flex flex-wrap gap-2 px-3 py-2 text-xs">
            {Object.entries(estadosTurno).map(([id, { etiqueta, tono }]) =>
              <li key={id} className={'rounded-lg border px-2 py-1 ' + tono}>{etiqueta}</li>)}
          </ul>
          <TimeGrid compacto dias={[0, 1, 2, 3, 4, 5]} horas={horas} horaFinMap={finales} extensiones={extensiones} showBreak={false}
            renderCell={(dia, hora) => {
              const celda = celdas[dia][hora];
              if (!celda) return null;
              const { slot, inicio, fin } = celda;
              if (celda.receso) return <p className={'rounded-lg bg-[var(--surface-panel-soft)] p-2 font-semibold ' + textoSecundario}>
                Receso <span className="block tabular-nums">{inicio}–{fin}</span>
              </p>;
              const estado = estadoTurno(slot);
              const { etiqueta, tono, icono } = estadosTurno[estado];
              const res = slot?.reservacion;
              const cellKey = hora + '|' + dia;
              const arrastrable = slot && estado === 'disponible' && puedeEditar && !esSuperAdmin && !puedeGestionarQuimica;
              return <button type="button" aria-haspopup="dialog"
                aria-label={[DIAS[dia], inicio + '–' + fin, etiqueta, res?.materia].filter(Boolean).join(', ')}
                disabled={soloConsulta && !slot}
                style={{ minHeight: (extensiones[dia][hora] || 1) * 64 - 8 }}
                className={botonHorario + ' !flex min-h-12 w-full !items-start !justify-start !px-2 !py-1.5 text-left ' +
                  tono + (selectedCells.has(cellKey) ? ' ring-2 ring-inset ring-emerald-500' : '')}
                onMouseDown={e => {
                  if (e.button !== 0 || !arrastrable) return;
                  setIsDragging(true); setDragStartKey(cellKey); setSelectedCells(new Set([cellKey]));
                }}
                onMouseEnter={() => {
                  if (isDragging && dragStartKey?.split('|')[1] === String(dia)) {
                    setSelectedCells(prev => new Set([...prev, cellKey]));
                  }
                }}
                onClick={() => {
                  if (omitirClicArrastre.current) return;
                  if (estado === 'reservado') { setSlotDetalle(slot); return; }
                  if (estado === 'bloqueado') { setSlotBloqueo(slot); return; }
                  setSlotAcciones({ slot, dia, hora: inicio, fin });
                }}>
                <IconoSiga tipo={icono} />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold">{etiqueta}{res?.estado === 'EN_DISPUTA' ? ' · En disputa' : ''}</span>
                  {res?.materia && <span className="block break-words text-sm font-semibold">{res.materia}</span>}
                  {res && <span className={'block break-words ' + textoSecundario}>{[res.docente_nombre, res.grupo].filter(Boolean).join(' · ')}</span>}
                  {slot?.bloqueo?.motivo && <span className={'block break-words ' + textoSecundario}>{slot.bloqueo.motivo}</span>}
                  {fin !== finales[hora] && <span className={'block tabular-nums ' + textoSecundario}>{inicio}–{fin}</span>}
                </span>
              </button>;
            }}
          />
        </section>
      </>}

      {/* Modales */}
      {laboratorioValido && !soloConsulta && (modalNuevo || slotEditar) && (
        <ModalHorario
          labId={labSeleccionado}
          laboratorio={laboratorio.nombre}
          cuatrimestre={cuatrimestre}
          slot={slotEditar}
          preselect={typeof modalNuevo === 'object' ? modalNuevo.preselect : null}
          onClose={() => { setModalNuevo(false); setSlotEditar(null); }}
          onSave={() => { setModalNuevo(false); setSlotEditar(null); cargarHorarios(); }}
        />
      )}
      {laboratorioValido && !soloConsulta && modalBulk && (
        <ModalBulk
          labId={labSeleccionado}
          cuatrimestre={cuatrimestre}
          onClose={() => setModalBulk(false)}
          onSave={cargarHorarios}
        />
      )}
      {laboratorioValido && !soloConsulta && modalUtecan && (
        <ModalPeriodosUtecan
          labId={labSeleccionado}
          cuatrimestre={cuatrimestre}
          onClose={() => setModalUtecan(false)}
          onSave={() => { setModalUtecan(false); cargarHorarios(); }}
        />
      )}
      {slotDetalle && (
        <DrawerDetalleReservacion
          slot={slotDetalle}
          soloConsulta={soloConsulta}
          esPreparacion={esPreparacion}
          esSuperAdmin={esSuperAdmin}
          puedeBloquear={puedeGestionarQuimica}
          onClose={() => setSlotDetalle(null)}
          onCancelada={() => { setSlotDetalle(null); cargarHorarios(); }}
          onBloquear={() => { if(puedeGestionarQuimica) abrirBloqueoDisponibilidad(slotDetalle); else setSlotBloquear(slotDetalle); setSlotDetalle(null); }}
        />
      )}
      {slotAcciones?.slot && puedeGestionarQuimica ? <AccionesTurnoLaboratorio turno={slotAcciones.slot}
        onClose={() => setSlotAcciones(null)} onEditar={() => { setSlotEditar(slotAcciones.slot); setSlotAcciones(null); }}
        onBloquear={() => abrirBloqueoDisponibilidad(slotAcciones.slot)} /> :
      slotAcciones && <DialogoTurno titulo={DIAS[slotAcciones.dia] + ', ' + slotAcciones.hora + '–' + slotAcciones.fin}
        onClose={() => setSlotAcciones(null)}>
        <p className={textoSecundario}>{laboratorio?.nombre} · {cuatrimestre}</p>
        <p className="my-3 text-sm font-semibold">{estadosTurno[estadoTurno(slotAcciones.slot)].etiqueta}</p>
        {slotAcciones.slot ? <div className="flex flex-wrap gap-2">
          <Link className={botonPrimarioHorario} to={'/admin/reservaciones?laboratorio_id=' + labSeleccionado +
            '&cuatrimestre=' + encodeURIComponent(cuatrimestre)}>Ir a Reservaciones</Link>
          {puedeEditar && <button type="button" className={botonHorario} onClick={() => { setSlotEditar(slotAcciones.slot); setSlotAcciones(null); }}>Editar turno</button>}
          {puedeEditar && !esQuimica && <button type="button" className={botonHorario} onClick={() => {
            setSlotBloquear(slotAcciones.slot); setSlotAcciones(null);
          }}>Bloquear turno</button>}
        </div> : puedeEditar && <button type="button" className={botonPrimarioHorario} onClick={() => {
          setModalNuevo({ preselect: { dia_semana: slotAcciones.dia, hora_inicio: slotAcciones.hora, hora_fin: slotAcciones.fin } });
          setSlotAcciones(null);
        }}>Habilitar turno</button>}
      </DialogoTurno>}
      {slotBloquear && !soloConsulta && !esQuimica && (
        <ModalBloquear
          slot={slotBloquear}
          onClose={() => setSlotBloquear(null)}
          onBloqueado={() => { setSlotBloquear(null); cargarHorarios(); }}
        />
      )}
      {slotBloqueo && (
        <ModalDetalleBloqueo
          slot={slotBloqueo}
          soloConsulta={soloConsulta}
          onClose={() => setSlotBloqueo(null)}
          onDesbloqueado={() => { setSlotBloqueo(null); cargarHorarios(); }}
        />
      )}
    </AdminLayout>
  );
}
