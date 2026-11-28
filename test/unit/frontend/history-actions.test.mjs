import assert from 'node:assert/strict';
import test from 'node:test';
import { createHistoryActions } from '../../../src/frontend/services/history-actions.mjs';

function createActions(overrides = {}) {
  const state = {
    answers: {
      q1: { exam: 1, picked: ['A'], status: 'ok' },
      q2: { exam: 1, picked: ['B'], status: 'ok' },
      q3: { exam: 2, picked: ['C'], status: 'ok' }
    },
    removed: { old: '2025-01-01T00:00:00.000Z' },
    knownIds: ['q1', 'q2', 'q3']
  };
  const calls = { commits: 0, repaints: 0, reconciliations: 0, renders: 0 };
  let message = '';
  const actions = createHistoryActions({
    appId: 'test-course',
    createElement() {},
    getState: () => state,
    getSnapshot: () => structuredClone(state),
    mergeIncoming() {},
    reconcile: () => { calls.reconciliations += 1; return { orphan: 0, stale: 0 }; },
    repaintAll: () => { calls.repaints += 1; },
    commit: async () => { calls.commits += 1; },
    removeAnswer: (id) => {
      delete state.answers[id];
      state.removed[id] = '2025-02-01T00:00:00.000Z';
    },
    renderHistory: () => { calls.renders += 1; },
    setMessage: (value) => { message = value; },
    confirmAction: () => true,
    download() {},
    ...overrides
  });
  return { actions, calls, getMessage: () => message, state };
}

test('clears answers and writes tombstones for only the selected exam', async () => {
  const { actions, calls, getMessage, state } = createActions();

  const removed = await actions.clearExamAnswers(1);

  assert.equal(removed, 2);
  assert.deepEqual(Object.keys(state.answers), ['q3']);
  assert.equal(state.removed.q1, '2025-02-01T00:00:00.000Z');
  assert.equal(state.removed.q2, '2025-02-01T00:00:00.000Z');
  assert.equal(state.removed.old, '2025-01-01T00:00:00.000Z');
  assert.equal(calls.commits, 1);
  assert.equal(calls.repaints, 1);
  assert.equal(calls.reconciliations, 1);
  assert.equal(getMessage(), '2 respostas do Simulado 1 apagadas.');
});

test('does not save or alter state when the selected exam has no answers', async () => {
  const { actions, calls, getMessage, state } = createActions();
  const before = structuredClone(state);

  const removed = await actions.clearExamAnswers(3);

  assert.equal(removed, 0);
  assert.deepEqual(state, before);
  assert.equal(calls.commits, 0);
  assert.equal(calls.repaints, 0);
  assert.equal(calls.renders, 1);
  assert.equal(getMessage(), 'O Simulado 3 não possui respostas para limpar.');
});

test('restores the answer state and reports a failed save', async () => {
  const saveError = new Error('servidor indisponível');
  const { actions, calls, state } = createActions({
    commit: async () => { calls.commits += 1; throw saveError; }
  });
  const before = structuredClone(state);

  await assert.rejects(actions.clearExamAnswers(1), saveError);

  assert.deepEqual(state, before);
  assert.equal(calls.commits, 1);
  assert.equal(calls.repaints, 1);
  assert.equal(calls.reconciliations, 1);
});

test('rejects invalid exam numbers without touching history', async () => {
  const { actions, calls, state } = createActions();
  const before = structuredClone(state);

  await assert.rejects(actions.clearExamAnswers(0), /simulado válido/);

  assert.deepEqual(state, before);
  assert.equal(calls.commits, 0);
});
