'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const courseValidation = require('./course-validation');
const {
  emptyAnswers,
  isValidCourseId,
  validateAnswers,
  validateExpectedCounts,
  validationReport,
  validateQuestionBank,
  validateNewExamQuestions
} = courseValidation;

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'));
}

async function pathExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function writeNewCourseDirectory(coursesDir, bank, answers = emptyAnswers(bank.configuracao.id)) {
  const courseId = bank.configuracao.id;
  if (!isValidCourseId(courseId)) throw new Error('Identificador de curso inválido.');
  const destination = path.join(coursesDir, courseId);
  await fs.mkdir(coursesDir, { recursive: true });
  if (await pathExists(destination)) throw Object.assign(new Error(`Já existe um curso com o identificador “${courseId}”.`), { status: 409 });

  const staging = path.join(coursesDir, `.creating-${randomUUID()}`);
  await fs.mkdir(staging);
  try {
    await fs.writeFile(path.join(staging, 'questions.json'), `${JSON.stringify(bank, null, 2)}\n`, { flag: 'wx' });
    await fs.writeFile(path.join(staging, 'answers.json'), `${JSON.stringify(answers, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    await fs.rename(staging, destination);
  } catch (error) {
    await fs.rm(staging, { recursive: true, force: true });
    throw error;
  }
  return destination;
}

async function appendCourseQuestions(coursesDir, courseId, questions, testPlan = {}) {
  const { courseDir, bank } = await readCourse(coursesDir, courseId);
  const effectiveTestPlan = {
    ...testPlan,
    respostaUnica: testPlan.respostaUnica ?? bank.questoes.every((question) => question.ok.length === 1)
  };
  const errors = validateNewExamQuestions(bank, questions, effectiveTestPlan);
  if (errors.length) throw Object.assign(new Error('As novas questões não passaram na validação.'), { status: 400, details: errors });
  const updated = { ...bank, questoes: [...bank.questoes, ...questions] };
  const temporary = path.join(courseDir, `questions-${process.pid}-${randomUUID()}.tmp`);
  await fs.writeFile(temporary, `${JSON.stringify(updated, null, 2)}\n`, { flag: 'wx' });
  await fs.rename(temporary, path.join(courseDir, 'questions.json'));
  return {
    totalQuestoes: updated.questoes.length,
    totalSimulados: new Set(updated.questoes.map((question) => question.exam)).size,
    adicionadas: questions.length,
    validation: validationReport({ ...updated, questoes: questions }, effectiveTestPlan)
  };
}

async function deleteExamQuestions(coursesDir, courseId, examNumber) {
  if (!isValidCourseId(courseId)) {
    throw Object.assign(new Error('Identificador de curso inválido.'), { status: 400 });
  }
  if (!Number.isSafeInteger(examNumber) || examNumber < 1) {
    throw Object.assign(new Error('Número de simulado inválido.'), { status: 400 });
  }

  const { courseDir, bank } = await readCourse(coursesDir, courseId);
  const questionsToDelete = bank.questoes.filter((question) => question.exam === examNumber);
  if (!questionsToDelete.length) {
    throw Object.assign(new Error(`O Simulado ${examNumber} não existe neste curso.`), { status: 404 });
  }
  const updatedBank = {
    ...bank,
    questoes: bank.questoes.filter((question) => question.exam !== examNumber)
  };
  if (!updatedBank.questoes.length) {
    throw Object.assign(new Error('O curso precisa manter pelo menos um simulado.'), { status: 409 });
  }

  const answers = await readCourseAnswers(courseDir, courseId);
  const deletedIds = new Set(questionsToDelete.map((question) => question.id));
  const remainingIds = new Set(updatedBank.questoes.map((question) => question.id));
  for (const [id, answer] of Object.entries(answers.answers)) {
    if (!remainingIds.has(id) && Number(answer.exam) === examNumber) deletedIds.add(id);
  }
  const deletedAnswers = [...deletedIds].filter((id) => Object.hasOwn(answers.answers, id)).length;
  const removedAt = new Date().toISOString();
  for (const id of deletedIds) {
    delete answers.answers[id];
    answers.removed[id] = answers.removed[id] > removedAt ? answers.removed[id] : removedAt;
  }
  answers.knownIds = answers.knownIds.filter((id) => !deletedIds.has(id));
  answers.totalQuestions = updatedBank.questoes.length;
  answers.bankSignature = null;
  answers.savedAt = removedAt;

  const questionsPath = path.join(courseDir, 'questions.json');
  const answersPath = path.join(courseDir, 'answers.json');
  const questionsTemporary = path.join(courseDir, `questions-${process.pid}-${randomUUID()}.tmp`);
  const answersTemporary = path.join(courseDir, `answers-${process.pid}-${randomUUID()}.tmp`);
  const questionsBackup = `${questionsTemporary}.rollback`;
  const originalQuestions = await fs.readFile(questionsPath, 'utf8');
  let questionsReplaced = false;
  try {
    await fs.writeFile(questionsTemporary, `${JSON.stringify(updatedBank, null, 2)}\n`, { flag: 'wx' });
    await fs.writeFile(answersTemporary, `${JSON.stringify(answers, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    await fs.rename(questionsTemporary, questionsPath);
    questionsReplaced = true;
    await fs.rename(answersTemporary, answersPath);
  } catch (error) {
    if (questionsReplaced) {
      try {
        await fs.writeFile(questionsBackup, originalQuestions, { flag: 'wx' });
        await fs.rename(questionsBackup, questionsPath);
      } catch (rollbackError) {
        throw new AggregateError(
          [error, rollbackError],
          'Falha ao apagar o simulado e restaurar o banco original.'
        );
      }
    }
    throw error;
  } finally {
    await Promise.all([
      fs.rm(questionsTemporary, { force: true }),
      fs.rm(answersTemporary, { force: true }),
      fs.rm(questionsBackup, { force: true })
    ]);
  }

  return {
    id: courseId,
    exam: examNumber,
    deletedQuestions: questionsToDelete.length,
    deletedAnswers,
    remainingQuestions: updatedBank.questoes.length
  };
}

async function updateCourseGenerationSettings(coursesDir, courseId, settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    throw Object.assign(new Error('As configurações devem ser enviadas como um objeto.'), { status: 400 });
  }
  const updates = settings.configuracao ?? settings;
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
    throw Object.assign(new Error('A configuração deve ser enviada como um objeto.'), { status: 400 });
  }
  const { courseDir, bank } = await readCourse(coursesDir, courseId);
  const errors = [];
  if (Object.hasOwn(updates, 'id') && updates.id !== courseId) {
    errors.push('O identificador do curso não pode ser alterado.');
  }
  const allowedFields = new Set([
    ...Object.keys(bank.configuracao),
    'questoesPorSimulado',
    'alternativasPorQuestao'
  ]);
  const unknownFields = Object.keys(updates).filter((key) => !allowedFields.has(key));
  if (unknownFields.length) errors.push(`Campos desconhecidos: ${unknownFields.join(', ')}.`);
  const configuracao = { ...bank.configuracao, ...updates, id: courseId };
  if (typeof configuracao.titulo !== 'string' || !configuracao.titulo.trim()) {
    errors.push('titulo deve ser um texto não vazio.');
  }
  if (Object.hasOwn(updates, 'questoesPorSimulado')
    && (!Number.isInteger(configuracao.questoesPorSimulado) || configuracao.questoesPorSimulado < 1)) {
    errors.push('questoesPorSimulado deve ser um inteiro positivo.');
  }
  if (Object.hasOwn(updates, 'alternativasPorQuestao')
    && (!Number.isInteger(configuracao.alternativasPorQuestao) || configuracao.alternativasPorQuestao < 2)) {
    errors.push('alternativasPorQuestao deve ser um inteiro igual ou maior que 2.');
  }
  if (Object.hasOwn(updates, 'tiposQuestoes')
    && !isDeepStrictEqual(updates.tiposQuestoes, bank.configuracao.tiposQuestoes)
    && Array.isArray(configuracao.tiposQuestoes)) {
    const styles = configuracao.tiposQuestoes;
    const total = styles.reduce((sum, style) => sum + Number(style?.percentual), 0);
    if (!styles.length || styles.some((style) =>
      typeof style?.descricao !== 'string'
      || !style.descricao.trim()
      || !Number.isFinite(Number(style.percentual))
      || Number(style.percentual) < 0
      || Number(style.percentual) > 100)
      || Math.abs(total - 100) >= 0.001) {
      errors.push('tiposQuestoes deve conter descrições válidas com percentuais que somem 100%.');
    }
  }
  if (errors.length) {
    throw Object.assign(new Error('As configurações informadas são inválidas.'), {
      status: 400,
      details: errors
    });
  }
  const updated = {
    ...bank,
    configuracao
  };
  const temporary = path.join(courseDir, `questions-${process.pid}-${randomUUID()}.tmp`);
  await fs.writeFile(temporary, `${JSON.stringify(updated, null, 2)}\n`, { flag: 'wx' });
  await fs.rename(temporary, path.join(courseDir, 'questions.json'));
  return updated.configuracao;
}

async function migrateLegacyCourse(root, coursesDir) {
  const legacyQuestionsPath = path.join(root, 'questions.json');
  const legacyAnswersPath = path.join(root, 'answers.json');
  if (!(await pathExists(legacyQuestionsPath))) return false;

  const bank = await readJson(legacyQuestionsPath);
  const errors = validateQuestionBank(bank);
  if (errors.length) {
    throw Object.assign(
      new Error(`Não foi possível migrar questions.json: ${errors.slice(0, 5).join(' ')}`),
      { code: 'LEGACY_BANK_INVALID' }
    );
  }
  const courseDir = path.join(coursesDir, bank.configuracao.id);
  if (await pathExists(courseDir)) return false;

  let answers = emptyAnswers(bank.configuracao.id);
  if (await pathExists(legacyAnswersPath)) {
    answers = await readJson(legacyAnswersPath);
    if (!validateAnswers(answers, bank.configuracao.id)) {
      throw new Error('answers.json existente não corresponde ao identificador do curso em questions.json; o arquivo original foi preservado.');
    }
  }
  await writeNewCourseDirectory(coursesDir, bank, answers);
  return true;
}

async function ensureCourseStore(root) {
  const coursesDir = path.join(root, 'src', 'resources', 'courses');
  await fs.mkdir(coursesDir, { recursive: true });
  const migratedFolder = await migrateExistingCourseData(path.join(root, 'data', 'courses'), coursesDir);
  const migratedLegacy = await migrateLegacyCourse(root, coursesDir);
  return { coursesDir, migrated: migratedFolder || migratedLegacy };
}

async function migrateExistingCourseData(legacyCoursesDir, coursesDir) {
  if (!(await pathExists(legacyCoursesDir))) return false;
  const entries = await fs.readdir(legacyCoursesDir, { withFileTypes: true });
  let migrated = false;
  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidCourseId(entry.name)) continue;
    const source = path.join(legacyCoursesDir, entry.name);
    const destination = path.join(coursesDir, entry.name);
    if (await pathExists(destination)) continue;
    await fs.rename(source, destination);
    migrated = true;
  }
  return migrated;
}

async function readCourse(coursesDir, courseId) {
  if (!isValidCourseId(courseId)) throw Object.assign(new Error('Identificador de curso inválido.'), { status: 400 });
  const courseDir = path.join(coursesDir, courseId);
  let bank;
  try {
    bank = await readJson(path.join(courseDir, 'questions.json'));
  } catch (error) {
    if (error.code === 'ENOENT') throw Object.assign(new Error('Curso não encontrado.'), { status: 404 });
    throw error;
  }
  if (bank?.configuracao?.id !== courseId) throw new Error(`O banco de questões em “${courseId}” tem um identificador incompatível.`);
  const errors = validateQuestionBank(bank);
  if (errors.length) throw new Error(`Banco de questões inválido: ${errors.slice(0, 5).join(' ')}`);
  return { courseDir, bank };
}

async function readCourseAnswers(courseDir, courseId) {
  const answersPath = path.join(courseDir, 'answers.json');
  try {
    const answers = await readJson(answersPath);
    if (!validateAnswers(answers, courseId)) throw new Error(`O histórico em “${courseId}” não corresponde ao curso.`);
    return answers;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const initial = emptyAnswers(courseId);
    await fs.writeFile(answersPath, `${JSON.stringify(initial, null, 2)}\n`, { flag: 'wx', mode: 0o600 }).catch(async (writeError) => {
      if (writeError.code !== 'EEXIST') throw writeError;
    });
    return readJson(answersPath);
  }
}

async function deleteCourseDirectory(coursesDir, courseId) {
  if (!isValidCourseId(courseId)) {
    throw Object.assign(new Error('Identificador de curso inválido.'), { status: 400 });
  }
  const courseDir = path.join(coursesDir, courseId);
  try {
    await fs.rm(courseDir, { recursive: true });
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw Object.assign(new Error('Curso não encontrado.'), { status: 404 });
    }
    throw error;
  }
  return { id: courseId, deleted: true };
}

async function listCourses(coursesDir) {
  const entries = await fs.readdir(coursesDir, { withFileTypes: true });
  const courses = [];
  const errors = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidCourseId(entry.name)) continue;
    try {
      const { courseDir, bank } = await readCourse(coursesDir, entry.name);
      const answers = await readCourseAnswers(courseDir, entry.name);
      courses.push({
        id: entry.name,
        titulo: bank.configuracao.titulo,
        descricao: bank.configuracao.descricao || bank.configuracao.nomeProva || '',
        totalQuestoes: bank.questoes.length,
        totalSimulados: new Set(bank.questoes.map((question) => Number(question.exam))).size,
        respondidas: Object.keys(answers.answers).length,
        atualizadoEm: answers.savedAt || null
      });
    } catch (error) {
      errors.push({ id: entry.name, mensagem: error.message || String(error) });
    }
  }
  courses.sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
  return { courses, errors };
}

module.exports = {
  ...courseValidation,
  appendCourseQuestions,
  deleteCourseDirectory,
  deleteExamQuestions,
  ensureCourseStore,
  listCourses,
  readCourse,
  readCourseAnswers,
  updateCourseGenerationSettings,
  writeNewCourseDirectory
};
