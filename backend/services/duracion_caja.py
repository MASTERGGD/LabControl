from datetime import datetime, timezone

from services.timezone import as_mx


def minutos_turno(apertura, cierre):
    if not apertura or not cierre:
        return None
    inicio, fin = (as_mx(datetime.fromisoformat(valor) if isinstance(valor, str) else valor)
                   for valor in (apertura, cierre))
    segundos = (fin.astimezone(timezone.utc) - inicio.astimezone(timezone.utc)).total_seconds()
    return int(segundos // 60) if segundos >= 0 else None


def formato_duracion_turno(minutos):
    if minutos is None:
        return "No registrada"
    if minutos == 0:
        return "Menos de 1 min"
    dias, resto = divmod(minutos, 1440)
    horas, minutos = divmod(resto, 60)
    reloj = " ".join(f"{valor} {unidad}" for valor, unidad in ((horas, "h"), (minutos, "min")) if valor)
    calendario = f"{dias} {'día' if dias == 1 else 'días'}" if dias else ""
    return ", ".join(filter(None, (calendario, reloj)))
