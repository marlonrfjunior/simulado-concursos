'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createServer } = require('../../../src/backend/server');
const { ensureCourseStore } = require('../../../src/backend/models/course-store');

test('frontend course API service reads and saves data through backend HTTP endpoints', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'simulado-frontend-api-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const { coursesDir } = await ensureCourseStore(root);
  const server = await createServer(coursesDir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const fetchFromServer = (url, options) => fetch(new URL(url, baseUrl), options);

  const {
    addCourseExams,
    createCourse,
    deleteCourse,
    deleteExam,
    getJson,
    loadCourseAnswers,
    saveCourseAnswers,
    saveCourseConfiguration
  } = await import('../../../src/frontend/services/course-api.mjs');
  const created = await createCourse({
    configuracao: { id: 'frontend-api-course', titulo: 'Curso via frontend service' },
    dominios: { 1: { nome: 'Fundamentos', peso: 100 } },
    questoes: [{
      exam: 1,
      domain: 1,
      q: 'Pergunta de integração',
      ok: ['Certa'],
      no: ['Errada'],
      why: 'Justificativa',
      id: 'frontend-api-course-q001'
    }]
  }, {
    simulados: 1,
    questoesPorSimulado: 1,
    alternativasPorQuestao: 2,
    respostaUnica: true
  }, fetchFromServer);
  assert.equal(created.id, 'frontend-api-course');

  const courseUrl = '/api/courses/frontend-api-course';
  const loaded = await loadCourseAnswers(courseUrl, fetchFromServer);
  assert.equal(loaded.app, 'frontend-api-course');
  assert.deepEqual(Object.keys(loaded.answers), []);

  const saved = await saveCourseAnswers(courseUrl, {
    ...loaded,
    answers: {
      'frontend-api-course-q001': {
        picked: ['Certa'],
        correct: true,
        at: '2026-01-01T00:00:00.000Z'
      }
    }
  }, fetchFromServer);
  assert.equal(Object.keys(saved.answers).length, 1);

  const catalog = await getJson('/api/courses', fetchFromServer);
  assert.equal(catalog.courses[0].respondidas, 1);

  const addedQuestion = {
    exam: 2,
    domain: 1,
    q: 'Pergunta adicional do segundo simulado',
    ok: ['Resposta certa'],
    no: ['Resposta incorreta'],
    why: 'Justificativa',
    id: 'frontend-api-course-q002'
  };
  const added = await addCourseExams(courseUrl, [addedQuestion], {
    simulados: 1,
    questoesPorSimulado: 1,
    alternativasPorQuestao: 2,
    respostaUnica: true
  }, fetchFromServer);
  assert.equal(added.adicionadas, 1);
  const updated = await saveCourseConfiguration(courseUrl, {
    configuracao: { questoesPorSimulado: 1, alternativasPorQuestao: 2 }
  }, fetchFromServer);
  assert.equal(updated.configuracao.questoesPorSimulado, 1);
  assert.deepEqual(await deleteExam(courseUrl, 2, fetchFromServer), {
    id: 'frontend-api-course',
    exam: 2,
    deletedQuestions: 1,
    deletedAnswers: 0,
    remainingQuestions: 1
  });
  assert.equal((await getJson(`${courseUrl}/questions`, fetchFromServer)).questoes.length, 1);
  assert.equal((await loadCourseAnswers(courseUrl, fetchFromServer)).answers['frontend-api-course-q001'].correct, true);

  assert.deepEqual(await deleteCourse(courseUrl, fetchFromServer), {
    id: 'frontend-api-course',
    deleted: true
  });
  assert.deepEqual((await getJson('/api/courses', fetchFromServer)).courses, []);
});

test('course API service includes validation details in configuration errors', async () => {
  const { saveCourseConfiguration } = await import(
    '../../../src/frontend/services/course-api.mjs'
  );
  const fetchWithValidationError = async () => ({
    ok: false,
    status: 400,
    json: async () => ({
      error: 'A configuração é inválida.',
      details: ['Informe o título.', 'Defina as questões por simulado.']
    })
  });

  await assert.rejects(
    saveCourseConfiguration(
      '/api/courses/course-id',
      { configuracao: {} },
      fetchWithValidationError
    ),
    /A configuração é inválida\. Informe o título\. Defina as questões por simulado\./
  );
});
