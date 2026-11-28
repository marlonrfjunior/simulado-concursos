import assert from 'node:assert/strict';
import test from 'node:test';
import { createSectionBox } from '../../../src/frontend/shared/utils/dom-utils.mjs';
import { createHistoryView } from '../../../src/frontend/views/history-view.mjs';
import { createFakeElement, getTreeText } from '../../helpers/fake-dom.js';

function createElement(tag, props = {}, ...children) {
  const element = createFakeElement(tag, props, ...children);
  element.value = props.value == null ? '' : String(props.value);
  element.disabled = Boolean(props.disabled);
  element.classList = { toggle() {} };
  element.reportValidity = () => true;
  for (const [key, listener] of Object.entries(props)) {
    if (key.startsWith('on')) element.addEventListener(key.slice(2), listener);
  }
  if (tag === 'dialog') {
    element.showModal = () => { element.open = true; };
    element.close = (returnValue) => {
      element.open = false;
      element.returnValue = returnValue;
    };
  }
  return element;
}

function findByProps(node, property, value) {
  if (node?.props?.[property] === value) return node;
  for (const child of node?.children || []) {
    if (typeof child !== 'string') {
      const found = findByProps(child, property, value);
      if (found) return found;
    }
  }
  return null;
}

function findButton(node, text) {
  if (node?.tag === 'button' && node.props.text === text) return node;
  for (const child of node?.children || []) {
    if (typeof child !== 'string') {
      const found = findButton(child, text);
      if (found) return found;
    }
  }
  return null;
}

function createView(overrides = {}) {
  const modalHost = createElement('body');
  const calls = { cleared: [], deleted: 0, deletedExam: null };
  const view = createHistoryView({
    createElement,
    createSectionBox,
    modalHost,
    appId: 'course-test',
    config: { id: 'course-test', titulo: 'Curso de teste', questoesPorSimulado: 10 },
    domains: {},
    courseApiUrl: '/api/courses/course-test',
    questions: [{ id: 'q1' }],
    examNumbers: [1, 2],
    bankSignature: 'signature',
    issues: [],
    getHistoryMessage: () => '',
    getSaveInfo: () => ({ error: null }),
    reconcile: () => ({ orphan: 0, stale: 0 }),
    examStats: () => ({ total: 1, ok: 0, bad: 0 }),
    historyActions: {
      exportHistory() {},
      importHistory() {},
      discardUnusable() {},
      async clearExamAnswers(examNumber) { calls.cleared.push(examNumber); }
    },
    examAdditionForm: {
      buildExamAdditionForm: () => createElement('section', { class: 'exam-addition' })
    },
    onDeleteCourse: async () => { calls.deleted += 1; },
    onDeleteExam: async (examNumber) => { calls.deletedExam = examNumber; },
    ...overrides
  });
  return { view, modalHost, calls };
}

test('places history and bank details inside diagnostics without nested dropdowns', () => {
  const { view } = createView();
  const nodes = view.build();
  const diagnostic = nodes.find((node) =>
    node.tag === 'details' && getTreeText(node).includes('Ações do curso'));

  assert.ok(diagnostic);
  const content = diagnostic.children[1];
  assert.match(getTreeText(content), /Arquivo de histórico/);
  assert.match(getTreeText(content), /Banco de questões carregado/);
  assert.equal(findByProps(content, 'data-action', 'clear-exam-answers').tag, 'button');

  const nestedDetails = [];
  const visit = (node) => {
    if (node?.tag === 'details') nestedDetails.push(node);
    for (const child of node?.children || []) {
      if (typeof child !== 'string') visit(child);
    }
  };
  visit(content);
  assert.equal(nestedDetails.length, 0);
});

test('requires confirmation before clearing selected exam answers or deleting a course', async () => {
  const { view, modalHost, calls } = createView();
  const nodes = view.build();
  const clearButton = findByProps(nodes.find((node) => node.tag === 'details' && getTreeText(node).includes('Ações do curso')),
    'data-action', 'clear-exam-answers');
  const deleteButton = findByProps(nodes.find((node) => node.tag === 'details' && getTreeText(node).includes('Ações do curso')),
    'data-action', 'delete-course');
  const clearDialog = modalHost.children.find((node) => node.props.id === 'clear-exam-answers-dialog');
  const deleteDialog = modalHost.children.find((node) => node.props.id === 'delete-course-dialog');

  clearButton.listeners.click();
  assert.equal(clearDialog.open, true);
  findButton(clearDialog, 'Cancelar').listeners.click();
  assert.equal(clearDialog.open, false);
  assert.deepEqual(calls.cleared, []);

  deleteButton.listeners.click();
  assert.equal(deleteDialog.open, true);
  assert.equal(calls.deleted, 0);
  findButton(deleteDialog, 'Apagar curso').listeners.click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.deleted, 1);
  assert.equal(deleteDialog.open, false);
});

test('confirms clearing only the selected exam and surfaces a save failure in the dialog', async () => {
  const { view, modalHost, calls } = createView();
  const nodes = view.build();
  const diagnostic = nodes.find((node) => node.tag === 'details' && getTreeText(node).includes('Ações do curso'));
  findByProps(diagnostic, 'data-action', 'clear-exam-answers').listeners.click();
  const dialog = modalHost.children.find((node) => node.props.id === 'clear-exam-answers-dialog');
  const select = findByProps(dialog, 'id', 'clear-exam-select');
  select.value = '2';
  findButton(dialog, 'Limpar respostas').listeners.click();
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(calls.cleared, [2]);
  assert.equal(dialog.open, false);

  const failed = createView({
    historyActions: {
      clearExamAnswers: async () => { throw new Error('servidor indisponível'); }
    }
  });
  const failedNodes = failed.view.build();
  const failedDiagnostic = failedNodes.find((node) => node.tag === 'details' && getTreeText(node).includes('Ações do curso'));
  findByProps(failedDiagnostic, 'data-action', 'clear-exam-answers').listeners.click();
  const failedDialog = failed.modalHost.children.find((node) => node.props.id === 'clear-exam-answers-dialog');
  findButton(failedDialog, 'Limpar respostas').listeners.click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(failedDialog.open, true);
  assert.match(getTreeText(failedDialog), /Não foi possível concluir: servidor indisponível/);
});

test('requires confirmation to delete a selected exam and disables deletion of the last exam', async () => {
  const { view, modalHost, calls } = createView();
  const nodes = view.build();
  const diagnostic = nodes.find((node) => node.tag === 'details' && getTreeText(node).includes('Ações do curso'));
  findByProps(diagnostic, 'data-action', 'delete-exam').listeners.click();
  const dialog = modalHost.children.find((node) => node.props.id === 'delete-exam-dialog');
  const select = findByProps(dialog, 'id', 'delete-exam-select');
  select.value = '2';
  assert.equal(dialog.open, true);
  assert.equal(calls.deletedExam, null);
  findButton(dialog, 'Apagar simulado').listeners.click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.deletedExam, 2);
  assert.equal(dialog.open, false);

  const singleExam = createView({ examNumbers: [1] });
  const singleExamNodes = singleExam.view.build();
  const singleDiagnostic = singleExamNodes.find((node) =>
    node.tag === 'details' && getTreeText(node).includes('Ações do curso'));
  assert.equal(findByProps(singleDiagnostic, 'data-action', 'delete-exam').disabled, true);
});
