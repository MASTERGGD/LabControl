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

function aCentavos(valor) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(valor)) return null;
  const [entero, decimal = ''] = valor.split('.');
  return Number(entero) * 100 + Number(decimal.padEnd(2, '0'));
}

function diferenciaTexto(diferencia) {
  if (diferencia === 0) return 'Cuadra';
  return diferencia < 0 ? 'Faltante' : 'Sobrante';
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
      ['Fondo inicial', dinero(turno.fondo_centavos)],
      ['Cobros en efectivo', dinero(turno.cobros_centavos)],
      ...(activo ? [['Devoluciones en efectivo', dinero(turno.devoluciones_centavos ?? 0)]] : []),
      [activo ? 'Transferencias vinculadas' : 'Transferencias registradas', dinero(turno.transferencias_centavos ?? 0)],
      ['Descuentos otorgados', dinero(turno.descuentos_centavos ?? 0)],
      ['Servicios cubiertos', turno.exenciones ?? 0],
      ['Ingresos recibidos del turno', dinero(turno.ingresos_centavos ?? turno.cobros_centavos)],
      ...(!activo && turno.devoluciones_centavos ? [['Devoluciones del turno', dinero(turno.devoluciones_centavos)]] : []),
      ...(!activo ? [['Efectivo esperado en caja', dinero(turno.esperado_centavos)]] : []),
      [activo ? 'Operaciones registradas' : 'Recibos emitidos', turno.recibos],
    ].map(([nombre, valor]) => <div key={nombre} className="rounded-xl border border-[var(--surface-border)] bg-emerald-500/5 p-3">
      <dt className={secundario}>{nombre}</dt><dd className="text-lg font-semibold tabular-nums">{valor}</dd>
      {nombre === 'Efectivo esperado en caja' && <p className={secundario}>Fondo inicial + cobros en efectivo − devoluciones en efectivo</p>}
    </div>)}
  </dl>;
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
  const [formulario, setFormulario] = useState('');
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
  const [confirmacion, setConfirmacion] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enCurso = useRef(false);
  const [arqueo, setArqueo] = useState(null);
  const turno = caja?.turno;
  const puedeOperar = area.puede_operar !== false;
  const observado = turno || caja?.turno_departamental;
  const contado = porDenominaciones ? Object.entries(cantidades).reduce((total, [valor, cantidad]) => total + Number(valor) * Number(cantidad), 0) : aCentavos(monto);
  const diferencia = contado === null || !turno ? null : contado - (arqueo?.esperado_centavos ?? turno.esperado_centavos);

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
        if (formulario === 'cerrar') {
          setFormulario('');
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
    setArqueo(data);
    setFormulario('cerrar');
    setMonto('');
    setNota('');
    setCantidades({});
    setPorDenominaciones(false);
    setError('');
    setConfirmacion('');
  });

  const guardar = e => {
    e.preventDefault();
    if (puedeOperar && turno?.id === arqueo?.id && arqueo?.version_corte && diferencia !== null &&
        contado >= 0 && contado <= 10000000000 && (diferencia === 0 || nota.trim())) {
      ejecutar(async () => {
        const { data } = await api.post(base + '/caja/' + turno.id + '/cerrar', {
          esperado_centavos: arqueo.esperado_centavos, version_corte: arqueo.version_corte, nota,
          ...(porDenominaciones ? { denominaciones: cantidades } : { contado_centavos: contado }),
        });
        setFormulario('');
        setConfirmacion('Corte ' + data.folio + ' guardado. Turno cerrado.');
        setCortes({ cortes: [data], siguiente: null, filtros: {} });
        setDetalleCorte(data);
        await actualizar();
      });
    }
  };

  useEffect(() => {
    if (turno?.id !== arqueo?.id && formulario === 'cerrar') setFormulario('');
  }, [turno?.id, arqueo?.id, formulario]);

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
            {errorCaja ? <EstadoSiga tono="pendiente">Estado sin confirmar</EstadoSiga> : (
              <EstadoSiga tono={observado ? 'ok' : caja.ocupada ? 'pendiente' : 'neutro'}>
                {turno ? 'Caja abierta · Mi turno' : observado ? 'Caja abierta' : caja.ocupada ? 'Caja ocupada por otro usuario'
                  : !puedeOperar ? 'Sin caja abierta' : caja.ultimo_corte ? 'Turno finalizado' : 'Caja disponible'}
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
      <div className="flex flex-wrap gap-2">
        {observado && <button type="button" className={boton} disabled={ocupado} onClick={() => verMovimientos(observado)}>Ver movimientos</button>}
        {puedeOperar && turno && formulario !== 'cerrar' && <button type="button" className={principal} disabled={ocupado} onClick={iniciarArqueo}>Realizar corte</button>}
        {puedeOperar && turno && <button type="button" className={principal} onClick={registrarPago}>Registrar pago</button>}
        {puedeOperar && !turno && !caja.ocupada && <button type="button" className={principal} onClick={abrirCaja}>{caja.ultimo_corte ? 'Abrir nuevo turno' : 'Abrir caja'}</button>}
        {!turno && caja.ultimo_corte && <button type="button" className={boton} onClick={() => setDetalleCorte(caja.ultimo_corte)}>Consultar último corte</button>}
      </div>
      {caja.ocupada && !turno && <p className={secundario}>La persona que abrió el turno debe realizar su corte.</p>}
      {error && <p role="alert" className="text-sm text-[color:var(--accent-warning-ui)]">{error}</p>}
      {confirmacion && <p role="status" className="text-sm text-[color:var(--accent-success-ui)]">{confirmacion}</p>}

      {puedeOperar && formulario === 'cerrar' && turno?.id === arqueo?.id && turno &&
        <form onSubmit={guardar} className="space-y-3 border-t border-[var(--surface-border)] pt-4">
          <h3 className="font-semibold">Arqueo y cierre de turno</h3>
          <p>{arqueo.folio} · {arqueo.departamento} · {arqueo.cajero}</p>
          <p className={secundario}>Apertura {fecha(arqueo.abierto_en)} · Preparación {fecha(arqueo.preparado_en)} · Duración <TiempoAbierto apertura={arqueo.abierto_en} hasta={arqueo.preparado_en} /></p>
          <Metricas turno={arqueo} activo />
          <p className={secundario}>Rectificaciones de recepción en efectivo {dinero(arqueo.rectificaciones_efectivo_centavos)} · {arqueo.cantidad_movimientos} recibos y movimientos asociados</p>
          {turno.esperado_centavos !== arqueo.esperado_centavos && <p role="status" className={secundario}>El saldo cambió. Actualiza el resumen del corte y vuelve a contar.</p>}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={porDenominaciones} onChange={e => setPorDenominaciones(e.target.checked)} />
            Contar billetes y monedas por denominación
          </label>
          {!porDenominaciones && <label className="block max-w-xs text-sm">
            Efectivo contado (MXN)
            <input className="input-dark mt-1" type="number" min="0" max="100000000"
              step="0.01" required value={monto} onChange={e => setMonto(e.target.value)} />
          </label>}
          {porDenominaciones && <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {caja.denominaciones.map(valor => <label key={valor} className="flex items-center gap-2 rounded-lg border border-[var(--surface-border)] p-2 text-sm">
              <span className="min-w-20">{dinero(valor)}</span>
              <input aria-label={'Cantidad de ' + dinero(valor)} type="number" min="0" max="100000" step="1"
                className="input-dark min-w-0" value={cantidades[valor] ?? ''}
                onChange={e => setCantidades({ ...cantidades, [valor]: Number(e.target.value) })} />
              <span className="min-w-16 text-right tabular-nums">{dinero(valor * (cantidades[valor] || 0))}</span>
            </label>)}
          </div>}
          {diferencia !== null && <div role="status" className="rounded-lg bg-emerald-500/10 p-3">
            <p>Contado <strong>{dinero(contado)}</strong></p>
            <p>{diferencia === 0 ? 'Caja cuadrada' : diferenciaTexto(diferencia) + ' de efectivo'} <strong>{dinero(Math.abs(diferencia))}</strong></p>
          </div>}
          <label className="block text-sm">
            {diferencia ? 'Observación de la diferencia (obligatoria)' : 'Observación (opcional)'}
            <textarea className="input-dark mt-1" maxLength={500} required={Boolean(diferencia)}
              value={nota} onChange={e => setNota(e.target.value)} />
          </label>
          <p className={secundario}>Al confirmar se guardará el corte y se cerrará este turno. Para volver a cobrar efectivo, abre un turno nuevo.</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={principal} disabled={ocupado || turno.esperado_centavos !== arqueo.esperado_centavos || diferencia === null || contado > 10000000000 || (diferencia !== 0 && !nota.trim())}>
              Guardar corte y cerrar turno
            </button>
            <button type="button" className={boton} disabled={ocupado} onClick={iniciarArqueo}>Actualizar resumen del corte</button>
            <button type="button" className={boton} disabled={ocupado} onClick={() => setFormulario('')}>Cancelar</button>
          </div>
        </form>}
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
          <thead><tr>{['Folio', 'Titular', 'Apertura', 'Cierre', 'Esperado', 'Contado', 'Diferencia', 'Resultado', 'Acciones'].map(campo =>
            <th key={campo} scope="col" className="p-2">{campo}</th>)}</tr></thead>
          <tbody>{cortes.cortes.map(corte => <tr key={corte.id} className="border-t border-[var(--surface-border)]">
            {[corte.folio, corte.cajero, fecha(corte.abierto_en), fecha(corte.cerrado_en), dinero(corte.esperado_centavos),
              dinero(corte.contado_centavos), dinero(corte.diferencia_centavos), diferenciaTexto(corte.diferencia_centavos)].map((dato, indice) =>
              <td key={indice} className="p-2">{dato}</td>)}
            <td className="space-x-2 whitespace-nowrap p-2">
              <button type="button" className={boton} onClick={() => setDetalleCorte(corte)}>Detalle</button>
              <button type="button" className={boton} disabled={ocupado} onClick={() => descargarCorte(corte)}>PDF</button>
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
          <Metricas turno={corte} />
          {corte.cantidad_movimientos != null && <p className={secundario}>Rectificaciones de recepción en efectivo {dinero(corte.rectificaciones_efectivo_centavos)} · {corte.cantidad_movimientos} recibos y movimientos asociados</p>}
          <p>Contado {dinero(corte.contado_centavos)} · {diferenciaTexto(corte.diferencia_centavos)} {dinero(Math.abs(corte.diferencia_centavos))}</p>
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
