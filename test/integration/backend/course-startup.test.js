'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createServer, ensureRunnableCourseStore } = require('../../../src/backend/server');
const { emptyAnswers, writeNewCourseDirectory } = require('../../../src/backend/models/course-store');

async function temporaryRoot(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'simulado-startup-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

function validBank(id) {
  return {
    configuracao: { id, titulo: 'Curso disponível' },
    dominios: { 1: { nome: 'Fundamentos', peso: 100 } },
    questoes: [{
      exam: 1,
      domain: 1,
      q: 'Pergunta?',
      ok: ['Certa'],
      no: ['Errada'],
      why: 'Justificativa.',
      id: `${id}-q001`
    }]
  };
}

test('starts with existing valid courses and preserves invalid legacy JSON with a warning', async (t) => {
  const root = await temporaryRoot(t);
  const bank = validBank('existing-valid-course');
  const coursesDir = path.join(root, 'src', 'resources', 'courses');
  await writeNewCourseDirectory(coursesDir, bank);
  const legacyText = JSON.stringify({ questoes: [{ exam: 1, domain: 99 }] });
  await fs.writeFile(path.join(root, 'questions.json'), legacyText);

  const store = await ensureRunnableCourseStore(root);
  assert.equal(store.coursesDir, coursesDir);
  assert.equal(store.migrated, false);
  assert.match(store.warnings[0], /questions\.json/);
  assert.match(store.warnings[0], /preservado/);
  assert.equal(await fs.readFile(path.join(root, 'questions.json'), 'utf8'), legacyText);

  const server = await createServer(store.coursesDir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/courses`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).courses[0].id, bank.configuracao.id);
});

test('does not silently ignore invalid legacy data when no valid course is available', async (t) => {
  const root = await temporaryRoot(t);
  await fs.writeFile(path.join(root, 'questions.json'), JSON.stringify({ questoes: [] }));

  await assert.rejects(ensureRunnableCourseStore(root), {
    code: 'LEGACY_BANK_INVALID'
  });
});

test('deletes only the selected course and rejects traversal IDs', async (t) => {
  const root = await temporaryRoot(t);
  const coursesDir = path.join(root, 'src', 'resources', 'courses');
  const targetBank = validBank('course-to-delete');
  const otherBank = validBank('course-to-keep');
  const targetDir = await writeNewCourseDirectory(coursesDir, targetBank);
  const otherDir = await writeNewCourseDirectory(coursesDir, otherBank);
  const outsideDir = path.join(path.dirname(coursesDir), 'outside');
  await fs.mkdir(outsideDir);

  const server = await createServer(coursesDir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const response = await fetch(`${baseUrl}/api/courses/${targetBank.configuracao.id}`, {
    method: 'DELETE'
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    id: targetBank.configuracao.id,
    deleted: true
  });
  await assert.rejects(fs.access(targetDir), { code: 'ENOENT' });
  await fs.access(path.join(otherDir, 'questions.json'));
  const catalog = await (await fetch(`${baseUrl}/api/courses`)).json();
  assert.deepEqual(catalog.courses.map(({ id }) => id), [otherBank.configuracao.id]);

  const missing = await fetch(`${baseUrl}/api/courses/${targetBank.configuracao.id}`, {
    method: 'DELETE'
  });
  assert.equal(missing.status, 404);

  const traversal = await fetch(`${baseUrl}/api/courses/${encodeURIComponent('../outside')}`, {
    method: 'DELETE'
  });
  assert.equal(traversal.status, 400);
  await fs.access(outsideDir);

  const unsupportedMethod = await fetch(`${baseUrl}/api/courses/${otherBank.configuracao.id}`);
  assert.equal(unsupportedMethod.status, 405);
  assert.equal(unsupportedMethod.headers.get('allow'), 'DELETE');
});

test('deletes one exam and its saved answers while preserving the rest of the course', async (t) => {
  const root = await temporaryRoot(t);
  const coursesDir = path.join(root, 'src', 'resources', 'courses');
  const bank = validBank('delete-exam-course');
  const firstQuestion = bank.questoes[0];
  const secondQuestion = {
    ...firstQuestion,
    exam: 2,
    q: 'Pergunta do segundo simulado?',
    id: 'delete-exam-course-q002'
  };
  bank.questoes.push(secondQuestion);
  const answers = {
    ...emptyAnswers(bank.configuracao.id),
    totalQuestions: 2,
    knownIds: bank.questoes.map(({ id }) => id),
    answers: {
      [firstQuestion.id]: {
        picked: ['Certa'],
        correct: true,
        at: '2026-01-01T00:00:00.000Z',
        exam: 2,
        domain: 1,
        q: firstQuestion.q
      },
      [secondQuestion.id]: {
        picked: ['Certa'],
        correct: true,
        at: '2026-01-01T00:00:00.000Z',
        exam: 2,
        domain: 1,
        q: secondQuestion.q
      }
    }
  };
  await writeNewCourseDirectory(coursesDir, bank, answers);
  const server = await createServer(coursesDir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const courseUrl = `${baseUrl}/api/courses/${bank.configuracao.id}`;

  const response = await fetch(`${courseUrl}/exams/2`, { method: 'DELETE' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    id: bank.configuracao.id,
    exam: 2,
    deletedQuestions: 1,
    deletedAnswers: 1,
    remainingQuestions: 1
  });

  const savedBank = await (await fetch(`${courseUrl}/questions`)).json();
  assert.deepEqual(savedBank.questoes.map(({ id, exam }) => ({ id, exam })), [
    { id: firstQuestion.id, exam: 1 }
  ]);
  const savedAnswers = await (await fetch(`${courseUrl}/answers`)).json();
  assert.deepEqual(Object.keys(savedAnswers.answers), [firstQuestion.id]);
  assert.ok(savedAnswers.removed[secondQuestion.id]);
  assert.deepEqual(savedAnswers.knownIds, [firstQuestion.id]);
  assert.equal(savedAnswers.totalQuestions, 1);
  const catalog = await (await fetch(`${baseUrl}/api/courses`)).json();
  assert.equal(catalog.courses[0].totalSimulados, 1);
  assert.equal(catalog.courses[0].totalQuestoes, 1);
  assert.equal(catalog.courses[0].respondidas, 1);

  const missing = await fetch(`${courseUrl}/exams/3`, { method: 'DELETE' });
  assert.equal(missing.status, 404);
  const invalid = await fetch(`${courseUrl}/exams/0`, { method: 'DELETE' });
  assert.equal(invalid.status, 400);
  const lastExam = await fetch(`${courseUrl}/exams/1`, { method: 'DELETE' });
  assert.equal(lastExam.status, 409);
  assert.equal((await (await fetch(`${courseUrl}/questions`)).json()).questoes.length, 1);
});
