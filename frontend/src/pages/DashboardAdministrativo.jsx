import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import { useAuth } from '../context/AuthContext';
import { IconoSiga } from '../components/IconoSiga';
import usePermission from '../hooks/usePermission';
import api from '../hooks/useApi';
import { dinero, estiloNombre, fecha } from '../utils/presentacionSiga';
import { ModalPermisosComunicados } from './admin/Departamentos';

const contorno = 'rounded-2xl border border-[var(--surface-border)] p-4';
const tarjeta = contorno + ' bg-[var(--surface-panel)]';
const secundario = 'text-sm text-[color:var(--text-secondary)]';
const historial = '/admin/cobranza?vista=historial';
const cancelacionesCobranza = '/admin/cobranza?vista=cancelaciones';
const inventario = '/admin/inventario';
const controlCaja = '/admin/cobranza?vista=caja';

function Herramienta({ titulo, detalle, to, onClick, principal, icono, fila }) {
  const base = 'flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';
  const estilo = fila ? 'px-2 py-2.5 hover:bg-emerald-500/5'
    : contorno + (principal ? ' sm:col-span-2 bg-emerald-700 text-[#fff] hover:bg-emerald-800' : ' bg-[var(--surface-panel)] hover:border-emerald-500');
  const clase = base + ' ' + estilo;
  const contenido = <>
    <span className="flex items-center gap-3">
      {icono && <span aria-hidden="true" className={'grid size-8 shrink-0 place-items-center rounded-lg ' +
        (principal ? 'bg-white/15' : 'bg-emerald-500/10 text-[color:var(--accent-success-ui)]')}>{icono}</span>}
      <span><span className="block font-semibold">{titulo}</span>
        <span className={'mt-0.5 block ' + (principal ? 'text-sm text-emerald-50' : secundario)}>{detalle}</span></span>
    </span>
    <span aria-hidden="true">›</span>
  </>;
  return to ? <Link to={to} className={clase}>{contenido}</Link>
    : <button type="button" className={clase} onClick={onClick}>{contenido}</button>;
}

function ActividadCobranza({ usuarioId, departamentoId, informarCaja }) {
  const [resultado, setResultado] = useState(null);
  useEffect(() => {
    let vigente = true;
    async function cargar() {
      try {
        const { data: areas } = await api.get('/cobranza');
        const area = areas.find(item => String(item.id) === String(departamentoId));
        if (!vigente) return;
        informarCaja(area?.control_caja && (area.puede_operar !== false || area.puede_consultar === true) ? departamentoId : null);
        if (!area) { setResultado({ sinAcceso: true }); return; }
        const base = '/cobranza/' + area.id;
        const [{ data }, caja, cancelaciones] = await Promise.all([
          area.puede_consultar === false ? { data: {} } : api.get(base + '/pagos', { params: { rango: 'hoy' } }),
          area.control_caja ? api.get(base + '/caja').then(res => res.data).catch(() => null) : null,
          area.puede_autorizar ? api.get(base + '/cancelaciones').then(res => res.data).catch(() => null) : null,
        ]);
        if (vigente) setResultado({ ...data, turno: caja?.turno, delDepartamento: data.alcance_departamental,
          puedeConsultar: area.puede_consultar !== false, pendientes: cancelaciones?.totales?.PENDIENTE });
      } catch {
        if (vigente) setResultado({ error: true });
      }
    }
    cargar();
    return () => { vigente = false; };
  }, [usuarioId, departamentoId, informarCaja]);

  if (resultado?.sinAcceso) return null;
  const historialHoy = historial + '&rango=hoy&departamento=' + encodeURIComponent(departamentoId);
  const cancelaciones = cancelacionesCobranza + '&departamento=' + encodeURIComponent(departamentoId);
  const recientes = (resultado?.recibos ?? []).slice(0, 3);
  const total = resultado?.resumen?.cantidad ?? 0;
  const ingresos = resultado?.ingresos;
  return <section aria-labelledby="actividad-cobranza" className="space-y-3">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="actividad-cobranza" className="font-semibold">{resultado?.delDepartamento ? 'Cobranza del departamento' : 'Mi actividad de cobranza'}</h2>
      {resultado?.puedeConsultar !== false && <Link to={historialHoy} className="text-sm font-semibold text-[color:var(--accent-success-ui)]">Ver historial de hoy</Link>}
    </header>
    {!resultado && <p role="status" className={secundario}>Consultando operaciones de hoy…</p>}
    {resultado?.error && <p role="status" className={secundario}>No se pudo consultar la actividad de hoy.</p>}
    {resultado?.turno && <div className={tarjeta + ' bg-emerald-500/5'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold">Mi turno de caja · {resultado.turno.folio}</h3>
        <Link to={controlCaja} className="text-sm font-semibold text-[color:var(--accent-success-ui)]">Consultar mi caja</Link>
      </div>
      <p className={secundario}>Caja principal · Apertura {fecha(resultado.turno.abierto_en)}</p>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
        <div><dt className={secundario}>Fondo inicial</dt><dd>{dinero(resultado.turno.fondo_centavos)}</dd></div>
        <div><dt className={secundario}>Cobros del turno</dt><dd>{dinero(resultado.turno.cobros_centavos)}</dd></div>
        <div><dt className={secundario}>Recibos del turno</dt><dd>{resultado.turno.recibos}</dd></div>
      </dl>
    </div>}
    {resultado?.resumen && <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-xl bg-emerald-500/10 p-3">
          <dt className={secundario + ' flex items-center gap-2'}><IconoSiga tipo="pago" />Ingresos recibidos de hoy</dt>
          <dd className="text-2xl font-semibold tabular-nums">{ingresos ? dinero(ingresos.bruto_centavos) : '—'}</dd>
        </div>
        <div className={tarjeta + ' !p-3'}>
          <dt className={secundario + ' flex items-center gap-2'}><IconoSiga tipo="recibo" />Operaciones de hoy</dt>
          <dd className="text-2xl font-semibold tabular-nums">{total}</dd>
        </div>
        {ingresos && [['Efectivo recibido', ingresos.efectivo_centavos, ingresos.operaciones_efectivo],
          ['Transferencias recibidas', ingresos.transferencias_centavos, ingresos.operaciones_transferencia]].map(([nombre, monto, cantidad]) =>
          <div key={nombre} className={tarjeta + ' !p-3'}>
            <dt className={secundario}>{nombre}</dt><dd className="text-xl font-semibold tabular-nums">{dinero(monto)}</dd>
            {cantidad != null && <dd className={secundario}>{cantidad} {cantidad === 1 ? 'operación' : 'operaciones'}</dd>}
          </div>)}
      </dl>}
    {resultado?.pendientes != null && <Link to={cancelaciones}
      className={'flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm ' + (resultado.pendientes > 0 ?
        'border-amber-500/30 bg-amber-500/10 text-[color:var(--accent-warning-ui)]' : 'border-[var(--surface-border)] bg-[var(--surface-panel)]')}>
      <span><strong className="block">Solicitudes de cancelación</strong>
        {resultado.pendientes ? resultado.pendientes + (resultado.pendientes === 1 ? ' solicitud pendiente' : ' solicitudes pendientes') : 'No hay solicitudes pendientes'}</span>
      <span aria-hidden="true">›</span>
    </Link>}
    {recientes.length > 0 && <section className={tarjeta + ' !py-2'} aria-labelledby="operaciones-recientes">
      <h3 id="operaciones-recientes" className="py-2 font-semibold">Últimas operaciones de hoy</h3>
      <ul className="divide-y divide-[var(--surface-border)] border-y border-[var(--surface-border)]">
        {recientes.map(pago => <li key={pago.id} className="flex justify-between gap-3 py-2 text-sm">
          <div><p className="font-medium">{pago.concepto}</p><p className={secundario}>{[
            pago.folio, fecha(pago.fecha), { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia', EXENTO: 'Exento', TARJETA: 'Tarjeta' }[pago.medio],
            { CANCELADO: 'Cancelado', CANCELACION_PENDIENTE: 'Cancelación pendiente' }[pago.estado],
          ].filter(Boolean).join(' · ')}</p></div>
          <p className="text-right font-semibold tabular-nums">{dinero(pago.importe_centavos)}</p>
        </li>)}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <span className={secundario}>Mostrando {recientes.length} de {total}</span>
        <Link to={historialHoy} className="font-semibold text-[color:var(--accent-success-ui)]">
          {total === 1 ? 'Ver la operación de hoy' : 'Ver las ' + total + ' operaciones de hoy'}
        </Link>
      </div>
    </section>}
  </section>;
}

export default function DashboardAdministrativo() {
  const { usuario } = useAuth();
  const { can } = usePermission();
  const [modalPermisos, setModalPermisos] = useState(false);
  const [departamentoConCaja, setDepartamentoConCaja] = useState(null);

  return <AdminLayout>{({ itemsVisibles, pendientesComunicados }) => {
    const acciones = new Map(itemsVisibles.map(item => [item.path, item]));
    const disponible = ruta => acciones.has(ruta);
    const iconoMenu = ruta => acciones.get(ruta)?.icon;
    const cobranza = disponible('/admin/cobranza');
    const activos = disponible(inventario);
    const responsable = usuario?.responsable_departamento;
    const emitir = disponible('/admin/comunicados');
    return <div className="mx-auto w-full max-w-[1440px] space-y-5 text-[color:var(--text-primary)]">
      <header className="space-y-1 border-b border-[var(--surface-border)] pb-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--accent-success-ui)]">{usuario?.departamento_nombre || 'Administración'}</p>
        <h1 className="text-2xl font-bold sm:text-3xl">Mi espacio de trabajo</h1>
        <p className={secundario}>{[estiloNombre(usuario?.nombre), responsable && 'Responsable del departamento'].filter(Boolean).join(' · ')}</p>
      </header>

      {cobranza && usuario?.departamento_id && <ActividadCobranza key={usuario.id + ':' + usuario.departamento_id}
        usuarioId={usuario.id} departamentoId={usuario.departamento_id} informarCaja={setDepartamentoConCaja} />}

      <section aria-labelledby="mis-herramientas" className="space-y-3">
        <h2 id="mis-herramientas" className="text-lg font-semibold">Mis herramientas</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {activos && can('inventario:validar') && <Herramienta icono={<IconoSiga tipo="activo" />} titulo="Validaciones pendientes" detalle="Revisar activos pendientes en tu ámbito autorizado" to={inventario + '?estado_admin=BORRADOR'} principal={responsable} />}
          {cobranza && can('cobranza:operar') && <Herramienta icono={<IconoSiga tipo="pago" />} titulo="Registrar pago" detalle="Efectivo o transferencia" to="/admin/cobranza" principal={!responsable} />}
          {cobranza && departamentoConCaja !== null && departamentoConCaja === usuario?.departamento_id &&
            <Herramienta icono={<IconoSiga tipo="pago" />} titulo="Control de caja" detalle="Consultar el estado y los cortes de caja" to={controlCaja} />}
          {cobranza && <Herramienta icono={<IconoSiga tipo="recibo" />} titulo="Historial de pagos" detalle={responsable ? 'Consultar los recibos del departamento' : 'Consultar tus recibos'} to={historial} />}
          {cobranza && responsable && <Herramienta icono={<IconoSiga tipo="servicio" />} titulo="Tabulador" detalle="Administrar conceptos y tarifas" to="/admin/cobranza?vista=tabulador" />}
          {activos && can('inventario:write') && <Herramienta icono={iconoMenu(inventario)} titulo="Capturar activos" detalle="Registrar bienes en tu ámbito autorizado" to={inventario + '?nuevo=1'} principal={!cobranza && !can('inventario:validar')} />}
          {activos && <Herramienta icono={iconoMenu(inventario)} titulo={usuario?.inventario_global ? 'Consultar inventario institucional' : 'Consultar activos'} detalle="Localizar bienes registrados" to={inventario} />}
          {responsable && <Herramienta icono={iconoMenu('/admin/departamentos')} titulo="Permisos del departamento" detalle="Gestionar las autorizaciones del personal" onClick={() => setModalPermisos(true)} />}
          {disponible('/servicios-escolares') && <Herramienta icono={iconoMenu('/servicios-escolares')} titulo="Servicios Escolares" detalle="Consultar las herramientas de gestión escolar" to="/servicios-escolares" />}
          {disponible('/division-carrera/materias') && <Herramienta icono={iconoMenu('/division-carrera/materias')} titulo="Materias" detalle="Gestionar el catálogo académico" to="/division-carrera/materias" />}
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className={tarjeta + ' space-y-3'} aria-label="Comunicación institucional">
          <h2 className="font-semibold">Comunicación institucional</h2>
          <div className="divide-y divide-[var(--surface-border)]">
          {disponible('/comunicados') && <Herramienta fila icono={iconoMenu('/comunicados')} titulo="Comunicados recibidos"
            detalle={pendientesComunicados ? pendientesComunicados + ' por leer' : 'Consultar avisos dirigidos a tu cuenta'} to="/comunicados" />}
          {emitir && <Herramienta fila icono={iconoMenu('/admin/comunicados')} titulo="Emitir comunicado" detalle="Crear un aviso oficial" to="/admin/comunicados?nuevo=1" />}
          {emitir && <Herramienta fila icono={<IconoSiga tipo="servicio" />} titulo="Gestionar comunicados" detalle="Revisar borradores y publicaciones" to="/admin/comunicados" />}
          </div>
        </section>
        <section className={tarjeta + ' space-y-3'} aria-label="Recursos internos">
          <h2 className="font-semibold">Recursos internos</h2>
          <div className="divide-y divide-[var(--surface-border)]">
          {disponible('/espacios/apartar') && <Herramienta fila icono={iconoMenu('/espacios/apartar')} titulo="Solicitar sala o espacio" detalle="Reservar un espacio institucional" to="/espacios/apartar" />}
          {disponible('/espacios/mis-solicitudes') && <Herramienta fila icono={iconoMenu('/espacios/mis-solicitudes')} titulo="Mis solicitudes de espacios" detalle="Consultar el estado de tus solicitudes" to="/espacios/mis-solicitudes" />}
          {disponible('/espacios/bandeja') && <Herramienta fila icono={iconoMenu('/espacios/bandeja')} titulo="Bandeja de espacios" detalle="Atender solicitudes de espacios asignados" to="/espacios/bandeja" />}
          </div>
        </section>
      </div>
      {modalPermisos && responsable && <ModalPermisosComunicados departamento={{
        id: usuario.departamento_id, nombre: usuario.departamento_nombre, clave: usuario.departamento_clave,
      }} onClose={() => setModalPermisos(false)} />}
    </div>;
  }}</AdminLayout>;
}
