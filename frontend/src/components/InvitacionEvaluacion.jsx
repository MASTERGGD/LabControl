import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../hooks/useApi';

export default function InvitacionEvaluacion({ usuarioId }) {
  const [pendiente, setPendiente] = useState(null);
  const [pospuesta, setPospuesta] = useState(() => sessionStorage.getItem('siga:evaluacion-pospuesta') === '1');
  useEffect(() => { api.get('/evaluaciones/pendiente').then(r => setPendiente(r.data)).catch(() => {}); }, [usuarioId]);
  if (!pendiente) return null;
  if (pospuesta) return <div className="pointer-events-auto rounded-full border border-emerald-200 bg-white/95 px-3 py-2 text-xs shadow-lg dark:border-emerald-900 dark:bg-slate-800"><Link className="font-semibold text-[#1d5b4e] underline dark:text-emerald-300" to={`/evaluaciones/${pendiente.id}`}>Responder evaluación pendiente</Link></div>;
  return <section aria-label="Invitación a evaluación" className="mx-auto mb-4 max-w-3xl rounded-2xl border border-emerald-200 bg-[#f1e9d4] p-5 text-[#002f29] shadow-sm dark:border-emerald-900 dark:bg-slate-800 dark:text-slate-100">
    <p className="text-xs font-semibold uppercase tracking-wide text-[#1d5b4e] dark:text-emerald-300">Evaluación institucional</p>
    <h2 className="mt-1 text-lg font-bold">Tu experiencia nos ayuda a mejorar</h2>
    <p className="mt-2 text-sm">Estamos por concluir el cuatrimestre septiembre-diciembre 2026 y queremos conocer tu experiencia utilizando SIGA UTECAN. Es voluntaria y dura aproximadamente cinco minutos.</p>
    <div className="mt-4 flex flex-wrap gap-2"><Link className="rounded-xl bg-[#1d5b4e] px-4 py-2 text-sm font-semibold text-white" to={`/evaluaciones/${pendiente.id}`}>Responder encuesta</Link><button className="rounded-xl border border-[#1d5b4e] px-4 py-2 text-sm" onClick={() => { sessionStorage.setItem('siga:evaluacion-pospuesta','1'); setPospuesta(true); }}>Responder más tarde</button></div>
  </section>;
}
