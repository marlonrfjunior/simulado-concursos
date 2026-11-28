'use strict';

function hash(value) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(36);
}

function createRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let result = Math.imul(value ^ (value >>> 15), 1 | value);
    result = (result + Math.imul(result ^ (result >>> 7), 61 | result)) ^ result;
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleDeterministically(items, seed) {
  const random = createRandom(Number.parseInt(hash(seed), 36));
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export function prepareQuestionBank(bank, domains) {
  const issues = [];
  const questions = [];
  const seenIds = new Set();
  const rawQuestions = Array.isArray(bank?.questoes) ? bank.questoes : [];

  rawQuestions.forEach((raw, index) => {
    const reasons = [];
    const exam = Number(raw?.exam);
    const correctAnswers = Array.isArray(raw?.ok) ? raw.ok : [];
    const incorrectAnswers = Array.isArray(raw?.no) ? raw.no : [];
    const options = [...correctAnswers, ...incorrectAnswers];

    if (!Number.isInteger(exam) || exam < 1) reasons.push('número do simulado inválido');
    if (!raw || !domains?.[raw.domain]) reasons.push('domínio deve corresponder a uma chave de “dominios”');
    if (typeof raw?.q !== 'string' || !raw.q.trim()) reasons.push('enunciado vazio');
    if (!correctAnswers.length) reasons.push('sem alternativa correta');
    if (!incorrectAnswers.length) reasons.push('sem alternativas incorretas');
    if (options.some((option) => typeof option !== 'string' || !option.trim())) {
      reasons.push('alternativa vazia ou que não é texto');
    }
    if (new Set(options).size !== options.length) reasons.push('alternativas repetidas');

    const id = raw?.id ? String(raw.id) : hash(`${exam}|${raw?.q}`);
    if (seenIds.has(id)) reasons.push('duplicada (mesmo simulado e enunciado, ou id repetido)');

    if (reasons.length) {
      issues.push({
        text: String(raw?.q || `(item ${index + 1} do banco)`).slice(0, 110),
        reasons
      });
      return;
    }

    seenIds.add(id);
    questions.push({ ...raw, exam, id, options: shuffleDeterministically(options, id) });
  });

  const examNumbers = [...new Set(questions.map(({ exam }) => exam))]
    .sort((left, right) => left - right);
  const byExam = Object.fromEntries(examNumbers.map((exam) => [
    exam,
    questions.filter((question) => question.exam === exam)
  ]));
  const byId = Object.fromEntries(questions.map((question) => [question.id, question]));
  const numberInExam = {};

  examNumbers.forEach((exam) => {
    byExam[exam].forEach((question, index) => {
      numberInExam[question.id] = index + 1;
    });
  });

  return {
    issues,
    questions,
    examNumbers,
    byExam,
    byId,
    numberInExam,
    signature: hash(questions.map(({ id }) => id).join(','))
  };
}

export { hash, shuffleDeterministically };
