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
  act(() => { host.querySelector("details").open = true; });
  const [desde, hasta] = host.querySelectorAll('input[type="date"]');
  escribir(desde, "2026-11-05");
  escribir(hasta, "2026-11-05");
  click("Requieren atención");
  expect(host.querySelectorAll("article")).toHaveLength(1);
  expect(host.textContent).toContain("Mostrando 1 de 3 reportes");
  expect([...host.querySelectorAll("dl dd")].slice(0, 4).map(node => node.firstElementChild.textContent))
    .toEqual(["3", "2", "1", "0"]);
});
