"""
Seeder inicial de LabControl UTECAN.
Crea el usuario SUPER_ADMIN si no existe ninguno.

Seguridad:
  - NO hay contraseña por defecto hardcodeada. Se toma de SEED_ADMIN_PASSWORD.
  - Si esa variable no está definida, se genera una contraseña aleatoria fuerte
    que se imprime UNA sola vez en el arranque (no vuelve a mostrarse).
  - El admin sembrado se marca con debe_cambiar_password=True para forzar el
    cambio en el primer inicio de sesión.
"""
from sqlalchemy.orm import Session
from models.usuario import Usuario, RolUsuario
from dependencies import hashear_password
from models.evaluacion import Evaluacion, EstadoEvaluacion
import datetime
import os
import secrets


SEED_EMAIL  = os.getenv("SEED_ADMIN_EMAIL",  "admin@utecan.edu.mx")
SEED_NOMBRE = os.getenv("SEED_ADMIN_NOMBRE", "Administrador Sistema")


def run_seed(db: Session):
    existe = db.query(Usuario).filter(Usuario.rol == RolUsuario.SUPER_ADMIN).first()
    if existe:
        _seed_evaluacion(db)
        return  # Ya hay un SUPER_ADMIN, solo asegura la encuesta inicial

    es_produccion = os.getenv("APP_ENV", "development").lower() in ("production", "prod")

    # Contraseña: de la variable de entorno. En produccion es OBLIGATORIA
    # (no se genera ni se imprime nada en logs). En desarrollo, si falta,
    # se genera una aleatoria fuerte que se muestra una sola vez.
    seed_password = os.getenv("SEED_ADMIN_PASSWORD")
    generada = False
    if not seed_password:
        if es_produccion:
            raise RuntimeError(
                "SEED_ADMIN_PASSWORD no configurada. En produccion debe definirse "
                "explicitamente para crear el SUPER_ADMIN inicial; no se generan "
                "ni imprimen contrasenas en logs de produccion."
            )
        seed_password = secrets.token_urlsafe(16)
        generada = True

    admin = Usuario(
        nombre=SEED_NOMBRE,
        email=SEED_EMAIL,
        numero_empleado="SA-001",
        password_hash=hashear_password(seed_password),
        rol=RolUsuario.SUPER_ADMIN,
        activo=True,
        debe_cambiar_password=True,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)

    print("=" * 60)

    if not db.query(Evaluacion).filter_by(clave="SIGA-EXPERIENCIA-2026").first():
        escala = ["Totalmente en desacuerdo", "En desacuerdo", "Ni de acuerdo ni en desacuerdo", "De acuerdo", "Totalmente de acuerdo", "No aplica / No tengo elementos para opinar"]
        preguntas = [
            {"id":"p1","texto":"¿Qué funciones desempeña actualmente dentro de la universidad?","tipo":"multiple","opciones":["Docente","Tutor académico","Responsable de tutorías","Responsable de laboratorio","Responsable de inventarios","Presidente de academia","Responsable de departamento","Personal administrativo","Personal de Finanzas","Personal directivo","Otra"]},
            {"id":"p2","texto":"¿Con qué frecuencia utiliza SIGA UTECAN?","tipo":"single","opciones":["Diariamente","Varias veces por semana","Una vez por semana","Ocasionalmente","Es mi primera experiencia utilizando la plataforma"]},
        ]
        textos = ["SIGA UTECAN me resulta fácil de utilizar.","La organización y navegación de la plataforma son claras.","La plataforma presenta un funcionamiento estable durante mis actividades.","SIGA facilita la realización de mis actividades académicas o administrativas.","El uso de SIGA me permite ahorrar tiempo en comparación con los procedimientos anteriores.","Las funcionalidades disponibles responden a las necesidades de mis actividades institucionales.","Confío en la información que consulto y registro mediante SIGA.","La atención recibida ante problemas, dudas o solicitudes de mejora ha sido adecuada.","En general, estoy satisfecho con mi experiencia utilizando SIGA UTECAN."]
        preguntas += [{"id":f"p{i}","texto":t,"tipo":"single","opciones":escala} for i,t in enumerate(textos,4)]
        preguntas.insert(2,{"id":"p3","texto":"¿Qué módulos o funcionalidades de SIGA ha utilizado durante este cuatrimestre?","tipo":"multiple","opciones":["Inicio y agenda","Horarios y reservaciones","Actividades docentes","Tutorías y seguimiento","Comunicados","Espacios institucionales","Inventario y mantenimiento","Cobranza","Servicios escolares","Calendario académico","Todavía no he utilizado funcionalidades"]})
        preguntas += [{"id":f"p{i}","texto":t,"tipo":"single","opciones":["Muy importante","Importante","Moderadamente importante","Poco importante","Nada importante","No tengo elementos para opinar"]} for i,t in [(13,"¿Qué tan importante considera que la universidad impulse el desarrollo de soluciones tecnológicas propias, adaptadas a sus necesidades institucionales?"),(15,"¿Qué tan importante considera que la universidad destine recursos al mantenimiento, soporte técnico y mejora continua de sus plataformas digitales?")]]
        preguntas += [{"id":"p14","texto":"¿En qué medida considera que SIGA contribuye a la modernización de los procesos académicos y administrativos de la universidad?","tipo":"single","opciones":["Mucho","Bastante","Moderadamente","Poco","Nada","No tengo elementos para opinar"]},{"id":"p16","texto":"¿Qué tan conveniente considera dar continuidad al funcionamiento de SIGA durante los próximos cuatrimestres?","tipo":"single","opciones":["Muy conveniente","Conveniente","Neutral","Poco conveniente","Nada conveniente","No tengo elementos para opinar"]},{"id":"p17","texto":"¿Qué tan conveniente considera ampliar las funcionalidades de SIGA a otros procesos y servicios universitarios?","tipo":"single","opciones":["Muy conveniente","Conveniente","Neutral","Poco conveniente","Nada conveniente","No tengo elementos para opinar"]},{"id":"p18","texto":"Si SIGA dejara de estar disponible durante el próximo cuatrimestre, ¿qué impacto tendría en la realización de sus actividades?","tipo":"single","opciones":["Muy alto","Alto","Moderado","Bajo","Ningún impacto","No podría determinarlo"]},{"id":"p19","texto":"¿Qué mejoras, nuevas funcionalidades o recomendaciones considera importantes para el futuro de SIGA UTECAN? No incluya nombres, contraseñas, datos personales ni información financiera confidencial.","tipo":"text","max":2000}]
        db.add(Evaluacion(clave="SIGA-EXPERIENCIA-2026", titulo="Evaluación de experiencia, impacto y continuidad tecnológica — SIGA UTECAN 2026", descripcion="Participación voluntaria; duración aproximada de cinco minutos.", estado=EstadoEvaluacion.BORRADOR, perfiles=[], preguntas=preguntas, creado_en=datetime.datetime.utcnow()))
        db.commit()

    print("  ✅  SUPER_ADMIN creado exitosamente")
    print(f"  📧  Email: {SEED_EMAIL}")
    if generada:
        # Solo en desarrollo: en produccion nunca se llega aqui sin variable.
        print(f"  🔑  Contraseña TEMPORAL (se muestra solo esta vez): {seed_password}")
        print("  ⚠️   Guárdala ahora. Define SEED_ADMIN_PASSWORD para fijarla tú mismo.")
    else:
        print("  🔑  Contraseña: la definida en SEED_ADMIN_PASSWORD (no se imprime)")
    print("  🔒  Se exigirá cambiarla en el primer inicio de sesión.")
    print("=" * 60)

def _seed_evaluacion(db: Session):
    if db.query(Evaluacion).filter_by(clave="SIGA-EXPERIENCIA-2026").first():
        return
    escala = ["Totalmente en desacuerdo", "En desacuerdo", "Ni de acuerdo ni en desacuerdo", "De acuerdo", "Totalmente de acuerdo", "No aplica / No tengo elementos para opinar"]
    preguntas = [
        {"id":"p1","texto":"¿Qué funciones desempeña actualmente dentro de la universidad?","tipo":"multiple","opciones":["Docente","Tutor académico","Responsable de tutorías","Responsable de laboratorio","Responsable de inventarios","Presidente de academia","Responsable de departamento","Personal administrativo","Personal de Finanzas","Personal directivo","Otra"]},
        {"id":"p2","texto":"¿Con qué frecuencia utiliza SIGA UTECAN?","tipo":"single","opciones":["Diariamente","Varias veces por semana","Una vez por semana","Ocasionalmente","Es mi primera experiencia utilizando la plataforma"]},
    ]
    textos = ["SIGA UTECAN me resulta fácil de utilizar.","La organización y navegación de la plataforma son claras.","La plataforma presenta un funcionamiento estable durante mis actividades.","SIGA facilita la realización de mis actividades académicas o administrativas.","El uso de SIGA me permite ahorrar tiempo en comparación con los procedimientos anteriores.","Las funcionalidades disponibles responden a las necesidades de mis actividades institucionales.","Confío en la información que consulto y registro mediante SIGA.","La atención recibida ante problemas, dudas o solicitudes de mejora ha sido adecuada.","En general, estoy satisfecho con mi experiencia utilizando SIGA UTECAN."]
    preguntas += [{"id":f"p{i}","texto":t,"tipo":"single","opciones":escala} for i,t in enumerate(textos,4)]
    preguntas.insert(2,{"id":"p3","texto":"¿Qué módulos o funcionalidades de SIGA ha utilizado durante este cuatrimestre?","tipo":"multiple","opciones":["Inicio y agenda","Horarios y reservaciones","Actividades docentes","Tutorías y seguimiento","Comunicados","Espacios institucionales","Inventario y mantenimiento","Cobranza","Servicios escolares","Calendario académico","Todavía no he utilizado funcionalidades"]})
    preguntas += [{"id":f"p{i}","texto":t,"tipo":"single","opciones":["Muy importante","Importante","Moderadamente importante","Poco importante","Nada importante","No tengo elementos para opinar"]} for i,t in [(13,"¿Qué tan importante considera que la universidad impulse el desarrollo de soluciones tecnológicas propias, adaptadas a sus necesidades institucionales?"),(15,"¿Qué tan importante considera que la universidad destine recursos al mantenimiento, soporte técnico y mejora continua de sus plataformas digitales?")]]
    preguntas += [{"id":"p14","texto":"¿En qué medida considera que SIGA contribuye a la modernización de los procesos académicos y administrativos de la universidad?","tipo":"single","opciones":["Mucho","Bastante","Moderadamente","Poco","Nada","No tengo elementos para opinar"]},{"id":"p16","texto":"¿Qué tan conveniente considera dar continuidad al funcionamiento de SIGA durante los próximos cuatrimestres?","tipo":"single","opciones":["Muy conveniente","Conveniente","Neutral","Poco conveniente","Nada conveniente","No tengo elementos para opinar"]},{"id":"p17","texto":"¿Qué tan conveniente considera ampliar las funcionalidades de SIGA a otros procesos y servicios universitarios?","tipo":"single","opciones":["Muy conveniente","Conveniente","Neutral","Poco conveniente","Nada conveniente","No tengo elementos para opinar"]},{"id":"p18","texto":"Si SIGA dejara de estar disponible durante el próximo cuatrimestre, ¿qué impacto tendría en la realización de sus actividades?","tipo":"single","opciones":["Muy alto","Alto","Moderado","Bajo","Ningún impacto","No podría determinarlo"]},{"id":"p19","texto":"¿Qué mejoras, nuevas funcionalidades o recomendaciones considera importantes para el futuro de SIGA UTECAN? No incluya nombres, contraseñas, datos personales ni información financiera confidencial.","tipo":"text","max":2000}]
    db.add(Evaluacion(clave="SIGA-EXPERIENCIA-2026", titulo="Evaluación de experiencia, impacto y continuidad tecnológica — SIGA UTECAN 2026", descripcion="Participación voluntaria; duración aproximada de cinco minutos.", estado=EstadoEvaluacion.BORRADOR, perfiles=[], preguntas=preguntas, creado_en=datetime.datetime.utcnow()))
    db.commit()
