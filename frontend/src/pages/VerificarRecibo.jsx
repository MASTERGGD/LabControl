import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getPublicJson } from '../utils/publicApiBase';

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const fecha = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'long', timeZone: 'America/Mexico_City',
});
const hora = new Intl.DateTimeFormat('es-MX', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Mexico_City',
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
  const cancelado = recibo?.estado === 'Pago cancelado';
  const tonoEstado = cancelado ? 'bg-[#f8e8e8] text-[#962335]' : 'bg-[#edf6f1] text-[#075b47]';

  const momento = recibo && new Date(recibo.fecha);
  const detalles = recibo && [
    ['Folio del recibo', recibo.folio],
    ['Fecha del pago', fecha.format(momento)],
    ['Hora del pago', hora.format(momento) + ' h'],
    ['Concepto pagado', recibo.concepto],
    ['Forma de pago', recibo.medio],
  ];

  return <main className="min-h-screen bg-[#f2f6f4] px-4 py-6 text-[#172b27] sm:py-10">
    <header className="mx-auto mb-5 max-w-lg text-center">
      <img className="mx-auto mb-3 h-12 w-auto mix-blend-multiply" src="/icons/utecan-logo.jpg" alt="UTECAN" />
      <p className="font-semibold">Universidad Tecnológica de Candelaria</p>
      <p className="text-sm text-[#435a53]">Dirección de Administración y Finanzas</p>
    </header>
    <section className="mx-auto max-w-lg space-y-5 rounded-2xl border border-[#ccdad4] bg-white p-5 sm:p-8">
      {!recibo && <h1 className="text-xl font-bold">Verificación de recibo</h1>}
      {invalido && <p role="status">No se encontró un recibo para este código.</p>}
      {!invalido && actual?.error && <p role="status">No se pudo consultar SIGA. Vuelve a intentarlo en unos momentos.</p>}
      {!invalido && !actual && <p role="status">Consultando el recibo…</p>}
      {recibo && <>
        <div className="space-y-2 text-center" role="status">
          <span aria-hidden="true" className={'mx-auto grid size-12 place-items-center rounded-full text-2xl font-bold ' + tonoEstado}>{cancelado ? '!' : '✓'}</span>
          <h1 className="text-xl font-bold text-[#075b47]">Recibo verificado</h1>
          <p className="text-sm text-[#435a53]">Comprobante localizado en SIGA UTECAN</p>
          <p className={'inline-block rounded-full px-3 py-1 text-sm font-semibold ' + tonoEstado}>{recibo.estado}</p>
        </div>
        <div className="space-y-1 border-y border-[#ccdad4] py-4 text-center">
          <p className="text-xs font-semibold uppercase text-[#435a53]">Total pagado</p>
          <p className="text-2xl font-bold text-[#075b47]">{moneda.format(recibo.importe_centavos / 100)} MXN</p>
          {recibo.importe_con_letra && <p className="text-xs text-[#435a53]">{recibo.importe_con_letra}</p>}
        </div>
        <dl className="space-y-3">
          {detalles.filter(([, valor]) => valor).map(([etiqueta, valor]) => <div key={etiqueta}>
            <dt className="text-sm text-[#435a53]">{etiqueta}</dt>
            <dd className="break-words font-medium">{valor}</dd>
          </div>)}
        </dl>
        <aside className="rounded-lg bg-[#edf6f1] p-3 text-sm">
          <p className="font-semibold text-[#075b47]">Verificación del comprobante</p>
          <p className="mt-1">Comprueba que el folio, la fecha, el concepto y el importe coincidan con tu recibo.</p>
        </aside>
      </>}
    </section>
    <footer className="mx-auto mt-4 max-w-lg space-y-2 text-center text-xs text-[#435a53]">
      <p>Consulta con datos personales protegidos</p>
      <div className="space-y-1 border-t border-[#ccdad4] pt-3">
        <p className="font-semibold text-[#075b47]">SIGA · UTECAN</p>
        <p>Servicio institucional de verificación de pagos</p>
      </div>
    </footer>
  </main>;
}
