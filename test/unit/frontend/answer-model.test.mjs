import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAnswerSnapshot,
  createEmptyAnswerState,
  getActiveAnswer,
  gradeAnswer,
  markAnswerRemoved,
  mergeAnswerStates,
  normalizeAnswerState,
  reconcileAnswerState
} from '../../../src/frontend/models/answer-model.mjs';

test('normaliza, reconcilia e corrige respostas com o banco atual', () => {
  const question = { id: 'q1', exam: 1, domain: 2, q: 'Atual', ok: ['Certa'], options: ['Certa', 'Errada'] };
  const state = normalizeAnswerState({
    answers: { q1: { picked: ['Certa'], correct: false, at: '2026-01-01' }, invalid: { picked: [1] } }
  });
  const stats = reconcileAnswerState(state, { q1: question });

  assert.deepEqual(stats, { active: 1, stale: 0, orphan: 0 });
  assert.equal(getActiveAnswer(state, question).correct, true);
  assert.equal(gradeAnswer(question, ['Errada']), false);
});

test('mescla respostas pela data e não ressuscita respostas removidas', () => {
  const current = createEmptyAnswerState();
  current.answers.q1 = { picked: ['Old'], at: '2026-01-01' };
  current.removed.q2 = '2026-01-05';

  const result = mergeAnswerStates(current, {
    answers: {
      q1: { picked: ['New'], at: '2026-01-02' },
      q2: { picked: ['Removed'], at: '2026-01-04' },
      q3: { picked: ['Added'], at: '2026-01-03' }
    },
    knownIds: ['q1', 'q2', 'q3']
  }, [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }]);

  assert.deepEqual(result.counts, { added: 1, updated: 1, skipped: 1 });
  assert.deepEqual(result.state.answers.q1.picked, ['New']);
  assert.equal(result.state.answers.q2, undefined);
  assert.deepEqual(result.state.knownIds, ['q1', 'q2', 'q3']);
});

test('snapshot omite campos temporários e remoção marca timestamp', () => {
  const state = createEmptyAnswerState();
  state.answers.q1 = {
    picked: ['A'], correct: true, at: '2026-01-01', exam: 1, domain: 1, q: 'Questão', status: 'ok'
  };
  const snapshot = createAnswerSnapshot({
    appId: 'curso',
    version: 2,
    savedAt: '2026-01-02',
    bankSignature: 'sig',
    totalQuestions: 1,
    state
  });
  markAnswerRemoved(state, 'q1', '2026-01-03');

  assert.equal(snapshot.answers.q1.status, undefined);
  assert.deepEqual(snapshot.knownIds, []);
  assert.equal(state.answers.q1, undefined);
  assert.equal(state.removed.q1, '2026-01-03');
});
