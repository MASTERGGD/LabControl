import { useEffect, useState } from 'react';
import api from '../../hooks/useApi';
import ExportarConsultaCobranza from './ExportarConsultaCobranza';
import { todayISOInMexico } from '../../utils/timezone';

const boton = 'rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold';
const filtrosCatalogo = { administrar: true };
const consultarCatalogo = base => api.get(base + '/beneficios', { params: { ...filtrosCatalogo, exportable: true } });
const baseForm = () => ({ concepto_id: '', clave: '', nombre: '', porcentaje: '', variable: false,
  area_responsable: 'Servicios Escolares', requisitos: '', inicio: todayISOInMexico(), fin: '', activo: true });

export function puntosBase(valor) {
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(valor)) return null;
  const [entero, decimal = ''] = valor.split('.');
  const puntos = Number(entero) * 100 + Number(decimal.padEnd(2, '0'));
  return puntos >= 1 && puntos <= 10000 ? puntos : null;
}

export default function BeneficiosCobranza({ base, conceptos }) {
  const [beneficios, setBeneficios] = useState([]);
  const [version, setVersion] = useState(null);
  const [modelos, setModelos] = useState([]);
  const [formulario, setFormulario] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    let vigente = true;
    setVersion(null);
    consultarCatalogo(base).then(({ data }) => {
      if (vigente) {
        setBeneficios(data.registros ?? data);
        setVersion(data.version_consulta);
      }
    }).catch(() => { if (vigente) setError('No se pudo consultar el catálogo de beneficios.'); });
    api.get(base + '/beneficios/modelos').then(({ data }) => {
      if (vigente && Array.isArray(data)) setModelos(data);
    }).catch(() => {});
    return () => { vigente = false; };
  }, [base]);

  const guardar = async e => {
    e.preventDefault();
    if (ocupado) return;
    const { id, porcentaje, variable, ...datos } = formulario;
    const puntos = variable ? null : puntosBase(porcentaje);
    if (!variable && puntos === null) { setError('Captura un porcentaje válido, de 0.01 a 100.'); return; }
    setOcupado(true);
    setError('');
    try {
      const payload = { ...datos, concepto_id: Number(datos.concepto_id), puntos_base: puntos, fin: datos.fin || null };
      const { data } = id ? await api.put(base + '/beneficios/' + id, payload) : await api.post(base + '/beneficios', payload);
      setBeneficios(prev => id ? prev.map(b => b.id === id ? data : b) : [...prev, data]);
      setFormulario(null);
      setVersion(null);
      await consultarCatalogo(base).then(({ data: catalogo }) => {
        setBeneficios(catalogo.registros ?? catalogo);
        setVersion(catalogo.version_consulta);
      }).catch(() => setError('El beneficio se guardó. Vuelve a abrir el catálogo para actualizar la consulta.'));
    } catch (e) {
      const detalle = e.response?.data?.detail;
      setError(typeof detalle === 'string' ? detalle : 'No se pudo guardar el beneficio.');
    } finally {
      setOcupado(false);
    }
  };

  return <section className="space-y-4 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-4">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">Beneficios institucionales</h2>
      <ExportarConsultaCobranza ruta={base + '/beneficios'} nombre="Cobranza_beneficios"
        filtros={filtrosCatalogo} version={version} deshabilitado={ocupado} />
      <button type="button" className={boton + ' bg-emerald-700 text-white'} onClick={() => setFormulario(baseForm())}>Nuevo beneficio</button>
    </header>
    {error && <p role="alert">{error}</p>}
    <div className="overflow-x-auto"><table className="w-full text-left text-sm">
      <thead><tr>{['Beneficio', 'Concepto', 'Descuento', 'Estado', 'Acciones'].map(t => <th scope="col" className="p-2" key={t}>{t}</th>)}</tr></thead>
      <tbody>{beneficios.map(b => <tr key={b.id} className="border-t border-[var(--surface-border)]">
        <td className="p-2">{b.nombre}<br /><small>{b.clave}</small></td>
        <td className="p-2">{conceptos.find(c => c.id === b.concepto_id)?.nombre}</td>
        <td className="p-2">{b.puntos_base == null ? 'Variable' : b.puntos_base / 100 + ' %'}</td>
        <td className="p-2">{b.activo ? 'Activo' : 'Inactivo'}</td>
        <td className="p-2"><button type="button" className={boton} onClick={() => setFormulario({
          ...b, porcentaje: b.puntos_base == null ? '' : String(b.puntos_base / 100), variable: b.puntos_base == null,
          fin: b.fin || '', requisitos: b.requisitos || '',
        })}>Editar</button></td>
      </tr>)}</tbody>
    </table></div>
    {!beneficios.length && <p className="text-sm text-[color:var(--text-secondary)]">Agrega los beneficios documentados al concepto de reinscripción correspondiente.</p>}
    {formulario && <form onSubmit={guardar} className="space-y-3 border-t border-[var(--surface-border)] pt-3">
      <fieldset disabled={ocupado} className="grid gap-3 sm:grid-cols-2">
        {!formulario.id && modelos.length > 0 && <label>Usar un modelo (opcional)<select className="input-dark" defaultValue=""
          onChange={e => {
            const modelo = modelos.find(m => m.clave === e.target.value);
            if (!modelo) return;
            const { puntos_base, ...campos } = modelo;
            setFormulario({ ...formulario, ...campos, variable: puntos_base === null, porcentaje: puntos_base === null ? '' : String(puntos_base / 100) });
          }}><option value="">Configurar manualmente</option>
          {modelos.map(m => <option key={m.clave} value={m.clave}>{m.nombre}</option>)}
        </select></label>}
        <label>Concepto compatible<select className="input-dark" required value={formulario.concepto_id}
          onChange={e => setFormulario({ ...formulario, concepto_id: e.target.value })}>
          <option value="">Selecciona un concepto</option>
          {conceptos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select></label>
        {[['clave', 'Clave', 40], ['nombre', 'Nombre', 150], ['area_responsable', 'Área responsable', 150]].map(([campo, etiqueta, limite]) =>
          <label key={campo}>{etiqueta}<input className="input-dark" required maxLength={limite} value={formulario[campo]}
            onChange={e => setFormulario({ ...formulario, [campo]: e.target.value })} /></label>)}
        <label className="flex items-center gap-2"><input type="checkbox" checked={formulario.variable}
          onChange={e => setFormulario({ ...formulario, variable: e.target.checked })} />Autorización especial con porcentaje variable</label>
        {!formulario.variable && <label>Porcentaje fijo<input className="input-dark" required type="number" min="0.01" max="100" step="0.01"
          value={formulario.porcentaje} onChange={e => setFormulario({ ...formulario, porcentaje: e.target.value })} /></label>}
        {[['inicio', 'Inicio de vigencia'], ['fin', 'Fin de vigencia (opcional)']].map(([campo, etiqueta]) =>
          <label key={campo}>{etiqueta}<input className="input-dark" required={campo === 'inicio'} type="date" value={formulario[campo]}
            onChange={e => setFormulario({ ...formulario, [campo]: e.target.value })} /></label>)}
        <label>Requisitos documentales<textarea className="input-dark" maxLength={500} value={formulario.requisitos}
          onChange={e => setFormulario({ ...formulario, requisitos: e.target.value })} /></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={formulario.activo}
          onChange={e => setFormulario({ ...formulario, activo: e.target.checked })} />Activo</label>
      </fieldset>
      <div className="flex gap-2"><button type="submit" className={boton} disabled={ocupado}>Guardar beneficio</button>
        <button type="button" className={boton} disabled={ocupado} onClick={() => setFormulario(null)}>Cancelar</button></div>
    </form>}
  </section>;
}
