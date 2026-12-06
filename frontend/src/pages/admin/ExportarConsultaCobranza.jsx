import { useState } from 'react';
import api from '../../hooks/useApi';
import { IconoSiga } from '../../components/IconoSiga';

const boton = 'inline-flex items-center rounded-lg border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold disabled:opacity-50';

export async function descargarConsulta(ruta, nombre, params) {
  const { data } = await api.get(ruta, { params, responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ExportarConsultaCobranza({ ruta, nombre, filtros, version, deshabilitado, iconos = false }) {
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState(null);
  if (!version) return null;

  async function descargar(formato) {
    setOcupado(true);
    setFallo(null);
    try {
      await descargarConsulta(ruta, nombre + (formato === 'excel' ? '.xlsx' : '.pdf'),
        { ...filtros, version, formato });
    } catch (e) {
      setFallo({ version, mensaje: e.response?.status === 409
        ? 'Los resultados cambiaron. Actualiza la consulta antes de descargar.'
        : 'No se pudo exportar la consulta. Intenta nuevamente.' });
    } finally {
      setOcupado(false);
    }
  }

  return <div className="space-y-1">
    <div className="flex flex-wrap gap-2">
      <button type="button" className={boton + ' gap-2'} disabled={ocupado || deshabilitado} onClick={() => descargar('pdf')}>
        {iconos && <IconoSiga tipo="servicio" />}Exportar PDF
      </button>
      <button type="button" className={boton + ' gap-2'} disabled={ocupado || deshabilitado} onClick={() => descargar('excel')}>
        {iconos && <IconoSiga tipo="descarga" />}Exportar Excel
      </button>
    </div>
    {ocupado && <p role="status" className="text-sm">Preparando descarga…</p>}
    {fallo?.version === version && <p role="alert" className="text-sm">{fallo.mensaje}</p>}
  </div>;
}
