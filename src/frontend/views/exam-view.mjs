import { questionNavigationModel } from '../models/course-model.mjs';

export function createExamView({
  el,
  byExam,
  examNumbers,
  questions,
  answerOf,
  buildCard,
  paint,
  APP_ID,
  CONFIG,
  panels,
  select,
  focusMotion,
  announce,
  removeAnswer,
  commit,
  refreshTabCounts,
  renderNotices,
  renderStatus,
  renderHistory,
  renderSummary,
  isSummaryActive,
  isHistoryActive
}) {
  const heads = {};
  const examPanels = {};
  let simuladosOverview;
  let simuladosList;
  const feedbackByExam = {};
  const feedbackStorageKey = (n) => `simulado:${APP_ID}:feedback:v1:${n}`;
  examNumbers.forEach((n) => {
    try {
      feedbackByExam[n] = localStorage.getItem(feedbackStorageKey(n)) !== 'false';
    } catch (error) {
      feedbackByExam[n] = true;
      announce(`Não foi possível carregar a preferência de correção do Simulado ${n}: ${error.message || error}`);
    }
  });
  const examNavigationModel = (n) => questionNavigationModel(
    byExam[n],
    Object.fromEntries(byExam[n].flatMap((question) => {
      const answer = answerOf(question);
      return answer ? [[question.id, answer]] : [];
    }))
  );

  function buildExamPanel(n) {
    const meterOk = el('span', { class: 'm-ok' });
    const meterBad = el('span', { class: 'm-bad' });
    const meterAnswered = el('span', { class: 'm-answered' });
    const stats = el('p', { class: 'stats' });
    const feedbackToggle = el('input', {
      type: 'checkbox',
      checked: feedbackByExam[n],
      'aria-label': `Mostrar correção imediata no Simulado ${n}`,
      onchange: (event) => {
        feedbackByExam[n] = event.currentTarget.checked;
        try {
          localStorage.setItem(feedbackStorageKey(n), String(feedbackByExam[n]));
        } catch (error) {
          announce(`A preferência foi aplicada, mas não pôde ser salva: ${error.message || error}`);
        }
        byExam[n].forEach((question) => paint(document.getElementById(`q-${question.id}`)));
        refreshExam(n);
      }
    });
    const cards = byExam[n].map(buildCard);
    const firstUnanswered = byExam[n].findIndex((question) => !answerOf(question));
    const currentIndex = firstUnanswered < 0 ? 0 : firstUnanswered;
    const navigationModel = examNavigationModel(n);
    const navButtons = navigationModel.map((item) =>
      el('button', {
        type: 'button',
        class: 'question-nav-item',
        text: String(item.number),
        'aria-label': `Questão ${item.number}, ${item.status === 'pending' ? 'não respondida' : item.status === 'correct' ? 'respondida corretamente' : 'respondida incorretamente'}`,
        onclick: () => showQuestion(n, item.number - 1, { focus: true })
      }));
    cards.forEach((card, index) => { card.hidden = index !== currentIndex; });
    const questionNav = el('nav', {
      class: 'question-nav',
      'aria-label': `Navegação das questões do Simulado ${n}`
    }, navButtons);
    const previousButton = el('button', {
      type: 'button',
      class: 'btn',
      text: 'Anterior',
      disabled: currentIndex === 0,
      onclick: () => showQuestion(n, heads[n].currentIndex - 1, { focus: true })
    });
    const nextButton = el('button', {
      type: 'button',
      class: 'btn btn-primary',
      text: 'Próxima',
      disabled: currentIndex === cards.length - 1,
      onclick: () => showQuestion(n, heads[n].currentIndex + 1, { focus: true })
    });
    const questionPager = el('div', { class: 'question-pager', 'aria-label': 'Avançar ou voltar questão' },
      previousButton, nextButton);
    heads[n] = {
      meterOk, meterBad, meterAnswered, stats, cards, navButtons, currentIndex,
      previousButton, nextButton
    };

    const head = el('div', { class: 'panel-head' },
      el('h2', { id: `h-${n}`, text: `Simulado ${n}` }),
      el('div', { class: 'meter', 'aria-hidden': 'true' }, meterOk, meterBad, meterAnswered),
      stats,
      el('label', { class: 'feedback-toggle' },
        feedbackToggle,
        el('span', { text: 'Mostrar correção imediata' })),
      el('div', { class: 'toolbar' },
        el('button', { type: 'button', class: 'btn', text: 'Todos os simulados', onclick: () => showExamList() }),
        el('button', { type: 'button', class: 'btn btn-primary', text: 'Ir para a próxima sem resposta', onclick: () => nextOpen(n) }),
        el('button', { type: 'button', class: 'btn btn-danger', text: 'Refazer este simulado', onclick: () => resetExam(n) })));

    const panel = el('section', { class: 'exam-panel', id: `panel-s${n}`, 'aria-labelledby': `h-${n}`, hidden: true, tabindex: '-1' },
      head, el('ol', { class: 'q-list' }, cards), questionPager, questionNav);
    examPanels[n] = panel;
    refreshExam(n);
    return panel;
  }

  function examStats(n) {
    const list = byExam[n];
    let ok = 0; let bad = 0;
    list.forEach((q) => { const a = answerOf(q); if (a) (a.correct ? ok++ : bad++); });
    return { total: list.length, ok, bad, left: list.length - ok - bad };
  }

  function refreshExam(n) {
    const s = examStats(n);
    const h = heads[n];
    if (feedbackByExam[n]) {
      h.meterOk.style.width = `${(s.ok / s.total) * 100}%`;
      h.meterBad.style.width = `${(s.bad / s.total) * 100}%`;
      h.meterAnswered.style.width = '0%';
      h.stats.replaceChildren(
        el('span', {}, 'Respondidas ', el('strong', { text: `${s.ok + s.bad}/${s.total}` })),
        el('span', { class: 'stat-ok' }, ' Acertos ', el('strong', { text: s.ok })),
        el('span', { class: 'stat-bad' }, ' Erros ', el('strong', { text: s.bad })));
    } else {
      h.meterOk.style.width = '0%';
      h.meterBad.style.width = '0%';
      h.meterAnswered.style.width = `${((s.ok + s.bad) / s.total) * 100}%`;
      h.stats.replaceChildren(
        el('span', {}, 'Respondidas ', el('strong', { text: `${s.ok + s.bad}/${s.total}` })));
    }
    examNavigationModel(n).forEach((item, index) => {
      const state = !feedbackByExam[n] && item.status !== 'pending' ? 'answered' : item.status;
      const button = h.navButtons[index];
      button.dataset.state = state;
      button.setAttribute('aria-label', `Questão ${item.number}, ${state === 'pending' ? 'não respondida' : state === 'answered' ? 'respondida' : state === 'correct' ? 'respondida corretamente' : 'respondida incorretamente'}`);
      if (index === h.currentIndex) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
  }

  function showQuestion(n, index, { focus = false } = {}) {
    const h = heads[n];
    if (!h || index < 0 || index >= h.cards.length) return;
    h.currentIndex = index;
    h.cards.forEach((card, cardIndex) => { card.hidden = cardIndex !== index; });
    h.previousButton.disabled = index === 0;
    h.nextButton.disabled = index === h.cards.length - 1;
    h.navButtons.forEach((button, buttonIndex) => {
      if (buttonIndex === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    if (focus) focusCard(byExam[n][index].id);
  }

  function renderSimulados() {
    if (!simuladosList) return;
    simuladosList.replaceChildren(...examNumbers.map((n) => {
      const stats = examStats(n);
      const answered = stats.ok + stats.bad;
      const percent = stats.total ? (answered / stats.total) * 100 : 0;
      const action = answered === 0 ? 'Iniciar' : answered === stats.total ? 'Revisar' : 'Continuar';
      return el('li', { class: 'exam-overview-item' },
        el('div', { class: 'exam-overview-heading' },
          el('h3', { text: `Simulado ${n}` }),
          el('span', { class: 'exam-overview-count', text: `${answered}/${stats.total} respondidas` })),
        el('div', { class: 'meter', role: 'img', 'aria-label': `${answered} de ${stats.total} questões respondidas` },
          el('span', { class: 'm-ok', style: `width:${stats.total ? (stats.ok / stats.total) * 100 : 0}%` }),
          el('span', { class: 'm-bad', style: `width:${stats.total ? (stats.bad / stats.total) * 100 : 0}%` })),
        el('p', { class: 'exam-overview-stats' },
          el('span', { class: 'stat-ok' }, `${stats.ok} acertos`),
          el('span', { class: 'stat-bad' }, `${stats.bad} erros`),
          el('span', {}, `${Math.round(percent)}% respondido`)),
        el('button', { type: 'button', class: 'btn btn-primary', text: action,
          'aria-label': `${action} Simulado ${n}`, onclick: () => openExam(n) }));
    }));
  }

  function buildSimuladosPanel() {
    simuladosList = el('ol', { class: 'exam-overview-list', 'aria-label': 'Lista de simulados' });
    simuladosOverview = el('div', { class: 'simulados-overview' },
      el('div', { class: 'panel-head' },
        el('p', { class: 'eyebrow', text: CONFIG.nomeProva || CONFIG.titulo }),
        el('h2', { text: 'Seus simulados' }),
        el('p', { class: 'section-note', text: 'Acompanhe o progresso e abra uma prova para responder ou revisar.' })),
      simuladosList);
    const panel = el('section', { class: 'panel', id: 'panel-simulados', role: 'tabpanel', 'aria-labelledby': 'tab-simulados', hidden: true, tabindex: '-1' },
      simuladosOverview, examNumbers.map((n) => examPanels[n]));
    renderSimulados();
    return panel;
  }

  function openExam(n, { updateHash = true } = {}) {
    if (!examPanels[n]) return;
    select('simulados');
    simuladosOverview.hidden = true;
    examNumbers.forEach((number) => { examPanels[number].hidden = number !== n; });
    if (updateHash && location.hash !== `#simulado-${n}`) history.replaceState(null, '', `#simulado-${n}`);
    window.scrollTo({ top: 0 });
  }

  function showExamList({ updateHash = true } = {}) {
    simuladosOverview.hidden = false;
    examNumbers.forEach((n) => { examPanels[n].hidden = true; });
    renderSimulados();
    select('simulados');
    if (updateHash && location.hash !== '#simulados') history.replaceState(null, '', '#simulados');
  }

  function nextOpen(n) {
    const targetIndex = byExam[n].findIndex((q) => !answerOf(q));
    const target = byExam[n][targetIndex];
    if (!target) { announce('Todas as questões deste simulado já foram respondidas.'); return; }
    showQuestion(n, targetIndex, { focus: true });
  }

  function resetExam(n) {
    if (!window.confirm(`Apagar as respostas do Simulado ${n}?`)) return;
    byExam[n].forEach((q) => removeAnswer(q.id));
    commit();
    repaintAll();
    window.scrollTo({ top: 0, behavior: focusMotion ? 'auto' : 'smooth' });
  }

  function focusCard(id) {
    const question = questions.find((item) => item.id === id);
    if (question) {
      const index = byExam[question.exam].findIndex((item) => item.id === id);
      showQuestion(question.exam, index);
    }
    const card = document.getElementById(`q-${id}`);
    if (!card) return;
    card.scrollIntoView({ block: 'start', behavior: focusMotion ? 'auto' : 'smooth' });
    card.classList.remove('flash');
    void card.offsetWidth;
    card.classList.add('flash');
    card.focus({ preventScroll: true });
  }

  function repaintAll() {
    examNumbers.forEach((n) => { heads[n].cards.forEach(paint); refreshExam(n); });
    refreshTabCounts();
    renderSimulados();
    renderNotices();
    renderStatus();
    if (isSummaryActive()) renderSummary();
    if (isHistoryActive()) renderHistory();
  }

  return {
    examPanels,
    examStats,
    refreshExam,
    buildExamPanel,
    renderSimulados,
    buildSimuladosPanel,
    openExam,
    showExamList,
    nextOpen,
    resetExam,
    focusCard,
    repaintAll,
    isFeedbackEnabled: (n) => feedbackByExam[n] !== false
  };
}
