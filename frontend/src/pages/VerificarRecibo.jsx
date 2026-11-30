import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getPublicJson } from '../utils/publicApiBase';

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const fecha = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Mexico_City',
});

export default function VerificarRecibo() {
  const { codigo } = useParams();
  const [resultado, setResultado] = useState(null);

  useEffect(() => {
    if (!/^[A-Za-z0-9_-]{32}$/.test(codigo)) return undefined;
    let vigente = true;
    getPublicJson('/cobranza/verificar/' + codigo)
      .then(data => {
        if (vigente) setResultado({ codigo, recibo: data });
      })
      .catch(error => {
        if (vigente) setResultado({ codigo, error: error.response?.status ?? true });
      });
    return () => { vigente = false; };
  }, [codigo]);

  const actual = resultado?.codigo === codigo ? resultado : null;
  const invalido = !/^[A-Za-z0-9_-]{32}$/.test(codigo) || actual?.error === 404;
  const recibo = actual?.recibo;

  return <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
    <section className="mx-auto max-w-lg space-y-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-9">
      <p className="text-sm font-semibold text-emerald-800">SIGA · UTECAN</p>
      <h1 className="text-2xl font-bold">Verificación de recibo</h1>
      {invalido && <p role="status">No se encontró un recibo para este código.</p>}
      {!invalido && actual?.error && <p role="status">No se pudo consultar SIGA. Vuelve a intentarlo en unos momentos.</p>}
      {!invalido && !actual && <p role="status">Consultando el recibo…</p>}
      {recibo && <>
        <p className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-900">{recibo.estado}</p>
        <dl className="space-y-3">
          <div><dt className="text-sm text-slate-600">Folio</dt><dd className="font-semibold">{recibo.folio}</dd></div>
          <div><dt className="text-sm text-slate-600">Fecha del pago</dt><dd>{fecha.format(new Date(recibo.fecha))}</dd></div>
          <div><dt className="text-sm text-slate-600">Servicio</dt><dd>{recibo.concepto}</dd></div>
          <div><dt className="text-sm text-slate-600">Total pagado</dt><dd className="text-xl font-semibold">{moneda.format(recibo.importe_centavos / 100)} MXN</dd></div>
        </dl>
        <p className="text-sm text-slate-600">Compara estos datos con los de tu recibo.</p>
      </>}
    </section>
  </main>;
}
