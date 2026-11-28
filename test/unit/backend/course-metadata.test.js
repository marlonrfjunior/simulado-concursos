'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { validateQuestionBank } = require('../../../src/backend/models/course-store');

const coursePath = path.join(__dirname, '../../../src/resources/courses/ccdv-f-simulado/questions.json');
const course = JSON.parse(fs.readFileSync(coursePath, 'utf8'));

test('CCDV-F metadata matches its ten 53-question practice exams', () => {
  const { configuracao, dominios, questoes } = course;

  assert.deepEqual(validateQuestionBank(course), []);
  assert.equal(configuracao.questoesPorSimulado, 53);
  assert.equal(configuracao.tempoProvaMinutos, 120);
  assert.deepEqual(configuracao.notaCorte, {
    valor: 720,
    escala: 1000,
    valorMinimo: 100,
    descricao: 'pontuação escalonada de 100 a 1.000'
  });
  assert.equal(configuracao.validadeCertificacaoMeses, 12);
  const examCounts = questoes.reduce((counts, question) => {
    counts.set(question.exam, (counts.get(question.exam) || 0) + 1);
    return counts;
  }, new Map());
  assert.equal(examCounts.size, 10);
  assert.deepEqual([...examCounts.keys()].sort((left, right) => left - right),
    Array.from({ length: examCounts.size }, (_, index) => index + 1));
  assert.equal(questoes.length, 530);
  assert.ok([...examCounts.values()].every((questionCount) =>
    questionCount === configuracao.questoesPorSimulado));
  assert.ok(questoes.every((question) => question.ok.length + question.no.length === 4));
  assert.equal(Object.keys(dominios).length, 8);
  assert.ok(Math.abs(Object.values(dominios).reduce((total, domain) => total + domain.peso, 0) - 100) < 0.001);
});
