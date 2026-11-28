import assert from 'node:assert/strict';
import test from 'node:test';
import { createCourseSettingsView } from '../../../src/frontend/views/course-settings-view.mjs';
import { createFakeElement } from '../../helpers/fake-dom.js';

function createElement(tag, props = {}, ...children) {
  const element = createFakeElement(tag, props, ...children);
  element.value = props.value == null ? '' : String(props.value);
  element.readOnly = Boolean(props.readonly);
  element.disabled = Boolean(props.disabled);
  element.classList = { toggle() {} };
  element.reportValidity = () => true;
  const matches = (node, selector) => {
    const attribute = selector.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
    if (attribute) {
      return attribute[2] == null
        ? Object.hasOwn(node.props || {}, attribute[1])
        : node.props?.[attribute[1]] === attribute[2];
    }
    if (selector.startsWith('.')) return node.props?.class?.split(/\s+/).includes(selector.slice(1));
    return node.tag === selector;
  };
  element.querySelectorAll = (selector) => {
    const found = [];
    const visit = (node) => {
      for (const child of node.children || []) {
        if (typeof child !== 'string' && matches(child, selector)) found.push(child);
        if (typeof child !== 'string') visit(child);
      }
    };
    visit(element);
    return found;
  };
  element.querySelector = (selector) => element.querySelectorAll(selector)[0] || null;
  return element;
}

test('course settings editor enables save after changes and persists complete configuration', async () => {
  const config = {
    id: 'course-id',
    titulo: 'Curso inicial',
    nomeProva: 'Prova inicial',
    questoesPorSimulado: 10,
    alternativasPorQuestao: 4,
    contextoEstudo: 'Contexto',
    tiposQuestoes: [{ descricao: 'Casos', percentual: 100 }],
    notaCorte: { valor: 70, escala: 100, descricao: 'Percentual' }
  };
  const view = createCourseSettingsView({
    createElement,
    config,
    courseApiUrl: '/api/courses/course-id'
  });
  const form = view.querySelector('form');
  const title = view.querySelector('[data-field="titulo"]');
  const saveButton = form.querySelector('button');
  assert.equal(view.tag, 'details');
  assert.ok(view.props.class.split(/\s+/).includes('summary-block'));
  assert.ok(view.props.class.split(/\s+/).includes('summary-disclosure'));
  assert.equal(view.querySelectorAll('details').length, 0);
  assert.equal(saveButton.disabled, true);

  title.value = 'Curso revisado';
  title.listeners.input();
  assert.equal(saveButton.disabled, false);

  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      async json() {
        return { configuracao: JSON.parse(options.body).configuracao };
      }
    };
  };
  try {
    await form.listeners.submit({ preventDefault() {} });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const submitted = JSON.parse(request.options.body).configuracao;
  assert.equal(request.url, '/api/courses/course-id/configuration');
  assert.equal(request.options.method, 'PATCH');
  assert.equal(submitted.id, 'course-id');
  assert.equal(submitted.titulo, 'Curso revisado');
  assert.equal(submitted.questoesPorSimulado, 10);
  assert.deepEqual(submitted.tiposQuestoes, [{ descricao: 'Casos', percentual: 100 }]);
  assert.deepEqual(submitted.notaCorte, { valor: 70, escala: 100, descricao: 'Percentual' });
  assert.equal(saveButton.disabled, true);
});
