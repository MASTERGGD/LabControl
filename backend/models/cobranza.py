from sqlalchemy import BigInteger, Index, JSON, text, Boolean, CheckConstraint, Column, Date, DateTime, ForeignKey, Integer, String, Table, UniqueConstraint
from sqlalchemy.orm import relationship
from database import Base


class ConceptoCobro(Base):
    __tablename__ = "cobranza_conceptos"
    __table_args__ = (UniqueConstraint("departamento_id", "clave", name="uq_cobranza_concepto_clave"),)

    id = Column(Integer, primary_key=True)
    departamento_id = Column(Integer, ForeignKey("departamentos.id"), nullable=False)
    origen_departamento_id = Column(Integer, ForeignKey("departamentos.id", ondelete="SET NULL",
                                                        name="fk_cobranza_concepto_origen"), nullable=True)
    nombre = Column(String(150), nullable=False)
    clave = Column(String(40), nullable=True)
    categoria = Column(String(100), nullable=True)
    descripcion = Column(String(500), nullable=True)
    importe_centavos = Column(Integer, nullable=False)
    activo = Column(Boolean, nullable=False, default=True)
    tarifas = relationship("TarifaCobro", order_by="TarifaCobro.inicio", back_populates="concepto")


class TarifaCobro(Base):
    __tablename__ = "cobranza_tarifas"
    __table_args__ = (
        CheckConstraint("importe_centavos > 0", name="ck_cobranza_tarifa_importe"),
        CheckConstraint("fin IS NULL OR fin >= inicio", name="ck_cobranza_tarifa_fechas"),
        UniqueConstraint("concepto_id", "inicio", name="uq_cobranza_tarifa_inicio"),
    )

    id = Column(Integer, primary_key=True)
    concepto_id = Column(Integer, ForeignKey("cobranza_conceptos.id"), nullable=False)
    importe_centavos = Column(Integer, nullable=False)
    inicio = Column(Date, nullable=False)
    fin = Column(Date, nullable=True)
    concepto = relationship("ConceptoCobro", back_populates="tarifas")


class TurnoCaja(Base):
    __tablename__ = "cobranza_turnos"
    __table_args__ = (
        Index("uq_cobranza_turno_abierto", "departamento_id", unique=True,
              postgresql_where=text("cerrado_en IS NULL"), sqlite_where=text("cerrado_en IS NULL")),
        Index("ix_cobranza_turnos_departamento_id", "departamento_id", "id"),
        UniqueConstraint("departamento_id", "operacion", name="uq_cobranza_apertura_operacion"),
    )

    id = Column(Integer, primary_key=True)
    departamento_id = Column(Integer, ForeignKey("departamentos.id"), nullable=False)
    cajero_id = Column(Integer, ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True)
    cajero = Column(String(200), nullable=False)
    operacion = Column(String(36), nullable=False)
    fondo_centavos = Column(BigInteger, nullable=False)
    abierto_en = Column(DateTime(timezone=True), nullable=False)
    nota_apertura = Column(String(500), nullable=True)
    cerrado_en = Column(DateTime(timezone=True), nullable=True)
    cobros_corte_centavos = Column(BigInteger, nullable=True)
    recibos_corte = Column(Integer, nullable=True)
    contado_centavos = Column(BigInteger, nullable=True)
    nota_corte = Column(String(500), nullable=True)
    denominaciones = Column(JSON, nullable=True)
    corte_snapshot = Column(JSON, nullable=True)


class SerieFolioCobranza(Base):
    __tablename__ = "cobranza_series_folio"
    id = Column(Integer, primary_key=True)
    prefijo = Column(String(20), nullable=False)
    siguiente_consecutivo = Column(BigInteger, nullable=False)
    fecha_efectiva = Column(DateTime(timezone=True), nullable=False)
    activa = Column(Boolean, nullable=False, server_default=text("false"))
    activada_en = Column(DateTime(timezone=True), nullable=True)
    activada_por_id = Column(Integer, ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True)


cobranza_beneficio_conceptos = Table(
    "cobranza_beneficio_conceptos", Base.metadata,
    Column("beneficio_id", ForeignKey("cobranza_beneficios.id"), primary_key=True),
    Column("concepto_id", ForeignKey("cobranza_conceptos.id"), primary_key=True, index=True),
)


class BeneficioCobro(Base):
    __tablename__ = "cobranza_beneficios"
    id = Column(Integer, primary_key=True)
    concepto_id = Column(Integer, ForeignKey("cobranza_conceptos.id"), nullable=True)
    departamento_id = Column(Integer, ForeignKey("departamentos.id", name="fk_beneficio_departamento"), nullable=False)
    conceptos = relationship("ConceptoCobro", secondary=cobranza_beneficio_conceptos, order_by="ConceptoCobro.id")
    clave = Column(String(40), nullable=False)
    nombre = Column(String(150), nullable=False)
    puntos_base = Column(Integer, nullable=True)
    area_responsable = Column(String(150), nullable=False)
    requisitos = Column(String(500), nullable=True)
    inicio = Column(Date, nullable=False)
    fin = Column(Date, nullable=True)
    activo = Column(Boolean, nullable=False, default=True)


class PagoServicio(Base):
    __tablename__ = "cobranza_pagos"
    __table_args__ = (
        UniqueConstraint("departamento_id", "operacion", name="uq_cobranza_operacion"),
        Index("uq_cobranza_pago_reemplazo", "reemplaza_id", unique=True),
        Index("uq_cobranza_transferencia_referencia", "referencia_normalizada", unique=True),
        Index("uq_cobranza_beneficio_alumno_periodo", "matricula", "periodo", unique=True,
              postgresql_where=text("beneficio_id IS NOT NULL AND estado != 'CANCELADO'"),
              sqlite_where=text("beneficio_id IS NOT NULL AND estado != 'CANCELADO'")),
    )

    id = Column(Integer, primary_key=True)
    folio = Column(String(64), nullable=True, unique=True, index=True)
    departamento_id = Column(Integer, ForeignKey("departamentos.id"), nullable=False)
    operacion = Column(String(36), nullable=False)
    turno_id = Column(Integer, ForeignKey("cobranza_turnos.id", name="fk_cobranza_pago_turno"), nullable=True, index=True)
    beneficio_id = Column(Integer, ForeignKey("cobranza_beneficios.id", name="fk_cobranza_pago_beneficio"), nullable=True)
    beneficio = Column(JSON, nullable=True)
    estado = Column(String(24), nullable=False, server_default="REGISTRADO")
    reemplaza_id = Column(Integer, ForeignKey("cobranza_pagos.id", name="fk_cobranza_pago_reemplazado"), nullable=True)
    reaplicado = Column(Boolean, nullable=False, server_default=text("false"))
    codigo_verificacion = Column(String(32), nullable=True, unique=True, index=True)
    alumno_id = Column(Integer, ForeignKey("catalogo_alumnos.id", ondelete="SET NULL"), nullable=True)
    concepto_id = Column(Integer, ForeignKey("cobranza_conceptos.id"), nullable=False)
    cajero_id = Column(Integer, ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True)
    matricula = Column(String(30), nullable=False)
    alumno = Column(String(300), nullable=False)
    periodo = Column(String(20), nullable=False)
    concepto = Column(String(150), nullable=False)
    origen_departamento = Column(String(150), nullable=True)
    cajero = Column(String(200), nullable=False)
    importe_centavos = Column(Integer, nullable=False)
    recibido_centavos = Column(Integer, nullable=False)
    medio = Column(String(20), nullable=False)
    referencia = Column(String(120), nullable=True)
    referencia_normalizada = Column(String(512), nullable=True)
    transferencia_verificada = Column(Boolean, nullable=True)
    observaciones_transferencia = Column(String(500), nullable=True)
    observacion_recibo = Column(String(500), nullable=True)
    creado_en = Column(DateTime(timezone=True), nullable=False)


class EventoCobranza(Base):
    __tablename__ = "cobranza_eventos"
    __table_args__ = (
        Index("uq_cobranza_evento_transicion", "pago_id", "tipo", unique=True,
              postgresql_where=text("tipo != 'ANOTACION'"), sqlite_where=text("tipo != 'ANOTACION'")),
    )

    id = Column(Integer, primary_key=True)
    pago_id = Column(Integer, ForeignKey("cobranza_pagos.id"), nullable=False, index=True)
    tipo = Column(String(24), nullable=False)
    motivo = Column(String(80), nullable=True)
    nota = Column(String(500), nullable=False)
    usuario_id = Column(Integer, ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True)
    usuario = Column(String(200), nullable=False)
    fecha = Column(DateTime(timezone=True), nullable=False)
    turno_id = Column(Integer, ForeignKey("cobranza_turnos.id"), nullable=True, index=True)
    importe_centavos = Column(Integer, nullable=True)
    referencia_bancaria = Column(String(120), nullable=True)
