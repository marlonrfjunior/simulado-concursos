import assert from 'node:assert/strict';
import test from 'node:test';
import { createExamAdditionFormBuilder } from '../../../src/frontend/views/exam-addition-view.mjs';
import { createFakeElement } from '../../helpers/fake-dom.js';

function createElement(tag, props = {}, ...children) {
  const element = createFakeElement(tag, props, ...children);
  element.value = props.value == null ? '' : String(props.value);
  element.readOnly = Boolean(props.readonly);
  element.reportValidity = () => true;
  if (tag === 'dialog') {
    element.showModal = () => {
      element.open = true;
      element.showCount = (element.showCount || 0) + 1;
    };
    element.close = () => { element.open = false; };
  }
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

test('additional exam flow accepts JSON and shows the long-prompt notice once', async () => {
  const builder = createExamAdditionFormBuilder({
    el: createElement,
    box: (title, form) => createElement('article', { text: title }, form)
  });
  const view = builder.buildExamAdditionForm({
    APP_ID: 'curso-exemplo',
    CONFIG: {
      questoesPorSimulado: 10,
      alternativasPorQuestao: 4,
      preferenciaRespostas: 'Resposta única'
    },
    DOMAINS: { 1: { nome: 'Conhecimentos gerais', peso: 100 } },
    COURSE_API: '/api/courses/curso-exemplo',
    examNumbers: [1],
    questions: [{ exam: 1, ok: ['correta'], no: ['incorreta'] }]
  });
  const file = view.querySelector('[aria-label="Arquivo JSON com novos simulados"]');
  const difficulty = view.querySelector('[data-field="nivel"]');
  const statementLength = view.querySelector('[data-field="tamanhoEnunciado"]');
  const optionLabels = (select) => select.children
    .filter((child) => child?.tag === 'option')
    .map((option) => option.props.text);
  assert.equal(file.props.accept, '.json,application/json');
  assert.equal(difficulty.tag, 'select');
  assert.deepEqual(optionLabels(difficulty), [
    'Fácil', 'Médio', 'Difícil', 'Muito difícil', 'Jedi'
  ]);
  assert.equal(statementLength.tag, 'select');
  assert.deepEqual(optionLabels(statementLength), [
    'Pequeno', 'Médio', 'Longo'
  ]);

  const originalFetch = globalThis.fetch;
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let copied = '';
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async (text) => { copied = text; } } }
  });
  globalThis.fetch = async (_url, options) => ({
    ok: true,
    json: async () => ({ configuracao: JSON.parse(options.body) })
  });
  try {
    const form = view.children[0];
    difficulty.value = 'jedi';
    statementLength.value = 'short';
    await form.listeners.submit({ preventDefault() {} });
    const copyButton = view.querySelectorAll('button')
      .find((button) => button.props.text === 'Copiar prompt');
    await copyButton.listeners.click();
    await copyButton.listeners.click();

    const dialog = view.querySelector('dialog');
    assert.equal(dialog.showCount, 1);
    assert.equal(view.querySelector('[aria-label="Prompt para adicionar questões ao curso atual"]'), null);
    assert.match(copied, /questoes-adicionais\.json/);
    assert.match(copied, /"nivelSolicitado":"expert-plus"/);
    assert.match(copied, /enunciado com tamanho pequeno, entre 15 a 35 palavras/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete globalThis.navigator;
  }
});
