'use strict';

const { isDeepStrictEqual } = require('node:util');

const MAX_QUESTION_COUNT = 10000;
const COURSE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

const emptyAnswers = (appId) => ({
  app: appId,
  version: 2,
  savedAt: null,
  bankSignature: null,
  totalQuestions: 0,
  answers: {},
  removed: {},
  knownIds: [],
  legacyMigrated: false
});

function isValidCourseId(id) {
  return typeof id === 'string' && COURSE_ID_PATTERN.test(id);
}

function validateQuestionBank(bank) {
  const errors = [];
  if (!bank || typeof bank !== 'object' || Array.isArray(bank)) return ['O JSON precisa ser um objeto.'];
  const config = bank.configuracao;
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    errors.push('Falta o objeto “configuracao”.');
  } else {
    if (!isValidCourseId(config.id)) errors.push('configuracao.id deve conter apenas letras minúsculas, números e hífens (até 64 caracteres).');
    if (typeof config.titulo !== 'string' || !config.titulo.trim()) errors.push('configuracao.titulo deve ser um texto não vazio.');
  }

  const domains = bank.dominios;
  if (!domains || typeof domains !== 'object' || Array.isArray(domains) || !Object.keys(domains).length) {
    errors.push('“dominios” deve conter pelo menos um domínio.');
  } else {
    for (const [key, domain] of Object.entries(domains)) {
      if (!domain || typeof domain.nome !== 'string' || !domain.nome.trim()) errors.push(`O domínio “${key}” precisa de um nome.`);
      if (!domain || !Number.isFinite(domain.peso) || domain.peso < 0 || domain.peso > 100) {
        errors.push(`O domínio “${key}” precisa ter peso numérico entre 0 e 100.`);
      }
    }
  }

  if (!Array.isArray(bank.questoes) || !bank.questoes.length) {
    errors.push('“questoes” deve conter pelo menos uma questão.');
    return errors;
  }
  if (bank.questoes.length > MAX_QUESTION_COUNT) errors.push(`O banco excede o limite de ${MAX_QUESTION_COUNT} questões.`);

  const seenIds = new Set();
  bank.questoes.forEach((question, index) => {
    const label = `Questão ${index + 1}`;
    if (!question || typeof question !== 'object' || Array.isArray(question)) {
      errors.push(`${label} precisa ser um objeto.`);
      return;
    }
    if (!Number.isInteger(question.exam) || question.exam < 1) errors.push(`${label}: exam deve ser um inteiro positivo.`);
    if (!domains || !Object.hasOwn(domains, question.domain)) errors.push(`${label}: domain não existe em “dominios”.`);
    if (typeof question.q !== 'string' || !question.q.trim()) errors.push(`${label}: q deve conter o enunciado.`);
    if (!Array.isArray(question.ok) || !question.ok.length || question.ok.some((option) => typeof option !== 'string' || !option.trim())) {
      errors.push(`${label}: ok deve conter pelo menos uma alternativa correta em texto.`);
    }
    if (!Array.isArray(question.no) || !question.no.length || question.no.some((option) => typeof option !== 'string' || !option.trim())) {
      errors.push(`${label}: no deve conter pelo menos uma alternativa incorreta em texto.`);
    }
    if (typeof question.why !== 'string' || !question.why.trim()) errors.push(`${label}: why deve explicar o gabarito.`);
    if (typeof question.id !== 'string' || !question.id.trim()) errors.push(`${label}: id estável é obrigatório.`);
    const options = [...(Array.isArray(question.ok) ? question.ok : []), ...(Array.isArray(question.no) ? question.no : [])];
    if (new Set(options).size !== options.length) errors.push(`${label}: alternativas repetidas.`);
    const id = typeof question.id === 'string' && question.id.trim()
      ? question.id.trim()
      : `${question.exam}|${question.q}`;
    if (seenIds.has(id)) errors.push(`${label}: ID de questão duplicado.`);
    seenIds.add(id);
  });
  return errors;
}

function validateExpectedCounts(bank, testPlan = {}) {
  const errors = [];
  if (!Array.isArray(bank?.questoes)) return errors;
  if (testPlan.configuracao && typeof testPlan.configuracao === 'object') {
    for (const [field, expected] of Object.entries(testPlan.configuracao)) {
      if (!isDeepStrictEqual(bank.configuracao?.[field], expected)) {
        errors.push(`configuracao.${field} não corresponde aos dados informados no formulário.`);
      }
    }
  }
  if (Array.isArray(testPlan.dominios)) {
    const actualEntries = Object.entries(bank.dominios || {});
    if (actualEntries.length !== testPlan.dominios.length) {
      errors.push(`O banco tem ${actualEntries.length} domínios; o formulário informou ${testPlan.dominios.length}.`);
    }
    const unmatched = actualEntries.map(([, domain]) => domain);
    testPlan.dominios.forEach((expected, index) => {
      const actualIndex = unmatched.findIndex((domain) => domain && domain.nome === expected.nome && domain.peso === expected.peso);
      if (actualIndex < 0) errors.push(`Domínio ${index + 1} não corresponde ao nome/peso informado no formulário.`);
      else unmatched.splice(actualIndex, 1);
    });
  }
  const exams = [...new Set(bank.questoes.map((question) => question.exam))].sort((a, b) => a - b);
  if (Number.isInteger(testPlan.simulados) && testPlan.simulados > 0) {
    if (exams.length !== testPlan.simulados) errors.push(`Foram gerados ${exams.length} simulados; o pedido foi de ${testPlan.simulados}.`);
    exams.forEach((exam, index) => {
      if (exam !== index + 1) errors.push('Os números dos simulados devem ser sequenciais, começando em 1.');
    });
    bank.questoes.forEach((question) => {
      if (question.exam > testPlan.simulados) errors.push(`Questão com exam ${question.exam} excede a quantidade de simulados solicitada.`);
    });
  }
  if (Number.isInteger(testPlan.questoesPorSimulado) && testPlan.questoesPorSimulado > 0) {
    for (const exam of exams) {
      const count = bank.questoes.filter((question) => question.exam === exam).length;
      if (count !== testPlan.questoesPorSimulado) errors.push(`Simulado ${exam} tem ${count} questões; o pedido foi de ${testPlan.questoesPorSimulado}.`);
    }
  }
  if (Number.isInteger(testPlan.alternativasPorQuestao) && testPlan.alternativasPorQuestao > 0) {
    bank.questoes.forEach((question, index) => {
      const count = question.ok.length + question.no.length;
      if (count !== testPlan.alternativasPorQuestao) errors.push(`Questão ${index + 1} tem ${count} alternativas; o pedido foi de ${testPlan.alternativasPorQuestao}.`);
    });
  }
  if (testPlan.respostaUnica === true) {
    bank.questoes.forEach((question, index) => {
      if (question.ok.length !== 1) errors.push(`Questão ${index + 1} tem ${question.ok.length} respostas corretas; foi solicitada resposta única.`);
    });
  }
  return errors;
}

function validationReport(bank, testPlan = {}) {
  const checks = [
    { name: 'Configuração e identificador', total: 1, passed: 1 },
    { name: 'Domínios declarados e pesos válidos', total: Object.keys(bank.dominios).length, passed: Object.keys(bank.dominios).length },
    { name: 'Enunciado, gabarito e explicação', total: bank.questoes.length, passed: bank.questoes.length },
    { name: 'IDs únicos e alternativas sem duplicatas', total: bank.questoes.length, passed: bank.questoes.length }
  ];
  if (testPlan.configuracao && typeof testPlan.configuracao === 'object') {
    checks.push({ name: 'Metadados conforme formulário', total: Object.keys(testPlan.configuracao).length, passed: Object.keys(testPlan.configuracao).length });
  }
  if (Array.isArray(testPlan.dominios)) {
    checks.push({ name: 'Nomes e pesos dos domínios conforme formulário', total: testPlan.dominios.length, passed: testPlan.dominios.length });
  }
  if (Number.isInteger(testPlan.simulados) && testPlan.simulados > 0) {
    checks.push({ name: 'Quantidade de simulados solicitada', total: 1, passed: 1 });
  }
  if (Number.isInteger(testPlan.questoesPorSimulado) && testPlan.questoesPorSimulado > 0) {
    checks.push({ name: 'Questões por simulado conforme solicitado', total: testPlan.simulados, passed: testPlan.simulados });
  }
  if (Number.isInteger(testPlan.alternativasPorQuestao) && testPlan.alternativasPorQuestao > 0) {
    checks.push({ name: 'Alternativas por questão conforme solicitado', total: bank.questoes.length, passed: bank.questoes.length });
  }
  if (testPlan.respostaUnica === true) {
    checks.push({ name: 'Uma resposta correta por questão', total: bank.questoes.length, passed: bank.questoes.length });
  }
  const total = checks.reduce((sum, check) => sum + check.total, 0);
  const passed = checks.reduce((sum, check) => sum + check.passed, 0);
  return { passed: total === passed, percent: total ? Math.round((passed / total) * 100) : 0, total, passed, checks };
}

function validateNewExamQuestions(currentBank, questions, testPlan = {}) {
  if (!Array.isArray(questions) || !questions.length) return ['“questoes” deve conter pelo menos uma questão nova.'];
  const currentExams = currentBank.questoes.map((question) => question.exam);
  const firstExam = Math.max(0, ...currentExams) + 1;
  const newExams = [...new Set(questions.map((question) => question?.exam))].sort((a, b) => a - b);
  const errors = [];
  if (newExams[0] !== firstExam) errors.push(`A numeração do novo simulado deve começar em ${firstExam}.`);
  newExams.forEach((exam, index) => {
    if (exam !== firstExam + index) errors.push('Os números dos novos simulados devem ser sequenciais, sem lacunas.');
  });
  if (Number.isInteger(testPlan.simulados) && newExams.length !== testPlan.simulados) {
    errors.push(`Foram enviados ${newExams.length} simulados; o pedido foi de ${testPlan.simulados}.`);
  }
  if (Number.isInteger(testPlan.questoesPorSimulado)) {
    for (const exam of newExams) {
      const count = questions.filter((question) => question?.exam === exam).length;
      if (count !== testPlan.questoesPorSimulado) errors.push(`Simulado ${exam} tem ${count} questões; o pedido foi de ${testPlan.questoesPorSimulado}.`);
    }
  }
  const merged = { ...currentBank, questoes: [...currentBank.questoes, ...questions] };
  errors.push(...validateQuestionBank(merged));
  if (Number.isInteger(testPlan.alternativasPorQuestao)) {
    questions.forEach((question, index) => {
      const count = (Array.isArray(question?.ok) ? question.ok.length : 0) + (Array.isArray(question?.no) ? question.no.length : 0);
      if (count !== testPlan.alternativasPorQuestao) errors.push(`Questão nova ${index + 1} tem ${count} alternativas; o pedido foi de ${testPlan.alternativasPorQuestao}.`);
    });
  }
  return [...new Set(errors)];
}

function validateAnswers(data, appId) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (data.app !== appId || !data.answers || typeof data.answers !== 'object' || Array.isArray(data.answers)) return false;
  if (!data.removed || typeof data.removed !== 'object' || Array.isArray(data.removed)) return false;
  if (!Array.isArray(data.knownIds)) return false;
  return Object.values(data.answers).every((answer) =>
    answer && Array.isArray(answer.picked) && answer.picked.every((item) => typeof item === 'string')
    && typeof answer.correct === 'boolean' && typeof answer.at === 'string');
}

module.exports = {
  emptyAnswers,
  isValidCourseId,
  validateAnswers,
  validateExpectedCounts,
  validationReport,
  validateQuestionBank,
  validateNewExamQuestions
};
