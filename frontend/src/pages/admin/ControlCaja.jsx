import { useEffect, useRef, useState } from 'react';
import api from '../../hooks/useApi';
import ExportarConsultaCobranza from './ExportarConsultaCobranza';
import { dinero, fecha } from '../../utils/presentacionSiga';
import { EstadoSiga } from '../../components/ControlesSiga';
import { IconoSiga } from '../../components/IconoSiga';

const panel = 'space-y-4 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-4';
const boton = 'rounded-lg border border-[var(--surface-border)] px-4 py-2 text-sm font-semibold disabled:opacity-50';
const principal = boton + ' bg-emerald-700 text-[#fff]';
const secundario = 'text-sm text-[color:var(--text-secondary)]';

const resultadosArqueo = {
  0: { texto: 'Caja cuadrada', simbolo: '✓', estilo: 'border-emerald-500/40 bg-emerald-500/10 text-[color:var(--accent-success-ui)]' },
  1: { texto: 'Sobrante de efectivo', simbolo: '+', estilo: 'border-amber-500/50 bg-amber-500/10 text-[color:var(--accent-warning-ui)]' },
  '-1': { texto: 'Faltante de efectivo', simbolo: '−', estilo: 'border-red-500/50 bg-red-500/10' },
};

function aCentavos(valor) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(valor)) return null;
  const [entero, decimal = ''] = valor.split('.');
  return Number(entero) * 100 + Number(decimal.padEnd(2, '0'));
}

const importeArqueo = (centavos, conSigno = false) => Number.isInteger(centavos)
  ? (conSigno && centavos > 0 ? '+' : '') + dinero(centavos)
  : '—';

function ResultadoArqueo({ diferencia, mostrarDiferencia = false }) {
  const resultado = Number.isInteger(diferencia) ? resultadosArqueo[Math.sign(diferencia)] : null;
  if (!resultado) return <span className={secundario}>No registrado</span>;
  const estilo = mostrarDiferencia
    ? 'flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl p-3'
    : 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs';
  return <div className={estilo + ' border ' + resultado.estilo}>
    <p><span aria-hidden="true" className="mr-1.5 font-bold">{resultado.simbolo}</span><strong>{resultado.texto}</strong></p>
    {mostrarDiferencia && <p className="text-sm">Diferencia <strong className="ml-1 tabular-nums">{importeArqueo(diferencia, true)}</strong></p>}
  </div>;
}

function ImportesArqueo({ esperado, contado, diferencia, enCaptura = false }) {
  return <div role={enCaptura ? 'status' : undefined} className="space-y-2">
    <dl className="grid grid-cols-2 gap-2">
      {[
        ['Efectivo esperado', esperado],
        ['Efectivo contado', contado],
      ].map(([etiqueta, importe]) => <div key={etiqueta} className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel-soft)] p-3">
        <dt className={secundario}>{etiqueta}</dt>
        <dd className="mt-1 break-words text-lg font-semibold tabular-nums sm:text-xl">{importeArqueo(importe)}</dd>
      </div>)}
    </dl>
    {(!enCaptura || diferencia !== null) && <ResultadoArqueo diferencia={diferencia} mostrarDiferencia />}
  </div>;
}

function TiempoAbierto({ apertura, hasta }) {
  const [ahora, setAhora] = useState(Date.now);
  useEffect(() => {
    if (hasta) return;
    const intervalo = setInterval(() => setAhora(Date.now()), 1000 * 60);
    return () => clearInterval(intervalo);
  }, [hasta]);
  const inicio = Date.parse(apertura);
  if (!Number.isFinite(inicio)) return '—';
  const minutos = Math.max(0, Math.floor(((hasta ? Date.parse(hasta) : ahora) - inicio) / 60000));
  const dias = Math.floor(minutos / 1440);
  const horas = Math.floor(minutos / 60) % 24;
  return [dias && dias + ' d', horas && horas + ' h', (minutos % 60) + ' min'].filter(Boolean).join(' ');
}

function AvisoEfectivoSinRespaldo() {
  return <aside role="note" className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3">
            <p className="font-semibold text-[color:var(--accent-warning-ui)]">Efectivo sin respaldo registrado</p>
            <p className={secundario + ' mt-1'}>No hay movimientos de efectivo que respalden el importe capturado. Verifica el conteo o informa a Finanzas.</p>
          </aside>;
}

function ModoSupervision() {
  return <p className={secundario + ' inline-flex items-center gap-1.5'}>
    <IconoSiga tipo="candado" />Modo de supervisión · Solo consulta
  </p>;
}

function Metricas({ turno, activo = false }) {
  return <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
    {activo && <div className="col-span-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 lg:col-span-4">
      <dt className="text-sm font-semibold">Efectivo esperado en caja</dt>
      <dd className="text-2xl font-semibold tabular-nums text-[color:var(--accent-success-ui)]">{dinero(turno.esperado_centavos)}</dd>
      <p className={secundario}>Efectivo físico · Excluye transferencias</p>
    </div>}
    {[
      ['Fondo inicial', importeArqueo(turno.fondo_centavos)],
      ['Cobros en efectivo', importeArqueo(turno.cobros_centavos)],
      ['Devoluciones en efectivo', importeArqueo(turno.historico_incompleto ? null : turno.devoluciones_centavos)],
      ['Transferencias vinculadas', importeArqueo(turno.historico_incompleto ? null : turno.transferencias_centavos)],
      ['Ingresos brutos recibidos del turno', importeArqueo(turno.historico_incompleto ? null : turno.ingresos_centavos)],
    ].map(([nombre, valor]) => <div key={nombre} className="rounded-xl border border-[var(--surface-border)] bg-emerald-500/5 p-3">
      <dt className={secundario}>{nombre}</dt><dd className="text-lg font-semibold tabular-nums">{valor}</dd>
    </div>)}
  </dl>;
}

function IndicadoresDocumentalesCorte({ corte }) {
  const doc = corte.documentales ?? {};
  const importeAlCierre = valor => valor == null ? 'No registrado al cierre' : dinero(valor);
  return <details className="rounded-lg border border-[var(--surface-border)] p-3">
    <summary className="cursor-pointer font-semibold">Composición documental y movimientos</summary>
    <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {[
        ['Recibos emitidos', doc.emitidos ?? corte.recibos],
        ['Recibos vigentes', doc.vigentes],
        ['Recibos cancelados', doc.cancelados],
        ['Vigentes con cancelación pendiente', doc.pendientes],
        ['Recibos exentos', doc.exentos],
        ['Recibos por reaplicación', doc.reaplicaciones],
        ['Descuentos en recibos vigentes', importeAlCierre(doc.descuento_vigente_centavos)],
        ['Descuentos en recibos cancelados', importeAlCierre(doc.descuento_cancelado_centavos)],
        ['Rectificaciones de recepción', corte.rectificaciones],
        ['Devoluciones en efectivo ejecutadas', corte.devoluciones_ejecutadas],
        ['Importe con recepción rectificada (efectivo)', importeAlCierre(corte.rectificaciones_efectivo_centavos)],
        ['Recibos y eventos asociados', corte.cantidad_movimientos],
        ...(doc.descuento_vigente_centavos == null && corte.descuentos_centavos != null
          ? [['Descuento documental total al cierre', importeAlCierre(corte.descuentos_centavos)]] : []),
      ].map(([nombre, valor]) => <div key={nombre}>
        <dt className={secundario}>{nombre}</dt><dd className="text-sm font-medium">{valor ?? 'No registrado al cierre'}</dd>
      </div>)}
    </dl>
    <p className={secundario + ' mt-3'}>La cancelación pendiente forma parte de los recibos vigentes. El total de registros asociados reúne recibos y eventos de rectificación o devolución física.</p>
  </details>;
}

export function AperturaCaja({ base, area, caja, responsable, actualizar, cerrar }) {
  const dialogo = useRef(null);
  const intento = useRef(null);
  const enCurso = useRef(false);
  const [nota, setNota] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const disponible = !caja.turno && !caja.ocupada;
  useEffect(() => { dialogo.current.showModal(); }, []);

  async function abrir(e) {
    e.preventDefault();
    if (enCurso.current || !disponible) return;
    if (!intento.current || intento.current.nota !== nota) {
      intento.current = { fondo_centavos: 0, nota, operacion: crypto.randomUUID() };
    }
    enCurso.current = true;
    setOcupado(true);
    setError('');
    try {
      await api.post(base + '/caja/abrir', intento.current);
      await actualizar();
      cerrar();
    } catch (e) {
      const detalle = e.response?.data?.detail;
      setError(typeof detalle === 'string' ? detalle : 'No se pudo confirmar la apertura. Vuelve a intentar para comprobar la misma operación.');
      if (e.response?.status === 409) await actualizar();
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  }

  return <dialog ref={dialogo} aria-labelledby="titulo-apertura-caja" onCancel={e => { if (enCurso.current) e.preventDefault(); }}
    onClose={cerrar} className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-panel)] text-[color:var(--text-primary)] backdrop:bg-black/50">
    <form onSubmit={abrir} className="space-y-4 p-5">
      <h2 id="titulo-apertura-caja" className="text-lg font-semibold">Abrir caja</h2>
      <div className="rounded-xl bg-emerald-500/10 p-3">
        <p className="font-semibold">{caja.nombre}</p><p className={secundario}>{area.nombre}</p>
      </div>
      <p className={secundario}>Responsable del turno <strong className="block text-[color:var(--text-primary)]">{responsable}</strong></p>
      <p className={secundario}>Fondo inicial <strong className="block">{dinero(0)} MXN</strong></p>
      <label className="block text-sm">Observación (opcional)
        <textarea className="input-dark mt-1" maxLength={500} value={nota} onChange={e => setNota(e.target.value)} />
      </label>
      {(error || !disponible) && <p role="alert" className="text-sm text-[color:var(--accent-warning-ui)]">
        {error || 'El estado de la caja cambió. Cierra esta ventana para consultarlo.'}
      </p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={boton} disabled={ocupado} onClick={() => dialogo.current.close()}>Cancelar</button>
        <button type="submit" className={principal} disabled={ocupado || !disponible}>Confirmar apertura</button>
      </div>
    </form>
  </dialog>;
}

export default function ControlCaja({ base, area, caja, actualizar, errorCaja, ultimaConsulta, abrirCaja, registrarPago }) {
  const [revisando, setRevisando] = useState(false);
  const [requiereActualizar, setRequiereActualizar] = useState(false);
  const dialogoArqueo = useRef(null);
  const pasoArqueo = useRef(null);
  const botonArqueo = useRef(null);
  const campoMonto = useRef(null);
  const [monto, setMonto] = useState('');
  const [nota, setNota] = useState('');
  const [porDenominaciones, setPorDenominaciones] = useState(false);
  const [cantidades, setCantidades] = useState({});
  const [cortes, setCortes] = useState(null);
  const [filtrosCorte, setFiltrosCorte] = useState({ desde: '', hasta: '', titular: '', resultado: '' });
  const [detalleCorte, setDetalleCorte] = useState(null);
  const [cargandoCortes, setCargandoCortes] = useState(false);
  const [errorCortes, setErrorCortes] = useState('');
  const [movimientos, setMovimientos] = useState(null);
  const [error, setError] = useState('');
  const [cierreReciente, setCierreReciente] = useState(null);
  const tituloCierre = useRef(null);
  const [ocupado, setOcupado] = useState(false);
  const enCurso = useRef(false);
  const [arqueo, setArqueo] = useState(null);
  const turno = cierreReciente && caja?.turno?.id === cierreReciente.id ? null : caja?.turno;
  const puedeOperar = area.puede_operar !== false;
  const observado = turno || caja?.turno_departamental;
  const mostrarCierre = Boolean(puedeOperar && cierreReciente && !observado && !caja?.ocupada);
  const conteoPorDenominaciones = Object.entries(cantidades).filter(([, valor]) => valor !== '');
  const cantidadesValidas = conteoPorDenominaciones.length > 0 && conteoPorDenominaciones.every(([, valor]) => {
    const cantidad = Number(valor);
    return Number.isInteger(cantidad) && cantidad >= 0 && cantidad <= 100000;
  });
  const contado = porDenominaciones
    ? (cantidadesValidas ? conteoPorDenominaciones.reduce((total, [valor, cantidad]) => total + Number(valor) * Number(cantidad), 0) : null)
    : aCentavos(monto);
  const diferencia = contado === null || !arqueo ? null : contado - arqueo.esperado_centavos;
  const mostrarArqueo = Boolean(puedeOperar && turno && turno.id === arqueo?.id);
  const resumenAnterior = mostrarArqueo && (requiereActualizar || turno.esperado_centavos !== arqueo.esperado_centavos);
  const puedeConfirmar = mostrarArqueo && !ocupado && !resumenAnterior && Boolean(arqueo.version_corte) &&
    diferencia !== null && contado >= 0 && contado <= 10000000000 && (diferencia === 0 || Boolean(nota.trim()));
  const sinRespaldo = diferencia !== null && contado > 0 && arqueo.sin_respaldo_efectivo === true;

  useEffect(() => {
    if (!mostrarArqueo) return;
    const dialogo = dialogoArqueo.current;
    dialogo.showModal();
    campoMonto.current?.focus();
    return () => {
      if (dialogo.open) dialogo.close();
    };
  }, [mostrarArqueo]);

  useEffect(() => {
    if (revisando && mostrarArqueo) pasoArqueo.current?.focus();
  }, [revisando, mostrarArqueo]);

  useEffect(() => {
    if (arqueo && !mostrarArqueo) setArqueo(null);
  }, [arqueo, mostrarArqueo]);

  useEffect(() => {
    if (mostrarCierre) tituloCierre.current?.focus();
    if (observado || caja?.ocupada) setCierreReciente(null);
  }, [mostrarCierre, observado, caja?.ocupada]);

  const ejecutar = async tarea => {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado(true);
    setError('');
    try {
      await tarea();
    } catch (e) {
      const detalle = e.response?.data?.detail;
      setError(typeof detalle === 'string' ? detalle : 'No se pudo completar la operación. Consulta el estado antes de volver a intentarlo.');
      if (e.response?.status === 409) {
        if (mostrarArqueo) {
          setRequiereActualizar(true);
          setRevisando(false);
        }
        await actualizar();
      }
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  };

  const verCortes = (antes = null) => ejecutar(async () => {
    const filtros = antes ? cortes.filtros : Object.fromEntries(Object.entries(filtrosCorte).filter(([, valor]) => valor.trim()));
    setCargandoCortes(true);
    setErrorCortes('');
    try {
      const { data } = await api.get(base + '/caja/cortes', { params: { ...filtros, ...(antes && { antes }), exportable: true } });
      setCortes(prev => ({ ...data, filtros, version_consulta: antes ? prev.version_consulta : data.version_consulta,
        cortes: antes ? [...prev.cortes, ...data.cortes] : data.cortes }));
      if (!antes) setDetalleCorte(null);
    } catch (e) {
      const detalle = e.response?.data?.detail;
      setErrorCortes(typeof detalle === 'string' ? detalle : 'No se pudo consultar el historial de cortes.');
    } finally {
      setCargandoCortes(false);
    }
  });

  const descargarCorte = corte => ejecutar(async () => {
    const { data } = await api.get(base + '/caja/' + corte.id + '/corte.pdf', { responseType: 'blob' });
    const url = URL.createObjectURL(data);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'Corte_' + corte.folio + '.pdf';
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const verMovimientos = (seleccion, antes = null) => ejecutar(async () => {
    const { data } = await api.get(base + '/caja/' + seleccion.id + '/movimientos', {
      params: { ...(antes ? { antes } : {}), ...(seleccion.cerrado_en ? { al_cierre: true } : {}), exportable: true },
    });
    setMovimientos(prev => ({ ...data, turno: seleccion, version_consulta: antes ? prev.version_consulta : data.version_consulta,
      recibos: antes ? [...prev.recibos, ...data.recibos] : data.recibos }));
  });

  const iniciarArqueo = () => ejecutar(async () => {
    const { data } = await api.get(base + '/caja/' + turno.id + '/preparar-corte');
    setMonto('');
    setNota('');
    setCantidades({});
    setPorDenominaciones(false);
    setRevisando(false);
    setRequiereActualizar(false);
    setCierreReciente(null);
    setArqueo(data);
  });

  const actualizarArqueo = () => ejecutar(async () => {
    setRevisando(false);
    await actualizar();
    const { data } = await api.get(base + '/caja/' + turno.id + '/preparar-corte');
    setArqueo(data);
    setRequiereActualizar(false);
  });

  const revisarCorte = e => {
    e.preventDefault();
    if (puedeConfirmar && !revisando) setRevisando(true);
  };

  const guardar = () => {
    if (!puedeConfirmar || !revisando) return;
    ejecutar(async () => {
      const { data } = await api.post(base + '/caja/' + turno.id + '/cerrar', {
        esperado_centavos: arqueo.esperado_centavos, version_corte: arqueo.version_corte, nota,
        ...(porDenominaciones
          ? { denominaciones: Object.fromEntries(conteoPorDenominaciones.map(([valor, cantidad]) => [valor, Number(cantidad)])) }
          : { contado_centavos: contado }),
      });
      setArqueo(null);
      setCierreReciente({ ...data, avisoSinRespaldo: sinRespaldo });
      setCortes(null);
      setDetalleCorte(null);
      setMovimientos(null);
      await actualizar();
    });
  };

  if (!caja) return <section className={panel}><h2 className="font-semibold">Control de caja</h2>
    {!puedeOperar && <ModoSupervision />}
    <p role="status">{errorCaja ? 'No se pudo consultar la caja.' : 'Consultando caja…'}</p>
    {errorCaja && <button type="button" className={boton} onClick={actualizar}>Volver a consultar</button>}
  </section>;

  return <div className="space-y-4">
    <section className={panel} aria-label={puedeOperar ? 'Mi caja' : 'Caja del departamento'}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="text-lg font-semibold">{puedeOperar ? 'Mi caja' : 'Caja del departamento'}</h2>
          <p className={secundario}>{caja.nombre} · {area.nombre}</p>
          {!puedeOperar && <ModoSupervision />}
        </div>
        <div className="flex max-w-full flex-col gap-1 sm:ml-auto sm:items-end">
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {mostrarCierre && !errorCaja ? null : errorCaja ? <EstadoSiga tono="pendiente">Estado sin confirmar</EstadoSiga> : (
              <EstadoSiga tono={observado ? 'ok' : caja.ocupada ? 'pendiente' : 'neutro'}>
                {turno ? 'Caja abierta · Mi turno' : observado ? 'Caja abierta' : caja.ocupada ? 'Caja ocupada por otro usuario'
                  : !puedeOperar ? 'Sin caja abierta' : caja.ultimo_corte || mostrarCierre ? 'Sin turno abierto' : 'Caja disponible'}
              </EstadoSiga>
            )}
            <button type="button" className={boton + ' inline-flex items-center gap-2'} onClick={actualizar}>
              <IconoSiga tipo="actualizar" />Actualizar información
            </button>
          </div>
          {ultimaConsulta && <p className={secundario}>
            Última actualización exitosa <time dateTime={ultimaConsulta}>{fecha(ultimaConsulta)}</time>
          </p>}
        </div>
      </header>
      {errorCaja && <p role="alert" className={secundario}>No se pudo actualizar la información de la caja. Si hay datos visibles, corresponden a la última consulta exitosa.</p>}
      {!puedeOperar && !observado && !caja.ocupada && !errorCaja && (
        <div className="rounded-xl border border-[var(--surface-border)] p-4">
          <h3 className="font-semibold">No hay una caja activa</h3>
          <p className={secundario}>Cuando la operadora de Cobranza abra una caja, podrás consultar el efectivo acumulado y sus movimientos desde esta pantalla.</p>
        </div>
      )}
      {observado && <>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div><dt className={secundario}>Titular</dt><dd className="break-words font-semibold">{observado.cajero}</dd></div>
          <div><dt className={secundario}>Folio de caja</dt><dd className="font-semibold">{observado.folio}</dd></div>
          <div><dt className={secundario}>Apertura</dt><dd><time dateTime={observado.abierto_en}>{fecha(observado.abierto_en)}</time></dd></div>
          <div><dt className={secundario}>Tiempo transcurrido</dt><dd><TiempoAbierto apertura={observado.abierto_en} /></dd></div>
        </dl>
        {observado.nota_apertura && <p className={secundario}>{observado.nota_apertura}</p>}
        <Metricas turno={observado} activo />
      </>}
      {mostrarCierre ? <section className="space-y-4 border-t border-[var(--surface-border)] pt-4" aria-labelledby="titulo-corte-guardado">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="titulo-corte-guardado" tabIndex={-1} ref={tituloCierre} className="text-lg font-semibold">
            Corte guardado correctamente
          </h3>
          <EstadoSiga tono="neutro">Turno finalizado</EstadoSiga>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><dt className={secundario}>Folio</dt><dd className="font-semibold">{cierreReciente.folio}</dd></div>
          <div><dt className={secundario}>Titular</dt><dd className="break-words">{cierreReciente.cajero}</dd></div>
          <div><dt className={secundario}>Cierre</dt><dd><time dateTime={cierreReciente.cerrado_en}>{fecha(cierreReciente.cerrado_en)}</time></dd></div>
          <div><dt className={secundario}>Duración</dt><dd><TiempoAbierto apertura={cierreReciente.abierto_en} hasta={cierreReciente.cerrado_en} /></dd></div>
        </dl>
        <ImportesArqueo esperado={cierreReciente.esperado_centavos} contado={cierreReciente.contado_centavos}
          diferencia={cierreReciente.diferencia_centavos} />
        {cierreReciente.avisoSinRespaldo && <AvisoEfectivoSinRespaldo />}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={principal} disabled={ocupado} onClick={() => descargarCorte(cierreReciente)}>Descargar PDF</button>
          <button type="button" className={boton} onClick={() => setDetalleCorte(cierreReciente)}>Ver detalle completo</button>
          <button type="button" className={boton} disabled={ocupado} onClick={() => verMovimientos(cierreReciente)}>Ver movimientos</button>
          <button type="button" className={boton} disabled={ocupado || errorCaja || Boolean(caja.turno)} onClick={abrirCaja}>Abrir nuevo turno</button>
        </div>
      </section> : <div className="flex flex-wrap gap-2">
        {observado && <button type="button" className={boton} disabled={ocupado} onClick={() => verMovimientos(observado)}>Ver movimientos</button>}
        {puedeOperar && turno && <button type="button" className={principal} ref={botonArqueo} aria-haspopup="dialog" disabled={ocupado} onClick={iniciarArqueo}>Realizar corte</button>}
        {puedeOperar && turno && <button type="button" className={principal} onClick={registrarPago}>Registrar pago</button>}
        {puedeOperar && !turno && !caja.ocupada && <button type="button" className={principal} onClick={abrirCaja}>{caja.ultimo_corte ? 'Abrir nuevo turno' : 'Abrir caja'}</button>}
        {!turno && caja.ultimo_corte && <>
          <button type="button" className={boton} onClick={() => setDetalleCorte(caja.ultimo_corte)}>Consultar último corte</button>
          <button type="button" className={boton} disabled={ocupado} onClick={() => descargarCorte(caja.ultimo_corte)}>Descargar último PDF</button>
        </>}
      </div>}
      {caja.ocupada && !turno && <p className={secundario}>La persona que abrió el turno debe realizar su corte.</p>}
      {error && !mostrarArqueo && <p role="alert" className="text-sm text-[color:var(--accent-warning-ui)]">{error}</p>}

      {mostrarArqueo && <dialog ref={dialogoArqueo} aria-labelledby="titulo-arqueo"
        onCancel={e => { if (enCurso.current) e.preventDefault(); }} onClose={() => {
          setArqueo(null);
          botonArqueo.current?.focus();
        }}
        className="inset-0 m-auto h-fit max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-[var(--surface-border)] bg-[var(--dropdown-bg)] text-[color:var(--text-primary)] shadow-2xl backdrop:bg-black/60 sm:max-h-[90dvh]">
        <form onSubmit={revisarCorte} className="space-y-4 p-4 sm:p-6">
          <header>
            <h2 id="titulo-arqueo" className="text-xl font-semibold">Arqueo y cierre de turno</h2>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
              <p className={secundario + ' break-words'}>{arqueo.folio} · {arqueo.cajero}</p>
              <button type="button" className="inline-flex items-center gap-1.5 rounded-md py-2 text-sm font-semibold text-[color:var(--accent-success-ui)] hover:underline disabled:opacity-50"
                disabled={ocupado} onClick={actualizarArqueo}><IconoSiga tipo="actualizar" />Actualizar resumen</button>
            </div>
          </header>
          <ImportesArqueo esperado={arqueo.esperado_centavos} contado={contado} diferencia={diferencia} enCaptura />
          {sinRespaldo && <AvisoEfectivoSinRespaldo />}
          {resumenAnterior && <p role="alert" className={secundario}>El resumen cambió. Actualízalo y verifica el conteo antes de confirmar.</p>}
          {revisando ? <>
            <h3 ref={pasoArqueo} tabIndex={-1} className="font-semibold">Confirmar cierre de caja</h3>
            {nota.trim() && <p className={secundario + ' whitespace-pre-wrap break-words'}><strong>Observación</strong><br />{nota.trim()}</p>}
            <p className={secundario}>Al confirmar se guardará el corte y se cerrará el turno. Para volver a cobrar efectivo, abre un turno nuevo.</p>
          </> : <>
            <fieldset disabled={ocupado} className="space-y-3">
              {!porDenominaciones && <label className="block text-sm font-medium">
                Captura el efectivo contado (MXN)
                <input ref={campoMonto} autoFocus className="input-dark mt-1" type="number" min="0" max="100000000" step="0.01"
                  inputMode="decimal" required value={monto} onChange={e => setMonto(e.target.value)} />
              </label>}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={porDenominaciones} onChange={e => setPorDenominaciones(e.target.checked)} />
                Contar por denominaciones
              </label>
              {porDenominaciones && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {caja.denominaciones.map(valor => <label key={valor} className="rounded-lg border border-[var(--surface-border)] p-2 text-sm">
                  {dinero(valor)}
                  <input aria-label={'Cantidad de ' + dinero(valor)} type="number" min="0" max="100000" step="1" inputMode="numeric"
                    className="input-dark mt-1" value={cantidades[valor] ?? ''}
                    onChange={e => setCantidades({ ...cantidades, [valor]: e.target.value })} />
                </label>)}
              </div>}
              <label className="block text-sm font-medium">
                {diferencia ? 'Justificación de la diferencia (obligatoria)' : 'Observación (opcional)'}
                <textarea className="input-dark mt-1" rows={2} maxLength={500} required={Boolean(diferencia)}
                  value={nota} onChange={e => setNota(e.target.value)} />
              </label>
            </fieldset>
          </>}
          {error && <p role="alert" className="text-sm text-[color:var(--accent-warning-ui)]">{error}</p>}
          <footer className="flex flex-wrap justify-end gap-2 border-t border-[var(--surface-border)] pt-3">
            {revisando && <button type="button" className={boton} disabled={ocupado} onClick={() => setRevisando(false)}>Volver al conteo</button>}
            <button type="button" className={boton} disabled={ocupado} onClick={() => dialogoArqueo.current.close()}>Cancelar</button>
            {revisando
              ? <button type="button" className={principal} disabled={!puedeConfirmar} onClick={guardar}>{ocupado ? 'Guardando…' : diferencia ? 'Confirmar cierre con diferencia' : 'Confirmar y cerrar'}</button>
              : <button type="submit" className={principal} disabled={!puedeConfirmar}>Revisar corte</button>}
          </footer>
        </form>
      </dialog>}
    </section>

    <section className={panel} aria-label="Cortes de caja">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">{(area.gestionar || area.consulta_departamental) ? 'Cortes del departamento' : 'Mis cortes'}</h2>
          {(area.gestionar || area.consulta_departamental) && <p className={secundario}>Consulta el historial de cierres de caja</p>}
        </div>
        <button type="button" className={boton} disabled={ocupado} onClick={() => verCortes()}>{cortes ? 'Consultar todos los cortes' : 'Consultar cortes'}</button>
        <ExportarConsultaCobranza ruta={base + '/caja/cortes'} nombre="Cobranza_cortes"
          filtros={cortes?.filtros} version={cortes?.version_consulta} deshabilitado={ocupado} />
      </div>
      {cortes && <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); verCortes(); }}>
        {[['desde', 'Cierre desde', 'date'], ['hasta', 'Cierre hasta', 'date'], ['titular', 'Titular', 'search']].map(([clave, etiqueta, tipo]) =>
          <label key={clave} className="block text-sm">{etiqueta}
            <input type={tipo} className="input-dark mt-1" maxLength={tipo === 'search' ? 200 : undefined} value={filtrosCorte[clave]}
              onChange={e => setFiltrosCorte({ ...filtrosCorte, [clave]: e.target.value })} />
          </label>
        )}
        <label className="block text-sm">Resultado
          <select className="input-dark mt-1" value={filtrosCorte.resultado}
            onChange={e => setFiltrosCorte({ ...filtrosCorte, resultado: e.target.value })}>
            <option value="">Todos</option><option value="cuadrada">Caja cuadrada</option>
            <option value="faltante">Faltante</option><option value="sobrante">Sobrante</option>
          </select>
        </label>
        <button type="submit" className={boton} disabled={ocupado}>Filtrar cortes</button>
      </form>}
      {cargandoCortes && <p role="status" className={secundario}>Consultando cortes…</p>}
      {errorCortes && <p role="alert" className={secundario}>{errorCortes}</p>}
      {!cargandoCortes && !errorCortes && cortes?.cortes.length === 0 && <p className={secundario}>
        {Object.keys(cortes.filtros).length ? 'No hay cortes para los filtros seleccionados.' : 'Todavía no hay cortes registrados.'}
      </p>}
      {!!cortes?.cortes.length && <div className="overflow-x-auto" role="region" aria-label="Historial de cortes" tabIndex={0}>
        <table className="w-full min-w-[56rem] text-left text-sm">
          <thead><tr>
            {['Folio', 'Titular', 'Apertura', 'Cierre'].map(campo =>
              <th key={campo} scope="col" className="p-2">{campo}</th>)}
            {['Esperado', 'Contado', 'Diferencia'].map(campo =>
              <th key={campo} scope="col" className="p-2 text-right">{campo}</th>)}
            <th scope="col" className="p-2">Resultado</th>
            <th scope="col" className="p-2">Acciones</th>
          </tr></thead>
          <tbody>{cortes.cortes.map(corte => <tr key={corte.id} className="border-t border-[var(--surface-border)]">
            <th scope="row" className="whitespace-nowrap p-2 text-left font-semibold">{corte.folio}</th>
            <td className="p-2">{corte.cajero}</td>
            <td className="p-2">{fecha(corte.abierto_en)}</td>
            <td className="p-2">{fecha(corte.cerrado_en)}</td>
            <td className="whitespace-nowrap p-2 text-right tabular-nums">{importeArqueo(corte.historico_incompleto ? null : corte.esperado_centavos)}</td>
            <td className="whitespace-nowrap p-2 text-right tabular-nums">{importeArqueo(corte.contado_centavos)}</td>
            <td className="whitespace-nowrap p-2 text-right font-semibold tabular-nums">{importeArqueo(corte.historico_incompleto ? null : corte.diferencia_centavos, true)}</td>
            <td className="p-2"><ResultadoArqueo diferencia={corte.historico_incompleto ? null : corte.diferencia_centavos} /></td>
            <td className="space-x-2 whitespace-nowrap p-2">
              <button type="button" className={boton} aria-label={'Detalle de ' + corte.folio} onClick={() => setDetalleCorte(corte)}>Detalle</button>
              <button type="button" className={boton} disabled={ocupado} aria-label={'Descargar PDF de ' + corte.folio}
                onClick={() => descargarCorte(corte)}>PDF</button>
            </td>
          </tr>)}</tbody>
        </table>
      </div>}
      {detalleCorte && (() => {
        const corte = detalleCorte;
        return <div className="space-y-3 rounded-lg border border-[var(--surface-border)] p-3">
          <h3 className="font-semibold">Detalle de {corte.folio} · {corte.cajero}</h3>
          {corte.historico_incompleto && <p className={secundario}>Corte histórico sin resumen congelado. Algunos datos se reconstruyen desde los registros disponibles.</p>}
          <p className={secundario}>{corte.departamento || area.nombre} · Apertura {fecha(corte.abierto_en)} · Cierre {fecha(corte.cerrado_en)}</p>
          {corte.periodo && <p className={secundario}>Periodo escolar {corte.periodo}</p>}
          <ImportesArqueo esperado={corte.historico_incompleto ? null : corte.esperado_centavos} contado={corte.contado_centavos}
            diferencia={corte.historico_incompleto ? null : corte.diferencia_centavos} />
          <Metricas turno={corte} />
          <IndicadoresDocumentalesCorte corte={corte} />
          {corte.nota_apertura && <p className={secundario}>Apertura · {corte.nota_apertura}</p>}
          {corte.nota_corte && <p className={secundario}>Corte · {corte.nota_corte}</p>}
          {corte.denominaciones && <p className={secundario}>{Object.entries(corte.denominaciones).map(([valor, cantidad]) => cantidad + ' × ' + dinero(Number(valor))).join(' · ') || 'Sin billetes ni monedas'}</p>}
          <button type="button" className={boton} disabled={ocupado} onClick={() => verMovimientos(corte)}>Ver movimientos de {corte.folio}</button>
          <button type="button" className={boton} disabled={ocupado} onClick={() => descargarCorte(corte)}>Descargar PDF</button>
          <button type="button" className={boton} onClick={() => setDetalleCorte(null)}>Cerrar detalle</button>
        </div>;
      })()}
      {cortes?.siguiente && <button type="button" className={boton} disabled={ocupado} onClick={() => verCortes(cortes.siguiente)}>Más cortes</button>}
    </section>

    {movimientos && <section className={panel} aria-label="Movimientos del turno">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Movimientos de {movimientos.turno.folio}</h2>
        <ExportarConsultaCobranza ruta={base + '/caja/' + movimientos.turno.id + '/movimientos'} nombre="Cobranza_movimientos"
          filtros={movimientos.turno.cerrado_en ? { al_cierre: true } : {}} version={movimientos.version_consulta} deshabilitado={ocupado} />
        <button type="button" className={boton} onClick={() => setMovimientos(null)}>Cerrar movimientos</button>
      </header>
      {movimientos.recibos.length === 0 && <p className={secundario}>Este turno aún no tiene cobros.</p>}
      {!!movimientos.devoluciones?.length && <div>
        <h3 className="font-semibold">Devoluciones registradas</h3>
        <ul className="divide-y divide-[var(--surface-border)]">
          {movimientos.devoluciones.map(salida => <li key={salida.id} className="flex justify-between gap-3 py-2 text-sm">
            <span>{salida.folio} · {salida.usuario} · {fecha(salida.fecha)}{salida.motivo === 'REGULARIZACION' && ' · Regularización'}</span>
            <strong>−{dinero(salida.importe_centavos)}</strong>
          </li>)}
        </ul>
      </div>}
      {!!movimientos.rectificaciones?.length && <div>
        <h3 className="font-semibold">Recepción rectificada</h3>
        <ul className="divide-y divide-[var(--surface-border)]">
          {movimientos.rectificaciones.map(rectificacion => <li key={rectificacion.id} className="flex justify-between gap-3 py-2 text-sm">
            <span>{rectificacion.folio} · {rectificacion.usuario} · {fecha(rectificacion.fecha)}</span>
            <strong>{dinero(rectificacion.importe_centavos)} no recibidos</strong>
          </li>)}
        </ul>
      </div>}
      <ul className="divide-y divide-[var(--surface-border)]">
        {movimientos.recibos.map(pago => <li key={pago.id} className="flex justify-between gap-3 py-2 text-sm">
          <div><p className="font-semibold">{pago.folio} · {pago.concepto}</p><p className={secundario}>{fecha(pago.fecha)}</p></div>
          <p className="shrink-0 font-semibold tabular-nums">{dinero(pago.importe_centavos)}</p>
        </li>)}
      </ul>
      {movimientos.siguiente && <button type="button" className={boton} disabled={ocupado} onClick={() => verMovimientos(movimientos.turno, movimientos.siguiente)}>Más movimientos</button>}
    </section>}
  </div>;
}
