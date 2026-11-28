'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const {
  validateExpectedCounts,
  validateQuestionBank
} = require('../../../src/backend/models/course-validation');

const bankPath = path.join(
  __dirname,
  '../../../src/resources/courses/demo-fundamentos-si/questions.json'
);

test('demo course is a complete, valid sample for two four-question exams', async () => {
  const bank = JSON.parse(await fs.readFile(bankPath, 'utf8'));
  const config = bank.configuracao;
  const domains = Object.values(bank.dominios);

  assert.equal(config.id, 'demo-fundamentos-si');
  assert.equal(config.titulo, 'Fundamentos de Sistemas de Informação');
  assert.deepEqual(domains.map(({ nome }) => nome), [
    'Ciclo de vida e projetos de SI',
    'Esteira de desenvolvimento e entrega',
    'Programação, testes e qualidade'
  ]);
  assert.deepEqual(validateQuestionBank(bank), []);
  assert.deepEqual(validateExpectedCounts(bank, {
    simulados: 2,
    questoesPorSimulado: 4,
    alternativasPorQuestao: 4,
    respostaUnica: true,
    configuracao: {
      id: config.id,
      titulo: config.titulo,
      questoesPorSimulado: config.questoesPorSimulado,
      alternativasPorQuestao: config.alternativasPorQuestao
    },
    dominios: domains
  }), []);
  assert.equal(bank.configuracao.notaCorte, null);
});
