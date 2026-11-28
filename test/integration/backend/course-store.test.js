'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  emptyAnswers,
  ensureCourseStore,
  listCourses,
  readCourse,
  readCourseAnswers,
  updateCourseGenerationSettings,
  validateExpectedCounts,
  validateQuestionBank,
  writeNewCourseDirectory
} = require('../../../src/backend/models/course-store');

function sampleBank(id = 'sample-course') {
  return {
    configuracao: { id, titulo: 'Simulado de teste' },
    dominios: { 1: { nome: 'Conhecimentos gerais', peso: 100 } },
    questoes: [{
      exam: 1,
      domain: 1,
      q: 'Qual é a resposta correta?',
      ok: ['Correta'],
      no: ['Incorreta'],
      why: 'Justificativa.',
      id: `${id}-q001`
    }]
  };
}

async function temporaryDirectory(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'simulado-courses-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

test('migra os JSON da raiz sem alterar os originais e inclui o curso no catálogo', async (t) => {
  const root = await temporaryDirectory(t);
  const bank = sampleBank('legacy-course');
  const answers = { ...emptyAnswers(bank.configuracao.id), answers: {
    'legacy-course-q001': {
      picked: ['Correta'], correct: true, at: '2026-01-01T00:00:00.000Z',
      exam: 1, domain: 1, q: 'Qual é a resposta correta?'
    }
  } };
  const questionsText = `${JSON.stringify(bank, null, 2)}\n`;
  const answersText = `${JSON.stringify(answers, null, 2)}\n`;
  await fs.writeFile(path.join(root, 'questions.json'), questionsText);
  await fs.writeFile(path.join(root, 'answers.json'), answersText);

  const { coursesDir, migrated } = await ensureCourseStore(root);
  assert.equal(migrated, true);
  assert.equal(await fs.readFile(path.join(root, 'questions.json'), 'utf8'), questionsText);
  assert.equal(await fs.readFile(path.join(root, 'answers.json'), 'utf8'), answersText);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(coursesDir, bank.configuracao.id, 'questions.json'), 'utf8')), bank);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(coursesDir, bank.configuracao.id, 'answers.json'), 'utf8')), answers);
  const { courses } = await listCourses(coursesDir);
  assert.equal(courses.length, 1);
  assert.equal(courses[0].id, bank.configuracao.id);
  assert.equal(courses[0].respondidas, 1);

  const again = await ensureCourseStore(root);
  assert.equal(again.migrated, false);
});

test('migra cursos do diretório de dados legado para src/resources', async (t) => {
  const root = await temporaryDirectory(t);
  const bank = sampleBank('legacy-folder-course');
  const oldCourseDir = path.join(root, 'data', 'courses', bank.configuracao.id);
  await fs.mkdir(oldCourseDir, { recursive: true });
  const originalQuestions = `${JSON.stringify(bank, null, 2)}\n`;
  await fs.writeFile(path.join(oldCourseDir, 'questions.json'), originalQuestions);

  const { coursesDir, migrated } = await ensureCourseStore(root);
  assert.equal(migrated, true);
  assert.equal(
    await fs.readFile(path.join(coursesDir, bank.configuracao.id, 'questions.json'), 'utf8'),
    originalQuestions
  );
  assert.equal(
    await fs.access(path.join(root, 'data', 'courses', bank.configuracao.id)).then(() => true, () => false),
    false
  );
  assert.equal((await ensureCourseStore(root)).migrated, false);
});

test('preserva o curso de destino quando há colisão com a pasta legada', async (t) => {
  const root = await temporaryDirectory(t);
  const bank = sampleBank('existing-course');
  const coursesDir = path.join(root, 'src', 'resources', 'courses');
  const existingBank = structuredClone(bank);
  existingBank.configuracao.titulo = 'Curso já existente';
  await writeNewCourseDirectory(coursesDir, existingBank);

  const oldCourseDir = path.join(root, 'data', 'courses', bank.configuracao.id);
  await fs.mkdir(oldCourseDir, { recursive: true });
  await fs.writeFile(path.join(oldCourseDir, 'questions.json'), JSON.stringify(bank));

  await ensureCourseStore(root);
  const destination = JSON.parse(await fs.readFile(path.join(coursesDir, bank.configuracao.id, 'questions.json'), 'utf8'));
  assert.equal(destination.configuracao.titulo, 'Curso já existente');
  assert.equal(await fs.access(path.join(oldCourseDir, 'questions.json')).then(() => true, () => false), true);
});

test('valida o banco e impede identificadores inválidos e colisões', async (t) => {
  const root = await temporaryDirectory(t);
  const coursesDir = path.join(root, 'courses');
  const bank = sampleBank();
  bank.configuracao.tiposQuestoes = [
    { descricao: 'Questões situacionais', percentual: 70 },
    { descricao: 'Questões conceituais', percentual: 30 }
  ];
  bank.configuracao.conteudoProgramatico = 'Conhecimentos gerais';
  assert.deepEqual(validateQuestionBank(bank), []);
  assert.deepEqual(validateExpectedCounts(bank, {
    simulados: 1,
    questoesPorSimulado: 1,
    alternativasPorQuestao: 2,
    respostaUnica: true,
    configuracao: {
      id: 'sample-course',
      titulo: 'Simulado de teste',
      tiposQuestoes: bank.configuracao.tiposQuestoes,
      conteudoProgramatico: 'Conhecimentos gerais'
    },
    dominios: [{ nome: 'Conhecimentos gerais', peso: 100 }]
  }), []);
  assert.ok(validateQuestionBank(sampleBank('../escape')).some((message) => message.includes('configuracao.id')));
  assert.ok(validateExpectedCounts(bank, { dominios: [{ nome: 'Outro', peso: 100 }] }).length > 0);
  assert.ok(validateExpectedCounts(bank, { configuracao: { titulo: 'Título diferente' } }).length > 0);
  assert.ok(validateExpectedCounts(bank, {
    configuracao: { tiposQuestoes: [{ descricao: 'Outra composição', percentual: 100 }] }
  }).length > 0);
  const multipleAnswers = structuredClone(bank);
  multipleAnswers.questoes[0].ok.push('Também correta');
  assert.ok(validateExpectedCounts(multipleAnswers, { respostaUnica: true }).length > 0);

  await writeNewCourseDirectory(coursesDir, bank);
  await assert.rejects(writeNewCourseDirectory(coursesDir, bank), { status: 409 });

  const invalid = sampleBank('another-course');
  invalid.questoes[0].domain = 99;
  assert.ok(validateQuestionBank(invalid).some((message) => message.includes('domain')));
});

test('cria histórico vazio privado quando answers.json não existe', async (t) => {
  const root = await temporaryDirectory(t);
  const coursesDir = path.join(root, 'courses');
  const bank = sampleBank('empty-history-course');
  const courseDir = await writeNewCourseDirectory(coursesDir, bank);
  await fs.rm(path.join(courseDir, 'answers.json'));

  const answers = await readCourseAnswers(courseDir, bank.configuracao.id);
  assert.deepEqual(answers, emptyAnswers(bank.configuracao.id));
  assert.deepEqual(
    JSON.parse(await fs.readFile(path.join(courseDir, 'answers.json'), 'utf8')),
    emptyAnswers(bank.configuracao.id)
  );
  const { mode } = await fs.stat(path.join(courseDir, 'answers.json'));
  assert.equal(mode & 0o077, 0);
});

test('persists full course configuration while keeping the course ID immutable', async (t) => {
  const root = await temporaryDirectory(t);
  const coursesDir = path.join(root, 'courses');
  const bank = sampleBank('editable-course');
  bank.configuracao = {
    ...bank.configuracao,
    questoesPorSimulado: 1,
    alternativasPorQuestao: 2,
    contextoEstudo: 'Contexto inicial',
    tiposQuestoes: [{ descricao: 'Questões situacionais', percentual: 100 }]
  };
  await writeNewCourseDirectory(coursesDir, bank);

  const updated = await updateCourseGenerationSettings(coursesDir, bank.configuracao.id, {
    configuracao: {
      ...bank.configuracao,
      titulo: 'Curso atualizado',
      contextoEstudo: 'Contexto revisado'
    }
  });
  assert.equal(updated.id, bank.configuracao.id);
  assert.equal(updated.titulo, 'Curso atualizado');
  assert.equal(updated.contextoEstudo, 'Contexto revisado');
  assert.equal(updated.questoesPorSimulado, 1);
  assert.deepEqual(updated.tiposQuestoes, bank.configuracao.tiposQuestoes);

  const updatedByExamAddition = await updateCourseGenerationSettings(coursesDir, bank.configuracao.id, {
    questoesPorSimulado: 2,
    alternativasPorQuestao: 3
  });
  assert.equal(updatedByExamAddition.questoesPorSimulado, 2);
  assert.equal(updatedByExamAddition.alternativasPorQuestao, 3);
  assert.equal(updatedByExamAddition.contextoEstudo, 'Contexto revisado');

  await assert.rejects(
    updateCourseGenerationSettings(coursesDir, bank.configuracao.id, {
      configuracao: { ...updatedByExamAddition, id: 'other-course' }
    }),
    (error) => error.status === 400 && error.details.some((detail) => detail.includes('não pode ser alterado'))
  );
  const { bank: savedBank } = await readCourse(coursesDir, bank.configuracao.id);
  assert.equal(savedBank.configuracao.titulo, 'Curso atualizado');
  assert.equal(savedBank.questoes.length, 1);
});
