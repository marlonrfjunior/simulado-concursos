import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareQuestionBank, shuffleDeterministically } from '../../../src/frontend/models/question-bank-model.mjs';

test('prepara questões agrupadas por simulado com opções embaralhadas de forma estável', () => {
  const bank = {
    questoes: [
      { id: 'q-1', exam: '2', domain: 1, q: 'Pergunta 1', ok: ['A'], no: ['B'], why: '' },
      { id: 'q-2', exam: 1, domain: 1, q: 'Pergunta 2', ok: ['C'], no: ['D'], why: '' }
    ]
  };
  const result = prepareQuestionBank(bank, { 1: { nome: 'Geral', peso: 100 } });

  assert.deepEqual(result.examNumbers, [1, 2]);
  assert.equal(result.questions.length, 2);
  assert.equal(result.byId['q-1'].exam, 2);
  assert.deepEqual(result.numberInExam, { 'q-2': 1, 'q-1': 1 });
  assert.deepEqual(shuffleDeterministically(['A', 'B', 'C'], 'seed'), shuffleDeterministically(['A', 'B', 'C'], 'seed'));
  assert.equal(result.issues.length, 0);
});

test('isola questões inválidas sem interromper a preparação do banco', () => {
  const result = prepareQuestionBank({
    questoes: [
      { id: 'good', exam: 1, domain: 1, q: 'Válida', ok: ['A'], no: ['B'] },
      { id: 'bad', exam: 0, domain: 8, q: '', ok: [], no: [] }
    ]
  }, { 1: { nome: 'Geral', peso: 100 } });

  assert.deepEqual(result.questions.map(({ id }) => id), ['good']);
  assert.equal(result.issues.length, 1);
  assert.ok(result.issues[0].reasons.length >= 4);
});
