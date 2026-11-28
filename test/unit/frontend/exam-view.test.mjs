import assert from 'node:assert/strict';
import test from 'node:test';
import { createExamView } from '../../../src/frontend/views/exam-view.mjs';
import { createFakeElement } from '../../helpers/fake-dom.js';

function createElement(tag, props = {}, ...children) {
  const element = createFakeElement(tag, props, ...children);
  element.style = {};
  element.dataset = {};
  element.disabled = Boolean(props.disabled);
  element.checked = Boolean(props.checked);
  element.scrollIntoView = () => {};
  element.focus = () => {};
  element.classList = {
    add() {},
    remove() {}
  };
  element.removeAttribute = (name) => { delete element.props[name]; };
  Object.entries(props).forEach(([key, value]) => {
    if (key.startsWith('on')) element.listeners[key.slice(2)] = value;
  });
  return element;
}

function findByAttribute(element, name, value) {
  if (element.props?.[name] === value) return element;
  for (const child of element.children || []) {
    const found = findByAttribute(child, name, value);
    if (found) return found;
  }
  return null;
}

function treeText(element) {
  if (typeof element === 'string') return element;
  return `${element.textContent || ''}${(element.children || []).map(treeText).join('')}`;
}

function buildView(answers, storedFeedback = 'false') {
  const questions = [
    { id: 'q1', exam: 1 },
    { id: 'q2', exam: 1 }
  ];
  const byExam = { 1: questions };
  const cardsById = new Map();
  const storage = new Map();
  if (storedFeedback !== null) storage.set('simulado:curso:feedback:v1:1', storedFeedback);
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    }
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      getElementById: (id) => cardsById.get(id) || null
    }
  });
  const view = createExamView({
    el: createElement,
    byExam,
    examNumbers: [1],
    questions,
    answerOf: (question) => answers[question.id] || null,
    buildCard: (question) => {
      const card = createElement('li', { id: `q-${question.id}` });
      card.scrollIntoView = () => {};
      cardsById.set(`q-${question.id}`, card);
      return card;
    },
    paint() {},
    APP_ID: 'curso',
    CONFIG: { titulo: 'Curso de teste' },
    panels: {},
    select() {},
    focusMotion: true,
    announce() {},
    removeAnswer() {},
    commit() {},
    refreshTabCounts() {},
    renderNotices() {},
    renderStatus() {},
    renderHistory() {},
    renderSummary() {},
    isSummaryActive: () => false,
    isHistoryActive: () => false
  });
  return {
    view,
    panel: view.buildExamPanel(1),
    storage,
    restore() {
      if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
      else delete globalThis.localStorage;
      if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
      else delete globalThis.document;
    }
  };
}

test('persists neutral immediate-feedback mode and keeps correctness hidden until enabled', () => {
  const { view, panel, storage, restore } = buildView({
    q1: { correct: false, picked: ['B'] }
  });
  try {
    const feedbackToggle = findByAttribute(panel, 'aria-label', 'Mostrar correção imediata no Simulado 1');
    const stats = panel.children[0].children[2];
    const navigation = panel.children[3];

    assert.equal(feedbackToggle.checked, false);
    assert.match(treeText(stats), /Respondidas 1\/2/);
    assert.doesNotMatch(treeText(stats), /Acertos|Erros/);
    assert.equal(navigation.children[0].dataset.state, 'answered');
    assert.match(navigation.children[0].props['aria-label'], /Questão 1, respondida$/);
    assert.equal(panel.children[1].children[0].hidden, true);
    assert.equal(panel.children[1].children[1].hidden, false);

    feedbackToggle.listeners.change({ currentTarget: { checked: true } });
    assert.equal(storage.get('simulado:curso:feedback:v1:1'), 'true');
    assert.match(treeText(stats), /Erros 1/);
    assert.equal(navigation.children[0].dataset.state, 'wrong');
    assert.match(navigation.children[0].props['aria-label'], /respondida incorretamente/);
    assert.equal(view.isFeedbackEnabled(1), true);

    feedbackToggle.listeners.change({ currentTarget: { checked: false } });
    assert.equal(storage.get('simulado:curso:feedback:v1:1'), 'false');
    assert.doesNotMatch(treeText(stats), /Acertos|Erros/);
    assert.equal(navigation.children[0].dataset.state, 'answered');
    assert.equal(view.isFeedbackEnabled(1), false);
  } finally {
    restore();
  }
});

test('enables immediate feedback by default when no preference has been saved', () => {
  const { panel, restore } = buildView({}, null);
  try {
    const feedbackToggle = findByAttribute(panel, 'aria-label', 'Mostrar correção imediata no Simulado 1');
    assert.equal(feedbackToggle.checked, true);
  } finally {
    restore();
  }
});

test('places previous/next controls above numbered navigation and enforces boundaries', () => {
  const { panel, restore } = buildView({});
  try {
    const list = panel.children[1];
    const pager = panel.children[2];
    const numberedNavigation = panel.children[3];
    const previous = pager.children[0];
    const next = pager.children[1];

    assert.equal(list.tag, 'ol');
    assert.equal(pager.props.class, 'question-pager');
    assert.equal(numberedNavigation.props.class, 'question-nav');
    assert.equal(previous.props.text, 'Anterior');
    assert.equal(next.props.text, 'Próxima');
    assert.equal(previous.disabled, true);
    assert.equal(next.disabled, false);

    next.listeners.click();
    assert.equal(list.children[0].hidden, true);
    assert.equal(list.children[1].hidden, false);
    assert.equal(previous.disabled, false);
    assert.equal(next.disabled, true);

    previous.listeners.click();
    assert.equal(list.children[0].hidden, false);
    assert.equal(list.children[1].hidden, true);
    assert.equal(previous.disabled, true);
    assert.equal(next.disabled, false);
  } finally {
    restore();
  }
});
