from datetime import datetime, timedelta, timezone

from models.comunicado import Comunicado, EstadoComunicado
from tests.test_siga_comunicados import _admin
from tests.conftest import auth_headers, get_token


def test_filtros_vigencia_preceden_a_la_paginacion(client, db):
    admin = _admin(db)
    token = get_token(client, "admin@test.mx", "Test1234!")
    ahora = datetime.now(timezone.utc).replace(tzinfo=None)
    pasado = ahora - timedelta(days=2)
    futuro = ahora + timedelta(days=2)
    registros = {}
    for titulo, estado, publica, expira in (
        ("Expirado", EstadoComunicado.PUBLICADO, pasado, pasado),
        ("Publicado", EstadoComunicado.PUBLICADO, pasado, futuro),
        ("Programado", EstadoComunicado.PUBLICADO, futuro, None),
        ("Archivado", EstadoComunicado.ARCHIVADO, pasado, pasado),
        ("Borrador", EstadoComunicado.BORRADOR, pasado, pasado),
    ):
        item = Comunicado(titulo=titulo, contenido="Prueba de vigencia", autor_id=admin.id,
                          estado=estado, fecha_publicacion=publica, fecha_expiracion=expira)
        db.add(item)
        db.flush()
        registros[titulo.upper()] = item.id
    db.commit()

    for estado, esperado in registros.items():
        respuesta = client.get("/comunicados", params={"estado": estado, "page_size": 1},
                                headers=auth_headers(token))
        assert respuesta.status_code == 200
        assert respuesta.json()["total"] == 1
        assert [item["id"] for item in respuesta.json()["items"]] == [esperado]
