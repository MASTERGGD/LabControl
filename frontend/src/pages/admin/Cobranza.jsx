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

function Tabulador({ base, conceptos, departamentos, actualizar }) {
  const [busqueda, setBusqueda] = useState('');
  const [area, setArea] = useState('');
  const [estado, setEstado] = useState('');
  const [edicion, setEdicion] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const dialogo = useRef(null);
  const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Mexico_City' }).format(new Date());
  const texto = busqueda.trim().toLocaleLowerCase('es-MX');
  const visibles = conceptos.filter(c =>
    [c.clave, c.nombre].some(valor => valor?.toLocaleLowerCase('es-MX').includes(texto)) &&
    (!area || String(c.origen_departamento_id ?? 'sin-area') === area) &&
    (!estado || c.activo === (estado === 'activo'))
  );
  const empezar = (modo, concepto) => {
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
      const { data } = await api.get(ruta);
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
      <button type="button" className={botonPrincipal} onClick={() => empezar('nuevo')}>Nuevo concepto</button>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      {[
        ['Conceptos registrados', conceptos.length],
        ['Conceptos activos', conceptos.filter(c => c.activo).length],
        ['Áreas vinculadas', new Set(conceptos.map(c => c.origen_departamento_id).filter(Boolean)).size],
      ].map(([nombre, valor]) => <div key={nombre} className="rounded-lg border p-3">
        <p className="text-sm text-[color:var(--text-secondary)]">{nombre}</p>
        <p className="text-xl font-bold tabular-nums">{valor}</p>
      </div>)}
    </div>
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
    {confirmacion && <p role="status">{confirmacion}</p>}
    {!visibles.length ? <p>No hay conceptos con estos filtros.</p> : <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b">
          {['Clave y concepto', 'Área responsable', 'Tarifa vigente', 'Estado', 'Acciones'].map(t =>
            <th key={t} scope="col" className="p-2">{t}</th>)}
        </tr></thead>
        <tbody>{visibles.map(c => <tr key={c.id} className="border-b align-top">
          <td className="p-2"><p className="text-xs text-[color:var(--text-secondary)]">{c.clave || 'Sin clave'}</p>
            <p className="font-semibold">{c.nombre}</p>{c.categoria && <p>{c.categoria}</p>}</td>
          <td className="p-2">{c.origen_departamento || 'Sin asignar'}</td>
          <td className="p-2 tabular-nums">{c.importe_centavos == null ? 'Sin tarifa vigente' : dinero(c.importe_centavos)}
            {(c.tarifas?.length > 0 || c.tarifa_anterior_centavos != null) && <details className="mt-1">
              <summary className="cursor-pointer text-xs">Historial de tarifas</summary>
              <ul className="mt-1 space-y-1 text-xs">
                {c.tarifa_anterior_centavos != null && <li>Tarifa anterior al historial · {dinero(c.tarifa_anterior_centavos)}</li>}
                {c.tarifas?.map(t => <li key={t.id}>{t.inicio} a {t.fin || 'sin fecha final'} · {dinero(t.importe_centavos)}</li>)}
              </ul>
            </details>}
          </td>
          <td className="p-2">{c.activo ? 'Activo' : 'Inactivo'}</td>
          <td className="p-2"><div className="flex flex-wrap gap-2">
            <button type="button" className={boton} onClick={() => empezar('editar', c)}>Editar</button>
            <button type="button" className={boton} onClick={() => empezar('tarifa', c)}>Nueva tarifa</button>
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>}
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

function Caja({ area, usuarioId }) {
  const base = '/cobranza/' + area.id;
  const claveOperacion = `siga:cobranza:${usuarioId}:${area.id}`;
  const [vista, setVista] = useState('pago');
  const [conceptos, setConceptos] = useState([]);
  const [departamentos, setDepartamentos] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [resultado, setResultado] = useState(null);
  const [alumno, setAlumno] = useState(null);
  const [conceptoId, setConceptoId] = useState('');
  const [recibido, setRecibido] = useState('');
  const [operacion, setOperacion] = useState(() => leerOperacion(claveOperacion));
  const [recibo, setRecibo] = useState(null);
  const reciboRef = useRef(null);
  const [historial, setHistorial] = useState([]);
  const [siguiente, setSiguiente] = useState(null);
  const [filtros, setFiltros] = useState(filtrosVacios);
  const [filtrosAplicados, setFiltrosAplicados] = useState(filtrosVacios);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enCurso = useRef(false);
  const concepto = conceptos.find(c => String(c.id) === conceptoId && c.activo && c.importe_centavos != null);
  const importe = concepto?.importe_centavos || 0;
  const diferencia = aCentavos(recibido) - importe;
  const puedeCobrar = alumno && concepto && diferencia >= 0;
  const termino = busqueda.trim();
  const coincidencias = resultado?.termino === termino ? resultado : null;

  useEffect(() => {
    if (recibo) reciboRef.current?.scrollIntoView?.({ block: 'start' });
  }, [recibo]);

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
      <h2 className="text-lg font-bold">Identificación del estudiante</h2>
      {alumno ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
        <div>
          <p className="font-semibold">{alumno.nombre}</p>
          <p className="text-sm">{alumno.matricula} · {alumno.periodo}</p>
          {alumno.programa && <p className="mt-2 text-sm">{alumno.programa}</p>}
          <p className="text-sm">{[alumno.grupo && [alumno.cuatrimestre && alumno.cuatrimestre + '°', alumno.grupo].filter(Boolean).join(' '),
            alumno.activo == null ? null : alumno.activo ? 'Activo' : 'Inactivo'].filter(Boolean).join(' · ')}</p>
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
        <fieldset disabled={ocupado} className="space-y-2">
          <label>Concepto<select className="input-dark mt-1" value={conceptoId} onChange={e => setConceptoId(e.target.value)} required>
            <option value="">Selecciona un concepto</option>
            {conceptos.filter(c => c.activo && c.importe_centavos != null).map(c => <option key={c.id} value={c.id}>{c.nombre} · {dinero(c.importe_centavos)}</option>)}
          </select></label>
          {concepto && <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            {concepto.clave && <><dt>Clave</dt><dd>{concepto.clave}</dd></>}
            {concepto.origen_departamento && <><dt>Área responsable</dt><dd>{concepto.origen_departamento}</dd></>}
            <dt>Tarifa vigente</dt><dd className="font-semibold">{dinero(importe)}</dd>
          </dl>}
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
        <div className="grid grid-cols-2 gap-2">
          {[100, 200, 500, 1000].map(valor => <button key={valor} type="button" className={boton} disabled={!concepto || ocupado}
            onClick={() => setRecibido(String(valor))}>{dinero(valor * 100)}</button>)}
        </div>
        {concepto && recibido && <p role="status" className="font-semibold tabular-nums">
          {diferencia >= 0 ? 'Cambio a entregar ' + dinero(diferencia) : 'Faltan ' + dinero(-diferencia)}
        </p>}
        <button className={botonPrincipal + ' w-full'} disabled={ocupado || !puedeCobrar}>Confirmar pago y emitir recibo</button>
      </section>
    </form>}
    {vista === 'tabulador' && <Tabulador base={base} conceptos={conceptos} departamentos={departamentos} actualizar={setConceptos} />}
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
    {recibo && <div ref={reciboRef} className="scroll-mt-4">
      <Recibo key={recibo.id} recibo={recibo} descargar={descargarRecibo} ocupado={ocupado} />
    </div>}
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
