import assert from 'node:assert/strict';
import test from 'node:test';
import { createQuestionCardView } from '../../../src/frontend/views/question-card-view.mjs';
import { createFakeElement } from '../../helpers/fake-dom.js';

function createElement(tag, props = {}, ...children) {
  const element = createFakeElement(tag, props, ...children);
  element.dataset = {};
  element.classList = {
    add(...names) {
      const current = new Set((element.props.class || '').split(/\s+/).filter(Boolean));
      names.forEach((name) => current.add(name));
      element.props.class = [...current].join(' ');
    },
    remove(...names) {
      const current = new Set((element.props.class || '').split(/\s+/).filter(Boolean));
      names.forEach((name) => current.delete(name));
      element.props.class = [...current].join(' ');
    },
    toggle(name, force) {
      const current = new Set((element.props.class || '').split(/\s+/).filter(Boolean));
      const enabled = force === undefined ? !current.has(name) : force;
      if (enabled) current.add(name);
      else current.delete(name);
      element.props.class = [...current].join(' ');
      return enabled;
    },
    contains(name) {
      return (element.props.class || '').split(/\s+/).includes(name);
    }
  };
  element.disabled = Boolean(props.disabled);
  return element;
}

test('hides correctness and explanation while immediate feedback is disabled', () => {
  let feedbackEnabled = false;
  const answer = { correct: false, picked: ['B'] };
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createTextNode: (text) => ({ textContent: text }) }
  });
  try {
  const view = createQuestionCardView({
    el: createElement,
    domains: { 1: { nome: 'Fundamentos' } },
    numberInExam: { q1: 1 },
    isNewQuestion: () => false,
    answerOf: () => answer,
    showFeedback: () => feedbackEnabled,
    submit() {},
    announce() {}
  });
  const card = view.buildCard({
    id: 'q1',
    domain: 1,
    q: 'Pergunta de teste',
    options: ['A', 'B'],
    ok: ['A'],
    no: ['B'],
    why: 'Explicação da resposta correta'
  });

  assert.equal(card.dataset.state, 'answered');
  assert.equal(card._refs.badge.hidden, true);
  assert.equal(card._refs.why.hidden, true);
  assert.deepEqual(card._refs.labels.map((label) => label.classList.contains('is-correct')
    || label.classList.contains('is-wrong') || label.classList.contains('is-missed')), [false, false]);
  assert.deepEqual(card._refs.inputs.map((input) => [input.checked, input.disabled]), [
    [false, true],
    [true, true]
  ]);
  assert.deepEqual(card._refs.labels.map((label) => label._sr.textContent), ['', '']);

  feedbackEnabled = true;
  view.paint(card);
  assert.equal(card.dataset.state, 'wrong');
  assert.equal(card._refs.badge.hidden, false);
  assert.equal(card._refs.badge.textContent, '✗ Incorreta');
  assert.equal(card._refs.why.hidden, false);
  assert.match(card._refs.why.children[0].textContent, /Resposta incorreta/);
  assert.equal(card._refs.labels[0].classList.contains('is-missed'), true);
  assert.equal(card._refs.labels[1].classList.contains('is-wrong'), true);
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else delete globalThis.document;
  }
});
