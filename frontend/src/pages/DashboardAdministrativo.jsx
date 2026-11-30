import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import { useAuth } from '../context/AuthContext';
import { usePeriodo } from '../context/PeriodoContext';
import usePermission from '../hooks/usePermission';
import api from '../hooks/useApi';
import { dinero, estiloNombre, fecha } from '../utils/presentacionSiga';
import { ModalPermisosComunicados } from './admin/Departamentos';

const contorno = 'rounded-2xl border border-[var(--surface-border)] p-4';
const tarjeta = contorno + ' bg-[var(--surface-panel)]';
const secundario = 'text-sm text-[color:var(--text-secondary)]';
const historial = '/admin/cobranza?vista=historial';
const inventario = '/admin/inventario';

function Herramienta({ titulo, detalle, to, onClick, principal }) {
  const clase = contorno + ' flex items-center justify-between gap-4 text-left transition-colors hover:border-emerald-500 ' +
    (principal ? 'bg-emerald-700 text-[#fff] hover:bg-emerald-800' : 'bg-[var(--surface-panel)] hover:bg-emerald-500/5');
  const contenido = <>
    <span><span className="block font-semibold">{titulo}</span>
      <span className={'mt-1 block ' + (principal ? 'text-sm text-emerald-50' : secundario)}>{detalle}</span></span>
    <span aria-hidden="true">→</span>
  </>;
  return to ? <Link to={to} className={clase}>{contenido}</Link>
    : <button type="button" className={clase} onClick={onClick}>{contenido}</button>;
}

function ActividadCobranza({ usuarioId, departamentoId }) {
  const [resultado, setResultado] = useState(null);
  useEffect(() => {
    let vigente = true;
    async function cargar() {
      try {
        const { data: areas } = await api.get('/cobranza');
        const area = areas.find(item => String(item.id) === String(departamentoId));
        if (!vigente) return;
        if (!area) { setResultado({ sinAcceso: true }); return; }
        const { data } = await api.get('/cobranza/' + area.id + '/pagos', { params: { rango: 'hoy' } });
        if (vigente) setResultado({ ...data, delDepartamento: area.gestionar });
      } catch {
        if (vigente) setResultado({ error: true });
      }
    }
    cargar();
    return () => { vigente = false; };
  }, [usuarioId, departamentoId]);

  if (resultado?.sinAcceso) return null;
  return <section aria-labelledby="actividad-cobranza" className={tarjeta + ' space-y-3'}>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="actividad-cobranza" className="font-semibold">{resultado?.delDepartamento ? 'Cobranza del departamento' : 'Mi actividad de cobranza'}</h2>
      <Link to={historial} className="text-sm font-semibold text-[color:var(--accent-success-ui)]">Ver historial</Link>
    </header>
    {!resultado && <p role="status" className={secundario}>Consultando operaciones de hoy…</p>}
    {resultado?.error && <p role="status" className={secundario}>No se pudo consultar la actividad de hoy.</p>}
    {resultado?.resumen && <>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-emerald-500/10 p-3">
          <dt className={secundario}>{resultado.delDepartamento ? 'Cobros del departamento hoy' : 'Mis cobros de hoy'}</dt>
          <dd className="text-2xl font-semibold tabular-nums">{dinero(resultado.resumen.importe_centavos)}</dd>
        </div>
        <div className="rounded-xl bg-emerald-500/10 p-3">
          <dt className={secundario}>{resultado.delDepartamento ? 'Recibos del departamento hoy' : 'Mis recibos de hoy'}</dt>
          <dd className="text-2xl font-semibold tabular-nums">{resultado.resumen.cantidad}</dd>
        </div>
      </dl>
      {resultado.recibos.length > 0 && <ul className="divide-y divide-[var(--surface-border)]">
        {resultado.recibos.slice(0, 3).map(pago => <li key={pago.id} className="flex justify-between gap-3 py-2 text-sm">
          <div><p className="font-medium">{pago.concepto}</p><p className={secundario}>{pago.folio} · {fecha(pago.fecha)}</p></div>
          <p className="text-right font-semibold tabular-nums">{dinero(pago.importe_centavos)}</p>
        </li>)}
      </ul>}
    </>}
  </section>;
}

export default function DashboardAdministrativo() {
  const { usuario } = useAuth();
  const { periodo } = usePeriodo();
  const { can } = usePermission();
  const [modalPermisos, setModalPermisos] = useState(false);

  return <AdminLayout>{({ itemsVisibles, pendientesComunicados }) => {
    const disponible = ruta => itemsVisibles.some(item => item.path === ruta);
    const cobranza = disponible('/admin/cobranza');
    const activos = disponible(inventario);
    const responsable = usuario?.responsable_departamento;
    const emitir = disponible('/admin/comunicados');
    return <div className="mx-auto max-w-6xl space-y-5 text-[color:var(--text-primary)]">
      <header className={tarjeta}>
        <p className={secundario}>{usuario?.departamento_nombre || 'Administración'}</p>
        <h1 className="text-2xl font-bold">Mi espacio de trabajo</h1>
        <p className="mt-2 font-medium">{estiloNombre(usuario?.nombre)}</p>
        <p className={secundario}>{[responsable ? 'Responsable del departamento' : 'Personal administrativo', periodo?.clave].filter(Boolean).join(' · ')}</p>
      </header>

      <section aria-labelledby="mis-herramientas" className="space-y-3">
        <h2 id="mis-herramientas" className="text-lg font-semibold">Mis herramientas</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {activos && can('inventario:validar') && <Herramienta titulo="Validaciones pendientes" detalle="Revisar activos pendientes en tu ámbito autorizado" to={inventario + '?estado_admin=BORRADOR'} principal={responsable} />}
          {cobranza && <Herramienta titulo="Registrar pago" detalle="Cobrar servicios universitarios en efectivo" to="/admin/cobranza" principal={!responsable} />}
          {cobranza && <Herramienta titulo="Historial de pagos" detalle={responsable ? 'Consultar los recibos del departamento' : 'Consultar tus recibos'} to={historial} />}
          {cobranza && responsable && <Herramienta titulo="Tabulador" detalle="Administrar conceptos y tarifas" to="/admin/cobranza?vista=tabulador" />}
          {activos && can('inventario:write') && <Herramienta titulo="Capturar activos" detalle="Registrar bienes en tu ámbito autorizado" to={inventario + '?nuevo=1'} principal={!cobranza && !can('inventario:validar')} />}
          {activos && <Herramienta titulo={usuario?.inventario_global ? 'Consultar inventario institucional' : 'Consultar activos'} detalle="Localizar bienes registrados" to={inventario} />}
          {responsable && <Herramienta titulo="Permisos del departamento" detalle="Gestionar las autorizaciones del personal" onClick={() => setModalPermisos(true)} />}
          {disponible('/servicios-escolares') && <Herramienta titulo="Servicios Escolares" detalle="Consultar las herramientas de gestión escolar" to="/servicios-escolares" />}
          {disponible('/division-carrera/materias') && <Herramienta titulo="Materias" detalle="Gestionar el catálogo académico" to="/division-carrera/materias" />}
        </div>
      </section>

      {cobranza && usuario?.departamento_id && <ActividadCobranza key={usuario.id + ':' + usuario.departamento_id}
        usuarioId={usuario.id} departamentoId={usuario.departamento_id} />}

      <div className="grid gap-3 lg:grid-cols-2">
        <section className={tarjeta + ' space-y-3'} aria-label="Comunicación institucional">
          <h2 className="font-semibold">Comunicación institucional</h2>
          {disponible('/comunicados') && <Herramienta titulo="Comunicados recibidos"
            detalle={pendientesComunicados ? pendientesComunicados + ' por leer' : 'Consultar avisos dirigidos a tu cuenta'} to="/comunicados" />}
          {emitir && <Herramienta titulo="Emitir comunicado" detalle="Crear un aviso oficial" to="/admin/comunicados?nuevo=1" />}
          {emitir && <Herramienta titulo="Gestionar comunicados" detalle="Revisar borradores y publicaciones" to="/admin/comunicados" />}
        </section>
        <section className={tarjeta + ' space-y-3'} aria-label="Recursos internos">
          <h2 className="font-semibold">Recursos internos</h2>
          {disponible('/espacios/apartar') && <Herramienta titulo="Solicitar sala o espacio" detalle="Reservar un espacio institucional" to="/espacios/apartar" />}
          {disponible('/espacios/mis-solicitudes') && <Herramienta titulo="Mis solicitudes de espacios" detalle="Consultar el estado de tus solicitudes" to="/espacios/mis-solicitudes" />}
          {disponible('/espacios/bandeja') && <Herramienta titulo="Bandeja de espacios" detalle="Atender solicitudes de espacios asignados" to="/espacios/bandeja" />}
        </section>
      </div>
      {modalPermisos && responsable && <ModalPermisosComunicados departamento={{
        id: usuario.departamento_id, nombre: usuario.departamento_nombre, clave: usuario.departamento_clave,
      }} onClose={() => setModalPermisos(false)} />}
    </div>;
  }}</AdminLayout>;
}
