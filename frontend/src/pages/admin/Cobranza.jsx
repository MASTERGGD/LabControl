import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import AdminLayout from '../../components/AdminLayout';
import api from '../../hooks/useApi';

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const dinero = centavos => pesos.format(centavos / 100);
const fecha = valor => new Date(valor).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' });
const medios = { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia', TARJETA: 'Tarjeta' };
const boton = 'rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50';
const botonPrincipal = boton + ' bg-emerald-700 text-white';
const panel = 'space-y-4 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-5';
const conceptoNuevo = { id: null, nombre: '', precio: '', activo: true, origen_departamento_id: '' };
const filtrosVacios = { q: '', desde: '', hasta: '' };

function leerOperacion(clave) {
  try { return JSON.parse(sessionStorage.getItem(clave) || 'null'); }
  catch { return null; }
}

function aCentavos(valor) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(valor)) return 0;
  const [pesos, fraccion = ''] = valor.split('.');
  return Number(pesos) * 100 + Number(fraccion.padEnd(2, '0'));
}

function Recibo({ recibo, descargar, ocupado }) {
  const [formato, setFormato] = useState('a4-horizontal');
  return <section className={panel} aria-label="Recibo de pago">
    <article className="space-y-3">
      <h2 className="text-lg font-bold">UTECAN · Recibo interno</h2>
      <p className="font-semibold">{recibo.folio} · {fecha(recibo.fecha)}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
        <dt>Alumno</dt><dd>{recibo.alumno} · {recibo.matricula}</dd>
        <dt>Periodo del alumno</dt><dd>{recibo.periodo}</dd>
        <dt>Concepto</dt><dd>{recibo.concepto}</dd>
        <dt>Total pagado</dt><dd className="font-semibold">{dinero(recibo.importe_centavos)} MXN</dd>
        <dt>Medio</dt><dd>{medios[recibo.medio]}</dd>
        {recibo.referencia && <><dt>Referencia</dt><dd>{recibo.referencia}</dd></>}
        {recibo.medio === 'EFECTIVO' && <>
          <dt>Efectivo recibido</dt><dd>{dinero(recibo.recibido_centavos)}</dd>
          <dt>Cambio</dt><dd>{dinero(recibo.cambio_centavos)}</dd>
        </>}
        <dt>Registró</dt><dd>{recibo.cajero}</dd>
      </dl>
    </article>
    <div className="flex flex-wrap items-end gap-3">
      <label>Formato del PDF
        <select className="input-dark mt-1" value={formato} onChange={e => setFormato(e.target.value)}>
          <option value="a4-horizontal">A4 horizontal</option>
          <option value="media-carta">Media carta horizontal</option>
          <option value="a4-individual">A4 vertical · un recibo</option>
          <option value="a4-doble">A4 vertical · original y copia</option>
        </select>
      </label>
      <button type="button" className={boton} disabled={ocupado} onClick={() => descargar(recibo, formato)}>Descargar recibo PDF</button>
    </div>
  </section>;
}

function Caja({ area, usuarioId }) {
  const base = '/cobranza/' + area.id;
  const claveOperacion = `siga:cobranza:${usuarioId}:${area.id}`;
  const [vista, setVista] = useState('pago');
  const [conceptos, setConceptos] = useState([]);
  const [departamentos, setDepartamentos] = useState(null);
  const [edicion, setEdicion] = useState(conceptoNuevo);
  const [busqueda, setBusqueda] = useState('');
  const [resultado, setResultado] = useState(null);
  const [alumno, setAlumno] = useState(null);
  const [conceptoId, setConceptoId] = useState('');
  const [recibido, setRecibido] = useState('');
  const [operacion, setOperacion] = useState(() => leerOperacion(claveOperacion));
  const [recibo, setRecibo] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [siguiente, setSiguiente] = useState(null);
  const [filtros, setFiltros] = useState(filtrosVacios);
  const [filtrosAplicados, setFiltrosAplicados] = useState(filtrosVacios);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enCurso = useRef(false);
  const concepto = conceptos.find(c => String(c.id) === conceptoId && c.activo);
  const importe = concepto?.importe_centavos || 0;
  const diferencia = aCentavos(recibido) - importe;
  const puedeCobrar = alumno && concepto && diferencia >= 0;
  const termino = busqueda.trim();
  const coincidencias = resultado?.termino === termino ? resultado : null;

  useEffect(() => {
    let activa = true;
    api.get(base + '/conceptos').then(({ data }) => {
      if (activa) setConceptos(data);
    }).catch(() => {
      if (activa) setError('No se pudo cargar el tabulador.');
    });
    return () => { activa = false; };
  }, [base]);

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
    guardarOperacion(null);
    setRecibido('');
    setConceptoId('');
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

  const registrar = e => {
    e.preventDefault();
    if (!operacion && !puedeCobrar) return;
    ejecutar(async () => {
      const solicitud = operacion || {
        operacion: crypto.randomUUID(), alumno_id: alumno.id, concepto_id: concepto.id,
        importe_centavos: importe, medio: 'EFECTIVO', recibido_centavos: aCentavos(recibido),
      };
      guardarOperacion(solicitud);
      setRecibo(null);
      try {
        const { data } = await api.post(base + '/pagos', solicitud);
        mostrarRecibo(data);
      } catch (e) {
        if ([404, 409, 422].includes(e.response?.status)) {
          guardarOperacion(null);
          if (e.response.status === 409) {
            setConceptoId('');
            const { data } = await api.get(base + '/conceptos');
            setConceptos(data);
          }
        }
        throw e;
      }
    });
  };

  const guardarConcepto = e => {
    e.preventDefault();
    ejecutar(async () => {
      const data = { nombre: edicion.nombre.trim(), importe_centavos: aCentavos(edicion.precio), activo: edicion.activo };
      if (departamentos) data.origen_departamento_id = Number(edicion.origen_departamento_id) || null;
      if (edicion.id) await api.put(base + '/conceptos/' + edicion.id, data);
      else await api.post(base + '/conceptos', data);
      setEdicion(conceptoNuevo);
      const respuesta = await api.get(base + '/conceptos');
      setConceptos(respuesta.data);
    });
  };

  const cargarHistorial = (antes, criterios = filtrosAplicados) => ejecutar(async () => {
    const params = Object.fromEntries(Object.entries(criterios).filter(([, valor]) => valor));
    if (antes) params.antes = antes;
    const { data } = await api.get(base + '/pagos', { params });
    setFiltrosAplicados(criterios);
    setHistorial(prev => antes ? [...prev, ...data.recibos] : data.recibos);
    setSiguiente(data.siguiente);
  });

  const descargarRecibo = (pago, formato) => ejecutar(async () => {
    const { data } = await api.get(base + '/pagos/' + pago.id + '/recibo.pdf', { responseType: 'blob', params: { formato } });
    const url = URL.createObjectURL(data);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'Recibo_' + pago.folio + '.pdf';
    enlace.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  return <div className="space-y-5">
    <nav aria-label="Opciones de cobranza" className="flex flex-wrap gap-2">
      {Object.entries({ pago: 'Registrar pago', historial: 'Historial', ...(area.gestionar && { tabulador: 'Tabulador' }) })
        .map(([id, nombre]) => <button key={id} type="button" disabled={ocupado || !!operacion} aria-pressed={vista === id}
          className={vista === id ? botonPrincipal : boton} onClick={() => {
            setVista(id); setError(''); setRecibo(null);
            if (id === 'historial') cargarHistorial(null);
          }}>{nombre}</button>)}
    </nav>
    {error && <p role="alert" className="rounded-lg border border-red-500/30 p-3">{error}</p>}
    {vista === 'pago' && operacion && <section className={panel} aria-label="Cobro por recuperar">
      <h2 className="text-lg font-bold">Cobro por recuperar</h2>
      <p>Consulta si SIGA ya emitió el recibo antes de recibir efectivo otra vez.</p>
      <p>Total {dinero(operacion.importe_centavos)} · Efectivo recibido {dinero(operacion.recibido_centavos)}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={botonPrincipal} disabled={ocupado} onClick={recuperar}>Consultar cobro</button>
        <button type="button" className={boton} disabled={ocupado} onClick={registrar}>Reintentar el mismo cobro</button>
      </div>
    </section>}
    {vista === 'pago' && !operacion && <form onSubmit={registrar} className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
      <section className={panel}>
      {alumno ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
        <div>
          <p className="font-semibold">{alumno.nombre}</p>
          <p className="text-sm">{alumno.matricula} · {alumno.periodo}</p>
        </div>
        <button type="button" className={boton} disabled={ocupado || !!operacion}
          onClick={() => setAlumno(null)}>Cambiar alumno</button>
      </div> : <div className="space-y-2">
        <label className="block">Matrícula, nombre o apellidos
          <input className="input-dark mt-1" type="search" maxLength={120} disabled={ocupado || !!operacion} value={busqueda}
            onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
            onChange={e => {
              if (e.target.value.trim() !== termino) setResultado(null);
              setBusqueda(e.target.value);
            }} />
        </label>
        {termino && <p role="status" className="text-sm text-[color:var(--text-secondary)]">
          {!coincidencias ? 'Buscando alumnos…'
            : coincidencias.error ? 'No se pudo buscar. Modifica el texto para volver a intentar.'
              : !coincidencias.alumnos.length ? 'No se encontraron alumnos.'
                : coincidencias.alumnos.length === 25 ? 'Se muestran hasta 25 resultados. Escribe más para precisar la búsqueda.'
                  : 'Selecciona un alumno de la lista.'}
        </p>}
        {!!coincidencias?.alumnos?.length && <ul aria-label="Coincidencias de alumnos"
          className="max-h-64 divide-y overflow-y-auto rounded-lg border border-[var(--surface-border)]">
          {coincidencias.alumnos.map(a => <li key={a.id}>
            <button type="button" className="block w-full px-3 py-2 text-left hover:bg-emerald-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
              onClick={() => setAlumno(a)}>
              <span className="block font-semibold">{a.nombre}</span>
              <span className="block text-sm text-[color:var(--text-secondary)]">{a.matricula} · {a.periodo}</span>
            </button>
          </li>)}
        </ul>}
      </div>}
        <fieldset disabled={ocupado}>
          <label>Concepto<select className="input-dark mt-1" value={conceptoId} onChange={e => setConceptoId(e.target.value)} required>
            <option value="">Selecciona un concepto</option>
            {conceptos.filter(c => c.activo).map(c => <option key={c.id} value={c.id}>{c.nombre} · {dinero(c.importe_centavos)}</option>)}
          </select></label>
        </fieldset>
      </section>
      <section className={panel} aria-label="Resumen del cobro">
        <h2 className="text-lg font-bold">Pago en efectivo</h2>
        <div className="rounded-lg bg-emerald-500/10 p-3">
          <p className="text-sm">Total a cobrar</p>
          <p className="text-2xl font-bold tabular-nums">{dinero(importe)}</p>
        </div>
        <label className="block">Efectivo recibido
          <input className="input-dark mt-1" type="number" min="0.01" max="1000000" step="0.01" required disabled={ocupado}
            value={recibido} onChange={e => setRecibido(e.target.value)} />
        </label>
        <button type="button" className={boton} disabled={!concepto || ocupado}
          onClick={() => setRecibido((importe / 100).toFixed(2))}>Importe exacto</button>
        {concepto && recibido && <p role="status" className="font-semibold tabular-nums">
          {diferencia >= 0 ? 'Cambio a entregar ' + dinero(diferencia) : 'Faltan ' + dinero(-diferencia)}
        </p>}
        <button className={botonPrincipal + ' w-full'} disabled={ocupado || !puedeCobrar}>Confirmar pago y emitir recibo</button>
      </section>
    </form>}
    {vista === 'tabulador' && <section className={panel}>
      <h2 className="text-lg font-bold">Tabulador de servicios</h2>
      <form onSubmit={guardarConcepto} className="flex flex-wrap items-end gap-3">
        <label className="grow">Concepto<input className="input-dark mt-1" required maxLength={150} value={edicion.nombre} onChange={e => setEdicion({ ...edicion, nombre: e.target.value })} /></label>
        <label>Importe (MXN)<input className="input-dark mt-1" type="number" required min="0.01" max="1000000" step="0.01" value={edicion.precio} onChange={e => setEdicion({ ...edicion, precio: e.target.value })} /></label>
        <label>Área que presta el servicio
          <select className="input-dark mt-1" disabled={!departamentos} value={edicion.origen_departamento_id ?? ''}
            onChange={e => setEdicion({ ...edicion, origen_departamento_id: e.target.value })}>
            <option value="">Sin asignar</option>
            {edicion.origen_departamento_id && !departamentos?.some(d => String(d.id) === String(edicion.origen_departamento_id))
              && <option value={edicion.origen_departamento_id}>Área anterior</option>}
            {departamentos?.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 py-2"><input type="checkbox" checked={edicion.activo} onChange={e => setEdicion({ ...edicion, activo: e.target.checked })} />Activo</label>
        <button className={botonPrincipal} disabled={ocupado}>{edicion.id ? 'Guardar cambios' : 'Agregar concepto'}</button>
        {edicion.id && <button type="button" className={boton} onClick={() => setEdicion(conceptoNuevo)}>Cancelar edición</button>}
      </form>
      <ul className="divide-y divide-[var(--surface-border)]">
        {conceptos.map(c => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span>{c.nombre} · {dinero(c.importe_centavos)}{!c.activo && ' · Inactivo'}</span>
          <button type="button" className={boton} onClick={() => setEdicion({ ...c, precio: (c.importe_centavos / 100).toFixed(2) })}>Editar</button>
        </li>)}
      </ul>
    </section>}
    {vista === 'historial' && <section className={panel}>
      <h2 className="text-lg font-bold">Recibos emitidos</h2>
      <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); cargarHistorial(null, filtros); }}>
        <label className="min-w-52 flex-1">Folio, matrícula o alumno
          <input type="search" className="input-dark mt-1" maxLength={120} value={filtros.q}
            onChange={e => setFiltros({ ...filtros, q: e.target.value })} />
        </label>
        {['desde', 'hasta'].map(campo => <label key={campo}>{campo === 'desde' ? 'Desde' : 'Hasta'}
          <input type="date" className="input-dark mt-1" value={filtros[campo]}
            onChange={e => setFiltros({ ...filtros, [campo]: e.target.value })} />
        </label>)}
        <button className={boton} disabled={ocupado}>Buscar recibos</button>
      </form>
      {!historial.length && !ocupado && !error && <p>No hay recibos con estos filtros.</p>}
      {!!historial.length && <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b">{['Folio y fecha', 'Alumno', 'Servicio', 'Total', 'Recibo'].map(titulo =>
            <th key={titulo} scope="col" className="p-2">{titulo}</th>)}</tr></thead>
          <tbody>{historial.map(p => <tr key={p.folio} className="border-b">
            <td className="p-2"><strong>{p.folio}</strong><br />{fecha(p.fecha)}</td>
            <td className="p-2">{p.alumno}<br />{p.matricula}</td>
            <td className="p-2">{p.concepto}<br />{[p.origen_departamento, medios[p.medio]].filter(Boolean).join(' · ')}</td>
            <td className="p-2 tabular-nums">{dinero(p.importe_centavos)}</td>
            <td className="p-2"><button type="button" className={boton} onClick={() => setRecibo(p)}>Ver recibo</button></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {siguiente && <button type="button" className={boton} disabled={ocupado} onClick={() => cargarHistorial(siguiente)}>Ver más</button>}
    </section>}
    {recibo && <Recibo recibo={recibo} descargar={descargarRecibo} ocupado={ocupado} />}
  </div>;
}

export default function Cobranza() {
  const { usuario } = useAuth();
  const [areas, setAreas] = useState(null);
  const [areaId, setAreaId] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    let activa = true;
    api.get('/cobranza').then(({ data }) => {
      if (activa) { setAreas(data); setAreaId(String(data[0]?.id || '')); }
    }).catch(() => { if (activa) setError(true); });
    return () => { activa = false; };
  }, []);
  const area = areas?.find(item => String(item.id) === areaId);
  return <AdminLayout>
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Cobranza</h1>
      {error && <p role="alert">No se pudo cargar Finanzas.</p>}
      {!error && !areas && <p>Cargando Finanzas…</p>}
      {areas?.length === 0 && <p>No tienes un departamento de Finanzas habilitado para cobranza.</p>}
      {areas?.length > 1 && <label>Departamento<select className="input-dark mt-1" value={areaId} onChange={e => setAreaId(e.target.value)}>
        {areas.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
      </select></label>}
      {area && usuario && <Caja key={usuario.id + ':' + area.id} area={area} usuarioId={usuario.id} />}
    </div>
  </AdminLayout>;
}
