export const TIPOS = [
  ['RECESO_CLASES', 'Receso de clases', '#e11d48', false, 'Pausa', '⏸'],
  ['SUSPENSION_DOCENTE', 'Suspensión docente', '#be123c', false, 'Suspensión', '!'],
  ['SUSPENSION_GENERAL', 'Suspensión general', '#b91c1c', false, 'Suspensión', '!'],
  ['REPOSICION', 'Reposición autorizada', '#059669', true, 'Hito académico', '↻'],
  ['EVALUACION', 'Evaluaciones', '#d97706', true, 'Evaluación', '✎'],
  ['ACTIVIDAD_INSTITUCIONAL', 'Actividad institucional', '#2563eb', true, 'Institucional', '◆'],
  ['INSCRIPCIONES', 'Inscripciones o reinscripciones', '#7c3aed', true, 'Administrativo', '▣'],
  ['INICIO_CUATRIMESTRE', 'Inicio de cuatrimestre', '#059669', true, 'Hito académico', '▶'],
  ['FIN_CUATRIMESTRE', 'Fin de cuatrimestre', '#047857', true, 'Hito académico', '■'],
  ['FIN_ACTIVIDADES_ACADEMICAS', 'Fin de actividades académicas', '#0f766e', true, 'Hito académico', '✓'],
  ['OTRO', 'Otra actividad', '#64748b', true, 'Otro', '•'],
];
export const TIPO_MAP = Object.fromEntries(TIPOS.map(t => [t[0], t]));

export const ICONO_CALENDARIO = {
  RECESO_CLASES: 'calendario', SUSPENSION_DOCENTE: 'incidente', SUSPENSION_GENERAL: 'incidente',
  REPOSICION: 'actualizar', EVALUACION: 'servicio', ACTIVIDAD_INSTITUCIONAL: 'edificio',
  INSCRIPCIONES: 'alumno', INICIO_CUATRIMESTRE: 'sesion', FIN_CUATRIMESTRE: 'activo',
  FIN_ACTIVIDADES_ACADEMICAS: 'activo', OTRO: 'calendario',
};
