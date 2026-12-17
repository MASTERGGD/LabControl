import enum
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, UniqueConstraint, JSON, Enum, Boolean
from database import Base

class EstadoEvaluacion(str, enum.Enum):
    BORRADOR = "BORRADOR"
    PROGRAMADA = "PROGRAMADA"
    ACTIVA = "ACTIVA"
    FINALIZADA = "FINALIZADA"

class Evaluacion(Base):
    __tablename__ = "evaluaciones"
    id = Column(Integer, primary_key=True)
    clave = Column(String(120), unique=True, nullable=False, index=True)
    titulo = Column(String(240), nullable=False)
    descripcion = Column(Text, nullable=True)
    estado = Column(Enum(EstadoEvaluacion), nullable=False, default=EstadoEvaluacion.BORRADOR)
    fecha_inicio = Column(DateTime, nullable=True)
    fecha_fin = Column(DateTime, nullable=True)
    perfiles = Column(JSON, nullable=False, default=list)
    preguntas = Column(JSON, nullable=False, default=list)
    creado_por_id = Column(Integer, ForeignKey("usuarios.id"), nullable=True)
    creado_en = Column(DateTime, nullable=False)

class EvaluacionParticipacion(Base):
    __tablename__ = "evaluaciones_participaciones"
    id = Column(Integer, primary_key=True)
    evaluacion_id = Column(Integer, ForeignKey("evaluaciones.id", ondelete="CASCADE"), nullable=False)
    usuario_id = Column(Integer, ForeignKey("usuarios.id", ondelete="CASCADE"), nullable=False)
    respondida_en = Column(DateTime, nullable=False)
    __table_args__ = (UniqueConstraint("evaluacion_id", "usuario_id", name="uq_evaluacion_usuario"),)

class EvaluacionRespuesta(Base):
    __tablename__ = "evaluaciones_respuestas"
    id = Column(Integer, primary_key=True)
    evaluacion_id = Column(Integer, ForeignKey("evaluaciones.id", ondelete="CASCADE"), nullable=False, index=True)
    pregunta_id = Column(String(80), nullable=False)
    valor = Column(Text, nullable=True)
    opcion = Column(String(160), nullable=True)
    respondida_en = Column(DateTime, nullable=False)
