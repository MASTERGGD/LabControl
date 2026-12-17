import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { PeriodoProvider } from './context/PeriodoContext';
import PWAInstallBanner from './components/PWAInstallBanner';
import AppUpdateNotice from './components/AppUpdateNotice';
import { PWAInstallProvider } from './hooks/usePWAInstall';
import { ROUTE_PERMISSIONS } from './config/permissions';
import { rutaInicialUsuario } from './config/rutaInicialUsuario';
import AvisoInicio from './components/AvisoInicioDocente';
import InvitacionEvaluacion from './components/InvitacionEvaluacion';
import Evaluacion from './pages/Evaluacion';
import Evaluaciones from './pages/admin/EvaluacionesIntegradas';

// Páginas
import Login from './pages/Login';
import SolicitarRecuperacion from './pages/SolicitarRecuperacion';
import RestablecerPassword from './pages/RestablecerPassword';
import CambiarPasswordObligatorio from './pages/CambiarPasswordObligatorio';
import DashboardAdmin from './pages/DashboardAdmin';
import DashboardSuperAdmin from './pages/DashboardSuperAdmin';
import DashboardDocente from './pages/DashboardDocente';
import DashboardAdministrativo from './pages/DashboardAdministrativo';
import DashboardServiciosEscolares from './pages/DashboardServiciosEscolares';
import SEPromociones from './pages/servicios_escolares/SEPromociones';
import Laboratorios from './pages/admin/Laboratorios';
import LaboratorioDetalle from './pages/admin/LaboratorioDetalle';
import Usuarios from './pages/admin/Usuarios';
import VerificarRecibo from './pages/VerificarRecibo';
import Cobranza from './pages/admin/Cobranza';
import Departamentos from './pages/admin/Departamentos';
import Horarios from './pages/admin/Horarios';
import Reservaciones from './pages/admin/Reservaciones';
import Inventario from './pages/admin/Inventario';
import InventarioBajas from './pages/admin/InventarioBajas';
import InventarioLevantamientos from './pages/admin/InventarioLevantamientos';
import Prestamos from './pages/admin/Prestamos';
import Mantenimiento from './pages/admin/Mantenimiento';
import Catalogo from './pages/admin/Catalogo';
import Reportes from './pages/admin/Reportes';
import AsistenciaSesion from './pages/admin/AsistenciaSesion';
import HistorialAlumno from './pages/admin/HistorialAlumno';
import Auditoria from './pages/admin/Auditoria';
import RespaldosSistema from './pages/admin/RespaldosSistema';
import Adeudos from './pages/admin/Adeudos';
import ConsultaPersona from './pages/admin/ConsultaPersona';
import SesionClase from './pages/docente/SesionClase';
import SesionActiva from './pages/docente/SesionActiva';
import MiHistorial from './pages/docente/MiHistorial';
import MiHorarioDocente from './pages/docente/MiHorarioDocente';
import BuscarDocente from './pages/docente/BuscarDocente';
import HistorialClasesDocente from './pages/docente/HistorialClasesDocente';
import ClaseAsistencia from './pages/docente/ClaseAsistencia';
import SeguimientoGrupos from './pages/docente/SeguimientoGrupos';
import OfflineDocenteConsultas from './pages/docente/OfflineDocenteConsultas';
import FichaAlumnoDocente from './pages/docente/FichaAlumnoDocente';
import EspaciosAdmin from './pages/admin/EspaciosAdmin';
import ApartarEspacio from './pages/espacios/ApartarEspacio';
import BandejaEspacios from './pages/espacios/BandejaEspacios';
import MisSolicitudes from './pages/espacios/MisSolicitudes';
import ComunicadosAdmin from './pages/admin/ComunicadosAdmin';
import AvisoInicioAdmin from './pages/admin/AvisoInicioAdmin';
import MisComunicados from './pages/comunicados/MisComunicados';
import TutoriaAdmin from './pages/admin/TutoriaAdmin';
import MisTutorados from './pages/docente/MisTutorados';
import AccionesTutoriaDocente from './pages/docente/AccionesTutoriaDocente';
import ConsultorioMedico from './pages/medico/ConsultorioMedico';
import AlumnoEstudioSocioeconomico from './pages/alumno/AlumnoEstudioSocioeconomico';
import SEGrupos from './pages/servicios_escolares/SEGrupos';
import SEFichas from './pages/servicios_escolares/SEFichas';
import AutoAsignacion from './pages/AutoAsignacion';
import ValidarConsulta from './pages/ValidarConsulta';
import ValidarActivo from './pages/ValidarActivo';
import ExpedienteAcademico from './pages/academico/ExpedienteAcademico';
import CalendarioAcademico from './pages/academico/CalendarioAcademico';
import ReporteAcademicoGrupos from './pages/academico/ReporteAcademicoGrupos';
import AsistenciaHoy from './pages/academico/AsistenciaHoy';
import PracticasLaboratorio from './pages/laboratorios/PracticasLaboratorio';

import { puedeAbrirDepartamentos } from './utils/accesosDepartamentos';

const PERM_SERVICIOS_ESCOLARES_MANAGE = 'servicios_escolares:manage';
const PERM_DIVISION_CARRERA_MANAGE = 'division_carrera:manage';
const PERM_EXPEDIENTE_ACADEMICO_READ = 'expediente_academico:read';
const PERM_MATERIAS_MANAGE = 'materias:manage';

// ─── Ruta protegida por rol ────────────────────────────────────────────────────
// Usa ROUTE_PERMISSIONS de src/config/permissions.js como fuente de verdad.
// También acepta rolesPermitidos explícito para casos especiales.

function RutaProtegida({ children, rolesPermitidos, permisosPermitidos, path, acceso }) {
  const { usuario, offlineAccess } = useAuth();

  if (!usuario) {
    return <Navigate to="/login" replace />;
  }

  if (offlineAccess && !(/^\/docente(?:\/(?:clase\/[^/]+|horario|historial-clases|seguimiento))?$/.test(window.location.pathname))) {
    return <Navigate to="/docente" replace />;
  }

  // Cambio de contraseña obligatorio pendiente: bloquear toda la app.
  // (El backend también lo bloquea; esto evita pantallas rotas.)
  if (usuario.debe_cambiar_password) {
    return <Navigate to="/cambiar-password" replace />;
  }

  if (acceso && !acceso(usuario)) return <Navigate to={rutaInicialUsuario(usuario)} replace />;

  // Determinar roles permitidos: parámetro explícito > ROUTE_PERMISSIONS > libre
  const allowed = rolesPermitidos ?? (path ? ROUTE_PERMISSIONS[path] : null);

  const permisos = Array.isArray(permisosPermitidos) ? permisosPermitidos : (permisosPermitidos ? [permisosPermitidos] : []);
  const tienePermiso = permisos.length > 0 && permisos.some(p => usuario.permisos?.includes(p));

  if (allowed && !allowed.includes(usuario.rol) && !tienePermiso) {
    // Excepción: usuarios con acceso_consultorio pueden entrar al consultorio
    if (usuario.acceso_consultorio && allowed.includes('MEDICO')) {
      return children;
    }
    // Redirigir a su propio dashboard si intenta acceder a un área no permitida
    return <Navigate to={rutaInicialUsuario(usuario)} replace />;
  }

  return children;
}

function ConsultaDocente({ tipo, children }) {
  const { offlineAccess } = useAuth();
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  useEffect(() => {
    const actualizar = () => setEnLinea(navigator.onLine);
    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    return () => { window.removeEventListener('online', actualizar); window.removeEventListener('offline', actualizar); };
  }, []);
  return offlineAccess || !enLinea ? <OfflineDocenteConsultas tipo={tipo} /> : children;
}

function InicioAlumno() {
  const { usuario } = useAuth();
  return <>
    <AlumnoEstudioSocioeconomico />
    <div className="pointer-events-none fixed bottom-5 right-4 z-[100] w-[min(380px,calc(100vw-2rem))] [&>*]:pointer-events-auto">
      <AvisoInicio key={usuario.id} usuarioId={usuario.id} />
    </div>
  </>;
}

// ─── Redireccionador automático post-login ────────────────────────────────────

function RootRedirect() {
  const { usuario } = useAuth();
  if (!usuario) return <Navigate to="/login" replace />;
  return <Navigate to={rutaInicialUsuario(usuario)} replace />;
}

// ─── App ───────────────────────────────────────────────────────────────────────

function AppRoutes() {
  return (
    <Routes>
      {/* Pública */}
      <Route path="/login" element={<Login />} />
      <Route path="/verificar-recibo/:codigo" element={<VerificarRecibo />} />
      <Route path="/recuperar-password" element={<SolicitarRecuperacion />} />
      <Route path="/recuperar-password/:token" element={<RestablecerPassword />} />
      <Route path="/autoasignacion/:token" element={<AutoAsignacion />} />
      <Route path="/validar/consulta/:token" element={<ValidarConsulta />} />
      <Route path="/validar/activo/:token" element={<ValidarActivo />} />
      <Route path="/evaluaciones/:id" element={<RutaProtegida><Evaluacion /></RutaProtegida>} />
      <Route path="/admin/evaluaciones" element={<RutaProtegida rolesPermitidos={['SUPER_ADMIN']}><Evaluaciones /></RutaProtegida>} />

      {/* Cambio de contraseña obligatorio (requiere sesión, sin rol) */}
      <Route path="/cambiar-password" element={<CambiarPasswordObligatorio />} />

      {/* SUPER_ADMIN: dashboard general de plataforma */}
      <Route
        path="/admin"
        element={
          <RutaProtegida rolesPermitidos={['SUPER_ADMIN','LAB_ADMIN','ADMINISTRATIVO','TUTORIA_ADMIN','SERVICIOS_ESCOLARES']}>
            <DashboardSuperAdmin />
          </RutaProtegida>
        }
      />
      <Route
        path="/lab"
        element={
          <RutaProtegida rolesPermitidos={['SUPER_ADMIN', 'LAB_ADMIN']}>
            <DashboardAdmin />
          </RutaProtegida>
        }
      />
      <Route
        path="/administrativo"
        element={
          <RutaProtegida rolesPermitidos={['ADMINISTRATIVO']}>
            <DashboardAdministrativo />
          </RutaProtegida>
        }
      />
      <Route path="/admin/cobranza" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']} permisosPermitidos={['cobranza:operar', 'cobranza:supervisar', 'cobranza:consultar_departamento', 'cobranza:autorizar_cancelacion']}>
          <Cobranza />
        </RutaProtegida>
      } />
      <Route
        path="/servicios-escolares"
        element={
          <RutaProtegida rolesPermitidos={['SUPER_ADMIN', 'SERVICIOS_ESCOLARES']} permisosPermitidos={PERM_SERVICIOS_ESCOLARES_MANAGE}>
            <DashboardServiciosEscolares />
          </RutaProtegida>
        }
      />
      <Route path="/servicios-escolares/alumnos" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','SERVICIOS_ESCOLARES']} permisosPermitidos={PERM_SERVICIOS_ESCOLARES_MANAGE}>
          <Catalogo modo="alumnos" />
        </RutaProtegida>
      }/>
      <Route path="/servicios-escolares/grupos" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','SERVICIOS_ESCOLARES']} permisosPermitidos={PERM_SERVICIOS_ESCOLARES_MANAGE}>
          <SEGrupos />
        </RutaProtegida>
      }/>
      <Route path="/servicios-escolares/promociones" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','SERVICIOS_ESCOLARES']} permisosPermitidos={PERM_SERVICIOS_ESCOLARES_MANAGE}>
          <SEPromociones />
        </RutaProtegida>
      }/>
      <Route path="/servicios-escolares/estudios-socioeconomicos" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','SERVICIOS_ESCOLARES']} permisosPermitidos={PERM_SERVICIOS_ESCOLARES_MANAGE}>
          <SEFichas />
        </RutaProtegida>
      }/>

      {/* Admin: Laboratorios */}
      <Route
        path="/admin/laboratorios"
        element={
          <RutaProtegida rolesPermitidos={['SUPER_ADMIN', 'LAB_ADMIN', 'RESPONSABLE_LAB']}>
            <Laboratorios />
          </RutaProtegida>
        }
      />
      <Route
        path="/admin/laboratorios/:labId"
        element={
          <RutaProtegida rolesPermitidos={['SUPER_ADMIN', 'LAB_ADMIN', 'RESPONSABLE_LAB']}>
            <LaboratorioDetalle />
          </RutaProtegida>
        }
      />

      {/* Admin: Usuarios */}
      <Route
        path="/admin/usuarios"
        element={
          <RutaProtegida rolesPermitidos={['SUPER_ADMIN']}>
            <Usuarios />
          </RutaProtegida>
        }
      />
      <Route
        path="/admin/departamentos"
        element={
          <RutaProtegida acceso={puedeAbrirDepartamentos}>
            <Departamentos />
          </RutaProtegida>
        }
      />

      <Route path="/admin/aviso-inicio" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']}>
          <AvisoInicioAdmin />
        </RutaProtegida>
      }/>

      {/* Admin: Horarios y Reservaciones */}
      <Route path="/admin/horarios" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','LAB_ADMIN']}>
          <Horarios />
        </RutaProtegida>
      }/>
      <Route path="/admin/reservaciones" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','LAB_ADMIN','RESPONSABLE_LAB','DOCENTE']}>
          <Reservaciones />
        </RutaProtegida>
      }/>
      <Route path="/admin/practicas-laboratorio" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','LAB_ADMIN','RESPONSABLE_LAB']}>
          <PracticasLaboratorio />
        </RutaProtegida>
      }/>

      {/* Admin: Inventario y Préstamos */}
      <Route path="/admin/inventario" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN', 'LAB_ADMIN', 'RESPONSABLE_LAB', 'ADMINISTRATIVO']} permisosPermitidos={['inventario:write', 'inventario:validar']}>
          <Inventario />
        </RutaProtegida>
      }/>
      <Route path="/admin/inventario/bajas" element={<Navigate to="/admin/inventario?tab=bajas" replace />}/>
      <Route path="/admin/inventario/levantamientos" element={<Navigate to="/admin/inventario?tab=levantamientos" replace />}/>
      <Route path="/admin/prestamos" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN', 'LAB_ADMIN', 'RESPONSABLE_LAB']}>
          <Prestamos />
        </RutaProtegida>
      }/>
      <Route path="/admin/mantenimiento" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN', 'LAB_ADMIN', 'RESPONSABLE_LAB', 'ADMINISTRATIVO']} permisosPermitidos={['inventario:read', 'inventario:validar']}>
          <Mantenimiento />
        </RutaProtegida>
      }/>
      <Route path="/admin/catalogo" element={<Navigate to="/division-carrera/materias" replace />}/>
      <Route path="/division-carrera/materias" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']} permisosPermitidos={PERM_MATERIAS_MANAGE}>
          <Catalogo modo="materias" />
        </RutaProtegida>
      }/>
      <Route path="/division-carrera/reportes-academicos" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']} permisosPermitidos={[PERM_DIVISION_CARRERA_MANAGE, PERM_MATERIAS_MANAGE]}>
          <ReporteAcademicoGrupos />
        </RutaProtegida>
      }/>
      <Route path="/division-carrera/asistencia-hoy" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']} permisosPermitidos={[PERM_DIVISION_CARRERA_MANAGE, PERM_MATERIAS_MANAGE]}>
          <AsistenciaHoy />
        </RutaProtegida>
      }/>
      <Route path="/calendario-academico" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','DOCENTE']} permisosPermitidos={[PERM_DIVISION_CARRERA_MANAGE, PERM_MATERIAS_MANAGE]}>
          <CalendarioAcademico />
        </RutaProtegida>
      }/>
      <Route path="/expediente-academico" element={
        <RutaProtegida
          rolesPermitidos={['SUPER_ADMIN','DOCENTE','TUTORIA_ADMIN','SERVICIOS_ESCOLARES']}
          permisosPermitidos={PERM_EXPEDIENTE_ACADEMICO_READ}
        >
          <ExpedienteAcademico />
        </RutaProtegida>
      }/>
      <Route path="/admin/reportes" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN', 'LAB_ADMIN']}>
          <Reportes />
        </RutaProtegida>
      }/>
      <Route path="/admin/historial-alumno" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']}>
          <HistorialAlumno />
        </RutaProtegida>
      }/>
      <Route path="/admin/auditoria" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']}>
          <Auditoria />
        </RutaProtegida>
      }/>
      <Route path="/admin/respaldos" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']}>
          <RespaldosSistema />
        </RutaProtegida>
      }/>
      <Route path="/admin/adeudos" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']}>
          <Adeudos />
        </RutaProtegida>
      }/>
      <Route path="/admin/consulta-persona" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']}>
          <ConsultaPersona />
        </RutaProtegida>
      }/>

      {/* Espacios Institucionales */}
      <Route path="/admin/espacios" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN']}>
          <EspaciosAdmin />
        </RutaProtegida>
      }/>
      <Route path="/espacios/apartar" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','LAB_ADMIN','ADMINISTRATIVO','DOCENTE']}>
          <ApartarEspacio />
        </RutaProtegida>
      }/>
      <Route path="/espacios/bandeja" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','LAB_ADMIN','ADMINISTRATIVO','DOCENTE']}>
          <BandejaEspacios />
        </RutaProtegida>
      }/>
      <Route path="/espacios/mis-solicitudes" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','LAB_ADMIN','ADMINISTRATIVO','DOCENTE']}>
          <MisSolicitudes />
        </RutaProtegida>
      }/>

      {/* Comunicados Institucionales */}
      <Route path="/comunicados" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','LAB_ADMIN','RESPONSABLE_LAB','ADMINISTRATIVO','TUTORIA_ADMIN','DOCENTE']}>
          <MisComunicados />
        </RutaProtegida>
      }/>
      <Route path="/admin/comunicados" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','LAB_ADMIN','TUTORIA_ADMIN']} permisosPermitidos="comunicados:write">
          <ComunicadosAdmin />
        </RutaProtegida>
      }/>

      {/* Asistencia de sesión — SUPER_ADMIN, LAB_ADMIN y DOCENTE */}
      <Route path="/admin/sesion/:sesionId/asistencia" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN', 'LAB_ADMIN', 'DOCENTE']}>
          <AsistenciaSesion />
        </RutaProtegida>
      }/>

      {/* Sesión activa — accesible para todos los roles autenticados */}
      <Route path="/admin/sesion/:sesionId" element={
        <RutaProtegida path="/admin/sesion/:sesionId">
          <SesionActiva />
        </RutaProtegida>
      }/>

      {/* Docente */}
      <Route path="/docente" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <DashboardDocente />
        </RutaProtegida>
      }/>
      <Route path="/docente/horario" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <ConsultaDocente tipo="horario"><MiHorarioDocente /></ConsultaDocente>
        </RutaProtegida>
      }/>
      <Route path="/docente/buscar-docente" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <BuscarDocente />
        </RutaProtegida>
      }/>
      <Route path="/docente/historial-clases" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <ConsultaDocente tipo="historial"><HistorialClasesDocente /></ConsultaDocente>
        </RutaProtegida>
      }/>
      <Route path="/docente/reportes-tutoria" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <AccionesTutoriaDocente />
        </RutaProtegida>
      }/>
      <Route path="/docente/laboratorio" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <SesionClase />
        </RutaProtegida>
      }/>
      <Route path="/docente/practicas-laboratorio" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <PracticasLaboratorio />
        </RutaProtegida>
      }/>
      <Route path="/docente/clase/:claseId" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <ClaseAsistencia />
        </RutaProtegida>
      }/>
      <Route path="/docente/seguimiento" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <ConsultaDocente tipo="seguimiento"><SeguimientoGrupos /></ConsultaDocente>
        </RutaProtegida>
      }/>
      <Route path="/docente/seguimiento/:cargaId/alumno/:alumnoId" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <FichaAlumnoDocente />
        </RutaProtegida>
      }/>
      <Route path="/docente/sesion/:sesionId" element={
        <RutaProtegida rolesPermitidos={['DOCENTE','SUPER_ADMIN','LAB_ADMIN']}>
          <SesionActiva />
        </RutaProtegida>
      }/>

      {/* Asistencia accesible para docente */}
      <Route path="/docente/sesion/:sesionId/asistencia" element={
        <RutaProtegida rolesPermitidos={['DOCENTE','SUPER_ADMIN','LAB_ADMIN']}>
          <AsistenciaSesion />
        </RutaProtegida>
      }/>

      {/* Reservaciones también accesibles para docente desde su panel */}
      <Route path="/docente/reservaciones" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <Reservaciones />
        </RutaProtegida>
      }/>

      {/* Historial del docente */}
      <Route path="/docente/historial" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <MiHistorial />
        </RutaProtegida>
      }/>

      {/* Tutoría — panel docente */}
      <Route path="/docente/mis-tutorados" element={
        <RutaProtegida rolesPermitidos={['DOCENTE']}>
          <MisTutorados />
        </RutaProtegida>
      }/>

      {/* Tutoría — panel responsable */}
      <Route path="/admin/tutoria" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','TUTORIA_ADMIN']}>
          <TutoriaAdmin />
        </RutaProtegida>
      }/>
      <Route path="/admin/tutoria/estudio-socioeconomico" element={
        <RutaProtegida rolesPermitidos={['SUPER_ADMIN','SERVICIOS_ESCOLARES']} permisosPermitidos={PERM_SERVICIOS_ESCOLARES_MANAGE}>
          <Navigate to="/servicios-escolares/estudios-socioeconomicos" replace />
        </RutaProtegida>
      }/>

      {/* Alumno — estudio socioeconomico */}
      <Route path="/alumno" element={
        <RutaProtegida rolesPermitidos={['ALUMNO']}>
          <InicioAlumno />
        </RutaProtegida>
      }/>
      <Route path="/alumno/estudio-socioeconomico" element={
        <RutaProtegida rolesPermitidos={['ALUMNO']}>
          <InicioAlumno />
        </RutaProtegida>
      }/>

      {/* Consultorio Médico */}
      <Route path="/medico/consultorio" element={
        <RutaProtegida rolesPermitidos={['MEDICO','SUPER_ADMIN']}>
          <ConsultorioMedico />
        </RutaProtegida>
      }/>

      {/* Raíz → redirección inteligente */}
      <Route path="/" element={<RootRedirect />} />

      {/* 404 → login */}
      <Route path="*" element={<Navigate to="/login" replace />} />

    </Routes>
  );
}

function AvisosAplicacion() {
  const { pathname } = useLocation();
  const { usuario } = useAuth();
  if (pathname.startsWith('/verificar-recibo/')) return null;
  return <><PWAInstallBanner /><AppUpdateNotice />{usuario && !pathname.startsWith('/evaluaciones/') && !pathname.startsWith('/admin/evaluaciones') && <div className="pointer-events-none fixed bottom-24 right-4 z-[100] w-[min(430px,calc(100vw-2rem))] [&>*]:pointer-events-auto"><InvitacionEvaluacion usuarioId={usuario.id} /></div>}</>;
}

export default function App() {
  return (
    <PWAInstallProvider>
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <PeriodoProvider>
            <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <AppRoutes />
              <AvisosAplicacion />
            </BrowserRouter>
          </PeriodoProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
    </PWAInstallProvider>
  );
}
