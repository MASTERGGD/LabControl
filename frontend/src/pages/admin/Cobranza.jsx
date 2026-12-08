import PanelLateral from './PanelLateralCobranza';
import BeneficiosCobranza, { puntosBase } from './BeneficiosCobranza';
import SelectorCompatibilidad from './SelectorCompatibilidad';
import ControlCaja, { AperturaCaja } from './ControlCaja';
import ReportesCobranza from './ReportesCobranza';
import ExportarConsultaCobranza from './ExportarConsultaCobranza';
import { IconoSiga as Icono } from '../../components/IconoSiga';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { usePeriodo } from '../../context/PeriodoContext';
import { duracionTurno, dinero, fecha, fechaCorta, estiloNombre, estiloPrograma, fechaDeFiltro } from '../../utils/presentacionSiga';
import { AutocompleteSiga, CampoBusquedaSiga, Coincidencia, EstadoSiga } from '../../components/ControlesSiga';
import AdminLayout from '../../components/AdminLayout';
import api from '../../hooks/useApi';

const medios = { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia', TARJETA: 'Tarjeta', EXENTO: 'Exención de pago' };
const iconosMedio = { EFECTIVO: 'pago', TRANSFERENCIA: 'edificio', EXENTO: 'activo', TARJETA: 'pago' };
const estadosPago = { CANCELADO: 'Cancelado', CANCELACION_PENDIENTE: 'Cancelación pendiente' };
const motivosCancelacion = {
  CONCEPTO_INCORRECTO: 'Concepto incorrecto', ALUMNO_INCORRECTO: 'Estudiante incorrecto', DUPLICADO: 'Pago duplicado',
  IMPORTE_INCORRECTO: 'Importe incorrecto', DESCUENTO_INCORRECTO: 'Descuento incorrecto',
  METODO_INCORRECTO: 'Método de pago incorrecto', SERVICIO_NO_REALIZADO: 'Servicio no realizado', OTRO: 'Otro motivo',
};
const accionesPago = { anotar: 'Agregar anotación', solicitar: 'Solicitar cancelación', autorizar: 'Autorizar cancelación',
  rechazar: 'Rechazar solicitud', autorizar_ajuste: 'Autorizar devolución', devolver: 'Registrar devolución', devolver_banco: 'Registrar devolución bancaria',
  autorizar_en_caja: 'Confirmar cancelación' };
const eventosPago = { ANOTACION: 'Anotación', SOLICITUD: 'Solicitud de cancelación', AUTORIZACION: 'Cancelación autorizada',
  RECHAZO: 'Solicitud rechazada', AJUSTE_AUTORIZADO: 'Importe de devolución autorizado', DEVOLUCION: 'Devolución de efectivo',
  DEVOLUCION_BANCARIA: 'Devolución bancaria', EFECTIVO_NO_RECIBIDO: 'Incidencia de efectivo no recibido',
  BANCO_NO_RECIBIDO: 'Incidencia de pago no recibido', DINERO_RECIBIDO: 'Recepción de dinero confirmada' };
const estadoEfectivo = { NO_APLICA: 'No aplica', SIN_DEVOLUCION: 'Sin devolución', PENDIENTE: 'Devolución pendiente', DEVUELTO: 'Devuelto', NO_RECIBIDO: 'Dinero no recibido · revisar con Finanzas' };
const estadosSolicitud = { PENDIENTE: 'Pendientes', AUTORIZADA: 'Autorizadas', RECHAZADA: 'Rechazadas' };
const tratamientos = { RECTIFICACION: 'Rectificar la recepción del dinero', DEVOLUCION: 'Devolución total o parcial', REAPLICACION: 'Aplicar saldo a un recibo corregido' };

function errorFormatoPin(pin) {
  if (!/^[0-9]*$/.test(pin)) return 'El PIN solo admite números del 0 al 9, sin letras ni espacios.';
  if (pin.length < 8) {
    const faltan = 8 - pin.length;
    return faltan === 1 ? 'Falta 1 dígito. El mínimo es 8.' : 'Faltan ' + faltan + ' dígitos. El mínimo es 8.';
  }
  return pin.length > 16 ? 'El PIN admite un máximo de 16 dígitos.' : '';
}
const boton = 'rounded-lg border border-[var(--surface-border)] px-4 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-success-ui)] disabled:opacity-50';
const botonPrincipal = boton + ' bg-emerald-700 text-[#fff]';
const panel = 'space-y-4 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-5';
const tonal = 'bg-emerald-500/10 text-[color:var(--accent-success-ui)]';
const botonTonal = boton + ' ' + tonal;
const filtrosVacios = { q: '', desde: '', hasta: '', rango: '', periodo: '', medio: '', concepto_id: '',
  estado: '', cajero: '', beneficio: '', turno: '' };

function AccionesHistorial({ folio, acciones, elegir, ocupado }) {
  const [posicion, setPosicion] = useState(null);
  const disparador = useRef(null);
  useEffect(() => {
    if (!posicion) return;
    const cerrar = () => setPosicion(null);
    window.addEventListener('resize', cerrar);
    window.addEventListener('scroll', cerrar, true);
    return () => {
      window.removeEventListener('resize', cerrar);
      window.removeEventListener('scroll', cerrar, true);
    };
  }, [posicion]);
  return <div onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setPosicion(null);
  }} onKeyDown={e => {
    if (e.key === 'Escape' && posicion) {
      e.stopPropagation();
      setPosicion(null);
      disparador.current.focus();
    }
  }}>
    <button ref={disparador} type="button" aria-label={'Acciones del folio ' + folio}
      aria-expanded={Boolean(posicion)} className={boton + ' !px-2'} disabled={ocupado}
      onClick={e => {
        const borde = e.currentTarget.getBoundingClientRect();
        setPosicion(posicion ? null : {
          right: Math.max(8, window.innerWidth - borde.right),
          ...(borde.bottom + 185 > window.innerHeight ? { bottom: window.innerHeight - borde.top + 4 } : { top: borde.bottom + 4 }),
        });
      }}><span aria-hidden="true">⋮</span></button>
    {posicion && <div className={panel + ' fixed z-30 !p-1 shadow-lg w-56'} style={posicion}>
      {acciones.map(([accion, etiqueta]) => <button key={accion} type="button" className={boton + ' w-full text-left'}
        onClick={() => { setPosicion(null); elegir(accion); }}>{etiqueta}</button>)}
    </div>}
  </div>;
}
const resumenVacio = { importe_centavos: 0, cantidad: 0, promedio_centavos: 0 };
function TituloTarjeta({ tipo, children }) {
  return <h2 className="flex items-center gap-2 text-base font-bold">
    <span className="text-[color:var(--accent-success-ui)]"><Icono tipo={tipo} /></span>{children}
  </h2>;
}

function Indicadores({ filas, compacto = false }) {
  return <div className={'grid gap-2 ' + (compacto ? '[@container_(min-width:26rem)]:grid-cols-2 [@container_(min-width:52rem)]:grid-cols-4' :
    filas.length === 4 ? 'sm:grid-cols-2 xl:grid-cols-4' : 'sm:grid-cols-3')}>
    {filas.map(([icono, nombre, valor, detalles, accion]) => compacto ? <div key={nombre}
      className={'min-w-0 rounded-xl border border-[var(--surface-border)] px-3 py-2 ' +
        (icono === 'pago' ? tonal : 'bg-[var(--surface-panel-soft)]')}>
      <div className="flex flex-wrap items-center gap-x-2">
        <span aria-hidden="true"><Icono tipo={icono} /></span>
        <h3 className="text-sm font-semibold">{nombre}</h3>
      </div>
      <p className="text-xl font-bold leading-tight tabular-nums">{valor}</p>
      <dl className="mt-1 space-y-0.5 text-xs text-[color:var(--text-secondary)]">
        {detalles.map(([etiqueta, dato]) => <div key={etiqueta} className="flex flex-wrap justify-between gap-x-2">
          <dt>{etiqueta}</dt><dd className="font-semibold tabular-nums">{dato}</dd>
        </div>)}
      </dl>
      {accion}
    </div> : <div key={nombre}
      className="space-y-2 rounded-xl border border-[var(--surface-border)] p-3">
      <span className={'grid size-8 place-items-center rounded-lg ' + tonal}><Icono tipo={icono} /></span>
      <p className="text-sm text-[color:var(--text-secondary)]">{nombre}</p>
      <p className={'font-bold tabular-nums ' + (icono === 'pago' ? 'text-2xl' : 'text-lg')}>{valor}</p>
    </div>)}
  </div>;
}

function etiquetaBeneficio(beneficio) {
  const { nombre, puntos_base: puntos } = beneficio;
  if (puntos == null) return nombre + ' · Autorización especial';
  const porcentaje = puntos / 100;
  const porcentajesEnNombre = nombre.matchAll(/(?:^|[^\d.,])(\d{1,3}(?:[.,]\d+)?)\s*%/g);
  return Array.from(porcentajesEnNombre).some(([, valor]) => Number(valor.replace(',', '.')) === porcentaje)
    ? nombre : nombre + ' · ' + porcentaje + ' %';
}

function leerOperacion(clave) {
  try { return JSON.parse(sessionStorage.getItem(clave) || 'null'); }
  catch { return null; }
}

function aCentavos(valor) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(valor)) return 0;
  const [pesos, fraccion = ''] = valor.split('.');
  return Number(pesos) * 100 + Number(fraccion.padEnd(2, '0'));
}

function abrirVisorPDF(ventana, url) {
  ventana.location.replace(url);
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function mostrarVistaDeImpresion(ventana, url) {
  const documento = ventana.document;
  documento.title = 'Imprimir recibo';
  documento.documentElement.lang = 'es';
  documento.body.style.cssText = 'margin:0; height:100dvh; display:flex; flex-direction:column; font:1rem system-ui; color-scheme:light dark';
  const ayuda = documento.createElement('p');
  ayuda.style.cssText = 'margin:0; padding:.75rem 1rem';
  ayuda.textContent = 'Si no aparece el diálogo, abre el recibo en el visor PDF y usa su botón Imprimir. ';
  const enlace = documento.createElement('a');
  enlace.href = url;
  enlace.target = '_blank';
  enlace.rel = 'noopener';
  enlace.textContent = 'Abrir en el visor PDF';
  ayuda.append(enlace);

  const pdf = documento.createElement('iframe');
  pdf.title = 'Recibo de pago';
  pdf.style.cssText = 'display:block; width:100%; flex:1; border:0';
  const liberarPDF = () => URL.revokeObjectURL(url);
  let visorAbierto = false;
  const abrirVisor = () => {
    if (visorAbierto) return;
    visorAbierto = true;
    ventana.removeEventListener('pagehide', liberarPDF);
    abrirVisorPDF(ventana, url);
  };
  documento.addEventListener('securitypolicyviolation', evento => {
    if (evento.effectiveDirective === 'frame-src' && evento.blockedURI.startsWith('blob')) abrirVisor();
  });
  pdf.addEventListener('error', abrirVisor, { once: true });
  pdf.addEventListener('load', () => {
    if (visorAbierto) return;
    try {
      if (typeof pdf.contentWindow?.print === 'function') {
        pdf.contentWindow.print();
        return;
      }
    } catch {
      // Algunos visores no exponen print() desde un marco.
    }
    abrirVisor();
  }, { once: true });
  pdf.src = url;
  ventana.addEventListener('pagehide', liberarPDF, { once: true });
  documento.body.replaceChildren(ayuda, pdf);
}

function Recibo({ recibo, descargar, imprimir, ocupado, iniciarOtro, irAlHistorial }) {
  const [formato, setFormato] = useState('a4-triple');
  const cancelado = recibo.estado === 'CANCELADO';
  const pendiente = recibo.estado === 'CANCELACION_PENDIENTE';
  return <section className={panel} aria-label="Recibo de pago">
    <div className={'flex flex-wrap items-start justify-between gap-4 rounded-xl p-4 ' +
      (cancelado ? 'bg-red-500/5' : pendiente ? 'bg-amber-500/5' : tonal)}>
      <div className="space-y-1">
        {cancelado ?
          <span className="inline-flex rounded-full bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-300 [.theme-day_&]:text-red-800">
            Pago cancelado
          </span> :
          <EstadoSiga tono={pendiente ? 'pendiente' : 'ok'}>{pendiente ? 'Cancelación pendiente' :
            recibo.medio === 'EXENTO' ? 'Exención aplicada' : 'Pago registrado'}</EstadoSiga>}
        {cancelado && <p className="text-sm font-semibold text-[color:var(--text-secondary)]">Importe original</p>}
        <p className="text-4xl font-bold tabular-nums">{dinero(recibo.importe_centavos)} <span className="text-xs font-semibold">MXN</span></p>
        <p className="font-semibold">{recibo.folio}</p>
        <p className="text-sm text-[color:var(--text-secondary)]">{fecha(recibo.fecha)}</p>
      </div>
      <div className="space-y-3">
        {iniciarOtro && <div className="flex flex-wrap gap-2">
          <button type="button" className={botonPrincipal} disabled={ocupado} onClick={iniciarOtro}>Registrar otro pago</button>
          <button type="button" className={boton} disabled={ocupado} onClick={irAlHistorial}>Ir al historial</button>
        </div>}
        <div className="flex flex-wrap items-end gap-2">
          <label>Tamaño de papel
            <select className="input-dark mt-1" aria-describedby="recibo-ejemplares" value={formato} onChange={e => setFormato(e.target.value)}>
              <option value="a4-triple">A4</option>
              <option value="carta-triple">Carta</option>
            </select>
          </label>
        </div>
        <p id="recibo-ejemplares" className="text-sm">Ambos tamaños generan tres ejemplares por hoja: Estudiante, Caja y Archivo.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={botonPrincipal + ' inline-flex items-center gap-2 enabled:hover:bg-emerald-800 enabled:active:bg-emerald-900 disabled:cursor-not-allowed'}
            disabled={ocupado} onClick={() => imprimir(recibo, formato)}>
            <Icono tipo="impresora" />Imprimir recibo
          </button>
          <button type="button" className={boton + ' inline-flex items-center gap-2 text-[color:var(--accent-success-ui)]'}
            style={{ borderColor: 'var(--accent-success-ui)' }} disabled={ocupado} onClick={() => descargar(recibo, formato)}>
            <Icono tipo="descarga" />Descargar PDF
          </button>
        </div>
      </div>
    </div>
    <section className="space-y-1">
      <h3 className="font-semibold">Información del estudiante</h3>
      <p>{estiloNombre(recibo.alumno || "")}</p>
      <p className="text-sm text-[color:var(--text-secondary)]">{recibo.matricula} · {recibo.periodo}</p>
    </section>
    <section className="space-y-1 border-t border-[var(--surface-border)] pt-3">
      <h3 className="font-semibold">Información del servicio</h3>
      <p>{recibo.concepto}</p>
      {recibo.origen_departamento && <p className="text-sm text-[color:var(--text-secondary)]">{recibo.origen_departamento}</p>}
      {recibo.observacion_recibo && <div>
        <h4 className="font-semibold">Observación del recibo</h4>
        <p className="whitespace-pre-wrap break-words">{recibo.observacion_recibo}</p>
      </div>}
    </section>
    <section className="space-y-2 border-t border-[var(--surface-border)] pt-3">
      <h3 className="font-semibold">Detalle de la operación</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm [&>dd]:text-right [&>dt]:text-[color:var(--text-secondary)]">
        {estadosPago[recibo.estado] && <><dt>Estado</dt><dd>{estadosPago[recibo.estado]}</dd></>}
        {recibo.reemplaza_id && <><dt>Corrige el folio</dt><dd>{'CJ-' + String(recibo.reemplaza_id).padStart(8, '0')}</dd></>}
        {recibo.beneficio && <>
          <dt>Tarifa original</dt><dd>{dinero(recibo.beneficio.tarifa_centavos)}</dd>
          <dt>Beneficio</dt><dd>{recibo.beneficio.nombre} · {recibo.beneficio.puntos_base / 100} %</dd>
          <dt>Importe descontado</dt><dd>{dinero(recibo.beneficio.descuento_centavos)}</dd>
          {recibo.beneficio.referencia && <><dt>Documento</dt><dd>{recibo.beneficio.referencia}</dd></>}
          <dt>Autoridad</dt><dd>{recibo.beneficio.autoridad}</dd>
          {recibo.beneficio.observaciones && <><dt>Observaciones</dt><dd>{recibo.beneficio.observaciones}</dd></>}
        </>}
        <dt>Medio de pago</dt><dd>{medios[recibo.medio]}</dd>
        {recibo.referencia && <><dt>{recibo.medio === 'TRANSFERENCIA' ? 'Referencia bancaria' : 'Referencia'}</dt><dd className="break-all">{recibo.referencia}</dd></>}
        {recibo.reaplicado && <><dt>Saldo reaplicado</dt><dd>{dinero(recibo.importe_centavos)}</dd></>}
        {recibo.medio === 'EFECTIVO' && !recibo.reaplicado && <>
          <dt>Efectivo recibido</dt><dd>{dinero(recibo.recibido_centavos)}</dd>
          <dt>Cambio entregado</dt><dd>{dinero(recibo.cambio_centavos)}</dd>
        </>}
        {recibo.medio === 'TRANSFERENCIA' && !recibo.reaplicado && <>
          <dt>Importe transferido</dt><dd>{dinero(recibo.importe_centavos)}</dd>
          {recibo.transferencia_verificada && <><dt>Verificación</dt><dd>Confirmada por el operador</dd></>}
          {recibo.observaciones_transferencia && <><dt>Observaciones de transferencia</dt><dd>{recibo.observaciones_transferencia}</dd></>}
        </>}
        <dt>Registró</dt><dd>{recibo.cajero}</dd>
        <dt>Turno de caja</dt><dd>{recibo.turno_id ? 'TC-' + String(recibo.turno_id).padStart(6, '0') : 'Sin turno asociado'}</dd>
      </dl>
    </section>
  </section>;
}

function CompatibilidadTabulador({ base, concepto, cerrar }) {
  const ruta = base + '/conceptos/' + concepto.id + '/beneficios';
  const [catalogo, setCatalogo] = useState(null);
  const [seleccion, setSeleccion] = useState([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let vigente = true;
    api.get(ruta).then(({ data }) => {
      if (!vigente) return;
      setCatalogo(data);
      setSeleccion(data.beneficios.filter(b => b.concepto_ids.includes(concepto.id)).map(b => b.id));
    }).catch(() => { if (vigente) setError('No se pudieron consultar las compatibilidades.'); });
    return () => { vigente = false; };
  }, [ruta, concepto.id]);

  async function guardar(e) {
    e.preventDefault();
    if (ocupado || !catalogo) return;
    setOcupado(true);
    setError('');
    try {
      await api.put(ruta, { beneficio_ids: seleccion, version: catalogo.version });
      cerrar();
    } catch (e) {
      const detalle = e.response?.data?.detail;
      setError(typeof detalle === 'string' ? detalle : 'No se pudieron guardar las compatibilidades.');
      setOcupado(false);
    }
  }

  const formularioId = useId();
  const iniciales = catalogo?.beneficios.filter(b => b.concepto_ids.includes(concepto.id)).map(b => b.id) ?? [];
  const agregados = seleccion.filter(id => !iniciales.includes(id));
  const retirados = iniciales.filter(id => !seleccion.includes(id));
  const permitirCerrar = () => !ocupado && (!agregados.length && !retirados.length ||
    window.confirm('Hay cambios sin guardar. ¿Cerrar y descartarlos?'));

  return <PanelLateral titulo="Beneficios compatibles" cerrar={cerrar} permitirCerrar={permitirCerrar}
    acciones={<button type="submit" form={formularioId} className={botonPrincipal}
      disabled={ocupado || !catalogo || (!agregados.length && !retirados.length)}>Guardar compatibilidades</button>}>
    <form id={formularioId} className="space-y-4" onSubmit={guardar}>
      <div className="rounded-lg border border-[var(--surface-border)] p-3">
        <p className="break-words font-semibold">{concepto.nombre}</p>
        <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div><dt>Clave</dt><dd className="font-semibold">{concepto.clave || 'Sin clave'}</dd></div>
          <div><dt>Tarifa vigente</dt><dd className="font-semibold tabular-nums">
            {concepto.importe_centavos == null ? 'Sin tarifa vigente' : dinero(concepto.importe_centavos)}</dd></div>
        </dl>
      </div>
      <p className="text-sm text-[color:var(--text-secondary)]">Los cambios se aplican a operaciones futuras y no modifican recibos anteriores.</p>
      {error && <p role="alert">{error}</p>}
      {!catalogo && !error && <p role="status">Consultando beneficios…</p>}
      {catalogo && <fieldset disabled={ocupado} className="space-y-3">
        <SelectorCompatibilidad titulo="Beneficios institucionales" opciones={catalogo.beneficios} seleccion={seleccion}
          cambiar={setSeleccion} dibujar={b => <>
            <small className="block">{b.clave} · {b.puntos_base == null
              ? 'Autorización especial' : b.puntos_base / 100 + ' %'} · {b.activo ? 'Activo' : 'Inactivo'}</small>
            {(agregados.includes(b.id) || retirados.includes(b.id)) &&
              <span className={tonal + ' mt-1 inline-block rounded px-2 py-0.5 text-xs font-semibold'}>
                {agregados.includes(b.id) ? 'Por vincular' : 'Por retirar'}
              </span>}
          </>} />
      </fieldset>}
    </form>
  </PanelLateral>;
}

function Tabulador({ base, conceptos, departamentos, actualizar, version }) {
  const [compatibilidad, setCompatibilidad] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [area, setArea] = useState('');
  const [estado, setEstado] = useState('');
  const [edicion, setEdicion] = useState(null);
  const [tarifaDetalle, setTarifaDetalle] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const dialogo = useRef(null);
  const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Mexico_City' }).format(new Date());
  const texto = busqueda.trim().toLocaleLowerCase('es-MX');
  const incompletos = conceptos.filter(c => !c.clave || !c.origen_departamento_id).length;
  const visibles = conceptos.filter(c =>
    [c.clave, c.nombre].some(valor => valor?.toLocaleLowerCase('es-MX').includes(texto)) &&
    (!area || String(c.origen_departamento_id ?? 'sin-area') === area) &&
    (!estado || c.activo === (estado === 'activo'))
  );
  const empezar = (modo, concepto) => {
    setTarifaDetalle(null);
    setError('');
    setConfirmacion('');
    setEdicion({
      modo, concepto, clave: concepto?.clave || '', nombre: concepto?.nombre || '',
      categoria: concepto?.categoria || '', descripcion: concepto?.descripcion || '',
      origen: concepto?.origen_departamento_id ?? '', activo: concepto?.activo ?? true,
      precio: '', inicio: hoy, fin: '', cerrar_anterior: false,
    });
    dialogo.current.showModal();
  };
  const cambiar = (campo, valor) => setEdicion(prev => ({ ...prev, [campo]: valor }));
  const guardar = async e => {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setError('');
    const { modo, concepto } = edicion;
    const ruta = base + '/conceptos';
    const datosTarifa = { importe_centavos: aCentavos(edicion.precio), inicio: edicion.inicio, fin: edicion.fin || null };
    const datosServicio = {
      clave: edicion.clave.trim(), nombre: edicion.nombre.trim(),
      categoria: edicion.categoria.trim() || null, descripcion: edicion.descripcion.trim() || null,
      origen_departamento_id: Number(edicion.origen) || null, activo: edicion.activo,
    };
    try {
      if (modo === 'tarifa') {
        await api.post(ruta + '/' + concepto.id + '/tarifas', { ...datosTarifa, cerrar_anterior: edicion.cerrar_anterior });
      } else if (modo === 'nuevo') {
        await api.post(ruta, { ...datosServicio, ...datosTarifa });
      } else {
        await api.put(ruta + '/' + concepto.id, datosServicio);
      }
      setConfirmacion(modo === 'tarifa' ? 'Tarifa guardada.' : 'Concepto guardado.');
      dialogo.current.close();
      const { data } = await api.get(ruta, { params: { exportable: true } });
      actualizar(data);
    } catch (e) {
      const detalle = e.response?.data?.detail;
      setError(typeof detalle === 'string' ? detalle : 'No se pudo completar la operación. Revisa los datos o actualiza el tabulador.');
    } finally {
      setOcupado(false);
    }
  };
  return <section className={panel}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h2 className="text-lg font-bold">Tabulador institucional</h2>
        <p className="text-sm text-[color:var(--text-secondary)]">Servicios y tarifas autorizadas</p></div>
      <div className="flex flex-wrap gap-2">
        <ExportarConsultaCobranza ruta={base + '/conceptos'} nombre="Cobranza_tabulador"
          filtros={Object.fromEntries(Object.entries({ q: busqueda.trim(), area, estado }).filter(([, valor]) => valor))}
          version={version} deshabilitado={ocupado} />
        <button type="button" className={botonPrincipal} onClick={() => empezar('nuevo')}>Nuevo concepto</button>
      </div>
    </div>
    <Indicadores filas={[
      ['servicio', 'Conceptos registrados', conceptos.length],
      ['activo', 'Conceptos activos', conceptos.filter(c => c.activo).length],
      ['edificio', 'Áreas vinculadas', new Set(conceptos.map(c => c.origen_departamento_id).filter(Boolean)).size],
    ]} />
    {incompletos > 0 && <aside className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm">
      <EstadoSiga tono="pendiente">Datos por completar</EstadoSiga>
      <p>{incompletos === 1 ? '1 concepto tiene datos pendientes' : incompletos + ' conceptos tienen datos pendientes'} de clave o área responsable.</p>
    </aside>}
    <div className="grid gap-3 sm:grid-cols-3">
      <label>Concepto o clave<input className="input-dark mt-1" type="search" value={busqueda}
        onChange={e => setBusqueda(e.target.value)} /></label>
      <label>Área responsable<select className="input-dark mt-1" value={area} onChange={e => setArea(e.target.value)}>
        <option value="">Todas las áreas</option><option value="sin-area">Sin asignar</option>
        {departamentos?.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
      </select></label>
      <label>Estado<select className="input-dark mt-1" value={estado} onChange={e => setEstado(e.target.value)}>
        <option value="">Todos los estados</option><option value="activo">Activo</option><option value="inactivo">Inactivo</option>
      </select></label>
    </div>
    {!edicion && error && <p role="alert">{error}</p>}
    {confirmacion && <p role="status" className={'rounded-lg p-3 text-sm font-semibold ' + tonal}>{confirmacion}</p>}
    {!visibles.length ? <p>No hay conceptos con estos filtros.</p> : <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b">
          {['Clave y concepto', 'Área responsable', 'Tarifa vigente', 'Estado', 'Acciones'].map(t =>
            <th key={t} scope="col" className="p-2">{t}</th>)}
        </tr></thead>
        <tbody>{visibles.map(c => <tr key={c.id} className="border-b align-top">
          <td className="p-2"><p className="font-semibold">{c.nombre}</p>
            <p className={c.clave ? 'text-xs text-[color:var(--text-secondary)]' : 'text-xs font-semibold text-[color:var(--accent-warning-ui)]'}>{c.clave || 'Falta clave'}</p>
            {c.categoria && <p>{c.categoria}</p>}</td>
          <td className="p-2">{c.origen_departamento || <span className="text-[color:var(--accent-warning-ui)]">Falta área</span>}</td>
          <td className="p-2 tabular-nums">{c.importe_centavos == null ? 'Sin tarifa vigente' : dinero(c.importe_centavos)}
          </td>
          <td className="p-2"><EstadoSiga tono={c.activo ? "ok" : "neutro"}>{c.activo ? "Activo" : "Inactivo"}</EstadoSiga></td>
          <td className="p-2"><div className="flex flex-wrap gap-2">
            <button type="button" className={boton} onClick={() => empezar('editar', c)}>Editar</button>
            <button type="button" className={botonTonal} onClick={() => setTarifaDetalle(c)}>Historial de tarifas</button>
            <button type="button" className={boton} onClick={() => empezar('tarifa', c)}>Nueva tarifa</button>
            <button type="button" className={boton} onClick={() => setCompatibilidad(c)}>Beneficios compatibles</button>
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>}
    {compatibilidad && <CompatibilidadTabulador base={base} concepto={compatibilidad} cerrar={() => setCompatibilidad(null)} />}
    {tarifaDetalle && <PanelLateral titulo="Historial de tarifas" cerrar={() => setTarifaDetalle(null)}>
      <div className="space-y-4">
        <p className="font-semibold">{tarifaDetalle.nombre}</p>
        <div className={'rounded-lg p-3 ' + tonal}>
          <p className="text-sm">Tarifa vigente</p>
          <p className="text-xl font-bold tabular-nums">{tarifaDetalle.importe_centavos == null
            ? 'Sin tarifa vigente' : dinero(tarifaDetalle.importe_centavos)}</p>
        </div>
        <ul className="divide-y divide-[var(--surface-border)]">
          {[...(tarifaDetalle.tarifas ?? [])].reverse().map(t => {
            const estadoTarifa = t.inicio > hoy ? 'Programada' : t.fin && t.fin < hoy ? 'Vencida' : 'Vigente';
            return <li key={t.id} className="py-3">
              <div className="flex items-center justify-between gap-2">
                <strong className="tabular-nums">{dinero(t.importe_centavos)}</strong>
                <span className={estadoTarifa === 'Vigente' ? 'rounded-full px-2 py-1 text-xs font-semibold ' + tonal : 'text-xs font-semibold'}>{estadoTarifa}</span>
              </div>
              <p className="text-sm text-[color:var(--text-secondary)]">Desde {fechaCorta(t.inicio)}{t.fin ? ' hasta ' + fechaCorta(t.fin) : ' · Sin fecha final'}</p>
            </li>;
          })}
          {tarifaDetalle.tarifa_anterior_centavos != null && <li className="py-3 text-sm">
            Tarifa anterior al historial · <strong>{dinero(tarifaDetalle.tarifa_anterior_centavos)}</strong>
          </li>}
        </ul>
        <button type="button" className={botonPrincipal} onClick={() => empezar('tarifa', tarifaDetalle)}>Registrar nueva tarifa</button>
      </div>
    </PanelLateral>}
    <dialog ref={dialogo} onClose={() => setEdicion(null)} onCancel={e => { if (ocupado) e.preventDefault(); }}
      aria-labelledby="tabulador-titulo"
      className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-5 text-[color:var(--text-primary)] backdrop:bg-black/50">
      {edicion && <form onSubmit={guardar} className="space-y-4">
        <h3 id="tabulador-titulo" className="text-lg font-bold">
          {edicion.modo === 'nuevo' ? 'Nuevo concepto de cobro' : edicion.modo === 'tarifa' ? 'Nueva tarifa' : 'Editar concepto'}
        </h3>
        {edicion.modo === 'tarifa' ? <p>{edicion.nombre}</p> : <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Clave del servicio<input className="input-dark mt-1" required maxLength={40} pattern="[A-Za-z0-9_\-]+"
              value={edicion.clave} onChange={e => cambiar('clave', e.target.value)} /></label>
            <label>Categoría<input className="input-dark mt-1" maxLength={100} value={edicion.categoria}
              onChange={e => cambiar('categoria', e.target.value)} /></label>
          </div>
          <label className="block">Nombre del concepto<input className="input-dark mt-1" required minLength={2} maxLength={150}
            value={edicion.nombre} onChange={e => cambiar('nombre', e.target.value)} /></label>
          <label className="block">Descripción del servicio<textarea className="input-dark mt-1" maxLength={500}
            value={edicion.descripcion} onChange={e => cambiar('descripcion', e.target.value)} /></label>
          <label className="block">Área que presta el servicio
            <select className="input-dark mt-1" disabled={!departamentos} value={edicion.origen}
              onChange={e => cambiar('origen', e.target.value)}>
              <option value="">Sin asignar</option>
              {edicion.origen && !departamentos?.some(d => d.id === Number(edicion.origen)) &&
                <option value={edicion.origen}>{edicion.concepto?.origen_departamento || 'Área anterior'}</option>}
              {departamentos?.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={edicion.activo}
            onChange={e => cambiar('activo', e.target.checked)} />Concepto activo</label>
        </>}
        {edicion.modo !== 'editar' && <>
          <label className="block">Importe autorizado (MXN)<input className="input-dark mt-1" required type="number"
            min="0.01" max="1000000" step="0.01" value={edicion.precio} onChange={e => cambiar('precio', e.target.value)} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Inicio de vigencia<input className="input-dark mt-1" type="date" required
              min={edicion.modo === 'tarifa' ? hoy : undefined} value={edicion.inicio}
              onChange={e => cambiar('inicio', e.target.value)} /></label>
            <label>Fin de vigencia (opcional)<input className="input-dark mt-1" type="date" min={edicion.inicio}
              value={edicion.fin} onChange={e => cambiar('fin', e.target.value)} /></label>
          </div>
          {edicion.modo === 'tarifa' && <label className="flex items-center gap-2"><input type="checkbox"
            checked={edicion.cerrar_anterior} onChange={e => cambiar('cerrar_anterior', e.target.checked)} />
            Terminar la tarifa anterior sin vencimiento el día previo al inicio</label>}
        </>}
        {error && <p role="alert" className="rounded-lg border border-red-500/30 p-3">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={boton} disabled={ocupado} onClick={() => dialogo.current.close()}>Cancelar</button>
          <button className={botonPrincipal} disabled={ocupado}>{edicion.modo === 'tarifa' ? 'Guardar tarifa' : 'Guardar concepto'}</button>
        </div>
      </form>}
    </dialog>
  </section>;
}

function Caja({ area, usuarioId, responsable, periodos, periodoSeleccionado, vistaInicial, rangoInicial }) {
  const base = '/cobranza/' + area.id;
  const claveOperacion = `siga:cobranza:${usuarioId}:${area.id}`;
  const [estadoCaja, setEstadoCaja] = useState(null);
  const [ultimaConsultaCaja, setUltimaConsultaCaja] = useState(null);
  const controlCaja = area.control_caja === true && (area.puede_operar !== false || area.puede_consultar === true);
  const [mostrarApertura, setMostrarApertura] = useState(false);
  const [ultimoCorte, setUltimoCorte] = useState(null);
  const consultaCaja = useRef(0);
  const [errorCaja, setErrorCaja] = useState(false);
  const [vista, setVista] = useState(() => area.puede_operar !== false && leerOperacion(claveOperacion) ? 'pago' : vistaInicial);
  const [conceptos, setConceptos] = useState([]);
  const [versionConceptos, setVersionConceptos] = useState(null);
  const actualizarConceptos = useCallback(data => {
    setConceptos(data.registros ?? data);
    setVersionConceptos(data.version_consulta ?? null);
  }, []);
  const [departamentos, setDepartamentos] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [resultado, setResultado] = useState(null);
  const [alumno, setAlumno] = useState(null);
  const [conceptoId, setConceptoId] = useState('');
  const [catalogoBeneficios, setCatalogoBeneficios] = useState(null);
  const [errorBeneficios, setErrorBeneficios] = useState(false);
  const [consultaBeneficios, setConsultaBeneficios] = useState(0);
  const [beneficioId, setBeneficioId] = useState('');
  const [autoridad, setAutoridad] = useState('');
  const [porcentaje, setPorcentaje] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [servicioRevisado, setServicioRevisado] = useState(false);
  const [tabBeneficios, setTabBeneficios] = useState(false);
  const [recibido, setRecibido] = useState('');
  const [medio, setMedio] = useState('EFECTIVO');
  const [sinCajaFisica, setSinCajaFisica] = useState(false);
  const [referenciaBanco, setReferenciaBanco] = useState('');
  const [transferido, setTransferido] = useState('');
  const [notaBanco, setNotaBanco] = useState('');
  const [observacionRecibo, setObservacionRecibo] = useState('');
  const longitudObservacion = Array.from(observacionRecibo).length;
  const errorObservacion = longitudObservacion > 500 ? 'La observación admite hasta 500 caracteres.'
    : /[\p{Cc}\p{Cs}]/u.test(observacionRecibo.replace(/[\t\r\n]/g, ''))
      ? 'La observación contiene caracteres de control no admitidos.' : '';
  const [verificada, setVerificada] = useState(false);
  const [referenciaDuplicada, setReferenciaDuplicada] = useState('');
  const [operacion, setOperacion] = useState(() => area.puede_operar === false ? null : leerOperacion(claveOperacion));
  const [recibo, setRecibo] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [evento, setEvento] = useState(null);
  const [facultades, setFacultades] = useState({});
  const [reemplazo, setReemplazo] = useState(null);
  const reciboRef = useRef(null);
  const enfocarNuevoCobro = useRef(false);
  const formularioCobro = useRef(null);
  const selectorMedio = useRef(null);
  const ayudaEfectivo = useId();
  const [historial, setHistorial] = useState([]);
  const [exportacionHistorial, setExportacionHistorial] = useState(null);
  const tablaHistorial = useRef(null);
  const [resumenHistorial, setResumenHistorial] = useState(null);
  const [conceptosHistorial, setConceptosHistorial] = useState([]);
  const [estadoSolicitud, setEstadoSolicitud] = useState('PENDIENTE');
  const [bandeja, setBandeja] = useState(null);
  const [configurandoPin, setConfigurandoPin] = useState(false);
  const [pinConfigurado, setPinConfigurado] = useState(Boolean(area.pin_configurado));
  const [avisoPin, setAvisoPin] = useState('');
  const [errorPin, setErrorPin] = useState('');
  const [mostrarPin, setMostrarPin] = useState(false);
  const [ayudaPin, setAyudaPin] = useState(null);
  const [paginacion, setPaginacion] = useState({ pagina: 1, paginas: 1, tamano: 10 });
  const [opcionesHistorial, setOpcionesHistorial] = useState({});
  const [masFiltros, setMasFiltros] = useState(false);
  const [filtros, setFiltros] = useState(() => ({ ...filtrosVacios, rango: rangoInicial }));
  const [filtrosAplicados, setFiltrosAplicados] = useState(() => ({ ...filtrosVacios, rango: rangoInicial }));
  const hayFiltrosAplicados = Object.values(filtrosAplicados).some(valor => valor.trim());
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enCurso = useRef(false);
  const concepto = conceptos.find(c => String(c.id) === conceptoId && c.activo && c.importe_centavos != null);
  const tarifa = concepto?.importe_centavos || 0;
  const compatibles = (catalogoBeneficios?.beneficios ?? []).filter(b => b.concepto_ids.includes(concepto?.id));
  const muestraBeneficios = concepto && (!catalogoBeneficios || errorBeneficios || compatibles.length > 0);
  const beneficio = compatibles.find(b => String(b.id) === beneficioId);
  const especial = beneficio && beneficio.puntos_base == null;
  const puntos = beneficio ? (especial ? puntosBase(porcentaje) : beneficio.puntos_base) : 0;
  const descuento = Math.floor((tarifa * (puntos || 0) + 5000) / 10000);
  const importe = tarifa - descuento;
  const exento = Boolean(beneficio && puntos === 10000);
  const pendienteBeneficio = especial && !autoridad.trim() ? 'Indica quién autorizó el descuento especial.' :
    especial && !puntos ? 'Captura un porcentaje autorizado entre 0.01 y 100.' :
      beneficioId && !beneficio ? 'Selecciona un beneficio disponible.' : '';
  const beneficioValido = !pendienteBeneficio;
  const resetBeneficio = useCallback(() => {
    setBeneficioId('');
    setAutoridad('');
    setPorcentaje('');
    setObservaciones('');
    setServicioRevisado(false);
  }, []);
  const revisarServicio = Boolean(muestraBeneficios && !servicioRevisado);

  const centavosRecibidos = aCentavos(recibido);
  const reaplica = Boolean(reemplazo?.saldo);
  const transferencia = !reaplica && !exento && medio === 'TRANSFERENCIA';
  const notaSinCaja = exento ? 'La exención no requiere abrir caja.'
    : transferencia ? 'La transferencia no requiere abrir caja.' : '';
  const centavosTransferidos = aCentavos(transferido);
  const importeTransferidoValido = centavosTransferidos > 0 && centavosTransferidos <= 100000000;
  const diferenciaTransferencia = concepto && importeTransferidoValido ? centavosTransferidos - importe : null;
  const estadoImporteTransferido = !transferido.trim() ? 'pendiente' : !importeTransferidoValido ? 'invalido' :
    diferenciaTransferencia < 0 ? 'insuficiente' : diferenciaTransferencia > 0 ? 'excedente' :
      diferenciaTransferencia === 0 ? 'exacto' : null;
  const mensajeImporteTransferido = {
    pendiente: 'Captura el importe transferido.',
    invalido: 'Captura un importe transferido válido con hasta dos decimales.',
    insuficiente: 'Faltan ' + dinero(-diferenciaTransferencia) + ' para cubrir el total.',
    excedente: 'Excedente de ' + dinero(diferenciaTransferencia) + '. Verifica la transferencia y, si el excedente es real, informa a Finanzas.',
    exacto: 'El importe transferido coincide con el total.',
  }[estadoImporteTransferido];
  const errorImporteTransferido = ['invalido', 'insuficiente', 'excedente'].includes(estadoImporteTransferido);
  const referenciaValida = /[\p{L}\p{N}]/u.test(referenciaBanco.normalize('NFKC'));
  const duplicada = Boolean(referenciaDuplicada && referenciaDuplicada === referenciaBanco.trim());
  const diferencia = centavosRecibidos - importe;
  const efectivoAtipico = Boolean(concepto && centavosRecibidos >= importe * 5 && diferencia >= 100000);
  const disponibleParaCobrar = !controlCaja || Boolean(estadoCaja?.turno && !estadoCaja.ocupada && !errorCaja);
  const mostrarFormularioPago = reaplica || disponibleParaCobrar || sinCajaFisica || medio === 'TRANSFERENCIA' ||
    Boolean(alumno || busqueda.trim());
  const motivoEfectivo = errorCaja ? 'El estado de la caja no se pudo confirmar.'
    : estadoCaja?.ocupada ? 'Requiere una caja abierta a tu nombre. La caja está ocupada.'
      : 'Requiere una caja abierta';
  const pendientePago = !alumno ? 'Selecciona al estudiante.' :
    !concepto ? 'Selecciona el concepto del cobro.' : pendienteBeneficio ||
      (reaplica ? (alumno.id !== reemplazo.alumnoId ? 'Selecciona el mismo estudiante del recibo original.' :
        !importe || importe > reemplazo.saldo ? 'El total debe ser positivo y caber en el saldo autorizado.' : '') :
        exento ? '' : transferencia ? (!referenciaValida ? 'Captura la clave de rastreo o referencia bancaria.' :
        duplicada ? 'La referencia bancaria ya está registrada.' :
          estadoImporteTransferido !== 'exacto' ? mensajeImporteTransferido :
            !verificada ? 'Confirma que verificaste la transferencia conforme al procedimiento de Finanzas.' : '') :
        !disponibleParaCobrar ? 'Verifica que tu caja esté disponible para cobrar.' :
        !exento && (!centavosRecibidos || centavosRecibidos > 100000000) ? 'Captura un importe de efectivo válido.' :
          !exento && diferencia < 0 ? 'El efectivo recibido es menor al total.' : '');
  const puedeCobrar = !revisarServicio && !pendientePago && !errorObservacion;
  const selectorPendiente = pendienteBeneficio ? '[aria-invalid="true"]' : !alumno ? 'input[role="combobox"]' :
    !concepto ? '[name="concepto"]' : transferencia ? (!referenciaValida || duplicada ? '[name="referenciaBanco"]' :
      estadoImporteTransferido !== 'exacto' ? '[name="transferido"]' : '[name="verificada"]') :
      disponibleParaCobrar && !exento ? '[name="efectivo"]' : null;
  useEffect(() => { setVerificada(false); }, [alumno?.id, concepto?.id, importe]);
  useEffect(() => {
    resetBeneficio();
    setVerificada(false);
  }, [periodoSeleccionado, resetBeneficio]);
  useEffect(() => {
    if (!servicioRevisado) return;
    selectorMedio.current?.scrollIntoView?.({ block: 'nearest' });
    selectorMedio.current?.focus({ preventScroll: true });
  }, [servicioRevisado]);
  const termino = busqueda.trim();
  const coincidencias = resultado?.termino === termino ? resultado : null;

  const consultarCaja = useCallback(async () => {
    if (!controlCaja) return;
    const consulta = ++consultaCaja.current;
    try {
      const { data } = await api.get(base + '/caja');
      if (consulta !== consultaCaja.current) return;
      if (typeof data?.requiere_turno !== 'boolean') throw new Error('Estado de caja inválido');
      setEstadoCaja(data);
      setUltimaConsultaCaja(new Date().toISOString());
      setErrorCaja(false);
    } catch {
      if (consulta === consultaCaja.current) {
        setErrorCaja(true);
      }
    }
  }, [base, controlCaja]);
  useEffect(() => {
    if (vista !== 'pago') return;
    let vigente = true;
    setServicioRevisado(false);
    setCatalogoBeneficios(null);
    setErrorBeneficios(false);
    api.get(base + '/beneficios', { params: { disponibilidad: true } }).then(({ data }) => {
      if (!Array.isArray(data?.beneficios) || !Array.isArray(data?.conceptos_sin_permiso)) throw new Error('Catálogo inválido');
      if (vigente) {
        setCatalogoBeneficios(data);
        setBeneficioId(id => data.beneficios.some(b => String(b.id) === id) ? id : '');
      }
    }).catch(() => {
      if (vigente) {
        setBeneficioId('');
        setErrorBeneficios(true);
      }
    });
    return () => { vigente = false; };
  }, [base, vista, consultaBeneficios]);

  useEffect(() => {
    if (!controlCaja || !['caja', 'pago'].includes(vista)) return;
    consultarCaja();
    const alVolver = () => { if (!document.hidden) consultarCaja(); };
    const intervalo = window.setInterval(alVolver, 15000);
    window.addEventListener('focus', alVolver);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      ++consultaCaja.current;
      window.clearInterval(intervalo);
      window.removeEventListener('focus', alVolver);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [consultarCaja, controlCaja, vista]);

  useEffect(() => {
    if (recibo && vista === 'pago') {
      reciboRef.current?.focus();
    } else if (vista === 'pago' && enfocarNuevoCobro.current) {
      const campo = formularioCobro.current?.querySelector('input[role="combobox"]');
      if (campo) {
        enfocarNuevoCobro.current = false;
        campo.focus();
      }
    }
  }, [recibo, vista, disponibleParaCobrar, sinCajaFisica, medio]);

  useEffect(() => {
    if (area.puede_operar === false && !area.gestionar) return;
    let activa = true;
    api.get(base + '/conceptos', area.gestionar ? { params: { exportable: true } } : undefined).then(({ data }) => {
      if (activa) actualizarConceptos(data);
    }).catch(() => {
      if (activa) setError('No se pudo cargar el tabulador.');
    });
    return () => { activa = false; };
  }, [base, area.puede_operar, area.gestionar, actualizarConceptos]);

  useEffect(() => {
    if (!area.gestionar || vista !== 'tabulador') return;
    let activa = true;
    api.get('/departamentos', { params: { activo: true } })
      .then(({ data }) => { if (activa) setDepartamentos(data); })
      .catch(() => {
        if (activa) setError('No se pudo cargar la lista de departamentos de origen.');
      });
    return () => { activa = false; };
  }, [area.gestionar, vista]);

  useEffect(() => {
    if (vista !== 'pago' || alumno || !termino) return;
    let vigente = true;
    const temporizador = window.setTimeout(async () => {
      try {
        const { data } = await api.get(base + '/alumnos', { params: { q: termino } });
        if (vigente) setResultado({ termino, alumnos: data });
      } catch {
        if (vigente) setResultado({ termino, error: true });
      }
    }, 300);
    return () => {
      vigente = false;
      window.clearTimeout(temporizador);
    };
  }, [alumno, base, termino, vista]);

  const ejecutar = async tarea => {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado(true);
    setError('');
    try {
      await tarea();
    } catch (e) {
      const detalle = e.response?.data?.detail;
      setError(typeof detalle === 'string' ? detalle : 'No se pudo completar la operación. Intenta de nuevo.');
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  };

  const guardarOperacion = solicitud => {
    if (solicitud) sessionStorage.setItem(claveOperacion, JSON.stringify(solicitud));
    else sessionStorage.removeItem(claveOperacion);
    setOperacion(solicitud);
  };

  const mostrarRecibo = data => {
    setRecibo(data);
    setReemplazo(null);
    guardarOperacion(null);
    setRecibido('');
    setReferenciaBanco('');
    setTransferido('');
    setNotaBanco('');
    setObservacionRecibo('');
    setVerificada(false);
    setReferenciaDuplicada('');
    setConceptoId('');
    resetBeneficio();
    setResultado(null);
    setAlumno(null);
    setBusqueda('');
  };

  const recuperar = () => ejecutar(async () => {
    try {
      const { data } = await api.get(base + '/operaciones/' + operacion.operacion);
      mostrarRecibo(data);
    } catch (e) {
      if (e.response?.status !== 404) throw e;
      setError('El cobro aún no aparece registrado. Si ya recibiste el efectivo, reintenta la misma operación.');
    }
  });

  const registrar = () => {
    if (!operacion && !puedeCobrar) return;
    ejecutar(async () => {
      const solicitud = operacion || {
        operacion: crypto.randomUUID(), alumno_id: alumno.id, concepto_id: concepto.id,
        importe_centavos: importe, medio: reaplica ? reemplazo.medio : transferencia ? 'TRANSFERENCIA' : 'EFECTIVO',
        ...(observacionRecibo.trim() && { observacion_recibo: observacionRecibo }),
        ...(reaplica ? { reaplicar: true } : transferencia ? {
          referencia: referenciaBanco.trim(), transferido_centavos: centavosTransferidos,
          transferencia_verificada: verificada, ...(notaBanco.trim() && { observaciones_transferencia: notaBanco.trim() }),
        } : { recibido_centavos: exento ? 0 : centavosRecibidos }),
        ...(beneficio ? { beneficio: {
          id: beneficio.id, ...(beneficio.version && { version: beneficio.version }),
          ...(observaciones.trim() ? { observaciones: observaciones.trim() } : {}),
          ...(especial ? { autoridad: autoridad.trim(), puntos_base: puntos } : {}),
        } } : {}),
        ...(reaplica ? { turno_id: null } : estadoCaja ? { turno_id: estadoCaja.turno?.id ?? null } : {}),
        ...(reemplazo ? { reemplaza_id: reemplazo.id } : {}),
      };
      guardarOperacion(solicitud);
      setRecibo(null);
      try {
        const { data } = await api.post(base + '/pagos', solicitud);
        mostrarRecibo(data);
        consultarCaja();
      } catch (e) {
        if ([404, 409, 422].includes(e.response?.status)) {
          guardarOperacion(null);
          if (e.response.status === 409) {
            if (solicitud.medio === 'TRANSFERENCIA' && e.response.data?.detail === 'La referencia bancaria ya está registrada') {
              setReferenciaDuplicada(solicitud.referencia);
              throw e;
            }
            consultarCaja();
            setConceptoId('');
            resetBeneficio();
            setConsultaBeneficios(n => n + 1);
            const { data } = await api.get(base + '/conceptos');
            setConceptos(data);
          }
        }
        throw e;
      }
    });
  };

  const comprobarReferencia = async () => {
    if (!referenciaValida) return;
    const referencia = referenciaBanco.trim();
    try {
      const { data } = await api.post(base + '/transferencias/consultar-referencia', { referencia });
      if (data.usada) setReferenciaDuplicada(referencia);
    } catch {
      // El registro vuelve a comprobar la referencia dentro de la transacción.
    }
  };

  const consultarHistorial = async (criterios, pagina = paginacion.pagina, tamano = paginacion.tamano) => {
    const params = Object.fromEntries(Object.entries(criterios).filter(([, valor]) => valor));
    if (params.cajero) {
      const [tipo, valor] = [params.cajero[0], params.cajero.slice(1)];
      delete params.cajero;
      params[tipo === '#' ? 'cajero_id' : 'cajero'] = valor;
    }
    const { data } = await api.get(base + '/pagos', { params: { ...params, pagina, por_pagina: tamano, exportable: true } });
    setExportacionHistorial({ filtros: params, version: data.version_consulta });
    setResumenHistorial({ ...(data.resumen ?? resumenVacio), beneficios: data.beneficios, ingresos: data.ingresos, vigencia: data.vigencia, documentales: data.documentales });
    setFiltrosAplicados(criterios);
    setHistorial(data.recibos);
    setFacultades(data.facultades ?? {});
    setConceptosHistorial(data.conceptos ?? []);
    setOpcionesHistorial(data.opciones ?? {});
    setPaginacion({ pagina: data.pagina ?? 1, paginas: data.paginas ?? 1, tamano });
  };

  const cargarHistorial = (pagina, criterios = filtrosAplicados, tamano = paginacion.tamano) => ejecutar(async () => {
    setRecibo(null);
    await consultarHistorial(criterios, pagina ?? 1, tamano);
    if (tablaHistorial.current) tablaHistorial.current.scrollTop = 0;
  });

  useEffect(() => {
    if (vistaInicial === 'historial' && (area.puede_operar === false || !leerOperacion(claveOperacion))) cargarHistorial(null, { ...filtrosVacios, rango: rangoInicial });
  }, [vistaInicial, claveOperacion, rangoInicial, area.puede_operar]);

  const elegirRango = rango => {
    const criterios = { ...filtros, rango, desde: '', hasta: '' };
    setFiltros(criterios);
    cargarHistorial(null, criterios);
  };

  const obtenerRecibo = (pago, formato, ventana, imprimir = false) => ejecutar(async () => {
    let url;
    try {
      const { data } = await api.get(base + '/pagos/' + pago.id + '/recibo.pdf', { responseType: 'blob', params: { formato } });
      if (ventana?.closed) return;
      url = URL.createObjectURL(data);
      if (ventana) {
        if (imprimir) mostrarVistaDeImpresion(ventana, url);
        else abrirVisorPDF(ventana, url);
        return;
      }
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = 'Recibo_' + pago.folio + '.pdf';
      document.body.append(enlace);
      enlace.click();
      enlace.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      if (url) URL.revokeObjectURL(url);
      ventana?.close();
      throw error;
    }
  });

  const abrirRecibo = (pago, formato, imprimir = false) => {
    if (enCurso.current) return;
    if (navigator.pdfViewerEnabled === false) {
      setError('El visor PDF del navegador está desactivado. Descarga el recibo y ábrelo en un visor para imprimirlo.');
      return;
    }
    const ventana = window.open('', '_blank');
    if (!ventana) {
      setError('Permite las ventanas emergentes o descarga el recibo y usa la opción Imprimir de tu visor PDF.');
      return;
    }
    ventana.opener = null;
    obtenerRecibo(pago, formato, ventana, imprimir);
  };

  const imprimirRecibo = (pago, formato) => abrirRecibo(pago, formato, true);

  const abrirDetalle = (pago, accion) => {
    setRecibo(pago);
    setDetalle(null);
    setEvento(accionesPago[accion] ? { accion, motivo: '', nota: '' } : null);
    ejecutar(async () => {
      const { data } = await api.get(base + '/pagos/' + pago.id + '/detalle');
      if (Array.isArray(data?.eventos)) setDetalle(data);
    });
  };

  const consultarCancelaciones = async (estado = estadoSolicitud, antes) => {
    const { data } = await api.get(base + '/cancelaciones', { params: { estado, ...(antes && { antes }), exportable: true } });
    setBandeja(prev => ({ ...data, estadoConsulta: estado, version_consulta: antes ? prev.version_consulta : data.version_consulta,
      solicitudes: antes ? [...prev.solicitudes, ...data.solicitudes] : data.solicitudes }));
    setFacultades(data.facultades ?? {});
  };

  useEffect(() => {
    if (vistaInicial === 'cancelaciones' && (area.puede_operar === false || !leerOperacion(claveOperacion))) ejecutar(() => consultarCancelaciones());
  }, [vistaInicial, claveOperacion, area.puede_operar]);

  const requiereRecepcion = evento?.accion === 'solicitar' && recibo?.medio !== 'EXENTO' && recibo?.importe_centavos > 0;
  const importeAjuste = aCentavos(evento?.importe ?? '');
  const ajusteValido = /^[0-9]{1,7}(?:\.[0-9]{1,2})?$/.test(evento?.importe ?? '') &&
    importeAjuste <= (recibo?.importe_centavos ?? 0);
  const eventoIncompleto = (evento?.accion !== 'autorizar_en_caja' && !evento?.nota.trim()) || (evento?.accion === 'solicitar' && !evento.motivo) ||
    (requiereRecepcion && !evento.recepcion) || (evento?.accion === 'devolver_banco' && !evento.referencia?.trim()) ||
    (evento?.accion === 'autorizar_ajuste' && !ajusteValido) ||
    (evento?.accion === 'solicitar_finanzas' && (!evento.tratamiento ||
      (evento.tratamiento !== 'RECTIFICACION' && (!importeAjuste || importeAjuste > detalle.finanzas.disponible_centavos))));

  const guardarEvento = e => {
    e.preventDefault();
    if (ocupado || eventoIncompleto) return;
    const enCaja = evento.accion === 'autorizar_en_caja';
    let credenciales;
    if (enCaja) {
      const campoPin = e.currentTarget.elements.namedItem('pin');
      const pin = campoPin.value;
      campoPin.value = '';
      if (!/^[0-9]{8,16}$/.test(pin)) {
        setError('La persona responsable debe ingresar su PIN de 8 a 16 dígitos.');
        return;
      }
      credenciales = { pin };
    }
    ejecutar(async () => {
      const financiera = ['solicitar_finanzas', 'autorizar_finanzas'].includes(evento.accion);
      const ruta = base + '/pagos/' + recibo.id + (enCaja ? '/autorizar-en-caja' :
        financiera ? '/resolucion-financiera/' + (evento.accion === 'solicitar_finanzas' ? 'solicitar' : 'autorizar') : '/eventos/' + evento.accion);
      const { data } = await api.post(ruta, enCaja ? credenciales : {
        nota: evento.nota.trim(), ...(evento.motivo ? { motivo: evento.motivo } : {}),
        ...(evento.accion === 'devolver_banco' && { referencia_bancaria: evento.referencia.trim() }),
        ...(requiereRecepcion && { dinero_recibido: evento.recepcion === 'SI' }),
        ...(evento.accion === 'autorizar_ajuste' && { importe_centavos: importeAjuste }),
        ...(financiera && { tipo: evento.tratamiento }),
        ...(evento.accion === 'solicitar_finanzas' && evento.tratamiento !== 'RECTIFICACION' && { importe_centavos: importeAjuste }),
      });
      setRecibo(data);
      setDetalle(data);
      setEvento(null);
      setHistorial(filas => filas.map(fila => fila.id === data.id ? { ...fila, estado: data.estado } : fila));
      if (vista === 'cancelaciones' || evento.accion !== 'anotar') {
        try {
          if (vista === 'cancelaciones') await consultarCancelaciones();
          else await consultarHistorial(filtrosAplicados);
        } catch {
          setError('La operación se guardó. Actualiza el historial para ver los totales.');
        }
      }
    });
  };

  const revisarCamposPin = e => {
    const campos = e.currentTarget.elements;
    const pin = campos.namedItem('pin').value;
    const confirmacion = campos.namedItem('confirmacion').value;
    setAyudaPin({
      longitud: pin.length, formato: errorFormatoPin(pin),
      coincidencia: confirmacion ? pin === confirmacion : null,
    });
    setErrorPin('');
  };

  const guardarPin = e => {
    e.preventDefault();
    if (ocupado) return;
    const campos = new FormData(e.currentTarget);
    const contrasena = String(campos.get('contrasena') ?? '');
    const pin = String(campos.get('pin') ?? '');
    const confirmacion = String(campos.get('confirmacion') ?? '');
    const formulario = e.currentTarget;
    const formato = errorFormatoPin(pin);
    const pendiente = !contrasena ? ['contrasena', 'Ingresa la contraseña con la que inicias sesión en SIGA.'] :
      formato ? ['pin', formato] :
        pin !== confirmacion ? ['confirmacion', 'La confirmación debe coincidir con el nuevo PIN.'] : null;
    if (pendiente) {
      setErrorPin(pendiente[1]);
      formulario.elements.namedItem(pendiente[0]).focus();
      return;
    }
    setErrorPin('');
    setMostrarPin(false);
    formulario.elements.namedItem('contrasena').value = '';
    ejecutar(async () => {
      try {
        const { data } = await api.put(base + '/pin-cancelaciones', { contrasena, pin });
        if (data?.pin_configurado !== true) throw new Error('Confirmación de guardado ausente');
      } catch (e) {
        const mensaje = e.response?.data?.detail;
        setErrorPin(typeof mensaje === 'string' ? mensaje : 'No se pudo confirmar el guardado del PIN. Vuelve a intentarlo.');
        formulario.elements.namedItem('contrasena')?.focus();
        return;
      }
      setConfigurandoPin(false);
      setPinConfigurado(true);
      setAvisoPin('PIN de cancelación guardado.');
    });
  };

  const iniciarOtroPago = () => {
    enfocarNuevoCobro.current = true;
    const sinEfectivo = !disponibleParaCobrar;
    setSinCajaFisica(sinEfectivo);
    setMedio(sinEfectivo ? 'TRANSFERENCIA' : 'EFECTIVO');
    setError('');
    setRecibo(null);
  };

  const iniciarSinEfectivo = () => {
    enfocarNuevoCobro.current = true;
    setSinCajaFisica(true);
    setMedio('TRANSFERENCIA');
  };

  const consultarReciboEnHistorial = () => {
    const criterios = { ...filtrosVacios, q: recibo.folio };
    setVista('historial');
    setFiltros(criterios);
    cargarHistorial(null, criterios);
  };

  return <div className="space-y-3 lg:space-y-5">
    <nav aria-label="Opciones de cobranza" className="flex flex-wrap gap-2">
      {Object.entries({ ...(area.puede_operar !== false && { pago: 'Registrar pago' }), ...(controlCaja && { caja: 'Control de caja' }),
        ...(area.puede_consultar !== false && { historial: 'Historial' }), cancelaciones: 'Cancelaciones',
        ...(area.puede_consultar !== false && { reportes: 'Reportes' }), ...(area.gestionar && { tabulador: 'Tabulador' }) })
        .map(([id, nombre]) => <button key={id} type="button" disabled={ocupado || !!operacion} aria-pressed={vista === id}
          className={vista === id ? botonTonal : boton} onClick={() => {
            if (id === 'pago' && vista === 'pago' && recibo) {
              iniciarOtroPago();
              return;
            }
            setVista(id); setError(''); setRecibo(null); setDetalle(null); setEvento(null);
            if (id === 'historial') cargarHistorial(null);
            if (id === 'cancelaciones') ejecutar(() => consultarCancelaciones());
          }}>{nombre}{id === 'cancelaciones' && bandeja?.totales?.PENDIENTE > 0 && <span className="ml-2 text-[color:var(--accent-warning-ui)]">{bandeja.totales.PENDIENTE}</span>}</button>)}
    </nav>
    {error && <p role="alert" className="rounded-lg border border-red-500/30 p-3">{error}</p>}
    {vista === 'pago' && operacion && <section className={panel + ' border-amber-500/30'} aria-label="Cobro por recuperar">
      <h2 className="text-lg font-bold">Cobro por recuperar</h2>
      <p>Consulta si SIGA ya emitió el recibo antes de recibir efectivo otra vez.</p>
      <p>Total {dinero(operacion.importe_centavos)} · {operacion.reaplicar ? 'Saldo reaplicado' :
        operacion.medio === 'TRANSFERENCIA' ? 'Transferencia' : 'Efectivo recibido ' + dinero(operacion.recibido_centavos)}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={botonPrincipal} disabled={ocupado} onClick={recuperar}>Consultar cobro</button>
        <button type="button" className={boton} disabled={ocupado} onClick={registrar}>Reintentar el mismo cobro</button>
      </div>
    </section>}
    {vista === 'reportes' && <ReportesCobranza base={base} periodos={periodos} periodoSeleccionado={periodoSeleccionado} />}
    {vista === 'caja' && <ControlCaja base={base} area={area} caja={estadoCaja} actualizar={consultarCaja} errorCaja={errorCaja}
      ultimaConsulta={ultimaConsultaCaja}
      abrirCaja={() => setMostrarApertura(true)} registrarPago={() => setVista('pago')} />}
    {vista === 'pago' && !operacion && !recibo && <>
      {controlCaja && ((!estadoCaja || errorCaja) ? <section className={panel} aria-label="Estado de caja">
        <p role="status">{errorCaja ? 'No se pudo consultar el estado de caja.' : 'Consultando el estado de caja…'}</p>
        {errorCaja && <button type="button" className={boton} onClick={consultarCaja}>Volver a consultar</button>}
      </section> : estadoCaja.turno ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--surface-border)] px-3 py-2 text-sm">
        <div className="flex items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-[color:var(--accent-success-ui)]"><Icono tipo="pago" /></span>
          <div><strong className="text-[color:var(--accent-success-ui)]">Caja abierta · Mi turno</strong>
            <p className="text-xs text-[color:var(--text-secondary)]">{estadoCaja.nombre || 'Caja principal'} · {estadoCaja.turno.folio} · {fecha(estadoCaja.turno.abierto_en)}</p></div>
        </div>
        <button type="button" className={boton + ' !py-1.5'} onClick={() => setVista('caja')}>Ver mi caja</button>
      </div> : <section aria-label="Estado de caja" className={mostrarFormularioPago ? "" : "grid gap-3 sm:grid-cols-2"}>
        <div className={panel + (mostrarFormularioPago ? " flex flex-wrap items-center justify-between gap-2 !space-y-0 !p-3" : " !space-y-3")}>
          <div>
            <TituloTarjeta tipo="candado">Cobro en efectivo</TituloTarjeta>
            <p className="mt-1 text-sm font-semibold" role="status">
              {estadoCaja.ocupada ? 'Caja ocupada por otro usuario' : estadoCaja.ultimo_corte ? 'Turno finalizado' : 'No tienes una caja abierta'}
            </p>
            {(notaSinCaja || !mostrarFormularioPago) && <p className="text-sm text-[color:var(--text-secondary)]">
              {notaSinCaja || (estadoCaja.ocupada ? 'Podrás cobrar en efectivo cuando la caja esté disponible.'
                : 'Abre un turno para registrar cobros en efectivo.')}
            </p>}
          </div>
          {(!estadoCaja.ocupada || estadoCaja.ultimo_corte) && <div className="flex flex-wrap gap-2">
            {!estadoCaja.ocupada && <button type="button" className={botonPrincipal + ' !py-1.5'} onClick={() => setMostrarApertura(true)}>{estadoCaja.ultimo_corte ? 'Abrir nuevo turno' : 'Abrir caja'}</button>}
            {estadoCaja.ultimo_corte && <button type="button" className={boton + ' !py-1.5'} onClick={() => setUltimoCorte(estadoCaja.ultimo_corte)}>Consultar último corte</button>}
          </div>}
        </div>
        {!mostrarFormularioPago && <div className={panel + ' !space-y-3'}>
          <div>
            <TituloTarjeta tipo="edificio">Transferencia o servicio cubierto</TituloTarjeta>
            <p className="mt-1 text-sm text-[color:var(--text-secondary)]">
              Registra una transferencia bancaria ya verificada o un servicio cubierto al 100 %. Estas operaciones no requieren efectivo físico.
            </p>
          </div>
          <button type="button" className={boton} onClick={iniciarSinEfectivo}>Registrar operación</button>
        </div>}
      </section>)}
      {controlCaja && (!estadoCaja || errorCaja) && !mostrarFormularioPago &&
        <button type="button" className={boton} onClick={iniciarSinEfectivo}>Registrar operación</button>}
      {mostrarFormularioPago && <>
      <ol aria-label="Pasos del cobro" className="flex flex-wrap gap-2 text-sm">
        {[
          ['Estudiante', Boolean(alumno), !alumno],
          ['Servicio', Boolean(concepto && !revisarServicio), Boolean(alumno && (!concepto || revisarServicio))],
          ['Pago', false, Boolean(alumno && concepto && !revisarServicio)],
        ].map(([nombre, listo, actual], indice) => <li key={nombre} aria-current={actual ? 'step' : undefined}
          className={'flex items-center gap-2 rounded-full border px-3 py-1.5 ' + (actual ? 'border-emerald-600 bg-emerald-700 text-[#fff] font-semibold' : listo ? tonal : 'text-[color:var(--text-secondary)]')}>
          <span aria-hidden="true">{listo ? '✓' : indice + 1}</span>{nombre}
          {listo && <span className="sr-only">completado</span>}
        </li>)}
      </ol>
      <form ref={formularioCobro} noValidate onSubmit={e => e.preventDefault()}
        className="grid items-start gap-3 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
      <div className="space-y-3">
      {reemplazo && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--surface-border)] p-3">
        <span>Nueva operación vinculada al folio {reemplazo.folio}</span>
        {reaplica && <span>Saldo autorizado para reaplicar: {dinero(reemplazo.saldo)}</span>}
        <button type="button" className={boton} onClick={() => setReemplazo(null)}>Quitar vínculo</button>
      </div>}
      <section className={panel + ' !space-y-2 !p-3 sm:!p-4'} aria-label="Identificación del estudiante">
      {!alumno && <TituloTarjeta tipo="alumno">Identificación del estudiante</TituloTarjeta>}
      {alumno ? <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[color:var(--accent-success-ui)]"><Icono tipo="alumno" /></span>
            <h2 className="break-words font-bold">{estiloNombre(alumno.nombre)}</h2>
            <span className="text-sm text-[color:var(--text-secondary)]">{alumno.matricula}</span>
            {alumno.activo != null && <EstadoSiga tono={alumno.activo ? "ok" : "neutro"}>{alumno.activo ? "Activo" : "Inactivo"}</EstadoSiga>}
          </div>
          <button type="button" className={botonTonal + ' !py-1.5'} disabled={ocupado}
            onClick={() => { setAlumno(null); setObservacionRecibo(''); resetBeneficio(); }}>Cambiar alumno</button>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[var(--surface-border)] pt-2 text-sm sm:grid-cols-[minmax(0,2fr)_1fr_1fr]">
          {alumno.programa && <div className="col-span-2 sm:col-span-1">
            <dt className="text-xs text-[color:var(--text-secondary)]">Programa educativo</dt><dd>{estiloPrograma(alumno.programa)}</dd>
          </div>}
          {alumno.grupo && <div><dt className="text-xs text-[color:var(--text-secondary)]">Grupo</dt>
            <dd>{[alumno.cuatrimestre && alumno.cuatrimestre + '°', alumno.grupo].filter(Boolean).join(' ')}</dd></div>}
          <div><dt className="text-xs text-[color:var(--text-secondary)]">Periodo escolar</dt><dd>{alumno.periodo}</dd></div>
        </dl>
      </div> : <AutocompleteSiga etiqueta="Matrícula, nombre o apellidos" valor={busqueda}
        cambiar={setBusqueda} disabled={ocupado} opciones={coincidencias?.alumnos ?? []}
        estado={!coincidencias ? 'Buscando alumnos…' : coincidencias.error
          ? 'No se pudo buscar. Modifica el texto para volver a intentar.' : !coincidencias.alumnos.length
            ? 'No se encontraron alumnos.' : coincidencias.alumnos.length === 25
              ? 'Se muestran hasta 25 resultados. Escribe más para precisar la búsqueda.'
              : coincidencias.alumnos.length + ' coincidencias'}
        elegir={setAlumno} dibujar={a => <div className="flex items-center gap-3">
          <span className={'grid size-8 shrink-0 place-items-center rounded-full ' + tonal}><Icono tipo="alumno" /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold"><Coincidencia texto={estiloNombre(a.nombre)} consulta={termino} /></span>
            <span className="block text-sm text-[color:var(--text-secondary)]">
              <Coincidencia texto={a.matricula} consulta={termino} /> · {a.grupo ? 'Grupo ' + a.grupo : a.periodo}
            </span>
          </span>
          <span aria-hidden="true">›</span>
        </div>} />}
      {!alumno && !termino && <p className="text-sm text-[color:var(--text-secondary)]">Busca un estudiante para iniciar el cobro.</p>}
      </section>
      <section className={panel + ' !space-y-2 !p-3 sm:!p-4'}>
        <TituloTarjeta tipo="servicio">Servicio solicitado</TituloTarjeta>
        <fieldset disabled={ocupado} className="space-y-2">
          <label>Concepto<select name="concepto" className="input-dark mt-1 w-full min-w-0" value={conceptoId} onChange={e => { setConceptoId(e.target.value); resetBeneficio(); }} required>
            <option value="">Selecciona un concepto</option>
            {conceptos.filter(c => c.activo && c.importe_centavos != null).map(c => <option key={c.id} value={c.id}>{c.nombre} · {dinero(c.importe_centavos)}</option>)}
          </select></label>
          {concepto && <>
          <p className="break-words text-sm font-medium lg:hidden">{concepto.nombre}</p>
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {concepto.clave && <div><dt>Clave</dt><dd>{concepto.clave}</dd></div>}
            {concepto.origen_departamento && <div><dt>Área responsable</dt><dd>{concepto.origen_departamento}</dd></div>}
            <div><dt>Tarifa vigente</dt><dd className="font-semibold">{dinero(tarifa)}</dd></div>
          </dl></>}
          {muestraBeneficios && <section className="space-y-2 border-t border-[var(--surface-border)] pt-3" onChange={() => setServicioRevisado(false)}>
            <h3 className="font-semibold">Becas y descuentos</h3>
            {errorBeneficios ? <div role="alert" className="space-y-2">
              <p>No se pudieron consultar las becas y descuentos.</p>
              <button type="button" className={boton} onClick={() => setConsultaBeneficios(n => n + 1)}>Reintentar consulta</button>
            </div> : !catalogoBeneficios ? <p role="status">Consultando becas y descuentos…</p> :
            <label className="block font-medium">Beneficio
              <select className="input-dark mt-1" value={beneficioId} onChange={e => { resetBeneficio(); setBeneficioId(e.target.value); }}>
                <option value="">Sin beneficio</option>
                {compatibles.map(b => <option key={b.id} value={b.id}>{etiquetaBeneficio(b)}</option>)}
              </select>
            </label>}
            {beneficio && <>
              {beneficio.requisitos && <div className="rounded-lg border border-[var(--surface-border)] p-2 text-sm">
                <p className="font-semibold">Requisitos documentales</p>
                <p className="whitespace-pre-wrap break-words text-[color:var(--text-secondary)]">{beneficio.requisitos}</p>
              </div>}
              <details key={beneficio.id}>
                <summary className="cursor-pointer font-medium">Agregar nota del beneficio</summary>
                <textarea aria-label="Observaciones del beneficio" className="input-dark mt-1" maxLength={500}
                  value={observaciones} onChange={e => setObservaciones(e.target.value)} />
              </details>
              {especial && <>
                <label className="block">Quién autorizó el descuento<input className="input-dark" required aria-invalid={!autoridad.trim()} maxLength={150} value={autoridad} onChange={e => setAutoridad(e.target.value)} /></label>
                <label className="block">Porcentaje autorizado<input className="input-dark" required aria-invalid={!puntos} type="number" min="0.01" max="100" step="0.01" value={porcentaje} onChange={e => setPorcentaje(e.target.value)} /></label>
              </>}
            </>}
          </section>}
        </fieldset>
      </section>
      {!reaplica && !revisarServicio && !exento && alumno && concepto && <section className={panel + ' !space-y-2 !p-3 sm:!p-4'}>
        <fieldset ref={selectorMedio} tabIndex={-1} className="grid grid-cols-2 gap-2 scroll-mt-4" disabled={ocupado}>
          <legend className="mb-2 text-sm font-semibold">Método de pago</legend>
          {[['EFECTIVO', 'Efectivo', 'pago'], ['TRANSFERENCIA', 'Transferencia', 'servicio']].map(([valor, etiqueta, icono]) => {
            const bloqueado = valor === 'EFECTIVO' && !disponibleParaCobrar;
            return <label key={valor} className={'flex flex-wrap items-center gap-2 rounded-lg border border-[var(--surface-border)] p-2 text-sm ' +
              (bloqueado ? 'cursor-not-allowed text-[color:var(--text-secondary)]' : 'cursor-pointer ') + (!bloqueado && medio === valor ? tonal : '')}>
              <input type="radio" name="medio" value={valor} checked={medio === valor} disabled={bloqueado}
                aria-describedby={bloqueado ? ayudaEfectivo : undefined} onChange={() => setMedio(valor)} />
              <Icono tipo={icono} />{etiqueta}
              {bloqueado && <span id={ayudaEfectivo} className="basis-full text-xs">{motivoEfectivo}</span>}
            </label>;
          })}
        </fieldset>
        {transferencia && <fieldset className="space-y-2" disabled={ocupado}>
          <label className="block">Clave de rastreo o referencia bancaria
            <input name="referenciaBanco" className="input-dark mt-1" required maxLength={120} value={referenciaBanco}
              aria-invalid={duplicada} onBlur={comprobarReferencia} onChange={e => { setReferenciaBanco(e.target.value); setReferenciaDuplicada(''); setVerificada(false); }} />
          </label>
          <label className="block">Importe transferido (MXN)
            <input name="transferido" className="input-dark mt-1" inputMode="decimal" required value={transferido}
              aria-invalid={errorImporteTransferido} aria-describedby="importe-transferido-estado" onChange={e => { setTransferido(e.target.value); setVerificada(false); }} />
          </label>
          <p id="importe-transferido-estado" role="status" className={'text-sm font-medium ' +
            (estadoImporteTransferido === 'excedente' ? 'text-[color:var(--accent-warning-ui)]' :
              estadoImporteTransferido === 'exacto' ? 'text-[color:var(--accent-success-ui)]' :
              errorImporteTransferido ? 'text-red-300 [.theme-day_&]:text-red-800' : 'text-[color:var(--text-secondary)]')}>
            {mensajeImporteTransferido}
          </p>
          <label className="block">Observaciones de transferencia (opcional)
            <textarea className="input-dark mt-1" maxLength={500} value={notaBanco} onChange={e => setNotaBanco(e.target.value)} />
          </label>
          <label className="flex items-start gap-2"><input name="verificada" type="checkbox" checked={verificada}
            onChange={e => setVerificada(e.target.checked)} />
            Confirmo que verifiqué la transferencia conforme al procedimiento de Finanzas.
          </label>
          <p className="text-sm text-[color:var(--text-secondary)]">La transferencia no modifica el efectivo de caja.</p>
        </fieldset>}
      </section>}
      </div>
      <section className={panel + ' !space-y-3 !p-4 lg:sticky lg:top-0'} aria-label="Resumen del cobro">
        <TituloTarjeta tipo="pago">{revisarServicio || reaplica ? 'Resumen de pago' : exento ? 'Servicio cubierto' : transferencia || !disponibleParaCobrar ? 'Resumen de pago' : 'Pago en efectivo'}</TituloTarjeta>
        {beneficio && <dl className="grid grid-cols-2 gap-1 text-sm">
          <dt>Tarifa original</dt><dd className="text-right tabular-nums">{dinero(tarifa)}</dd>
          <dt>Descuento {puntos ? '(' + puntos / 100 + ' %)' : ''}</dt><dd className="text-right tabular-nums">{descuento > 0 ? '−' : ''}{dinero(descuento)}</dd>
        </dl>}
        <div className={'rounded-lg px-3 py-2.5 ' + tonal}>
          <p className="text-xs font-semibold uppercase">Total a cobrar</p>
          <p className="text-3xl font-bold tabular-nums">{concepto ? dinero(importe) : '—'}</p>
        </div>
        {!revisarServicio && transferencia && alumno && concepto && <dl className="grid grid-cols-2 gap-1 text-sm">
          <dt>Método</dt><dd className="text-right">Transferencia</dd>
          <dt>Transferido</dt><dd className="text-right">{importeTransferidoValido ? dinero(centavosTransferidos) : '—'}</dd>
          {diferenciaTransferencia !== null && <>
            <dt>Diferencia</dt><dd className="text-right font-semibold tabular-nums">
              {diferenciaTransferencia > 0 ? '+' : ''}{dinero(diferenciaTransferencia)}
            </dd>
          </>}
        </dl>}
        {!reaplica && !revisarServicio && !exento && !transferencia && disponibleParaCobrar && <>
        <label className="block">Efectivo recibido
          <input name="efectivo" className="input-dark mt-1" type="number" min="0.01" max="1000000" step="0.01" required disabled={ocupado}
            aria-invalid={Boolean(recibido && (diferencia < 0 || centavosRecibidos > 100000000))}
            value={recibido} onChange={e => setRecibido(e.target.value)} />
        </label>
        <button type="button" className={boton} disabled={!concepto || ocupado}
          onClick={() => setRecibido((importe / 100).toFixed(2))}>Importe exacto</button>
        <div className="grid grid-cols-2 gap-1.5 xl:grid-cols-4">
          {[100, 200, 500, 1000].map(valor => <button key={valor} type="button" className={boton} disabled={!concepto || ocupado}
            onClick={() => setRecibido(String(valor))}>{dinero(valor * 100)}</button>)}
        </div>
        <div role="status" className={'rounded-lg border border-[var(--surface-border)] ' + (concepto ? 'px-3 py-2.5 ' : 'px-3 py-2 ') +
          (concepto && recibido ? diferencia < 0 ? 'text-[color:var(--accent-warning-ui)]' : tonal : 'text-[color:var(--text-secondary)]')}>
          {concepto && recibido ? <>
            <p className="text-xs font-semibold uppercase">{diferencia < 0 ? 'Efectivo insuficiente' : diferencia === 0 ? 'Importe exacto · cambio' : 'Cambio a entregar'}</p>
            <p className="text-4xl font-bold tabular-nums">{diferencia < 0 ? 'Faltan ' + dinero(-diferencia) : dinero(diferencia)}</p>
          </> : <p className="text-sm font-semibold">{concepto ? 'Ingresa el efectivo recibido' : 'Selecciona un servicio para continuar.'}</p>}
        </div>
        {efectivoAtipico && <div role="status" className="rounded-lg bg-amber-500/10 p-3 text-sm text-[color:var(--accent-warning-ui)]">
          <p className="font-semibold">Verifica el efectivo recibido</p>
          <p>El importe capturado es considerablemente mayor al total. Comprueba la cantidad antes de confirmar.</p>
        </div>}
        </>}
        {!revisarServicio && exento && <p className="text-sm">El beneficio autorizado cubre el importe completo del servicio.</p>}
        {pendienteBeneficio && <p role="status" className="text-sm text-[color:var(--accent-warning-ui)]">{pendienteBeneficio}</p>}
        {revisarServicio && !alumno && <p className="text-sm">Selecciona al estudiante para continuar.</p>}
        {!revisarServicio && !pendienteBeneficio && pendientePago &&
          (!transferencia || pendientePago !== mensajeImporteTransferido) && <p role="status" className="text-sm">{pendientePago}</p>}
        {selectorPendiente && (pendienteBeneficio || (!revisarServicio && pendientePago) || !alumno) &&
          <button type="button" className={boton}
            onClick={() => formularioCobro.current?.querySelector(selectorPendiente)?.focus()}>Ir al campo pendiente</button>}
        {!revisarServicio && alumno && concepto && <div className="space-y-1">
          <label className="block" htmlFor="observacion-recibo">Observación del recibo (opcional)</label>
          <textarea id="observacion-recibo" className="input-dark" rows={2} disabled={ocupado}
            aria-invalid={Boolean(errorObservacion)} aria-describedby="observacion-recibo-ayuda observacion-recibo-contador"
            value={observacionRecibo} onChange={e => setObservacionRecibo(e.target.value)} />
          <p id="observacion-recibo-ayuda" className="text-sm">Será visible en los tres ejemplares.</p>
          <p id="observacion-recibo-contador" className="text-sm">{longitudObservacion}/500 caracteres</p>
          {errorObservacion && <p role="alert" className="text-sm">{errorObservacion}</p>}
        </div>}
        {revisarServicio ? <button type="button" className={botonPrincipal + ' w-full'}
          disabled={ocupado || !alumno || !beneficioValido || (!catalogoBeneficios && !errorBeneficios)}
          onClick={() => setServicioRevisado(true)}>{errorBeneficios ? 'Continuar sin descuento' : 'Continuar con el pago'}</button> :
          <button type="button" className={botonPrincipal + ' w-full'} disabled={ocupado || !puedeCobrar} onClick={registrar}>{reaplica ? 'Emitir recibo corregido' :
            exento ? 'Emitir comprobante de exención' : 'Confirmar pago y emitir recibo'}</button>}
      </section>
    </form></>}</>}
    {vista === 'tabulador' && <div className="space-y-3">
      <nav className="flex flex-wrap gap-2" aria-label="Secciones del tabulador">
        <button type="button" aria-pressed={!tabBeneficios} className={!tabBeneficios ? botonTonal : boton} onClick={() => setTabBeneficios(false)}>Servicios y tarifas</button>
        <button type="button" aria-pressed={tabBeneficios} className={tabBeneficios ? botonTonal : boton} onClick={() => setTabBeneficios(true)}>Becas y descuentos</button>
      </nav>
      {tabBeneficios ? <BeneficiosCobranza base={base} conceptos={conceptos} /> : <Tabulador base={base} conceptos={conceptos}
        departamentos={departamentos} actualizar={actualizarConceptos} version={versionConceptos} />}
    </div>}
    {vista === 'historial' && <section className={panel + ' [container-type:inline-size] !space-y-3 !p-3 sm:!p-4'}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-xl font-bold">Historial de pagos</h2>
        <ExportarConsultaCobranza ruta={base + '/pagos'} nombre="Cobranza_historial"
          filtros={exportacionHistorial?.filtros} version={exportacionHistorial?.version} deshabilitado={ocupado} />
      </header>
      {resumenHistorial && <Indicadores compacto filas={[
        ['pago', 'Ingresos brutos recibidos', resumenHistorial.ingresos ? dinero(resumenHistorial.ingresos.bruto_centavos) : '—', [
          ['Efectivo', dinero(resumenHistorial.ingresos?.efectivo_centavos ?? 0)],
          ['Transferencia', dinero(resumenHistorial.ingresos?.transferencias_centavos ?? 0)],
          ...(resumenHistorial.ingresos?.tarjeta_centavos ? [['Tarjeta', dinero(resumenHistorial.ingresos.tarjeta_centavos)]] : []),
          ...(resumenHistorial.ingresos?.devuelto_centavos ? [
            ['Devoluciones ejecutadas', dinero(resumenHistorial.ingresos.devuelto_centavos)],
            ['Ingreso neto', dinero(resumenHistorial.ingresos.neto_centavos)],
          ] : []),
        ]],
        ['servicio', 'Recibos emitidos', resumenHistorial.documentales?.emitidos ?? resumenHistorial.cantidad, [
          ['Recibos vigentes', resumenHistorial.documentales?.vigentes ?? resumenHistorial.vigencia?.operaciones ?? '—'],
          ['Vigentes con cancelación pendiente', resumenHistorial.documentales?.pendientes ?? '—'],
          ['Recibos exentos', resumenHistorial.documentales?.exentos ?? '—'],
          ['Recibos por reaplicación', resumenHistorial.documentales?.reaplicaciones ?? '—'],
          ...(resumenHistorial.vigencia?.ingresos_centavos != null ?
            [['Importe en recibos vigentes', dinero(resumenHistorial.vigencia.ingresos_centavos)]] : []),
          ...(resumenHistorial.ingresos?.reaplicados_centavos ?
            [['Saldo reaplicado en los folios filtrados', dinero(resumenHistorial.ingresos.reaplicados_centavos)]] : []),
        ]],
        ['total', 'Descuentos en recibos vigentes', resumenHistorial.documentales
          ? dinero(resumenHistorial.documentales.descuento_vigente_centavos) : '—', [
          ['Descuentos en recibos cancelados', resumenHistorial.documentales
            ? dinero(resumenHistorial.documentales.descuento_cancelado_centavos) : '—'],
        ]],
        ['servicio', 'Recibos cancelados', resumenHistorial.documentales?.cancelados ?? resumenHistorial.vigencia?.cancelaciones ?? 0, [
          ['Recibos con recepción rectificada', resumenHistorial.documentales?.rectificaciones ?? '—'],
          ['Eventos de devolución ejecutada', resumenHistorial.ingresos?.devoluciones_ejecutadas ?? '—'],
          ['Importe cancelado', dinero(resumenHistorial.vigencia?.cancelados_centavos ?? 0)],
          ...(resumenHistorial.vigencia?.devoluciones_pendientes_centavos > 0 ?
            [['Devoluciones pendientes', dinero(resumenHistorial.vigencia.devoluciones_pendientes_centavos)]] : []),
        ], <button type="button" className="mt-0.5 rounded px-1 text-xs font-semibold text-[color:var(--accent-success-ui)] hover:underline focus-visible:outline-2 disabled:opacity-50"
          aria-pressed={filtrosAplicados.estado === 'CANCELADO'} disabled={ocupado} onClick={() => {
            const estado = filtrosAplicados.estado === 'CANCELADO' ? '' : 'CANCELADO';
            setFiltros({ ...filtros, estado });
            cargarHistorial(null, { ...filtrosAplicados, estado });
          }}>Solo cancelados</button>],
      ]} />}
      <p className="text-xs text-[color:var(--text-secondary)]">
        {hayFiltrosAplicados ? 'Indicadores de todos los recibos que coinciden con los filtros aplicados.' :
          'Indicadores de todos los recibos del historial disponible.'}
        {' Los filtros de fecha seleccionan folios por emisión. Las devoluciones de esos folios pueden haberse ejecutado en otra fecha o turno.'}
        {controlCaja && ' Los movimientos físicos se consultan en Control de caja.'}
      </p>
      <div className="flex flex-wrap gap-2" aria-label="Filtros rápidos de fecha">
        {[['hoy', 'Hoy'], ['semana', 'Esta semana'], ['mes', 'Este mes'], ['', 'Todas las fechas']].map(([rango, etiqueta]) =>
          <button key={rango} type="button" disabled={ocupado} aria-pressed={filtrosAplicados.rango === rango &&
            (Boolean(rango) || (!filtrosAplicados.desde && !filtrosAplicados.hasta))}
            className={filtrosAplicados.rango === rango && (rango || (!filtrosAplicados.desde && !filtrosAplicados.hasta))
              ? botonTonal : boton} onClick={() => elegirRango(rango)}>{etiqueta}</button>
        )}
      </div>
      <form className="flex flex-wrap items-end gap-2 text-sm" onSubmit={e => {
        e.preventDefault();
        const desde = fechaDeFiltro(filtros.desde);
        const hasta = fechaDeFiltro(filtros.hasta);
        if (desde === null || hasta === null || (desde && hasta && desde > hasta)) {
          setError('Escribe fechas válidas en formato dd/mm/aaaa. La fecha final debe ser igual o posterior a la inicial.');
          return;
        }
        cargarHistorial(null, { ...filtros, desde, hasta });
      }}>
        <div className="min-w-0 basis-full [@container_(min-width:58rem)]:flex-[2_1_14rem]"><CampoBusquedaSiga etiqueta="Folio, matrícula o alumno" maxLength={120}
          valor={filtros.q} cambiar={q => setFiltros({ ...filtros, q })} /></div>
        <label className="min-w-0 flex-[1_1_8rem]">Método de pago<select className="input-dark mt-1 !w-full" value={filtros.medio}
          onChange={e => setFiltros({ ...filtros, medio: e.target.value })}>
          <option value="">Todos</option>
          {Object.entries(medios).map(([clave, nombre]) => <option value={clave} key={clave}>{nombre}</option>)}
        </select></label>
        <label className="min-w-0 flex-[1_1_8rem]">Concepto de cobro<select className="input-dark mt-1 !w-full" value={filtros.concepto_id}
          onChange={e => setFiltros({ ...filtros, concepto_id: e.target.value })}>
          <option value="">Todos</option>
          {conceptosHistorial.map(concepto => <option value={concepto.id} key={concepto.id}>{concepto.nombre}</option>)}
        </select></label>
        <label className="min-w-0 flex-[1_1_8rem]">Estado del recibo<select className="input-dark mt-1 !w-full" value={filtros.estado}
          onChange={e => setFiltros({ ...filtros, estado: e.target.value })}>
          <option value="">Todos los estados</option>
          <option value="REGISTRADO">Registrado o exento</option>
          {Object.entries(estadosPago).map(([clave, nombre]) => <option key={clave} value={clave}>{nombre}</option>)}
        </select></label>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <button type="button" className={(masFiltros ? botonTonal : boton) + ' !px-2.5'} aria-expanded={masFiltros}
          aria-controls="filtros-avanzados-cobranza" onClick={() => setMasFiltros(!masFiltros)}>Más filtros
          {['periodo', 'desde', 'hasta', 'cajero', 'beneficio', 'turno'].some(campo => filtrosAplicados[campo]) && ' · Activos'}
        </button>
        <button className={botonPrincipal + ' !px-2.5'} disabled={ocupado}>Buscar recibos</button>
        {hayFiltrosAplicados &&
          <button type="button" className={boton + ' !px-2.5'} disabled={ocupado} onClick={() => {
            setFiltros(filtrosVacios);
            cargarHistorial(null, filtrosVacios);
          }}>Limpiar filtros</button>}
        </div>
        <div id="filtros-avanzados-cobranza" hidden={!masFiltros} className={masFiltros ?
          'flex w-full flex-wrap items-end gap-2 rounded-xl bg-[var(--surface-panel-soft)] p-2' : 'hidden'}>
        {[
          ['periodo', 'Periodo escolar', [...new Set(periodos.map(p => p.clave).filter(Boolean))].map(clave => [clave, clave])],
          ['cajero', 'Registró el cobro', (opcionesHistorial.cajeros ?? []).map(({ id, nombre }) =>
            [id ? '#' + id : ':' + nombre, id ? nombre + ' · ' + id : nombre + ' (histórico)'])],
          ['beneficio', 'Beca o descuento', (opcionesHistorial.beneficios ?? []).map(nombre => [nombre, nombre])],
          ['turno', 'Turno de caja', [['0', 'Sin turno asociado'], ...(opcionesHistorial.turnos ?? []).map(id => [id, 'TC-' + String(id).padStart(6, '0')])]],
        ].map(([campo, etiqueta, opciones]) => <label key={campo}>{etiqueta}
          <select className="input-dark mt-1" value={filtros[campo]} onChange={e => setFiltros({ ...filtros, [campo]: e.target.value })}>
            <option value="">Cualquiera</option>
            {opciones.map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
          </select>
        </label>)}
        {['desde', 'hasta'].map(campo => <label key={campo}>{campo === 'desde' ? 'Desde' : 'Hasta'}
          <input type="text" inputMode="text" placeholder="dd/mm/aaaa" aria-label={campo === 'desde' ? 'Desde (dd/mm/aaaa)' : 'Hasta (dd/mm/aaaa)'} maxLength={10} className="input-dark mt-1 w-36" value={filtros[campo]}
            onChange={e => setFiltros({ ...filtros, [campo]: e.target.value, rango: '' })} />
        </label>)}
        </div>
      </form>
      {!historial.length && !ocupado && !error && <p>No hay recibos con estos filtros.</p>}
      {!!historial.length && <div ref={tablaHistorial} className="max-h-[min(65dvh,42rem)] overflow-auto rounded-xl border border-[var(--surface-border)]"
        role="region" aria-label="Resultados del historial" tabIndex={0}>
        <table className="w-full min-w-[46rem] border-separate border-spacing-0 text-left text-sm leading-snug">
          <thead className="sticky top-0 z-10 bg-[var(--surface-panel)]"><tr>{['Folio y fecha', 'Alumno', 'Servicio', 'Beneficio', 'Método', 'Total', 'Estado', 'Acciones'].map(titulo =>
            <th key={titulo} scope="col" className={'border-b border-[var(--surface-border)] px-2 py-2 text-xs font-semibold ' +
              (titulo === 'Total' ? 'text-right' : titulo === 'Estado' ? 'text-center' : '')}><span className={titulo === 'Acciones' ? 'sr-only' : undefined}>{titulo}</span></th>)}</tr></thead>
          <tbody>{historial.map(p => <tr key={p.folio} className="hover:bg-[var(--surface-panel-soft)] [&:not(:last-child)>td]:border-b [&>td]:border-[var(--surface-border)]">
            <td className="p-2"><strong className="whitespace-nowrap">{p.folio}</strong><br /><span className="text-[color:var(--text-secondary)]">{fecha(p.fecha)}</span></td>
            <td className="p-2 [overflow-wrap:anywhere]"><strong className="block font-semibold">{estiloNombre(p.alumno)}</strong><span className="text-[color:var(--text-secondary)]">{p.matricula}</span></td>
            <td className="p-2 [overflow-wrap:anywhere]">{p.concepto}<br />{p.origen_departamento}</td>
            <td className="p-2">{p.beneficio ? <>
              <strong className="[overflow-wrap:anywhere]">{p.medio === 'EXENTO' ? 'Exento' : p.beneficio.nombre} · {p.beneficio.puntos_base / 100} %</strong>
              <span className="block text-[color:var(--text-secondary)]">
                {p.medio === 'EXENTO' && <>{p.beneficio.nombre} · </>}{dinero(p.beneficio.descuento_centavos)} de descuento
              </span>
            </> : <span className="text-[color:var(--text-secondary)]">Sin descuento</span>}</td>
            <td className="p-2"><span className="inline-flex items-center gap-1.5">
              <span className="text-[color:var(--text-secondary)]"><Icono tipo={iconosMedio[p.medio] ?? 'pago'} /></span>
              {p.medio === 'EXENTO' ? 'Sin cobro · Exención' : medios[p.medio]}
            </span></td>
            <td className="whitespace-nowrap p-2 text-right font-semibold tabular-nums">{dinero(p.importe_centavos)}</td>
            <td className="p-2 text-center"><EstadoSiga tono={p.estado === 'CANCELADO' ? 'neutro' : p.estado === 'CANCELACION_PENDIENTE' ? 'pendiente' : 'ok'}>
              {estadosPago[p.estado] ?? (p.medio === 'EXENTO' ? 'Exento' : 'Registrado')}
            </EstadoSiga></td>
            <td className="w-10 p-1">
              <AccionesHistorial folio={p.folio} ocupado={ocupado}
                elegir={accion => {
                  if (accion === 'pdf') abrirRecibo(p, 'a4-triple');
                  else abrirDetalle(p, accion);
                }} acciones={[
                  ['detalle', 'Ver detalle del pago'], ['pdf', 'Ver recibo PDF'],
                  ...(area.puede_operar !== false ? [['anotar', accionesPago.anotar]] : []),
                  ...(facultades.solicitar && !estadosPago[p.estado] ? [['solicitar', accionesPago.solicitar]] : []),
                  ...(estadosPago[p.estado] ? [['cancelacion', 'Consultar detalle de cancelación']] : []),
                ]} />
            </td>
          </tr>)}</tbody>
        </table>
      </div>}
      {resumenHistorial && <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p role="status">{resumenHistorial.cantidad} operaciones encontradas</p>
        <div className="flex flex-wrap items-center gap-2">
          <label>Recibos por página <select className="input-dark !inline-block !w-auto" value={paginacion.tamano} disabled={ocupado}
            onChange={e => cargarHistorial(1, filtrosAplicados, Number(e.target.value))}>
            {[10, 25, 50].map(tamano => <option key={tamano}>{tamano}</option>)}
          </select></label>
          <button type="button" className={boton} disabled={ocupado || paginacion.pagina <= 1}
            onClick={() => cargarHistorial(paginacion.pagina - 1)}>Anterior</button>
          <span>Página {paginacion.pagina} de {paginacion.paginas}</span>
          <button type="button" className={boton} disabled={ocupado || paginacion.pagina >= paginacion.paginas}
            onClick={() => cargarHistorial(paginacion.pagina + 1)}>Siguiente</button>
        </div>
      </div>}
    </section>}
    {mostrarApertura && estadoCaja && <AperturaCaja base={base} area={area} caja={estadoCaja} responsable={responsable}
      actualizar={consultarCaja} cerrar={() => setMostrarApertura(false)} />}
    {ultimoCorte && <PanelLateral titulo={'Último corte · ' + ultimoCorte.folio} cerrar={() => setUltimoCorte(null)}>
      <div className={panel}>
        <p>Turno cerrado el {fecha(ultimoCorte.cerrado_en)} · Duración {duracionTurno(ultimoCorte.abierto_en, ultimoCorte.cerrado_en)}</p>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <dt>Efectivo esperado</dt><dd>{dinero(ultimoCorte.esperado_centavos)}</dd>
          <dt>Efectivo contado</dt><dd>{dinero(ultimoCorte.contado_centavos)}</dd>
          <dt>Diferencia</dt><dd>{dinero(ultimoCorte.diferencia_centavos)}</dd>
        </dl>
        {ultimoCorte.nota_corte && <p>{ultimoCorte.nota_corte}</p>}
        <button type="button" className={boton} onClick={() => { setUltimoCorte(null); setVista('caja'); }}>Ir a Control de caja</button>
      </div>
    </PanelLateral>}
    {vista === 'cancelaciones' && bandeja && <section className={panel} aria-label="Solicitudes de cancelación">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{facultades.autorizar ? 'Solicitudes de cancelación' : 'Mis solicitudes de cancelación'}</h2>
        <div className="flex flex-wrap gap-2">
          <ExportarConsultaCobranza ruta={base + '/cancelaciones'} nombre="Cobranza_cancelaciones"
            filtros={{ estado: bandeja.estadoConsulta }} version={bandeja.version_consulta} deshabilitado={ocupado} />
          {area.puede_configurar_pin && <button type="button" className={boton} disabled={ocupado} onClick={() => {
            setAvisoPin(''); setErrorPin(''); setMostrarPin(false); setAyudaPin(null); setConfigurandoPin(true);
          }}>{pinConfigurado ? 'Cambiar PIN de cancelación' : 'Configurar PIN de cancelación'}</button>}
        </div>
      </div>
      {avisoPin && <p role="status">{avisoPin}</p>}
      <div className="grid gap-2 sm:grid-cols-3" aria-label="Estado de las solicitudes">
        {Object.entries(estadosSolicitud).map(([estado, etiqueta]) =>
          <button key={estado} type="button" className={(estado === estadoSolicitud ? botonTonal : boton) + ' text-left'}
            aria-pressed={estado === estadoSolicitud} disabled={ocupado} onClick={() => {
              setEstadoSolicitud(estado); ejecutar(() => consultarCancelaciones(estado));
            }}>{etiqueta} · {bandeja.totales[estado]}</button>)}
      </div>
      {!bandeja.solicitudes.length && <p>No hay solicitudes en este estado.</p>}
      <ul className="divide-y divide-[var(--surface-border)]">{bandeja.solicitudes.map(solicitud => <li key={solicitud.id}
        className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><p className="font-semibold">{solicitud.folio} · {solicitud.concepto}</p>
          <p>{motivosCancelacion[solicitud.motivo]} · {medios[solicitud.medio]} · {dinero(solicitud.importe_centavos)}</p>
          <p className="text-sm text-[color:var(--text-secondary)]">{solicitud.solicitante} · {fecha(solicitud.solicitado_en)}</p>
        </div>
        <button type="button" className={boton} disabled={ocupado} onClick={() => abrirDetalle(solicitud, 'detalle')}>
          {facultades.autorizar && solicitud.puede_resolver ? 'Revisar solicitud' : 'Consultar solicitud'}
        </button>
      </li>)}</ul>
      {bandeja.siguiente && <button type="button" className={boton} disabled={ocupado}
        onClick={() => ejecutar(() => consultarCancelaciones(estadoSolicitud, bandeja.siguiente))}>Ver más solicitudes</button>}
    </section>}
    {configurandoPin && <PanelLateral titulo={pinConfigurado ? 'Cambiar PIN de cancelación' : 'Configurar PIN de cancelación'}
      cerrar={() => { setConfigurandoPin(false); setErrorPin(''); }}>
      <form onSubmit={guardarPin} onChange={revisarCamposPin} noValidate autoComplete="off" className={panel}>
        {errorPin && <p role="alert" className="rounded-lg border border-red-500/30 p-3">{errorPin}</p>}
        <p>El PIN de caja debe tener de 8 a 16 dígitos. La contraseña de acceso se verifica al pulsar Guardar PIN.</p>
        <label className="block">Contraseña de SIGA
          <input type="password" name="contrasena" className="input-dark mt-1" autoComplete="off" required />
        </label>
        <label className="block">Nuevo PIN
          <input type={mostrarPin ? 'text' : 'password'} name="pin" inputMode="numeric" spellCheck={false}
            aria-describedby="pin-formato" aria-invalid={Boolean(ayudaPin?.formato && ayudaPin?.longitud)}
            className="input-dark mt-1" autoComplete="off" required />
        </label>
        <p id="pin-formato" aria-live="polite" className="text-sm">
          {ayudaPin ? ayudaPin.formato || (ayudaPin.longitud + ' dígitos. Formato válido.') : 'Solo números del 0 al 9.'}
        </p>
        <label className="block">Confirmar PIN
          <input type={mostrarPin ? 'text' : 'password'} name="confirmacion" inputMode="numeric" spellCheck={false}
            aria-describedby="pin-coincidencia" aria-invalid={ayudaPin?.coincidencia === false}
            className="input-dark mt-1" autoComplete="off" required />
        </label>
        <p id="pin-coincidencia" aria-live="polite" className="text-sm">
          {ayudaPin?.coincidencia === true ? 'Los PIN coinciden.' : ayudaPin?.coincidencia === false ? 'Los PIN todavía no coinciden.' : 'Escribe el mismo PIN otra vez.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={boton} aria-pressed={mostrarPin} onClick={() => setMostrarPin(v => !v)}>
            {mostrarPin ? 'Ocultar PIN' : 'Mostrar PIN'}
          </button>
          <button className={botonPrincipal} disabled={ocupado}>{ocupado ? 'Guardando PIN…' : 'Guardar PIN'}</button>
        </div>
      </form>
    </PanelLateral>}
    {recibo && ['historial', 'cancelaciones'].includes(vista) && <PanelLateral titulo="Detalle del pago" cerrar={() => { setRecibo(null); setDetalle(null); setEvento(null); }}>
      {error && <p role="alert" className="mb-3 text-sm">{error}</p>}
      {!evento && detalle && <Recibo key={detalle.id} recibo={detalle} descargar={obtenerRecibo} imprimir={imprimirRecibo} ocupado={ocupado} />}
      {!evento && !detalle && ocupado && <p role="status" className="text-sm">Cargando el detalle del pago…</p>}
      {detalle && <section className={panel + ' mt-4'}>
        {!evento && <h3 className="font-semibold">Seguimiento de la operación</h3>}
        {!evento && detalle.solicitud_propia && detalle.estado_solicitud === 'PENDIENTE' &&
          <p role="status" className="rounded-lg bg-amber-500/10 p-3 text-sm text-[color:var(--accent-warning-ui)]">
            Tú solicitaste esta cancelación. Otra persona con permiso para autorizar cancelaciones debe resolverla.
          </p>}
        {!evento && detalle.puede_autorizar_en_caja && <button type="button" className={botonPrincipal}
          disabled={ocupado} onClick={() => setEvento({ accion: 'autorizar_en_caja', nota: '' })}>Autorizar ahora</button>}
        {!evento && detalle.estado_solicitud === 'RECHAZADA' && <p>Solicitud rechazada. El recibo sigue vigente.</p>}
        {evento?.accion !== 'solicitar' && <dl className="grid gap-2 rounded-lg border border-[var(--surface-border)] p-3 sm:grid-cols-2">
          <div><dt className="text-sm">Estado del recibo</dt><dd className="font-semibold">{estadosPago[detalle.estado] ?? 'Vigente'}</dd></div>
          <div><dt className="text-sm">Situación financiera</dt><dd className="font-semibold">
            {detalle.finanzas?.disponible_centavos > 0 ? 'Pendiente de resolución financiera' :
              detalle.finanzas?.aplicado_centavos > 0 && !detalle.finanzas.pendiente_centavos ? 'Saldo reaplicado' :
                detalle.finanzas?.autorizado_reaplicar_centavos > 0 ? 'Saldo autorizado para reaplicar' :
                  estadoEfectivo[detalle.situacion_bancaria || detalle.situacion_efectivo]}
          </dd></div>
          {detalle.estado === 'CANCELADO' && detalle.finanzas && <div>
            <dt className="text-sm">Importe pendiente de resolver</dt><dd className="font-semibold">{dinero(detalle.finanzas.pendiente_centavos)}</dd>
          </div>}
        </dl>}
        {!!detalle.eventos.length && <ol className="ml-1 space-y-3 border-l border-[var(--surface-border)] pl-3 text-sm">
          {detalle.eventos.map(item => <li key={item.id}>
          <strong>{eventosPago[item.tipo] ?? ({
            SOL_RECTIFICACION: 'Rectificación solicitada', RECTIFICACION: 'Recepción rectificada',
            SOL_DEVOLUCION: 'Devolución solicitada', SOL_REAPLICACION: 'Reaplicación solicitada',
            REAPLICACION_AUTORIZADA: 'Reaplicación autorizada', SALDO_APLICADO: 'Saldo aplicado al recibo corregido',
          })[item.tipo]}</strong>
          <p>{item.usuario} · {fecha(item.fecha)}</p>
          {item.motivo && <p>{item.motivo === 'AUTORIZACION_EN_CAJA' ? 'Autorización presencial en caja' :
            item.motivo === 'REGULARIZACION' ? 'Regularización en un turno posterior' : motivosCancelacion[item.motivo]}</p>}
          <p className="break-words">{item.nota}</p>
          {item.turno_id && <p>{dinero(item.importe_centavos)} · {'TC-' + String(item.turno_id).padStart(6, '0')}</p>}
          {item.referencia_bancaria && <p className="break-words">{dinero(item.importe_centavos)} · {item.referencia_bancaria}</p>}
          {['AJUSTE_AUTORIZADO', 'REAPLICACION_AUTORIZADA', 'SALDO_APLICADO', 'SOL_REAPLICACION', 'SOL_DEVOLUCION'].includes(item.tipo) &&
            <p>{dinero(item.importe_centavos)}</p>}
        </li>)}</ol>}
        {detalle.puede_resolver && detalle.estado_solicitud === 'PENDIENTE' && !evento && <div className="flex flex-wrap gap-2">
          {['autorizar', 'rechazar'].map(accion => <button type="button" key={accion} className={boton}
            onClick={() => setEvento({ accion, nota: '' })}>{accionesPago[accion]}</button>)}
        </div>}
        {detalle.puede_solicitar_resolucion && detalle.finanzas?.tratamientos_disponibles?.length > 0 && !evento &&
          <button type="button" className={boton} onClick={() =>
            setEvento({ accion: 'solicitar_finanzas', nota: '', importe: '', tratamiento: '' })}>Resolver situación financiera</button>}
        {!evento && detalle.finanzas?.solicitudes?.map(solicitud => <div key={solicitud.tipo} className="flex flex-wrap items-center gap-2 text-sm">
          <span>{tratamientos[solicitud.tipo]} · Pendiente de autorización
            {solicitud.importe_centavos > 0 ? ' · ' + dinero(solicitud.importe_centavos) : ''}</span>
          {solicitud.puede_autorizar && <button type="button" className={boton}
            onClick={() => setEvento({ accion: 'autorizar_finanzas', nota: '', tratamiento: solicitud.tipo })}>Revisar resolución</button>}
        </div>)}
        {facultades.devolver && detalle.devolucion_autorizada_centavos > 0 && detalle.situacion_efectivo === 'PENDIENTE' && !evento &&
          (controlCaja ? <button type="button" className={boton}
            onClick={() => setEvento({ accion: 'devolver', nota: '', motivo: '' })}>{accionesPago.devolver}</button> :
            <p className="text-sm">La devolución de efectivo requiere Control de caja habilitado.</p>)}
        {facultades.devolver && detalle.devolucion_autorizada_centavos > 0 && detalle.situacion_bancaria === 'PENDIENTE' && !evento &&
          <button type="button" className={boton} onClick={() => setEvento({ accion: 'devolver_banco', nota: '', referencia: '' })}>{accionesPago.devolver_banco}</button>}
        {area.puede_operar !== false && detalle.estado === 'CANCELADO' && !detalle.reemplazado_por && !evento &&
          (!detalle.finanzas?.pendiente_centavos || detalle.finanzas?.autorizado_reaplicar_centavos > 0) &&
          <button type="button" className={boton} onClick={() => {
            setReemplazo({ id: recibo.id, folio: recibo.folio, medio: recibo.medio,
              alumnoId: detalle.alumno_id, saldo: detalle.finanzas?.autorizado_reaplicar_centavos });
            setRecibo(null); setAlumno(null); setConceptoId(''); setRecibido('');
            setObservacionRecibo(''); resetBeneficio(); setVista('pago');
          }}>Emitir recibo corregido</button>}
        {evento && <form noValidate autoComplete={evento.accion === 'autorizar_en_caja' ? 'off' : undefined} onSubmit={guardarEvento} className="space-y-3">
          <h4 className="font-semibold">{accionesPago[evento.accion] ?? (evento.accion === 'solicitar_finanzas' ?
            'Resolver situación financiera' : 'Autorizar resolución financiera')}</h4>
          {evento.accion === 'solicitar_finanzas' && <>
            <label className="block">Tratamiento<select className="input-dark" value={evento.tratamiento}
              onChange={e => setEvento({ ...evento, tratamiento: e.target.value, importe: '' })}>
              <option value="">Selecciona un tratamiento</option>
              {detalle.finanzas.tratamientos_disponibles.map(tipo => <option key={tipo} value={tipo}>{tratamientos[tipo]}</option>)}
            </select></label>
            {evento.tratamiento && evento.tratamiento !== 'RECTIFICACION' && <label className="block">
              Importe (hasta {dinero(detalle.finanzas.disponible_centavos)})
              <input className="input-dark" inputMode="decimal" value={evento.importe}
                onChange={e => setEvento({ ...evento, importe: e.target.value })} />
            </label>}
          </>}
          {evento.accion === 'autorizar_finanzas' && <p>{tratamientos[evento.tratamiento]}</p>}
          {evento.accion === 'solicitar' && <div className={'rounded-lg p-3 ' + tonal}>
            <p className="font-semibold">{recibo.folio} · {recibo.concepto}</p>
            <p>{estiloNombre(recibo.alumno || '')}</p>
            <p>{dinero(recibo.importe_centavos)} · {medios[recibo.medio]}</p>
            <p className="text-sm">Otra persona con permiso autorizará la cancelación. El recibo conservará su folio y cualquier devolución se registra por separado.</p>
          </div>}
          {evento.accion === 'autorizar_ajuste' && <label>Importe a devolver (hasta {dinero(recibo.importe_centavos)} o 0 si no corresponde)
            <input className="input-dark" inputMode="decimal" value={evento.importe}
              onChange={e => setEvento({ ...evento, importe: e.target.value })} />
          </label>}
          {evento.accion === 'autorizar_en_caja' && <>
            <p className="font-semibold">{recibo.folio} · {recibo.concepto} · {dinero(recibo.importe_centavos)}</p>
            <p className="text-sm">La persona responsable debe introducir personalmente su PIN. La sesión de caja seguirá activa.</p>
            <label className="block">PIN de autorización
              <input type="password" name="pin" inputMode="numeric" maxLength={16} className="input-dark mt-1" required autoFocus autoComplete="off" />
            </label>
          </>}
          {evento.accion === 'devolver' && <p>Confirma que entregaste {dinero(detalle.devolucion_autorizada_centavos)} desde tu turno abierto.</p>}
          {evento.accion === 'devolver_banco' && <label>Referencia de la devolución bancaria de {dinero(detalle.devolucion_autorizada_centavos)}
            <input className="input-dark" maxLength={120} value={evento.referencia}
              onChange={e => setEvento({ ...evento, referencia: e.target.value })} />
          </label>}
          {evento.accion === 'solicitar' && <label>Motivo<select className="input-dark" value={evento.motivo}
            onChange={e => setEvento({ ...evento, motivo: e.target.value })}>
            <option value="">Selecciona un motivo</option>
            {Object.entries(motivosCancelacion).map(([clave, texto]) => <option key={clave} value={clave}>{texto}</option>)}
          </select></label>}
          {requiereRecepcion && <fieldset className="space-y-2">
            <legend className="font-semibold">{recibo.medio === 'EFECTIVO' ? '¿Se recibió el efectivo?' :
              recibo.medio === 'TRANSFERENCIA' ? '¿Se recibió la transferencia?' : '¿Se recibió el pago?'}</legend>
            {[['SI', 'Sí, se recibió'], ['NO', 'No, fue un error de registro']].map(([valor, texto]) =>
              <label className="flex items-center gap-2" key={valor}><input type="radio" name="recepcion" required
                checked={evento.recepcion === valor} onChange={() => setEvento({ ...evento, recepcion: valor })} />{texto}</label>)}
            {evento.recepcion && <p className="rounded-lg bg-amber-500/10 p-2 text-sm text-[color:var(--accent-warning-ui)]">
              {evento.recepcion === 'NO' ? 'Se registrará una incidencia para Finanzas, sin devolución.' :
                'Finanzas debe determinar el tratamiento del dinero. La solicitud no genera una devolución.'}
            </p>}
          </fieldset>}
          {evento.accion !== 'autorizar_en_caja' && <label>{evento.accion === 'anotar' ? 'Anotación' : 'Justificación'}<textarea autoFocus className="input-dark" maxLength={500}
            value={evento.nota} onChange={e => setEvento({ ...evento, nota: e.target.value })} /></label>}
          {evento.accion !== 'autorizar_en_caja' && (!evento.nota.trim() || (evento.accion === 'solicitar' && !evento.motivo)) &&
            <p className="text-sm">Completa {evento.accion === 'solicitar' && !evento.motivo ? 'el motivo' : 'el campo de texto'} para continuar.</p>}
          <button className={['autorizar', 'autorizar_en_caja'].includes(evento.accion) ? boton + ' bg-red-700 text-white' : botonPrincipal}
            disabled={ocupado || eventoIncompleto}>
            {accionesPago[evento.accion] ?? (evento.accion === 'solicitar_finanzas' ? 'Enviar solicitud' : 'Autorizar resolución')}
          </button>
          <button type="button" className={boton} disabled={ocupado} onClick={() => setEvento(null)}>Volver al detalle</button>
        </form>}
      </section>}
    </PanelLateral>}
    {recibo && vista === 'pago' && <div ref={reciboRef} tabIndex={-1} role="region" aria-label="Confirmación del cobro">
      <Recibo key={recibo.id} recibo={recibo} descargar={obtenerRecibo} imprimir={imprimirRecibo} ocupado={ocupado}
        iniciarOtro={iniciarOtroPago} irAlHistorial={consultarReciboEnHistorial} />
    </div>}
  </div>;
}

export default function Cobranza() {
  const { usuario } = useAuth();
  const { periodos, periodo } = usePeriodo();
  const [parametros] = useSearchParams();
  const departamentoInicial = parametros.get('departamento');
  const [areas, setAreas] = useState(null);
  const [areaId, setAreaId] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    let activa = true;
    api.get('/cobranza').then(({ data }) => {
      if (activa) {
        setAreas(data);
        setAreaId(data.some(item => String(item.id) === departamentoInicial) ? departamentoInicial : String(data[0]?.id || ''));
      }
    }).catch(() => { if (activa) setError(true); });
    return () => { activa = false; };
  }, [departamentoInicial]);
  const area = areas?.find(item => String(item.id) === areaId);
  const destino = parametros.get('vista');
  const vistas = {
    pago: area?.puede_operar !== false,
    caja: area?.control_caja && (area?.puede_operar !== false || area?.puede_consultar === true),
    historial: area?.puede_consultar !== false,
    reportes: area?.puede_consultar !== false,
    cancelaciones: true,
    tabulador: area?.gestionar,
  };
  const vistaInicial = Object.hasOwn(vistas, destino) && vistas[destino] ? destino :
    vistas.pago ? 'pago' : vistas.historial ? 'historial' : 'cancelaciones';
  const rangoInicial = vistaInicial === 'historial' && parametros.get('rango') === 'hoy' ? 'hoy' : '';
  return <AdminLayout>
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Cobranza</h1>
      {error && <p role="alert">No se pudo cargar Finanzas.</p>}
      {!error && !areas && <p>Cargando Finanzas…</p>}
      {areas?.length === 0 && <p>No tienes un departamento de Finanzas habilitado para cobranza.</p>}
      {areas?.length > 1 && <label>Departamento<select className="input-dark mt-1" value={areaId} onChange={e => setAreaId(e.target.value)}>
        {areas.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
      </select></label>}
      {area && usuario && <Caja key={usuario.id + ':' + area.id + ':' + vistaInicial + ':' + rangoInicial}
        area={area} usuarioId={usuario.id} responsable={usuario.nombre} periodos={periodos} periodoSeleccionado={periodo?.clave}
        vistaInicial={vistaInicial} rangoInicial={rangoInicial} />}
    </div>
  </AdminLayout>;
}
