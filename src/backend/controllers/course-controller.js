'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {
  appendCourseQuestions,
  deleteCourseDirectory,
  deleteExamQuestions,
  emptyAnswers,
  listCourses,
  readCourse,
  readCourseAnswers,
  updateCourseGenerationSettings,
  validateAnswers,
  validateExpectedCounts,
  validateQuestionBank,
  validationReport,
  writeNewCourseDirectory
} = require('../models/course-store');

function createCourseController(coursesDir) {
  const writeQueues = new Map();

  async function queueCourseOperation(courseId, operation) {
    const previous = writeQueues.get(courseId) || Promise.resolve();
    const next = previous.then(operation);
    writeQueues.set(courseId, next.catch(() => {}));
    return next;
  }

  async function saveAnswers(courseId, data) {
    return queueCourseOperation(courseId, async () => {
      const { courseDir } = await readCourse(coursesDir, courseId);
      const current = await readCourseAnswers(courseDir, courseId);
      const next = {
        ...data,
        savedAt: new Date().toISOString(),
        legacyMigrated: current.legacyMigrated === true || data.legacyMigrated === true
      };
      const temporary = path.join(courseDir, `answers-${process.pid}.tmp`);
      await fs.writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
      await fs.rename(temporary, path.join(courseDir, 'answers.json'));
      return next;
    });
  }

  async function createCourse(bank, testPlan = {}) {
    const errors = validateQuestionBank(bank);
    errors.push(...validateExpectedCounts(bank, testPlan));
    if (errors.length) {
      throw Object.assign(new Error('O banco de questões não passou na validação.'), {
        status: 400,
        details: errors
      });
    }
    await writeNewCourseDirectory(coursesDir, bank, emptyAnswers(bank.configuracao.id));
    return {
      id: bank.configuracao.id,
      titulo: bank.configuracao.titulo,
      validation: validationReport(bank, testPlan)
    };
  }

  async function appendQuestions(courseId, questions, testPlan = {}) {
    return queueCourseOperation(courseId, () =>
      appendCourseQuestions(coursesDir, courseId, questions, testPlan));
  }

  async function updateGenerationSettings(courseId, settings) {
    return queueCourseOperation(courseId, () =>
      updateCourseGenerationSettings(coursesDir, courseId, settings));
  }

  async function deleteCourse(courseId) {
    return queueCourseOperation(courseId, () =>
      deleteCourseDirectory(coursesDir, courseId));
  }

  async function deleteExam(courseId, examNumber) {
    return queueCourseOperation(courseId, () =>
      deleteExamQuestions(coursesDir, courseId, examNumber));
  }

  return {
    list: () => listCourses(coursesDir),
    create: createCourse,
    delete: deleteCourse,
    deleteExam,
    appendQuestions,
    updateGenerationSettings,
    read: (courseId) => readCourse(coursesDir, courseId),
    readAnswers: (courseDir, courseId) => readCourseAnswers(courseDir, courseId),
    validateAnswers,
    saveAnswers
  };
}

module.exports = { createCourseController };
