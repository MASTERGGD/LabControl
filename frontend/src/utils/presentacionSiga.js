const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const calendario = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Mexico_City',
});
const reloj = new Intl.DateTimeFormat('es-MX', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Mexico_City',
});
const conectores = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'en']);
const grados = new Set(['TSU', 'TIC', 'TI', 'UTECAN', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII']);

function capitalizar(texto, siglas) {
  if (!texto || texto !== texto.toLocaleUpperCase('es-MX')) return texto || '';
  return texto.replace(/\p{L}[\p{L}\p{M}]*/gu, (palabra, inicio) => {
    if (siglas?.has(palabra)) return palabra;
    const minuscula = palabra.toLocaleLowerCase('es-MX');
    return inicio && conectores.has(minuscula) ? minuscula : palabra[0] + minuscula.slice(1);
  });
}

export const estiloNombre = texto => capitalizar(texto);
export const estiloPrograma = texto => capitalizar(texto, grados);
export const dinero = centavos => moneda.format(centavos / 100);
export const fechaCorta = iso => iso ? iso.split('-').reverse().join('/') : '';

export function fecha(valor) {
  const instante = new Date(valor);
  return valor && Number.isFinite(instante.getTime())
    ? calendario.format(instante) + ' · ' + reloj.format(instante) + ' h'
    : '—';
}

export function fechaDeFiltro(valor) {
  if (!valor.trim()) return '';
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim());
  if (!partes || partes[3] === '0000') return null;
  const iso = [partes[3], partes[2], partes[1]].join('-');
  const dia = new Date(iso);
  return Number.isFinite(dia.getTime()) && dia.toISOString().slice(0, 10) === iso ? iso : null;
}

export function duracionTurno(apertura, fin) {
  const inicio = Date.parse(apertura);
  const minutos = Math.floor(((typeof fin === 'number' ? fin : Date.parse(fin)) - inicio) / 60000);
  if (!Number.isFinite(minutos) || minutos < 0) return '—';
  if (minutos === 0) return 'Menos de 1 min';
  const dias = Math.floor(minutos / 1440);
  const horas = Math.floor(minutos / 60) % 24;
  const resto = minutos % 60;
  const reloj = [horas && horas + ' h', resto && resto + ' min'].filter(Boolean).join(' ');
  return [dias && dias + (dias === 1 ? ' día' : ' días'), reloj].filter(Boolean).join(', ');
}
