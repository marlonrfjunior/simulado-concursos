import assert from 'node:assert/strict';
import test from 'node:test';
import { createCourseCreator } from '../../../src/frontend/views/course-creation-view.mjs';
import { createFakeElement, getTreeText } from '../../helpers/fake-dom.js';

function createElement(tag, props = {}, ...children) {
  const element = createFakeElement(tag, props, ...children);
  element.value = props.value == null ? '' : String(props.value);
  element.readOnly = Boolean(props.readonly);
  element.scrollIntoView = (options) => { element.scrollOptions = options; };
  element.focus = () => { element.focused = true; };
  element.classList = {
    toggle(name, force) {
      const classes = new Set((element.props.class || '').split(/\s+/).filter(Boolean));
      const enabled = force === undefined ? !classes.has(name) : force;
      if (enabled) classes.add(name);
      else classes.delete(name);
      element.props.class = [...classes].join(' ');
      return enabled;
    }
  };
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

function sampleConsolidation(config = {}) {
  return JSON.stringify({
    configuracao: {
      nomeProva: 'Prova Exemplo',
      tipoProva: 'Múltipla escolha',
      idioma: 'pt-BR',
      dificuldade: 'Intermediária',
      questoesPorSimulado: 5,
      alternativasPorQuestao: 4,
      preferenciaRespostas: 'Resposta única',
      notaCorte: null,
      tiposQuestoes: [{ descricao: 'Casos', percentual: 100 }],
      ...config
    },
    dominios: { 1: { nome: 'Conhecimentos gerais', peso: 100 } }
  });
}

function setupCreator() {
  const creator = createCourseCreator({ el: createElement });
  const view = creator.buildCourseCreator(['curso-existente']);
  return { view, form: view.querySelector('form') };
}

test('course creator shows one page at a time and asks for the organization and edital link', () => {
  const { view } = setupCreator();
  const stages = view.querySelectorAll('.course-stage');

  assert.equal(view.tag, 'article');
  assert.match(getTreeText(view), /Novo curso/);
  assert.ok(view.querySelector('[data-field="course-title"]'));
  assert.ok(view.querySelector('[data-field="course-organization"]'));
  assert.ok(view.querySelector('[data-field="edital-url"]'));
  assert.equal(view.querySelector('[aria-label="Arquivo JSON com informações do curso"]').props.accept, '.json,application/json');
  assert.equal(view.querySelector('[aria-label="Arquivo JSON com o primeiro simulado"]').props.accept, '.json,application/json');
  const destination = view.querySelector('[aria-label="IA preferida para abrir os prompts"]');
  const aiLinks = view.querySelectorAll('a');
  assert.ok(destination);
  assert.equal(aiLinks.length, 2);
  assert.ok(aiLinks.every((link) => link.hidden));
  destination.value = 'gemini';
  destination.listeners.change();
  assert.ok(aiLinks.every((link) => link.props.href === 'https://gemini.google.com/app'));
  assert.ok(aiLinks.every((link) => link.props.rel === 'noopener noreferrer'));
  assert.equal(stages[0].hidden, false);
  assert.equal(stages[1].hidden, true);
  assert.equal(stages[2].hidden, true);
  assert.match(getTreeText(view.querySelector('.course-progress')), /Consolidar informações/);
  assert.match(getTreeText(view.querySelector('.course-progress')), /Revisar dados do curso/);
  assert.match(getTreeText(view.querySelector('.course-progress')), /Gerar primeiro simulado/);
});

test('course creation validates consolidation, highlights missing fields and moves through separate pages', async () => {
  const { view, form } = setupCreator();
  const title = view.querySelector('[data-field="course-title"]');
  const organization = view.querySelector('[data-field="course-organization"]');
  const editalUrl = view.querySelector('[data-field="edital-url"]');
  title.value = 'Prova Exemplo';
  organization.value = 'Instituto Exemplo';
  editalUrl.value = 'https://example.test/edital';

  form.listeners.submit({ preventDefault() {} });

  assert.equal(view.querySelector('[aria-label="Prompt para consolidar as informações do curso"]'), null);
  assert.equal(view.querySelector('.course-prompt-step').hidden, false);
  assert.equal(view.querySelector('.course-ai-response').hidden, false);
  const response = view.querySelector('.course-ai-response');
  response.value = sampleConsolidation({ tipoProva: '' });
  const importButton = view.querySelectorAll('button')
    .find((button) => button.props.text === 'Importar e revisar os dados');
  const importPromise = importButton.listeners.click();
  assert.equal(view.querySelector('.course-loading-page').hidden, false);
  await importPromise;

  const stages = view.querySelectorAll('.course-stage');
  assert.equal(stages[0].hidden, true, view.querySelector('.study-prompt-status').textContent);
  assert.equal(stages[1].hidden, false);
  assert.equal(stages[2].hidden, true);
  assert.equal(view.querySelector('.course-missing-note').hidden, false);
  const missingType = view.querySelector('[data-field="tipoProva"]');
  const missingTypeLabel = view.querySelectorAll('.form-field')
    .find((label) => label.children[1] === missingType);
  assert.ok(missingTypeLabel.props.class.includes('is-missing'));
  assert.equal(missingType.props['aria-invalid'], 'true');

  const finishReview = view.querySelectorAll('button')
    .find((button) => button.props.text === 'Finalizar revisão e gerar prompt do primeiro simulado');
  await finishReview.listeners.click();
  assert.equal(stages[1].hidden, false);
  assert.equal(stages[2].hidden, true);
  assert.match(view.querySelector('.study-prompt-status').textContent, /Revise os dados do curso/);
  assert.equal(missingTypeLabel.scrollOptions.block, 'center');
  assert.equal(missingType.focused, true);
});

test('consolidation accepts a JSON file while retaining paste as a fallback', async () => {
  const { view, form } = setupCreator();
  view.querySelector('[data-field="course-title"]').value = 'Prova Exemplo';
  view.querySelector('[data-field="course-organization"]').value = 'Instituto Exemplo';
  form.listeners.submit({ preventDefault() {} });

  const file = view.querySelector('[aria-label="Arquivo JSON com informações do curso"]');
  const response = view.querySelector('[aria-label="JSON consolidado retornado pela IA"]');
  assert.equal(file.props.accept, '.json,application/json');
  file.files = [{ text: async () => '{ inválido' }];
  await file.listeners.change();
  assert.match(view.querySelector('.study-prompt-status').textContent, /Não foi possível ler o arquivo JSON/);

  const consolidation = sampleConsolidation();
  file.files = [{ text: async () => consolidation }];
  await file.listeners.change();
  assert.equal(response.value, consolidation);
  assert.match(view.querySelector('.study-prompt-status').textContent, /Arquivo JSON carregado/);
  response.value = consolidation;
  response.listeners.input();
  assert.equal(file.value, '');
});

test('review fields adapt their controls to imported JSON values', async () => {
  const { view, form } = setupCreator();
  view.querySelector('[data-field="course-title"]').value = 'Prova Exemplo';
  view.querySelector('[data-field="course-organization"]').value = 'Instituto Exemplo';
  form.listeners.submit({ preventDefault() {} });
  view.querySelector('[aria-label="JSON consolidado retornado pela IA"]').value = sampleConsolidation({
    tempoProvaMinutos: 90,
    orientacoesDetalhadas: 'x'.repeat(120),
    permiteConsulta: true
  });
  await view.querySelectorAll('button')
    .find((button) => button.props.text === 'Importar e revisar os dados')
    .listeners.click();

  assert.equal(view.querySelector('[data-field="tempoProvaMinutos"]').props.type, 'number');
  assert.equal(view.querySelector('[data-field="orientacoesDetalhadas"]').tag, 'textarea');
  assert.equal(view.querySelector('[data-field="permiteConsulta"]').props.type, 'checkbox');
  assert.equal(view.querySelector('.course-review-editor').props.class, 'course-review-editor');
});

test('long-prompt copy warning appears once per course-creation flow', async () => {
  const { view, form } = setupCreator();
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let copied = '';
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async (text) => { copied = text; } } }
  });
  try {
    view.querySelector('[data-field="course-title"]').value = 'Prova Exemplo';
    view.querySelector('[data-field="course-organization"]').value = 'Instituto Exemplo';
    form.listeners.submit({ preventDefault() {} });
    const copyButton = view.querySelector('.course-prompt-step').querySelectorAll('button')
      .find((button) => button.props.text === 'Copiar prompt');
    await copyButton.listeners.click();
    await copyButton.listeners.click();

    const dialog = view.querySelector('dialog');
    assert.ok(copied.includes('consolidado-curso.json'));
    assert.equal(dialog.showCount, 1);
    assert.match(getTreeText(dialog), /aguarde a resposta completa/i);
    dialog.children.at(-1).listeners.click();
    assert.equal(dialog.open, false);
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete globalThis.navigator;
  }
});

test('complete reviewed data generates the first-exam prompt on the final page', async () => {
  const { view, form } = setupCreator();
  view.querySelector('[data-field="course-title"]').value = 'Prova Exemplo';
  view.querySelector('[data-field="course-organization"]').value = 'Instituto Exemplo';
  form.listeners.submit({ preventDefault() {} });

  const response = view.querySelector('.course-ai-response');
  response.value = sampleConsolidation();
  const importButton = view.querySelectorAll('button')
    .find((button) => button.props.text === 'Importar e revisar os dados');
  await importButton.listeners.click();

  const finishReview = view.querySelectorAll('button')
    .find((button) => button.props.text === 'Finalizar revisão e gerar prompt do primeiro simulado');
  await finishReview.listeners.click();

  const stages = view.querySelectorAll('.course-stage');
  assert.equal(stages[0].hidden, true);
  assert.equal(stages[1].hidden, true);
  assert.equal(stages[2].hidden, false);
  assert.equal(view.querySelector('[aria-label="Prompt para gerar o primeiro simulado"]'), null);
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let copied = '';
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async (text) => { copied = text; } } }
  });
  try {
    const copyButton = stages[2].querySelectorAll('button')
      .find((button) => button.props.text === 'Copiar prompt');
    await copyButton.listeners.click();
    assert.match(copied, /5 questões por simulado \(5 questões no total\)/);
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete globalThis.navigator;
  }
  assert.equal(view.querySelector('.course-progress').children[1].props['data-state'], 'complete');
  assert.equal(view.querySelector('.course-progress').children[2].props['data-state'], 'current');
});

test('validating the first exam returns the user to the home page after course creation', async () => {
  const { view, form } = setupCreator();
  view.querySelector('[data-field="course-title"]').value = 'Prova Exemplo';
  view.querySelector('[data-field="course-organization"]').value = 'Instituto Exemplo';
  form.listeners.submit({ preventDefault() {} });
  view.querySelector('.course-ai-response').value = sampleConsolidation();
  await view.querySelectorAll('button')
    .find((button) => button.props.text === 'Importar e revisar os dados')
    .listeners.click();
  await view.querySelectorAll('button')
    .find((button) => button.props.text === 'Finalizar revisão e gerar prompt do primeiro simulado')
    .listeners.click();

  const examFile = view.querySelector('[aria-label="Arquivo JSON com o primeiro simulado"]');
  examFile.files = [{ text: async () => JSON.stringify({ questoes: [] }) }];
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  let destination = '';
  let submittedBody;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/courses');
    submittedBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({ id: 'prova-exemplo', titulo: 'Prova Exemplo' })
    };
  };
  globalThis.window = { location: { assign: (url) => { destination = url; } } };

  try {
    const uploadButton = view.querySelectorAll('button')
      .find((button) => button.props.text === 'Validar e criar curso');
    const uploadPromise = uploadButton.listeners.click();
    assert.equal(view.querySelector('.course-loading-page').hidden, false);
    await uploadPromise;

    assert.equal(submittedBody.bank.questoes.length, 0);
    assert.equal(submittedBody.testPlan.simulados, 1);
    assert.equal(destination, '/');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
