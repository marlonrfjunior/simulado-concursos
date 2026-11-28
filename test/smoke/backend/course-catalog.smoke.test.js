'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createServer } = require('../../../src/backend/server');
const {
  ensureCourseStore,
  writeNewCourseDirectory
} = require('../../../src/backend/models/course-store');

function sampleBank() {
  return {
    configuracao: { id: 'smoke-course', titulo: 'Curso de teste', descricao: 'Curso para smoke test.' },
    dominios: { 1: { nome: 'Fundamentos', peso: 100 } },
    questoes: [{
      exam: 1,
      domain: 1,
      q: 'Pergunta do smoke test?',
      ok: ['Resposta correta'],
      no: ['Resposta incorreta'],
      why: 'Justificativa.',
      id: 'smoke-course-exam-1-q001'
    }]
  };
}

test('backend smoke: catálogo e banco de questões retornam dados de curso válidos', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'simulado-backend-smoke-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const { coursesDir } = await ensureCourseStore(root);
  const bank = sampleBank();
  await writeNewCourseDirectory(coursesDir, bank);
  const server = await createServer(coursesDir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const catalogResponse = await fetch(`${baseUrl}/api/courses`);
  assert.equal(catalogResponse.status, 200);
  const catalog = await catalogResponse.json();
  assert.deepEqual(catalog.errors, []);
  assert.deepEqual(catalog.courses.map(({ id, titulo, totalQuestoes }) => ({
    id,
    titulo,
    totalQuestoes
  })), [{ id: 'smoke-course', titulo: 'Curso de teste', totalQuestoes: 1 }]);

  const questionsResponse = await fetch(`${baseUrl}/api/courses/smoke-course/questions`);
  assert.equal(questionsResponse.status, 200);
  assert.deepEqual(await questionsResponse.json(), bank);

  const settingsResponse = await fetch(`${baseUrl}/api/courses/smoke-course/configuration`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questoesPorSimulado: 25, alternativasPorQuestao: 5 })
  });
  assert.equal(settingsResponse.status, 200);
  const settings = await settingsResponse.json();
  assert.equal(settings.configuracao.questoesPorSimulado, 25);
  assert.equal(settings.configuracao.alternativasPorQuestao, 5);
  const updatedQuestionsResponse = await fetch(`${baseUrl}/api/courses/smoke-course/questions`);
  assert.equal((await updatedQuestionsResponse.json()).configuracao.questoesPorSimulado, 25);

  const createdBank = structuredClone(bank);
  createdBank.configuracao.id = 'created-smoke-course';
  createdBank.configuracao.titulo = 'Curso criado no smoke test';
  createdBank.questoes[0].id = 'created-smoke-course-exam-1-q001';
  const createResponse = await fetch(`${baseUrl}/api/courses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      bank: createdBank,
      testPlan: {
        simulados: 1,
        questoesPorSimulado: 1,
        alternativasPorQuestao: 2,
        respostaUnica: true
      }
    })
  });
  assert.equal(createResponse.status, 201);
  assert.equal((await createResponse.json()).id, 'created-smoke-course');
  const createdCourseResponse = await fetch(`${baseUrl}/api/courses/created-smoke-course/questions`);
  assert.equal(createdCourseResponse.status, 200);
  assert.equal((await createdCourseResponse.json()).configuracao.id, 'created-smoke-course');
});
