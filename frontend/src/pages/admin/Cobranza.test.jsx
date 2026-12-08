let mockParametros = '';
let mockPeriodoSeleccionado;
jest.mock('react-router-dom', () => ({ useSearchParams: () => [new URLSearchParams(mockParametros)] }));
jest.mock('../../context/PeriodoContext', () => ({ usePeriodo: () => ({
  periodos: [{ clave: 'SEP-DIC 2026' }], periodo: mockPeriodoSeleccionado,
}) }));
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import api from '../../hooks/useApi';
import Cobranza from './Cobranza';

jest.mock('../../components/AdminLayout', () => ({ __esModule: true, default: ({ children }) => children }));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ usuario: { id: 4 } }) }));
jest.mock('../../hooks/useApi', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), put: jest.fn() } }));

test('abre el historial en el departamento indicado con Hoy seleccionado', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  mockParametros = 'vista=historial&rango=hoy&departamento=2';
  const host = document.createElement('div');
  const root = createRoot(host);
  api.get.mockImplementation(async url => ({ data: url === '/cobranza' ? [{ id: 1 }, { id: 2 }] :
    url.endsWith('/pagos') ? { recibos: [], resumen: { cantidad: 0, importe_centavos: 0 } } : [] }));
  try {
    await act(async () => root.render(<Cobranza />));
    expect(api.get).toHaveBeenCalledWith('/cobranza/2/pagos', { params: { rango: 'hoy', pagina: 1, por_pagina: 10, exportable: true } });
    expect([...host.querySelectorAll('button')].find(el => el.textContent === 'Hoy').getAttribute('aria-pressed')).toBe('true');
  } finally {
    act(() => root.unmount());
    mockParametros = '';
  }
});

test('usa el estado actualizado y separa impresión y descarga del recibo cancelado', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  mockParametros = 'vista=historial&departamento=1';
  const abrirModal = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  const host = document.createElement('div');
  const root = createRoot(host);
  const boton = texto => [...host.querySelectorAll('button')].find(el => el.textContent === texto);
  const recibo = { id: 3, folio: 'CJ-00000003', estado: 'REGISTRADO', medio: 'EFECTIVO', importe_centavos: 15000 };
  const blob = new Blob(['%PDF-prueba'], { type: 'application/pdf' });
  api.get.mockImplementation(async ruta => {
    if (ruta === '/cobranza') return { data: [{ id: 1 }] };
    if (ruta.endsWith('/pagos')) return { data: { recibos: [recibo], resumen: { cantidad: 1 } } };
    if (ruta.endsWith('/detalle')) return { data: { ...recibo, estado: 'CANCELADO', eventos: [] } };
    if (ruta.endsWith('/recibo.pdf')) return { data: blob };
    return { data: [] };
  });
  const pdfDoc = document.implementation.createHTMLDocument();
  const ventana = { document: pdfDoc, location: { replace: jest.fn() }, addEventListener: jest.fn(),
    removeEventListener: jest.fn(), close: jest.fn() };
  const abrir = jest.spyOn(window, 'open').mockReturnValue(ventana);
  const imprimirPagina = jest.spyOn(window, 'print').mockImplementation(() => {});
  const descargar = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
    expect(this.download).toBe('Recibo_CJ-00000003.pdf');
    expect(this.href).toBe('blob:https://siga.test/recibo');
  });
  const { createObjectURL, revokeObjectURL } = URL;
  URL.createObjectURL = jest.fn(() => 'blob:https://siga.test/recibo');
  URL.revokeObjectURL = jest.fn();
  jest.useFakeTimers();
  try {
    await act(async () => root.render(<Cobranza />));
    await act(async () => host.querySelector('[aria-label="Acciones del folio CJ-00000003"]').click());
    await act(async () => boton('Ver detalle del pago').click());
    const panel = host.querySelector('[aria-label="Recibo de pago"]');
    expect(panel.textContent).toContain('Pago cancelado');
    expect(panel.textContent).toContain('Importe original');
    expect(panel.textContent).not.toContain('Pago registrado');
    const papel = panel.querySelector('select');
    expect(papel.value).toBe('a4-triple');
    await act(async () => {
      papel.value = 'carta-triple';
      papel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const consulta = ['/cobranza/1/pagos/3/recibo.pdf', { responseType: 'blob', params: { formato: 'carta-triple' } }];
    await act(async () => boton('Descargar PDF').click());
    expect(api.get).toHaveBeenLastCalledWith(...consulta);
    expect(descargar).toHaveBeenCalledTimes(1);
    expect(abrir).not.toHaveBeenCalled();

    await act(async () => boton('Imprimir recibo').click());
    expect(api.get).toHaveBeenLastCalledWith(...consulta);
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(descargar).toHaveBeenCalledTimes(1);
    const iframe = pdfDoc.querySelector('iframe');
    const imprimirPDF = jest.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { print: imprimirPDF } });
    iframe.dispatchEvent(new Event('load'));
    expect(imprimirPDF).toHaveBeenCalledTimes(1);
    expect(imprimirPagina).not.toHaveBeenCalled();
    expect(pdfDoc.querySelector('a').textContent).toBe('Abrir en el visor PDF');
    expect(pdfDoc.querySelector('a').href).toBe(iframe.src);
    const bloqueo = new Event('securitypolicyviolation');
    Object.assign(bloqueo, { effectiveDirective: 'frame-src', blockedURI: 'blob' });
    pdfDoc.dispatchEvent(bloqueo);
    expect(ventana.location.replace).toHaveBeenCalledWith(iframe.src);
    expect(descargar).toHaveBeenCalledTimes(1);

    abrir.mockReturnValueOnce(null);
    await act(async () => boton('Imprimir recibo').click());
    expect(host.querySelector('[role="alert"]').textContent).toContain('descarga el recibo');
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
    HTMLDialogElement.prototype.showModal = abrirModal;
    abrir.mockRestore();
    imprimirPagina.mockRestore();
    descargar.mockRestore();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    mockParametros = '';
  }
});

test('la configuración del PIN distingue campos inválidos, contraseña incorrecta y guardado confirmado', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const abrir = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const boton = texto => [...host.querySelectorAll('button')].find(el => el.textContent === texto);
  api.get.mockImplementation(async url => ({ data: url === '/cobranza' ? [{ id: 1, puede_configurar_pin: true }] :
    url.endsWith('/cancelaciones') ? { totales: { PENDIENTE: 0, AUTORIZADA: 0, RECHAZADA: 0 }, solicitudes: [] } :
      url.endsWith('/caja') ? { requiere_turno: true, turno: null } : [] }));
  api.put.mockRejectedValueOnce({ response: { data: { detail: 'La contraseña de SIGA es incorrecta' } } })
    .mockResolvedValueOnce({ data: { pin_configurado: true } });
  try {
    await act(async () => root.render(<Cobranza />));
    await act(async () => boton('Cancelaciones').click());
    await act(async () => boton('Configurar PIN de cancelación').click());
    const form = boton('Guardar PIN').form;
    const enviar = () => act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    const escribirPin = valor => act(async () => {
      const input = form.elements.pin;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, valor);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await escribirPin('1234567');
    expect(form.textContent).toContain('Falta 1 dígito');
    await escribirPin('1234567A');
    expect(form.textContent).toContain('sin letras ni espacios');
    await act(async () => boton('Mostrar PIN').click());
    expect(form.elements.pin.type).toBe('text');
    expect(form.elements.confirmacion.type).toBe('text');
    expect(form.elements.contrasena.type).toBe('password');
    form.elements.contrasena.value = 'Prueba local';
    await escribirPin('82170394');
    form.elements.confirmacion.value = '00000000';
    await enviar();
    expect(form.textContent).toContain('La confirmación debe coincidir');
    expect(api.put).not.toHaveBeenCalled();
    form.elements.confirmacion.value = form.elements.pin.value;
    await enviar();
    expect(form.textContent).toContain('La contraseña de SIGA es incorrecta');
    expect(form.elements.contrasena.value).toBe('');
    form.elements.contrasena.value = 'Prueba corregida';
    await enviar();
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.textContent).toContain('PIN de cancelación guardado.');
    expect(boton('Cambiar PIN de cancelación')).toBeDefined();
  } finally {
    act(() => root.unmount());
    host.remove();
    HTMLDialogElement.prototype.showModal = abrir;
  }
});

test('registra una transferencia verificada sin turno y bloquea referencia duplicada e importe distinto', async () => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const mostrarDialogo = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  let turno = null;
  let ocupada = false;
  const boton = texto => [...host.querySelectorAll('button')].find(el => el.textContent.trim() === texto);
  const cambiar = async (campo, valor) => act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(campo), 'value').set.call(campo, valor);
    campo.dispatchEvent(new Event(campo.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
  api.get.mockImplementation(async url => {
    if (url === '/cobranza') return { data: [{ id: 1, control_caja: true }] };
    if (url.endsWith('/caja')) return { data: { requiere_turno: true, turno, ocupada } };
    if (url.endsWith('/beneficios')) return { data: { beneficios: [], conceptos_sin_permiso: [], puede_aplicar: true } };
    if (url.endsWith('/conceptos')) return { data: [{ id: 8, nombre: 'Constancia', importe_centavos: 35000, activo: true }] };
    return { data: [{ id: 7, nombre: 'Alumna Ejemplo', matricula: 'TEST007', periodo: 'SEP-DIC 2026' }] };
  });
  api.post.mockImplementation(async (url, datos) => {
    if (url.endsWith('/caja/abrir')) {
      turno = { id: 9, folio: 'TC-000009', fondo_centavos: 0 };
      return { data: turno };
    }
    if (url.endsWith('/consultar-referencia')) return { data: { usada: datos.referencia === 'DUP-1' } };
    return { data: { folio: 'CJ-00000001', medio: 'TRANSFERENCIA', importe_centavos: 35000,
      referencia: datos.referencia, observacion_recibo: datos.observacion_recibo } };
  });
  try {
    await act(async () => root.render(<Cobranza />));
    expect(host.textContent).toContain('Cobro en efectivo');
    expect(host.textContent).toContain('Transferencia o servicio cubierto');
    await act(async () => boton('Registrar operación').click());
    await cambiar(host.querySelector('input[role="combobox"]'), 'TEST007');
    await act(async () => jest.advanceTimersByTime(300));
    await act(async () => host.querySelector('[aria-label="Coincidencias de alumnos"] [role="option"]').click());
    await cambiar(host.querySelector('[name="concepto"]'), '8');
    const efectivo = host.querySelector('[name="medio"][value="EFECTIVO"]');
    const banco = host.querySelector('[name="medio"][value="TRANSFERENCIA"]');
    expect(efectivo.disabled).toBe(true);
    expect(banco.checked).toBe(true);
    expect(host.textContent).toContain('Requiere una caja abierta');
    await cambiar(host.querySelector('[name="referenciaBanco"]'), 'EN-CAPTURA');
    await act(async () => boton('Abrir caja').click());
    await act(async () => boton('Confirmar apertura').click());
    expect(efectivo.disabled).toBe(false);
    expect(host.querySelector('[name="concepto"]').value).toBe('8');
    expect(host.querySelector('[name="referenciaBanco"]').value).toBe('EN-CAPTURA');
    expect(host.textContent).toContain('Alumna Ejemplo');
    await act(async () => efectivo.click());
    turno = null;
    ocupada = true;
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(efectivo.disabled).toBe(true);
    expect(boton('Abrir caja')).toBeUndefined();
    expect(boton('Confirmar pago y emitir recibo').disabled).toBe(true);
    await act(async () => host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(api.post.mock.calls.filter(([url]) => url.endsWith('/pagos'))).toHaveLength(0);
    await act(async () => banco.click());
    const referencia = host.querySelector('[name="referenciaBanco"]');
    await cambiar(referencia, 'DUP-1');
    await act(async () => referencia.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    expect(host.textContent).toContain('La referencia bancaria ya está registrada.');
    await cambiar(referencia, 'REF-350');
    const importeTransferido = host.querySelector('[name="transferido"]');
    const estadoImporte = () => host.querySelector('#importe-transferido-estado').textContent;
    const resumenPago = host.querySelector('[aria-label="Resumen del cobro"]');
    expect(estadoImporte()).toContain('Captura el importe transferido');
    expect(resumenPago.textContent).not.toContain('Diferencia');
    for (const [valor, mensaje] of [['ABC', 'importe transferido válido'], ['350.001', 'importe transferido válido'],
      ['1000000.01', 'importe transferido válido'], ['0', 'importe transferido válido'],
      ['250', 'Faltan $100.00'], ['349.99', 'Faltan $0.01'], ['350.01', 'Excedente de $0.01'],
      ['450', 'Excedente de $100.00']]) {
      await cambiar(importeTransferido, valor);
      expect(estadoImporte()).toContain(mensaje);
      expect(importeTransferido.getAttribute('aria-invalid')).toBe('true');
      expect(boton('Confirmar pago y emitir recibo').disabled).toBe(true);
      expect(resumenPago.textContent.includes('Diferencia')).toBe(!mensaje.includes('válido'));
    }
    expect(estadoImporte()).toContain('informa a Finanzas');
    expect(host.textContent).not.toContain('Efectivo recibido');
    await cambiar(importeTransferido, '350');
    expect(estadoImporte()).toContain('coincide con el total');
    expect(resumenPago.textContent).toContain('Diferencia$0.00');
    const confirmar = boton('Confirmar pago y emitir recibo');
    expect(confirmar.disabled).toBe(true);
    await act(async () => host.querySelector('[name="verificada"]').click());
    expect(confirmar.disabled).toBe(false);
    const campoObservacion = host.querySelector('#observacion-recibo');
    expect(host.textContent).toContain('0/500 caracteres');
    expect(host.textContent).toContain('Será visible en los tres ejemplares.');
    await cambiar(campoObservacion, 'Á'.repeat(501));
    expect(confirmar.disabled).toBe(true);
    expect(host.textContent).toContain('501/500 caracteres');
    const primerasLineas = 'Primera <b>línea</b> & texto\nSegunda línea. ';
    const observacion = primerasLineas.padEnd(500, 'Á');
    await cambiar(campoObservacion, observacion);
    expect(confirmar.disabled).toBe(false);
    expect(host.textContent).toContain('500/500 caracteres');
    await act(async () => confirmar.click());
    expect(api.post).toHaveBeenCalledWith('/cobranza/1/pagos', expect.objectContaining({
      medio: 'TRANSFERENCIA', importe_centavos: 35000, transferido_centavos: 35000,
      transferencia_verificada: true, referencia: 'REF-350', turno_id: null, observacion_recibo: observacion,
    }));
    expect(host.textContent).toContain(observacion);
    expect(host.querySelector('#observacion-recibo')).toBeNull();
    expect(host.querySelector('[aria-label="Confirmación del cobro"]')).toBe(document.activeElement);
    const papel = host.querySelector('select[aria-describedby="recibo-ejemplares"]');
    expect(papel.labels[0].firstChild.textContent.trim()).toBe('Tamaño de papel');
    expect([...papel.options].map(opcion => opcion.textContent)).toEqual(['A4', 'Carta']);
    expect(papel.value).toBe('a4-triple');
    expect(host.querySelector('input[role="combobox"]')).toBeNull();
    for (const accion of ['Imprimir recibo', 'Descargar PDF', 'Ir al historial', 'Registrar otro pago']) {
      expect(boton(accion)).toBeDefined();
    }
    await act(async () => boton('Registrar otro pago').click());
    expect(host.querySelector('[aria-label="Confirmación del cobro"]')).toBeNull();
    expect(host.querySelector('input[role="combobox"]')).toBe(document.activeElement);
    expect(document.activeElement.value).toBe('');
    expect(host.querySelector('[name="concepto"]').value).toBe('');
    expect(api.post.mock.calls.filter(([url]) => url.endsWith('/pagos'))).toHaveLength(1);
  } finally {
    act(() => root.unmount());
    HTMLDialogElement.prototype.showModal = mostrarDialogo;
    sessionStorage.clear();
    host.remove();
    jest.useRealTimers();
  }
});

test.each([
  ['permiso', { beneficios: [], conceptos_sin_permiso: [8], puede_aplicar: false },
    true],
  ['vigencia', { beneficios: [], conceptos_sin_permiso: [], puede_aplicar: true },
    true],
  ['exención', { beneficios: [{ id: 5, concepto_ids: [8, 9], nombre: 'Promedio de 10', puntos_base: 10000 }],
    conceptos_sin_permiso: [], puede_aplicar: true }, null],
])('reinscripción explica la disponibilidad y permite revisar el pago (%s)', async (escenario, catalogo, mensaje) => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const controlCaja = escenario === 'exención';
  const boton = texto => [...host.querySelectorAll('button')].find(el => el.textContent === texto);
  const cambiar = async (campo, valor) => act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(campo), 'value').set.call(campo, valor);
    campo.dispatchEvent(new Event(campo.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
  api.get.mockImplementation(async url => {
    if (url === '/cobranza') return { data: [{ id: 1, control_caja: controlCaja }] };
    if (url.endsWith('/caja')) return { data: { requiere_turno: controlCaja, turno: null } };
    if (url.endsWith('/beneficios')) return { data: catalogo };
    if (url.endsWith('/conceptos')) return { data: [{
      id: 8, nombre: 'Reinscripción', clave: 'RE', importe_centavos: 35000, activo: true,
    }, { id: 9, nombre: 'Otra modalidad', importe_centavos: 60000, activo: true }] };
    return { data: [{ id: 7, nombre: 'Alumna Ejemplo', matricula: 'TEST007', periodo: 'SEP-DIC 2026' }] };
  });
  try {
    document.body.appendChild(host);
    await act(async () => root.render(<Cobranza />));
    expect(boton('Continuar sin turno')).toBeUndefined();
    if (controlCaja) {
      await act(async () => boton('Registrar operación').click());
    } else {
      expect(boton('Control de caja')).toBeUndefined();
      expect(api.get.mock.calls.some(([url]) => url.endsWith('/caja'))).toBe(false);
    }
    await cambiar(host.querySelector('input[role="combobox"]'), 'TEST007');
    await act(async () => jest.advanceTimersByTime(300));
    await act(async () => host.querySelector('[aria-label="Coincidencias de alumnos"] [role="option"]').click());
    await cambiar(host.querySelector('fieldset select'), '8');
    if (mensaje) {
      expect(host.textContent).not.toContain('Becas y descuentos');
      expect(host.querySelectorAll('fieldset select')).toHaveLength(1);
      return;
    }
    expect(host.textContent).toContain('Becas y descuentos');
    expect(host.textContent).toContain('Resumen de pago');
    await cambiar(host.querySelectorAll('fieldset select')[1], '5');
    await cambiar(host.querySelector('select[name="concepto"]'), '9');
    expect(host.querySelectorAll('fieldset select')[1].value).toBe('');
    expect([...host.querySelectorAll('fieldset select')[1].options].some(o => o.value === '5')).toBe(true);
    await cambiar(host.querySelector('select[name="concepto"]'), '8');
    await cambiar(host.querySelectorAll('fieldset select')[1], '5');
    mockPeriodoSeleccionado = { clave: 'ENE-ABR 2027' };
    await act(async () => root.render(<Cobranza />));
    expect(host.querySelectorAll('fieldset select')[1].value).toBe('');
    await cambiar(host.querySelectorAll('fieldset select')[1], '5');
    await act(async () => boton('Cambiar alumno').click());
    expect(host.querySelectorAll('fieldset select')[1].value).toBe('');
    await cambiar(host.querySelector('input[role="combobox"]'), '');
    await cambiar(host.querySelector('input[role="combobox"]'), 'TEST007');
    await act(async () => jest.advanceTimersByTime(300));
    await act(async () => host.querySelector('[aria-label="Coincidencias de alumnos"] [role="option"]').click());
    await cambiar(host.querySelectorAll('fieldset select')[1], '5');
    expect(boton('Continuar con el pago').disabled).toBe(false);
    expect(host.textContent).not.toContain('Folio o referencia del documento');
    await cambiar(host.querySelector('fieldset textarea'), 'Documento revisado');
    expect(host.textContent).toContain('$0.00');
    await act(async () => boton('Continuar con el pago').click());
    expect(api.post).not.toHaveBeenCalled();
    // En Chrome el control de revisión se convertía en submit durante el clic.
    const confirmar = boton('Emitir comprobante de exención');
    expect(confirmar.type).toBe('button');
    await act(async () => confirmar.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(api.post).not.toHaveBeenCalled();
    expect(boton('Emitir comprobante de exención').disabled).toBe(false);
    expect(host.textContent).not.toContain('Efectivo recibido');
    expect(host.querySelector('[name="referenciaBanco"]')).toBeNull();
    api.post.mockResolvedValueOnce({ data: { folio: 'CJ-EXENTO', medio: 'EXENTO', importe_centavos: 0 } });
    await act(async () => { confirmar.click(); confirmar.click(); });
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenLastCalledWith('/cobranza/1/pagos', expect.objectContaining({
      turno_id: null, importe_centavos: 0, recibido_centavos: 0, beneficio: { id: 5, observaciones: 'Documento revisado' },
    }));
  } finally {
    act(() => root.unmount());
    host.remove();
    mockPeriodoSeleccionado = undefined;
    jest.useRealTimers();
  }
});

test('muestra coincidencias al escribir e ignora respuestas de búsquedas anteriores', async () => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  let responderAnterior;
  api.get.mockImplementation((url, options) => {
    if (url === '/cobranza') return Promise.resolve({ data: [{ id: 1 }] });
    if (url.endsWith('/caja')) return Promise.resolve({ data: { requiere_turno: false, turno: null } });
    if (url.endsWith('/beneficios')) return Promise.resolve({ data: { beneficios: [], conceptos_sin_permiso: [], puede_aplicar: true } });
    if (url.endsWith('/conceptos')) return Promise.resolve({ data: [] });
    if (options.params.q === 'Al') return new Promise(resolve => { responderAnterior = resolve; });
    return Promise.resolve({ data: [{ id: 7, nombre: 'Alumna Ejemplo', matricula: 'TEST007', periodo: 'SEP-DIC 2026' }] });
  });
  const escribir = async valor => act(async () => {
    const input = host.querySelector('input[role="combobox"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, valor);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  try {
    await act(async () => root.render(<Cobranza />));
    expect(host.querySelector('input[role="combobox"]')).not.toBeNull();
    await escribir('Al');
    await act(async () => jest.advanceTimersByTime(300));
    await escribir('Alumna');
    await act(async () => jest.advanceTimersByTime(300));
    await act(async () => responderAnterior({
      data: [{ id: 8, nombre: 'Resultado anterior', matricula: 'TEST008', periodo: 'SEP-DIC 2026' }],
    }));
    const lista = host.querySelector('ul[aria-label="Coincidencias de alumnos"]');
    expect(lista.textContent).toContain('TEST007');
    expect(lista.textContent).not.toContain('TEST008');
    await act(async () => lista.querySelector('[role="option"]').click());
    expect(host.querySelector('input[role="combobox"]')).toBeNull();
    expect(host.textContent).toContain('Cambiar alumno');
    expect(host.textContent).toContain('TEST007');
  } finally {
    act(() => root.unmount());
    host.remove();
    jest.useRealTimers();
  }
});

test('recupera el folio de una operación conservada al recargar, sin volver a cobrar', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const clave = 'siga:cobranza:4:1';
  const operacion = '53d564e7-dac8-476e-bd92-5aac89ef0044';
  sessionStorage.setItem(clave, JSON.stringify({ operacion, importe_centavos: 15000, recibido_centavos: 20000 }));
  api.get.mockImplementation(url => {
    if (url === '/cobranza') return Promise.resolve({ data: [{ id: 1 }] });
    if (url.endsWith('/caja')) return Promise.resolve({ data: { requiere_turno: false, turno: null } });
    if (url.endsWith('/conceptos')) return Promise.resolve({ data: [] });
    if (url.endsWith('/pagos')) return Promise.resolve({ data: { recibos: [], resumen: { cantidad: 0 } } });
    return Promise.resolve({
      data: { folio: 'CJ-00000001', medio: 'EFECTIVO', fecha: '2026-11-27T18:00:00Z' },
    });
  });
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    await act(async () => root.render(<Cobranza />));
    expect(host.textContent).toContain('Cobro por recuperar');
    const boton = [...host.querySelectorAll('button')].find(elem => elem.textContent === 'Consultar cobro');
    await act(async () => boton.click());
    expect(api.get).toHaveBeenCalledWith('/cobranza/1/operaciones/' + operacion);
    expect(host.textContent).toContain('CJ-00000001');
    expect(sessionStorage.getItem(clave)).toBeNull();
    await act(async () => [...host.querySelectorAll('button')].find(el => el.textContent === 'Ir al historial').click());
    expect(api.get).toHaveBeenCalledWith('/cobranza/1/pagos', { params: { q: 'CJ-00000001', pagina: 1, por_pagina: 10, exportable: true } });
    expect(host.querySelector('[aria-label="Confirmación del cobro"]')).toBeNull();
  } finally {
    act(() => root.unmount());
    sessionStorage.removeItem(clave);
  }
});

test('los atajos reemplazan el efectivo y bloquean cuando el importe es insuficiente', async () => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  api.get.mockImplementation(url => {
    if (url.endsWith('/beneficios')) return Promise.resolve({ data: { beneficios: [], conceptos_sin_permiso: [], puede_aplicar: true } });
    if (url === '/cobranza') return Promise.resolve({ data: [{ id: 1 }] });
    if (url.endsWith('/caja')) return Promise.resolve({ data: { requiere_turno: false, turno: null } });
    if (url.endsWith('/conceptos')) return Promise.resolve({ data: [{
      id: 8, nombre: 'Constancia', importe_centavos: 15000, activo: true,
    }] });
    return Promise.resolve({ data: [{
      id: 7, nombre: 'Alumna Ejemplo', matricula: 'TEST007', periodo: 'SEP-DIC 2026',
      programa: 'Sistemas', grupo: 'A', cuatrimestre: 4, activo: true,
    }] });
  });
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const boton = texto => [...host.querySelectorAll('button')].find(el => el.textContent === texto);
  try {
    await act(async () => root.render(<Cobranza />));
    const input = host.querySelector('input[role="combobox"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'TEST007');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => jest.advanceTimersByTime(300));
    await act(async () => host.querySelector('[aria-label="Coincidencias de alumnos"] [role="option"]').click());
    expect(host.textContent).toContain('Sistemas');
    expect(host.textContent).toContain('4° A');
    await act(async () => {
      const concepto = host.querySelector('fieldset select');
      concepto.value = '8';
      concepto.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => boton('$100.00').click());
    expect(host.textContent).toContain('Faltan $50.00');
    expect(boton('Confirmar pago y emitir recibo').disabled).toBe(true);
    await act(async () => boton('$200.00').click());
    expect(host.textContent).toContain('Cambio a entregar');
    expect(host.textContent).toContain('$50.00');
    expect(boton('Confirmar pago y emitir recibo').disabled).toBe(false);
    await act(async () => boton('Importe exacto').click());
    expect(host.querySelector('input[type="number"]').value).toBe('150.00');
  } finally {
    act(() => root.unmount());
    host.remove();
    jest.useRealTimers();
  }
});

test('los filtros rápidos conservan el resumen y la lista al cerrar el detalle', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const abrirAnterior = HTMLDialogElement.prototype.showModal;
  const cerrarAnterior = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  const recibo = {
    id: 12, folio: 'CJ-00000012', fecha: '2026-11-29T15:04:00Z', alumno: 'Alumna Ejemplo',
    matricula: 'TEST007', concepto: 'Reinscripción', medio: 'EFECTIVO', importe_centavos: 15000,
    beneficio: { nombre: 'Beca académica', puntos_base: 5000, descuento_centavos: 15000, tarifa_centavos: 30000 },
  };
  let solicitudEnCaja = false;
  api.get.mockImplementation(url => {
    if (url === '/cobranza') return Promise.resolve({ data: [{ id: 1 }] });
    if (url.endsWith('/caja')) return Promise.resolve({ data: { requiere_turno: false, turno: null } });
    if (url.endsWith('/conceptos')) return Promise.resolve({ data: [] });
    if (url.endsWith('/12/detalle')) return Promise.resolve({ data: {
      ...recibo, eventos: [], situacion_efectivo: 'SIN_DEVOLUCION',
      ...(solicitudEnCaja && { estado_solicitud: 'PENDIENTE', solicitud_propia: true, puede_autorizar_en_caja: true }),
    } });
    if (url.endsWith('/cancelaciones')) return Promise.resolve({ data: {
      totales: { PENDIENTE: 1, AUTORIZADA: 0, RECHAZADA: 0 }, facultades: { autorizar: false },
      solicitudes: [{ ...recibo, motivo: 'CONCEPTO_INCORRECTO', solicitante: 'Cajera de prueba' }],
    } });
    return Promise.resolve({ data: { recibos: [recibo], siguiente: 12, conceptos: [{ id: 8, nombre: 'Reinscripción' }],
      facultades: { solicitar: true },
      resumen: { cantidad: 31, importe_centavos: 465000, promedio_centavos: 15000 },
      ingresos: { bruto_centavos: 27500, efectivo_centavos: 27500, transferencias_centavos: 0,
        devuelto_centavos: 5000, neto_centavos: 22500 },
      beneficios: { descuento_centavos: 15000, exenciones: 1 } } });
  });
  const host = document.createElement('div');
  const root = createRoot(host);
  const boton = texto => [...host.querySelectorAll('button')].find(el => el.textContent === texto);
  try {
    await act(async () => root.render(<Cobranza />));
    await act(async () => boton('Historial').click());
    expect(boton('Limpiar filtros')).toBeUndefined();
    expect(host.textContent).toContain('Indicadores de todos los recibos del historial disponible');
    await act(async () => boton('Hoy').click());
    expect(boton('Limpiar filtros')).toBeDefined();
    expect(host.textContent).toContain('Indicadores de todos los recibos que coinciden con los filtros aplicados');
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/pagos', { params: { rango: 'hoy', pagina: 1, por_pagina: 10, exportable: true } });
    expect(host.textContent).toContain('31 operaciones encontradas');
    const avanzados = host.querySelector('#filtros-avanzados-cobranza');
    expect(avanzados.hidden).toBe(true);
    await act(async () => boton('Más filtros').click());
    expect(avanzados.hidden).toBe(false);
    await act(async () => boton('Más filtros').click());
    expect(host.textContent).toContain('Descuentos en recibos vigentes');
    expect(host.textContent).toContain('$275.00');
    expect(host.textContent).toContain('$225.00');
    expect(host.textContent).toContain('Devoluciones ejecutadas');
    expect(host.textContent).not.toContain('$4,650.00');
    expect([...host.querySelectorAll('h3')].map(el => el.textContent)).toEqual([
      'Ingresos brutos recibidos', 'Recibos emitidos', 'Descuentos en recibos vigentes', 'Recibos cancelados',
    ]);
    await act(async () => boton('Solo cancelados').click());
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/pagos', {
      params: { rango: 'hoy', estado: 'CANCELADO', pagina: 1, por_pagina: 10, exportable: true },
    });
    expect(boton('Solo cancelados').getAttribute('aria-pressed')).toBe('true');
    await act(async () => boton('Solo cancelados').click());
    expect(host.querySelector('tbody').textContent).toContain('Beca académica · 50 %');
    expect(host.querySelector('tbody').textContent).toContain('$150.00 de descuento');
    const acciones = () => host.querySelector('button[aria-label="Acciones del folio CJ-00000012"]');
    await act(async () => acciones().click());
    await act(async () => boton('Ver detalle del pago').click());
    expect(host.querySelector('dialog[open]').getAttribute('aria-label')).toBe('Detalle del pago');
    const papel = host.querySelector('select[aria-describedby="recibo-ejemplares"]');
    expect(papel.labels[0].firstChild.textContent.trim()).toBe('Tamaño de papel');
    expect([...papel.options].map(opcion => opcion.textContent)).toEqual(['A4', 'Carta']);
    expect(papel.value).toBe('a4-triple');
    await act(async () => boton('Cerrar').click());
    expect(host.querySelector('dialog')).toBeNull();
    expect(boton('Hoy').getAttribute('aria-pressed')).toBe('true');
    expect(host.textContent).toContain('31 operaciones encontradas');
    await act(async () => {
      const filtro = [...host.querySelectorAll('label')].find(el => el.textContent.startsWith('Concepto de cobro')).querySelector('select');
      filtro.value = '8';
      filtro.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => boton('Buscar recibos').form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/pagos', { params: { concepto_id: '8', rango: 'hoy', pagina: 1, por_pagina: 10, exportable: true } });
    await act(async () => acciones().click());
    expect(boton('Ver recibo PDF')).toBeDefined();
    await act(async () => boton('Solicitar cancelación').click());
    const dialogo = host.querySelector('dialog[open]');
    expect(dialogo.textContent).toContain('CJ-00000012 · Reinscripción');
    expect(dialogo.textContent).toContain('cualquier devolución se registra por separado');
    expect(dialogo.textContent).toContain('¿Se recibió el efectivo?');
    expect(dialogo.querySelectorAll('input[name="recepcion"]')).toHaveLength(2);
    expect(dialogo.querySelector('input[name="recepcion"]:checked')).toBeNull();
    expect(boton('Solicitar cancelación').disabled).toBe(true);
    await act(async () => boton('Cerrar').click());
    await act(async () => boton('Cancelaciones').click());
    expect(host.textContent).toContain('Mis solicitudes de cancelación');
    expect(host.textContent).toContain('Pendientes · 1');
    expect(host.textContent).toContain('Cajera de prueba');
    expect(boton('Consultar solicitud')).toBeDefined();
    solicitudEnCaja = true;
    await act(async () => boton('Consultar solicitud').click());
    expect(host.textContent).toContain('Tú solicitaste esta cancelación');
    await act(async () => boton('Autorizar ahora').click());
    const form = boton('Confirmar cancelación').form;
    const clave = form.elements.namedItem('pin');
    expect(clave.type).toBe('password');
    expect(form.elements.namedItem('correo')).toBeNull();
    expect(form.querySelector('textarea')).toBeNull();
    clave.value = '90761382';
    api.post.mockRejectedValueOnce({ response: { data: { detail: 'No se pudo confirmar la identidad' } } });
    await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(api.post).toHaveBeenCalledWith('/cobranza/1/pagos/12/autorizar-en-caja', {
      pin: '90761382',
    });
    expect(clave.value).toBe('');
  } finally {
    act(() => root.unmount());
    HTMLDialogElement.prototype.showModal = abrirAnterior;
    HTMLDialogElement.prototype.close = cerrarAnterior;
  }
});

test('la caja disponible abre el diálogo y la caja ocupada bloquea el cobro', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const abrirAnterior = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  const host = document.createElement('div');
  const root = createRoot(host);
  let ocupada = false;
  api.get.mockImplementation(url => Promise.resolve({ data: url === '/cobranza'
    ? [{ id: 1, nombre: 'Finanzas', control_caja: true }]
    : url.endsWith('/caja') ? { nombre: 'Caja principal', requiere_turno: true, ocupada, turno: null } : [] }));
  const boton = texto => [...host.querySelectorAll('button')].find(el => el.textContent === texto);
  try {
    await act(async () => root.render(<Cobranza />));
    expect(host.textContent).toContain('No tienes una caja abierta');
    expect(host.querySelector('form')).toBeNull();
    await act(async () => boton('Abrir caja').click());
    const apertura = host.querySelector('dialog[open]');
    expect(apertura.textContent).toContain('Fondo inicial $0.00 MXN');
    expect(apertura.querySelector('input[type="number"]')).toBeNull();
    ocupada = true;
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(host.textContent).toContain('Caja ocupada por otro usuario');
    expect(boton('Confirmar apertura').disabled).toBe(true);
    expect(boton('Confirmar pago y emitir recibo')).toBeUndefined();
  } finally {
    await act(async () => root.unmount());
    HTMLDialogElement.prototype.showModal = abrirAnterior;
  }
});

test('la supervisora abre caja en consulta y conserva el tabulador sin acciones de cobro', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  mockParametros = 'vista=caja';
  const host = document.createElement('div');
  const root = createRoot(host);
  const clave = 'siga:cobranza:4:1';
  sessionStorage.setItem(clave, JSON.stringify({ operacion: 'pendiente' }));
  let sinConexion = true;
  let turno = null;
  api.post.mockClear();
  api.put.mockClear();
  api.get.mockImplementation(async url => {
    if (url === '/cobranza') return { data: [
      { id: 1, nombre: 'Finanzas', gestionar: true, puede_operar: false, puede_consultar: true, control_caja: true },
    ] };
    if (url.endsWith('/caja')) {
      if (sinConexion) throw new Error('Sin conexión');
      return { data: { nombre: 'Caja principal', ocupada: Boolean(turno), requiere_turno: true, turno_departamental: turno } };
    }
    if (url.endsWith('/movimientos')) return { data: { recibos: [] } };
    if (url.endsWith('/cortes')) return { data: { cortes: [] } };
    return { data: [] };
  });
  const boton = texto => [...host.querySelectorAll('button')].find(el => el.textContent === texto);
  try {
    await act(async () => root.render(<Cobranza />));
    expect(host.textContent).toContain('No se pudo consultar la caja.');
    expect(host.textContent).not.toContain('No hay una caja activa');
    sinConexion = false;
    await act(async () => boton('Volver a consultar').click());
    expect(host.textContent).toContain('Modo de supervisión');
    expect(host.textContent).toContain('Sin caja abierta');
    expect(host.textContent).toContain('No hay una caja activa');
    const cabecera = boton('Actualizar información').closest('header');
    expect(cabecera.querySelector('button svg')).not.toBeNull();
    expect(cabecera.textContent).toContain('Modo de supervisión · Solo consulta');
    expect(cabecera.textContent).toContain('Última actualización exitosa');
    const consultaExitosa = cabecera.querySelector('time').dateTime;
    expect(Number.isFinite(Date.parse(consultaExitosa))).toBe(true);
    expect(host.textContent).toContain('Consulta el historial de cierres de caja');
    await act(async () => boton('Consultar cortes').click());
    expect(api.get).toHaveBeenCalledWith('/cobranza/1/caja/cortes', { params: { exportable: true } });
    sinConexion = true;
    await act(async () => boton('Actualizar información').click());
    expect(host.textContent).toContain('Estado sin confirmar');
    expect(host.textContent).not.toContain('No hay una caja activa');
    expect(cabecera.querySelector('time').dateTime).toBe(consultaExitosa);
    sinConexion = false;
    turno = { id: 7, folio: 'TC-000007', cajero: 'Operadora sintética',
      abierto_en: new Date(Date.now() - (26 * 60 + 15) * 60000).toISOString(),
      fondo_centavos: 0, esperado_centavos: 12500, cobros_centavos: 15000,
      devoluciones_centavos: 2500, transferencias_centavos: 33000, recibos: 2 };
    await act(async () => boton('Actualizar información').click());
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/caja');
    expect(host.textContent).toContain('TC-000007');
    expect(host.textContent).toContain('Caja abierta');
    const indicadores = Object.fromEntries([...host.querySelectorAll('dt')].map(dt => [dt.textContent, dt.nextElementSibling.textContent]));
    expect(indicadores).toMatchObject({ Titular: 'Operadora sintética', 'Folio de caja': 'TC-000007',
      'Efectivo esperado en caja': '$125.00', 'Cobros en efectivo': '$150.00',
      'Devoluciones en efectivo': '$25.00', 'Transferencias vinculadas': '$330.00' });
    expect(indicadores['Tiempo transcurrido']).toMatch(/^1 d 2 h \d+ min$/);
    await act(async () => boton('Ver movimientos').click());
    expect(api.get).toHaveBeenCalledWith('/cobranza/1/caja/7/movimientos', { params: { exportable: true } });
    expect(host.textContent).toContain('Movimientos de TC-000007');
    for (const accion of ['Registrar pago', 'Abrir caja', 'Realizar corte']) {
      expect(boton(accion)).toBeUndefined();
    }
    turno = null;
    await act(async () => boton('Actualizar información').click());
    expect(host.textContent).toContain('Sin caja abierta');
    expect(boton('Consultar todos los cortes')).toBeDefined();
    expect(api.post).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
    await act(async () => boton('Tabulador').click());
    expect(boton('Nuevo concepto')).toBeDefined();
    expect(boton('Becas y descuentos')).toBeDefined();
    expect(api.get).toHaveBeenCalledWith('/cobranza/1/conceptos', { params: { exportable: true } });
  } finally {
    act(() => root.unmount());
    sessionStorage.removeItem(clave);
    mockParametros = '';
  }
});
