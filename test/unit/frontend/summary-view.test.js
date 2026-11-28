'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createFakeElement, getTreeText } = require('../../helpers/fake-dom');

function findByClass(element, className) {
  if ((element.props?.class || '').split(/\s+/).includes(className)) return element;
  for (const child of element.children || []) {
    const found = findByClass(child, className);
    if (found) return found;
  }
  return null;
}

function findAllByClass(element, className) {
  const found = [];
  if ((element.props?.class || '').split(/\s+/).includes(className)) found.push(element);
  for (const child of element.children || []) found.push(...findAllByClass(child, className));
  return found;
}

function findByText(element, text) {
  if (element.props?.text === text) return element;
  for (const child of element.children || []) {
    const found = findByText(child, text);
    if (found) return found;
  }
  return null;
}

async function createView(questions, answers, CONFIG = {}) {
  const { createSummaryView } = await import('../../../src/frontend/views/summary-view.mjs');
  return createSummaryView({
    el: createFakeElement,
    CONFIG,
    DOMAINS: {
      1: { nome: 'Fundamentos', peso: 60 },
      2: { nome: 'Prática', peso: 40 }
    },
    questions,
    answerOf: (question) => answers[question.id] || null,
    numberInExam: { q3: 1 },
    examTitle: 'Curso de teste',
    openExam() {},
    focusCard() {},
    announce() {},
    fmt: (value, digits = 0) => Number(value).toFixed(digits)
  });
}

function priorityGroupTitle(group) {
  return group.tag === 'details'
    ? group.children[0].children[0].textContent
    : group.children[0].textContent;
}

function cardValues(card) {
  return card.children[1].children.map((metric) => ({
    label: metric.children[0].textContent,
    value: metric.children[1].textContent
  }));
}

test('collapses summary sections without nesting dropdowns inside the result card', async () => {
  const questions = [
    { id: 'q1', exam: 1, domain: 1, q: 'Assunto errado', ok: ['A'], no: ['B'], why: 'Revisar o conceito' },
    { id: 'q2', exam: 1, domain: 2, q: 'Assunto certo', ok: ['C'], no: ['D'] },
    { id: 'q3', exam: 2, domain: 1, q: 'Assunto pendente', ok: ['A'], no: ['B'] },
    { id: 'q4', exam: 4, domain: 2, q: 'Simulado sem respostas', ok: ['A'], no: ['B'] }
  ];
  const view = await createView(questions, {
    q1: { correct: false, picked: ['B'] },
    q2: { correct: true, picked: ['C'] }
  });

  const nodes = view.buildSummary();
  const resultBlock = findByClass(nodes[1], 'summary-results-section');
  const domainBlock = nodes.find((node) => getTreeText(node).includes('Desempenho por domínio'));
  const priorityBlock = findByClass(nodes[3], 'priority-block');
  const wrongQuestionsBlock = findByClass(nodes[4], 'wrong-questions-block');
  const cards = findByClass(resultBlock, 'summary-results').children;

  assert.equal(resultBlock.children[0].textContent, 'Resultado por simulado');
  assert.equal(resultBlock.tag, 'details');
  assert.match(getTreeText(domainBlock), /Desempenho por domínio/);
  assert.equal(domainBlock.tag, 'details');
  assert.match(getTreeText(priorityBlock), /O que estudar primeiro/);
  assert.equal(priorityBlock.tag, 'details');
  const priorityGroups = findAllByClass(priorityBlock, 'study-priority-group');
  assert.deepEqual(priorityGroups.map(priorityGroupTitle), [
    'Simulado 1',
    'Simulado 2',
    'Simulado 4',
    'Consolidado'
  ]);
  priorityGroups.forEach((group) => {
    assert.ok(findByClass(group, 'priority') || getTreeText(group).includes('Nenhuma questão errada'));
    assert.equal(findByText(group, 'Copiar prompt do material de estudo dos erros').tag, 'button');
  });
  assert.deepEqual(priorityGroups.slice(0, 3).map((group) => group.tag), ['details', 'details', 'details']);
  assert.equal(priorityGroups[0].props['data-state'], 'errors');
  assert.equal(findByClass(priorityGroups[0], 'priority-status-errors').textContent, '1 erro');
  assert.equal(priorityGroups[1].props['data-state'], 'unanswered');
  assert.equal(findByClass(priorityGroups[1], 'priority-status-unanswered').textContent, 'Sem resposta');
  assert.equal(priorityGroups[3].tag, 'section');
  assert.ok(priorityGroups[3].props.class.includes('study-priority-consolidated'));
  assert.equal(priorityGroups[3].children.some((child) => child.tag === 'details'), false);
  assert.equal(findAllByClass(priorityBlock, 'kpi').length, 0);
  assert.equal(wrongQuestionsBlock.tag, 'details');
  assert.equal(wrongQuestionsBlock.children[0].textContent, 'Questões que você errou');
  [resultBlock, domainBlock, priorityBlock, wrongQuestionsBlock].forEach((card) => {
    assert.equal(Object.hasOwn(card.props, 'open'), false);
  });
  assert.deepEqual(cards.map((card) => card.children[0].textContent), [
    'Simulado 1',
    'Todos os simulados'
  ]);
  cards.forEach((card) => {
    assert.equal(card.tag, 'article');
    assert.equal(card.children[0].tag, 'h4');
  });
  assert.equal(cards.some((card) => card.tag === 'details'), false);
  assert.deepEqual(cards.map(cardValues), [
    [
      { label: 'Respondidas', value: '2' },
      { label: 'Acertos', value: '1' },
      { label: 'Erros', value: '1' },
      { label: 'Percentual de Aproveitamento', value: '0,00%' }
    ],
    [
      { label: 'Respondidas', value: '2' },
      { label: 'Acertos', value: '1' },
      { label: 'Erros', value: '1' },
      { label: 'Percentual de Aproveitamento', value: '0,00%' }
    ]
  ]);
});

test('study prompt contains only the domains and question subjects the user got wrong', async () => {
  const questions = [
    { id: 'wrong', exam: 1, domain: 1, q: 'Assunto errado de autenticação', ok: ['A'], no: ['B'], why: 'Explicação do erro' },
    { id: 'wrong-second-exam', exam: 2, domain: 2, q: 'Assunto errado de autorização', ok: ['C'], no: ['D'], why: 'Explicação do segundo erro' },
    { id: 'correct', exam: 1, domain: 2, q: 'Assunto respondido corretamente', ok: ['C'], no: ['D'] },
    { id: 'pending', exam: 2, domain: 1, q: 'Assunto sem resposta', ok: ['E'], no: ['F'] }
  ];
  const view = await createView(questions, {
    wrong: { correct: false, picked: ['B'] },
    'wrong-second-exam': { correct: false, picked: ['D'] },
    correct: { correct: true, picked: ['C'] }
  });

  const nodes = view.buildSummary();
  const priorityBlock = findByClass(nodes[3], 'priority-block');
  const destination = findByClass(priorityBlock, 'prompt-destination-control').children[1];
  assert.equal(findByClass(priorityBlock, 'study-prompt-text'), null);
  assert.equal(priorityBlock.children.some((child) => child.tag === 'textarea'), false);
  assert.match(getTreeText(priorityBlock), /Veja as prioridades e escolha sua IA/);
  assert.equal(destination.props['aria-label'],
    'IA preferida para abrir os prompts');
  destination.value = 'copilot';
  destination.listeners.change();
  const aiLinks = findAllByClass(priorityBlock, 'btn').filter((node) => node.tag === 'a');
  assert.ok(aiLinks.length > 0);
  assert.ok(aiLinks.every((link) => link.props.href === 'https://copilot.com/'));
  const priorityGroups = findAllByClass(priorityBlock, 'study-priority-group');
  const examOne = priorityGroups.find((group) => priorityGroupTitle(group) === 'Simulado 1');
  const examTwo = priorityGroups.find((group) => priorityGroupTitle(group) === 'Simulado 2');
  const consolidated = priorityGroups.find((group) => priorityGroupTitle(group) === 'Consolidado');
  const priorityCard = findByClass(consolidated, 'priority').children[0];
  assert.deepEqual(priorityCard.children[1].children.map((metric) => [
    metric.children[0].textContent.trim(),
    metric.children[1].textContent
  ]), [
    ['Erros', '1'],
    ['Respondidas', '1'],
    ['Peso na prova', '60%']
  ]);
  assert.equal(findByClass(consolidated, 'priority').children[0].children[0].children[0].textContent, 'Fundamentos');
  assert.equal(findByClass(consolidated, 'priority').children[1].children[0].children[0].textContent, 'Prática');
  assert.ok(findByText(examOne, 'Copiar prompt do material de estudo dos erros'));
  assert.ok(findByText(examTwo, 'Copiar prompt do material de estudo dos erros'));
});

test('copies the matching exam or consolidated prompt without rendering full text', async () => {
  const view = await createView([
    { id: 'wrong', exam: 1, domain: 1, q: 'Erro do primeiro simulado', ok: ['A'], no: ['B'], why: 'Justificativa do primeiro simulado' },
    { id: 'wrong-two', exam: 2, domain: 2, q: 'Erro do segundo simulado', ok: ['C'], no: ['D'], why: 'Justificativa do segundo simulado' }
  ], {
    wrong: { correct: false, picked: ['B'] },
    'wrong-two': { correct: false, picked: ['D'] }
  });
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let copied = '';
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async (text) => { copied = text; } } }
  });
  try {
    const nodes = view.buildSummary();
    const priority = findByClass(nodes[3], 'priority-block');
    const groups = findAllByClass(priority, 'study-priority-group');
    const examOne = groups.find((group) => priorityGroupTitle(group) === 'Simulado 1');
    const examTwo = groups.find((group) => priorityGroupTitle(group) === 'Simulado 2');
    const consolidated = groups.find((group) => priorityGroupTitle(group) === 'Consolidado');

    await findByText(examOne, 'Copiar prompt do material de estudo dos erros').props.onclick();
    assert.match(copied, /Erro do primeiro simulado/);
    assert.doesNotMatch(copied, /Erro do segundo simulado/);
    await findByText(examTwo, 'Copiar prompt do material de estudo dos erros').props.onclick();
    assert.match(copied, /Erro do segundo simulado/);
    assert.doesNotMatch(copied, /Erro do primeiro simulado/);
    await findByText(consolidated, 'Copiar prompt do material de estudo dos erros').props.onclick();
    assert.match(copied, /Erro do primeiro simulado/);
    assert.match(copied, /Erro do segundo simulado/);
    assert.doesNotMatch(getTreeText(priority), /Erro do primeiro simulado|Erro do segundo simulado|Justificativa/);
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete globalThis.navigator;
  }
});

test('keeps consolidated priority and wrong-answer review after the summary cards', async () => {
  const view = await createView([
    { id: 'q1', exam: 1, domain: 1, q: 'Questão errada', ok: ['A'], no: ['B'], why: 'Explicação' }
  ], {
    q1: { correct: false, picked: ['B'] }
  });

  const nodes = view.buildSummary();

  assert.ok(findAllByClass(nodes[3], 'study-priority-group')
    .some((group) => priorityGroupTitle(group) === 'Consolidado'));
  assert.ok(findByClass(nodes[4], 'wrong-questions-block'));
  assert.match(getTreeText(nodes[4]), /Questão errada/);
});

test('shows an empty state without result cards before any answers exist', async () => {
  const view = await createView([
    { id: 'q1', exam: 1, domain: 1, q: 'Questão pendente', ok: ['A'], no: ['B'] }
  ], {});

  const nodes = view.buildSummary();

  assert.equal(findByClass(nodes[1], 'summary-results'), null);
  assert.match(getTreeText(nodes[1]), /Responda algumas questões/);
});

test('shows gray unanswered, green error-free and error-count simulator dropdowns without nested cards', async () => {
  const view = await createView([
    { id: 'pending', exam: 1, domain: 1, q: 'Pendente', ok: ['A'], no: ['B'] },
    { id: 'correct-one', exam: 2, domain: 1, q: 'Correta', ok: ['A'], no: ['B'] },
    { id: 'correct-two', exam: 2, domain: 2, q: 'Correta', ok: ['A'], no: ['B'] },
    { id: 'wrong', exam: 3, domain: 2, q: 'Errada', ok: ['A'], no: ['B'] }
  ], {
    'correct-one': { correct: true, picked: ['A'] },
    'correct-two': { correct: true, picked: ['A'] },
    wrong: { correct: false, picked: ['B'] }
  });

  const priority = findByClass(view.buildSummary()[3], 'priority-block');
  const groups = findAllByClass(priority, 'study-priority-exam');

  assert.deepEqual(groups.map((group) => group.tag), ['details', 'details', 'details']);
  assert.deepEqual(groups.map((group) => group.props['data-state']), ['unanswered', 'perfect', 'errors']);
  assert.deepEqual(groups.map((group) => group.children[0].children[1].textContent), [
    'Sem resposta',
    'Sem erros',
    '1 erro'
  ]);
  assert.deepEqual(groups.map((group) => group.children[0].props.open), [undefined, undefined, undefined]);
  const priorityCards = findAllByClass(priority, 'priority-item-card');
  assert.ok(priorityCards.length > 0);
  assert.ok(priorityCards.every((card) => card.tag === 'li'));
  groups.forEach((group) => {
    assert.equal(findAllByClass(group, 'kpi').length, 0);
    assert.equal(group.children.some((child) => child.tag === 'details'), false);
  });
});

test('copies a course-wide study prompt from saved course data without requiring answers', async () => {
  const config = {
    descricao: 'Curso técnico de exemplo',
    nomeProva: 'Certificação de exemplo',
    banca: 'Órgão de exemplo',
    contextoEstudo: 'Profissionais em início de carreira',
    conteudoProgramatico: 'Autenticação, autorização e segurança de APIs',
    perfilCandidato: 'Desenvolvedores com experiência básica',
    fontesAutorizadas: 'Edital oficial e documentação do órgão',
    conteudosEvitar: 'Conteúdos fora do edital'
  };
  const view = await createView([
    { id: 'pending', exam: 1, domain: 1, q: 'Pendente', ok: ['A'], no: ['B'] }
  ], {}, config);
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let copied = '';
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async (text) => { copied = text; } } }
  });
  try {
    const priority = findByClass(view.buildSummary()[3], 'priority-block');
    await findByText(priority, 'Copiar prompt do material de estudos').props.onclick();

    assert.match(copied, /Autenticação, autorização e segurança de APIs/);
    assert.match(copied, /palavras-chave/);
    assert.match(copied, /pontos de atenção/);
    assert.match(copied, /fluxograma conceitual/);
    assert.match(copied, /Órgão de exemplo/);
    assert.doesNotMatch(copied, /Assunto errado|Questão errada/);
    assert.doesNotMatch(getTreeText(priority), /Autenticação, autorização e segurança de APIs/);
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete globalThis.navigator;
  }
});
