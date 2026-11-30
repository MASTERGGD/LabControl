const esAdmin = usuario => usuario?.rol === 'SUPER_ADMIN';
export const puedeAbrirEscolares = usuario =>
  esAdmin(usuario) || usuario?.rol === 'SERVICIOS_ESCOLARES' || Boolean(usuario?.permisos?.includes('servicios_escolares:manage'));
export const puedeAbrirMaterias = usuario =>
  esAdmin(usuario) || ['materias:manage', 'division_carrera:manage'].some(permiso => usuario?.permisos?.includes(permiso));
export const puedeAbrirDepartamentos = usuario =>
  Boolean(usuario?.responsable_departamento) || puedeAbrirEscolares(usuario) || puedeAbrirMaterias(usuario);
export const puedeGestionarPermisos = (usuario, departamento) =>
  Boolean(departamento?.activo && (esAdmin(usuario) || (usuario?.id && departamento.responsable_id === usuario.id)));
