import React, { act } from "react";
import { createRoot } from "react-dom/client";
import ReportesRecibidos, { reportesDelPeriodo, requiereAtencion } from "./ReportesRecibidos";

const reporte = {
  id: 1, titulo: "Reporte individual", periodo: "SEP-DIC 2026", categoria: "ACADEMICO",
  prioridad: "ALTA", prioridad_confirmada: true, estado: "ENVIADO", creado_en: "2026-11-05T18:00:00",
  alumno_nombre: "Ángela Ejemplo", matricula: "PRUEBA1", materia: "Programación",
  reportado_por: "Docente de prueba", grupo_tutorado_id: 4, es_reporte_grupal: false,
  detalle: "ORIGINAL\n" + "Contenido de prueba ".repeat(25),
};

let host, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const boton = texto => [...host.querySelectorAll("button")].find(b => b.textContent.startsWith(texto));
const click = texto => act(() => boton(texto).click());
const render = props => act(() => root.render(<ReportesRecibidos
  reportes={[]} sinPeriodo={0} estadoConsulta="listo" {...props} />));
const escribir = (input, texto) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, texto);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});

test("agrupa por periodo del reporte y conserva el criterio de atención", () => {
  const actual = { ...reporte, estado: "EN_SEGUIMIENTO" };
  const canalizado = { ...reporte, id: 2, estado: "CANALIZADO" };
  const anterior = { ...reporte, id: 3, grupo_reporte: { periodo: "MAY-AGO 2026" } };
  const sinPeriodo = { ...reporte, id: 4, periodo: null };
  expect(reportesDelPeriodo([actual, canalizado, anterior, sinPeriodo], "sep-dic 2026"))
    .toEqual({ reportes: [actual, canalizado], sinPeriodo: 1 });
  expect([actual, canalizado].filter(requiereAtencion)).toEqual([actual]);
});

test("busca más allá de la primera página y conserva búsqueda y descripción original al expandir", () => {
  const otros = Array.from({ length: 20 }, (_, i) => ({
    ...reporte, id: i + 2, titulo: "Otro reporte", alumno_nombre: "Otro estudiante",
    matricula: "OTRO", materia: "Otra materia", creado_en: "2026-11-06T18:00:00",
  }));
  const onEstado = jest.fn();
  render({ reportes: [reporte, ...otros], onEstado });
  expect(host.querySelectorAll("article")).toHaveLength(10);
  expect(host.querySelector("nav").textContent).toContain("Página 1 de 3");
  const buscador = host.querySelector("input[type=search]");
  escribir(buscador, "angela prueba1 programacion");
  expect(host.querySelectorAll("article")).toHaveLength(1);
  expect(host.textContent).toContain("Mostrando 1 de 21 reportes");
  click("Ver detalle");
  expect(boton("Ocultar detalle").getAttribute("aria-expanded")).toBe("true");
  expect(host.querySelector("article section p").textContent).toBe(reporte.detalle);
  click("Confirmar recepción");
  expect(onEstado).toHaveBeenCalledWith(reporte, "RECIBIDO");
  click("Ocultar detalle");
  expect(buscador.value).toBe("angela prueba1 programacion");
});

test("distingue fallo, estado vacío y acciones de una incidencia grupal", () => {
  const onReintentar = jest.fn();
  render({ estadoConsulta: "error", onReintentar });
  expect(host.querySelector('[role="alert"]').textContent).toContain("No se pudieron consultar");
  expect(host.querySelector("[hidden]").textContent).toContain("No hay reportes recibidos");
  click("Reintentar");
  expect(onReintentar).toHaveBeenCalledTimes(1);
  render({ reportes: [{ ...reporte, es_reporte_grupal: true, grupo: "1° A", acciones_docente_pendientes: 1 }] });
  click("Ver detalle");
  expect(host.textContent).toContain("Incidencia grupal");
  expect(host.textContent).not.toContain("PRUEBA1");
  expect(boton("Canalizar a Tutoría")).toBeUndefined();
  expect(boton("Resolver y cerrar")).toBeUndefined();
});

test("combina fechas locales y estado sin recalcular los indicadores", () => {
  render({ reportes: [
    { ...reporte, creado_en: "2026-11-06T04:00:00" },
    { ...reporte, id: 2, estado: "CANALIZADO", creado_en: "2026-11-06T04:00:00" },
    { ...reporte, id: 3, creado_en: "2026-11-06T07:00:00" },
  ] });
  click("Más filtros");
  const [desde, hasta] = host.querySelectorAll('input[type="date"]');
  escribir(desde, "2026-11-05");
  escribir(hasta, "2026-11-05");
  click("Requieren atención");
  expect(host.querySelectorAll("article")).toHaveLength(1);
  expect(host.textContent).toContain("Mostrando 1 de 3 reportes");
  expect([...host.querySelectorAll('[aria-label="Indicadores y acceso rápido a filtros"] button span:nth-child(2)')].map(node => node.textContent))
    .toEqual(["3", "2", "1", "0"]);
});

test("consulta solo relaciones autorizadas y ordena las actuaciones con fecha real", () => {
  const onAbrirCanalizacion = jest.fn();
  const onAbrirExpediente = jest.fn();
  const canalizado = { ...reporte, alumno_id: 9, estado: "CANALIZADO", canalizacion_id: 33,
    recibido_en: "2026-11-06T16:00:00", cerrado_en: "2026-11-10T16:00:00" };
  render({ reportes: [canalizado], canalizaciones: [{ id: 99 }], onAbrirCanalizacion, onAbrirExpediente });
  click("Ver detalle");
  expect(boton("Consultar canalización")).toBeUndefined();
  expect(boton("Ver expediente del alumno")).toBeUndefined();
  expect(host.querySelector("ol li:last-child time")).toBeNull();

  render({ reportes: [canalizado], alumnos: [{ id: 9 }],
    canalizaciones: [{ id: 33, fecha_solicitud: "2026-11-07T16:00:00" }], onAbrirCanalizacion, onAbrirExpediente });
  expect([...host.querySelectorAll("ol li > p.font-semibold")].map(p => p.textContent)).toEqual([
    "Registro del reporte", "Recepción confirmada", "Canalización F-DC-08 registrada", "Cierre registrado",
  ]);
  click("Consultar canalización");
  click("Ver expediente del alumno");
  expect(onAbrirCanalizacion).toHaveBeenCalledWith(33, expect.objectContaining({ reporteId: 1, expandidos: [1] }));
  expect(onAbrirExpediente).toHaveBeenCalledWith(9, expect.objectContaining({ reporteId: 1, expandidos: [1] }));
  expect(boton("Resolver y cerrar")).toBeUndefined();
});

test("filtra desde el indicador y permite consultar la resolución sin modificar un reporte concluido", () => {
  const onEstado = jest.fn();
  render({ reportes: [reporte, { ...reporte, id: 2, estado: "CERRADO", resultado: "Resultado existente" }],
    onEstado, renderResultado: texto => <p>{texto}</p> });
  act(() => host.querySelector('[aria-label="Filtrar por concluidos, 1"]').click());
  expect(host.querySelectorAll("article")).toHaveLength(1);
  click("Consultar resolución");
  expect(host.querySelector("article").textContent).toContain("Resultado existente");
  expect(boton("Confirmar recepción")).toBeUndefined();
  expect(onEstado).not.toHaveBeenCalled();
});

test("restaura búsqueda, filtros adicionales y expansión al volver de otro registro", () => {
  const onRestaurado = jest.fn();
  render({ reportes: [reporte], onRestaurado, retorno: {
    filtros: { texto: "prueba1", categoria: "ACADEMICO", orden: "antiguos" },
    expandidos: [1], masFiltros: false, pagina: 1, reporteId: 1, desplazamiento: 400,
  } });
  expect(host.querySelector('input[type="search"]').value).toBe("prueba1");
  expect(boton("Más filtros").textContent).toContain("1 activos");
  expect(boton("Ocultar detalle").getAttribute("aria-expanded")).toBe("true");
  expect(onRestaurado).toHaveBeenCalledTimes(1);
});
