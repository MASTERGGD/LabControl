from .usuario import Usuario, RolUsuario
from .auth_session import AuthSession
from .usuario_permiso import UsuarioPermiso
from .departamento import Departamento
from .laboratorio import Laboratorio, Computadora
from .horario import HorarioDisponible, Reservacion, SolicitudConflicto
from .sesion import SesionClase, AsignacionPC, ObservacionPC
from .inventario import (
    Activo, Prestamo, Incidente, MantenimientoPreventivo, UbicacionInventario,
    MovimientoInventario, SolicitudBajaInventario, LevantamientoInventario,
    RevisionLevantamientoInventario,
)
from .adeudo import Adeudo
from .notificacion import Notificacion
from .password_reset import PasswordResetToken
from .catalogo import CatalogoAlumno, CatalogoMateria, CatalogoCarrera, CatalogoInventarioItem
from .cobranza import ConceptoCobro, PagoServicio
from .auditoria import AuditLog
from .cumplimiento import EventoCumplimiento
from .espacio import EspacioInstitucional, EspacioResponsable, EspacioApoyo, SolicitudEspacio, RequerimientoSolicitud
from .comunicado import (
    Comunicado, ComunicadoDestinatario, ComunicadoLectura, ComunicadoRespaldo,
    ComunicadoAdjunto, ComunicadoRespuesta, ComunicadoRespuestaAdjunto,
    ComunicadoRespuestaMensaje,
)
from .tutoria import (
    GrupoTutorado, AsignacionTutoria, PerfilSocioeconómico, HistorialTutorGrupo, AccionReporteTutor,
    SesionTutoria, RegistroSesionAlumno, Canalizacion, SeguimientoCanalizacion,
    InformeBimestral, DocumentoControladoTutoria, ProgramacionSesionTutoria,
    HistorialEstadoTutoria, DetalleInformeBimestral, CierreTutoria,
)
from .consultorio import Paciente, ConsultaMedica, CanalizacionMedica
from .ficha_socioeconomica import FichaSocioeconomica, EstadoFicha
from .docencia import (
    CargaDocente, ClaseDocente, AsistenciaDocente, DispositivoCapturaOffline,
    JustificacionAsistenciaDocente, DetalleJustificacionAsistencia,
    CorreccionAsistenciaDocente,
)
from .calendario_academico import (
    CalendarioAcademico, EventoCalendarioAcademico, HistorialCalendarioAcademico,
)
from .cierre_academico import CierreAcademicoPeriodo, ConfirmacionCargaDocente
from .promocion_academica import ContinuidadPrograma, PromocionAcademicaAlumno
from .reporte_academico import EmisionReporteAcademico
from .practica_laboratorio import (
    InsumoLaboratorio, MovimientoInsumoLaboratorio, PracticaLaboratorio,
    PlantillaPractica, MaterialPlantillaPractica, MaterialPractica,
    AsistenciaPractica, IncidentePractica, ResiduoPractica,
)
from .evaluacion import Evaluacion, EvaluacionParticipacion, EvaluacionRespuesta, EstadoEvaluacion
