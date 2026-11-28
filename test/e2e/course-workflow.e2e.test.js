'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createServer } = require('../../src/backend/server');
const { ensureCourseStore } = require('../../src/backend/models/course-store');

function sampleBank() {
  return {
    configuracao: {
      id: 'course-e2e',
      titulo: 'Curso ponta a ponta',
      questoesPorSimulado: 1,
      alternativasPorQuestao: 2,
      preferenciaRespostas: 'Resposta única'
    },
    dominios: { 1: { nome: 'Fundamentos', peso: 100 } },
    questoes: [{
      exam: 1,
      domain: 1,
      q: 'Pergunta inicial?',
      ok: ['Resposta certa'],
      no: ['Resposta incorreta'],
      why: 'Justificativa inicial.',
      id: 'course-e2e-exam-1-q001'
    }]
  };
}

test('E2E: cria curso, salva resposta, atualiza configuração, adiciona simulado e recarrega dados', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'simulado-e2e-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const { coursesDir } = await ensureCourseStore(root);
  const server = await createServer(coursesDir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const request = (route, options) => fetch(new URL(route, baseUrl), options);
  const bank = sampleBank();
  const create = await request('/api/courses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      bank,
      testPlan: {
        simulados: 1,
        questoesPorSimulado: 1,
        alternativasPorQuestao: 2,
        respostaUnica: true
      }
    })
  });
  assert.equal(create.status, 201);
  assert.equal((await create.json()).id, bank.configuracao.id);

  const catalog = await request('/api/courses');
  assert.equal(catalog.status, 200);
  assert.equal((await catalog.json()).courses[0].id, bank.configuracao.id);

  const answer = {
    app: bank.configuracao.id,
    version: 2,
    savedAt: '2026-01-01T00:00:00.000Z',
    bankSignature: 'e2e-signature',
    totalQuestions: 1,
    answers: {
      [bank.questoes[0].id]: {
        picked: ['Resposta certa'],
        correct: true,
        at: '2026-01-01T00:00:00.000Z'
      }
    },
    removed: {},
    knownIds: [bank.questoes[0].id]
  };
  const savedAnswers = await request(`/api/courses/${bank.configuracao.id}/answers`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(answer)
  });
  assert.equal(savedAnswers.status, 200);
  const loadedAnswers = await request(`/api/courses/${bank.configuracao.id}/answers`);
  assert.deepEqual((await loadedAnswers.json()).answers, answer.answers);

  const settings = await request(`/api/courses/${bank.configuracao.id}/configuration`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questoesPorSimulado: 2 })
  });
  assert.equal(settings.status, 200);
  assert.equal((await settings.json()).configuracao.questoesPorSimulado, 2);

  const addedQuestion = {
    exam: 2,
    domain: 1,
    q: 'Pergunta adicional?',
    ok: ['Outra resposta certa'],
    no: ['Outra resposta incorreta'],
    why: 'Justificativa adicional.',
    id: 'course-e2e-exam-2-q001'
  };
  const appended = await request(`/api/courses/${bank.configuracao.id}/exams`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      questoes: [addedQuestion],
      testPlan: {
        simulados: 1,
        questoesPorSimulado: 1,
        alternativasPorQuestao: 2,
        respostaUnica: true
      }
    })
  });
  assert.equal(appended.status, 201);
  assert.equal((await appended.json()).adicionadas, 1);

  const reloadedBank = await request(`/api/courses/${bank.configuracao.id}/questions`);
  const savedBank = await reloadedBank.json();
  assert.equal(savedBank.questoes.length, 2);
  assert.equal(savedBank.questoes[1].id, addedQuestion.id);
  assert.equal(savedBank.configuracao.questoesPorSimulado, 2);
  const reloadedCatalog = await request('/api/courses');
  assert.equal((await reloadedCatalog.json()).courses[0].totalSimulados, 2);
});
