import {
  createAnswerSnapshot,
  createEmptyAnswerState,
  getActiveAnswer,
  gradeAnswer,
  markAnswerRemoved,
  mergeAnswerStates,
  normalizeAnswerState,
  reconcileAnswerState
} from '../models/answer-model.mjs';
import {
  announceLive,
  createElement as el,
  createSectionBox,
  downloadText,
  formatNumber as fmt,
  formatTime as hhmm
} from '../shared/utils/dom-utils.mjs';
import { prepareQuestionBank } from '../models/question-bank-model.mjs';
import { deleteCourse, deleteExam, getJson, loadCourseAnswers, saveCourseAnswers } from '../services/course-api.mjs';
import { createHistoryActions } from '../services/history-actions.mjs';
import { createExamAdditionFormBuilder } from '../views/exam-addition-view.mjs';
import { createSummaryView } from '../views/summary-view.mjs';
import { createCatalogView } from '../views/catalog-view.mjs';
import { createNavigationController } from './navigation-controller.mjs';
import { createHistoryView } from '../views/history-view.mjs';
import { createNoticesView } from '../views/notices-view.mjs';
import { createQuestionCardView } from '../views/question-card-view.mjs';
import { createExamView } from '../views/exam-view.mjs';

/* Aplicação multi-curso de simulados (v4)
   ---------------------------------------------------------------------------
  Cada curso mantém seu próprio banco e histórico em src/resources/courses/<id>/.

   Como o progresso é guardado
   - Cada resposta é ligada ao ID estável da questão no banco. Adicionar questões
     novas não desloca nem apaga respostas existentes.
   - As respostas são salvas pelo servidor local no answers.json do curso.
   - A cada abertura o app relê questions.json, compara com o que já tinha visto
     e avisa sobre questões novas, ignoradas por erro de formato ou removidas. */
(async () => {
  'use strict';

  const FORMAT_VERSION = 2;
  const $ = (sel, root = document) => root.querySelector(sel);
  const app = $('#app');
  const tablist = $('#tablist');
  const live = $('#live');
  const statusEl = $('#save-status');
  const tabbar = $('.tabbar');
  const backToCatalog = $('#back-to-catalog');
  const courseId = new URLSearchParams(location.search).get('course');

  function updateHeader(title, description) {
    const heading = $('.site-brand h1');
    const subtitle = $('.site-brand p:not(.save-status)');
    if (heading) heading.textContent = title;
    if (subtitle) subtitle.textContent = description;
    document.title = title;
  }

  const catalogView = createCatalogView({
    createElement: el,
    getJson,
    app,
    tabbar,
    statusElement: statusEl,
    backToCatalog,
    updateHeader,
    scrollToTop: () => window.scrollTo({ top: 0 })
  });
  const { renderCatalog } = catalogView;

  let BANK;
  if (!courseId) {
    await renderCatalog();
    return;
  }
  try {
    BANK = await getJson(`/api/courses/${encodeURIComponent(courseId)}/questions`);
  } catch (error) {
    const message = document.createElement('p');
    message.className = 'empty';
    message.textContent = `Não foi possível carregar este simulado: ${error.message}`;
    app.replaceChildren(message, el('a', { class: 'btn', href: '/' }, 'Voltar à lista de simulados'));
    console.error('Falha ao carregar o banco de questões:', error);
    return;
  }
  if (!BANK || !Array.isArray(BANK.questoes) || !BANK.dominios || !BANK.configuracao) {
    app.textContent = 'questions.json precisa conter “configuracao”, “dominios” e “questoes”.';
    return;
  }
  const CONFIG = BANK.configuracao;
  if (typeof CONFIG.id !== 'string' || !CONFIG.id.trim() || typeof CONFIG.titulo !== 'string' || !CONFIG.titulo.trim()) {
    app.textContent = 'A configuração em questions.json precisa definir “id” e “titulo” como texto não vazio.';
    return;
  }
  const APP_ID = CONFIG.id;
  const LS_KEY = `simulado:${APP_ID}:v2`;
  const LS_KEY_V1 = `simulado:${APP_ID}:v1`;
  const DOMAINS = BANK.dominios;
  const examTitle = CONFIG.nomeProva || CONFIG.titulo;
  const COURSE_API = `/api/courses/${encodeURIComponent(APP_ID)}`;
  tabbar.hidden = false;
  statusEl.hidden = false;
  backToCatalog.hidden = false;
  backToCatalog.setAttribute('aria-label', 'Voltar à página inicial');
  $('.site-brand p:not(.save-status)').textContent = 'Continue de onde parou. Suas respostas são salvas por curso.';
  updateHeader(CONFIG.titulo, CONFIG.descricao || examTitle);

  const nowIso = () => new Date().toISOString();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const announce = (message) => announceLive(live, message);

  /* ======================================================================
     Banco de questões: validação e preparo
     ====================================================================== */
  const {
    issues,
    questions,
    examNumbers,
    byExam,
    byId,
    numberInExam,
    signature: SIGNATURE
  } = prepareQuestionBank(BANK, DOMAINS);

  if (!examNumbers.length) {
    app.textContent = 'O banco de questões foi carregado, mas nenhuma questão é válida. Veja o console do navegador.';
    console.warn('Questões ignoradas:', issues);
    return;
  }

  /* ======================================================================
     Estado do histórico
     ====================================================================== */
  let state = createEmptyAnswerState();
  let newIds = new Set();

  const saveInfo = { lastSaved: null, saving: false, error: null, connected: false };

  /* Liga as respostas salvas ao banco atual. Recalcula acerto/erro com o gabarito
     de hoje, e separa o que não se aplica mais (órfã = questão sumiu ou teve o
     enunciado alterado; desatualizada = alternativas escolhidas mudaram). */
  function reconcile() {
    return reconcileAnswerState(state, byId);
  }

  const answerOf = (question) => getActiveAnswer(state, question);

  function snapshot() {
    return createAnswerSnapshot({
      appId: APP_ID,
      version: FORMAT_VERSION,
      savedAt: nowIso(),
      bankSignature: SIGNATURE,
      totalQuestions: questions.length,
      state
    });
  }

  /* Mescla um histórico externo: vence a resposta mais recente por questão;
     remoções feitas depois da resposta valem (evita ressuscitar o que foi zerado). */
  function mergeIncoming(raw, { replace = false } = {}) {
    const result = mergeAnswerStates(state, raw, questions, replace);
    state = result.state;
    return result.counts;
  }

  /* ======================================================================
     Armazenamento local via API do servidor (answers.json)
     ====================================================================== */
  function readLegacyLocal() {
    for (const key of [LS_KEY, LS_KEY_V1]) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.app === APP_ID) return normalizeAnswerState(parsed);
        }
      } catch { /* tenta o formato antigo ou segue sem migração */ }
    }
    return null;
  }

  let saveQueue = Promise.resolve();

  function commit() {
    const data = { ...snapshot(), legacyMigrated: true };
    saveInfo.saving = true;
    saveInfo.error = null;
    renderStatus();
    const operation = saveQueue.then(() => saveCourseAnswers(COURSE_API, data));
    saveQueue = operation.catch(() => {});
    operation.then((saved) => {
      saveInfo.connected = true;
      saveInfo.lastSaved = new Date(saved.savedAt || Date.now());
      saveInfo.error = null;
    }).catch((error) => {
      saveInfo.error = error.message || String(error);
    }).finally(() => {
      saveInfo.saving = false;
      renderStatus();
      renderNotices();
      if (navigationController?.getActiveKey() === 'historico') renderHistory();
    });
    return operation;
  }

  function renderStatus() {
    const answersFile = `src/resources/courses/${APP_ID}/answers.json`;
    const parts = [`${questions.length} questões`];
    if (!saveInfo.connected) parts.push('servidor local desconectado');
    else if (saveInfo.saving) parts.push(`salvando em ${answersFile}`);
    else if (saveInfo.error) parts.push(`falha ao salvar em ${answersFile}`);
    else parts.push(saveInfo.lastSaved ? `salvo às ${hhmm(saveInfo.lastSaved)}` : 'histórico carregado');
    statusEl.textContent = parts.join(' · ');
  }

  function removeAnswer(id) {
    markAnswerRemoved(state, id, nowIso());
  }

  /* ======================================================================
     Cartão de questão
     ====================================================================== */
  let examView;
  const questionCardView = createQuestionCardView({
    el,
    domains: DOMAINS,
    numberInExam,
    isNewQuestion: (id) => newIds.has(id),
    answerOf,
    showFeedback: (question) => examView?.isFeedbackEnabled(question.exam) ?? true,
    submit,
    announce
  });
  const { buildCard, paint } = questionCardView;

  function submit(q, picked) {
    if (answerOf(q) || picked.length === 0) return;
    state.answers[q.id] = {
      picked, correct: gradeAnswer(q, picked), at: nowIso(),
      exam: q.exam, domain: q.domain, q: q.q.slice(0, 140), status: 'ok'
    };
    commit();
    paint(document.getElementById(`q-${q.id}`));
    refreshExam(q.exam);
    refreshTabCounts();
    renderSimulados();
    announce(examView?.isFeedbackEnabled(q.exam) === false
      ? 'Resposta registrada.'
      : state.answers[q.id].correct ? 'Resposta correta.' : 'Resposta incorreta.');
  }

  /* ======================================================================
     Painéis de simulado
     ====================================================================== */
  const panels = {};
  let navigationController;
  const select = (...args) => navigationController.select(...args);
  const refreshTabCounts = () => navigationController.refreshTabCounts();
  const navigateFromHash = () => navigationController.navigateFromHash();
  examView = createExamView({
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
    select: (key, options) => select(key, options),
    focusMotion: reduceMotion,
    announce,
    removeAnswer,
    commit,
    refreshTabCounts: () => refreshTabCounts(),
    renderNotices: () => renderNotices(),
    renderStatus: () => renderStatus(),
    renderHistory: () => renderHistory(),
    renderSummary: () => renderSummary(),
    isSummaryActive: () => navigationController?.getActiveKey() === 'resumo',
    isHistoryActive: () => navigationController?.getActiveKey() === 'historico'
  });
  const {
    examPanels,
    examStats,
    refreshExam,
    buildExamPanel,
    renderSimulados,
    buildSimuladosPanel,
    openExam,
    focusCard,
    repaintAll
  } = examView;

  /* ======================================================================
     Consolidado
     ====================================================================== */
  const summaryView = createSummaryView({
    el, CONFIG, DOMAINS, questions, answerOf, numberInExam, examTitle, openExam, focusCard, announce, fmt
  });

  let summaryPanel;
  function renderSummary() { summaryPanel.replaceChildren(...summaryView.buildSummary()); }

  /* ======================================================================
     Aba Histórico: arquivo, banco de questões e diagnóstico
     ====================================================================== */
  let historyPanel;
  let historyMsg = '';

  const historyActions = createHistoryActions({
    appId: APP_ID,
    createElement: el,
    getState: () => state,
    getSnapshot: snapshot,
    mergeIncoming,
    reconcile,
    repaintAll,
    commit,
    removeAnswer,
    renderHistory: () => renderHistory(),
    setMessage: (message) => { historyMsg = message; },
    confirmAction: (message) => window.confirm(message),
    download: downloadText
  });

  const examAdditionForm = createExamAdditionFormBuilder({
    el,
    box: (title, ...children) => createSectionBox(el, title, ...children)
  });

  let historyView;
  function renderHistory() {
    if (!historyPanel || !historyView) return;
    historyPanel.replaceChildren(...historyView.build());
  }

  historyView = createHistoryView({
    createElement: el,
    createSectionBox,
    modalHost: document.body,
    appId: APP_ID,
    config: CONFIG,
    domains: DOMAINS,
    courseApiUrl: COURSE_API,
    questions,
    examNumbers,
    bankSignature: SIGNATURE,
    issues,
    getHistoryMessage: () => historyMsg,
    getSaveInfo: () => saveInfo,
    reconcile,
    examStats,
    historyActions,
    examAdditionForm,
    onDeleteCourse: async () => {
      await saveQueue;
      await deleteCourse(COURSE_API);
      window.location.assign('/');
    },
    onDeleteExam: async (examNumber) => {
      await saveQueue;
      await deleteExam(COURSE_API, examNumber);
      window.location.reload();
    }
  });

  const noticesView = createNoticesView({
    createElement: el,
    examNumbers,
    byExam,
    issues,
    getNewIds: () => newIds,
    getSaveInfo: () => saveInfo,
    onDismissNew: dismissNew,
    onViewDiagnostics: () => select('historico', { hash: true })
  });
  const { element: noticeBox, render: renderNotices } = noticesView;

  navigationController = createNavigationController({
    createElement: el,
    tablist,
    panels,
    questions,
    examNumbers,
    examStats,
    examPanels,
    renderSimulados,
    renderSummary,
    renderHistory,
    openExam
  });

  function dismissNew() {
    state.knownIds = questions.map((q) => q.id);
    newIds = new Set();
    document.querySelectorAll('.badge-new').forEach((n) => n.remove());
    commit();
    renderNotices();
  }

  /* ======================================================================
     Inicialização
     ====================================================================== */
  async function boot() {
    let remote;
    try {
      remote = await loadCourseAnswers(COURSE_API);
      if (remote.app !== APP_ID) throw new Error('O histórico carregado não pertence a este simulado.');
    } catch (error) {
      saveInfo.error = error.message || String(error);
      app.replaceChildren(el('p', { class: 'msg msg-bad', role: 'alert', text: `Não foi possível carregar o histórico deste simulado: ${error.message || error}` }),
        el('a', { class: 'btn', href: '/' }, 'Voltar à lista de simulados'));
      renderStatus();
      console.error('Falha ao carregar o histórico de respostas:', error);
      return;
    }
    saveInfo.connected = true;
    state = normalizeAnswerState(remote);
    if (!remote.legacyMigrated) {
      const legacy = readLegacyLocal();
      if (legacy) mergeIncoming(legacy);
    }
    reconcile();

    /* Detecta questões novas comparando com as que o app já tinha visto. */
    const ids = questions.map((q) => q.id);
    if (state.knownIds === null || (!state.knownIds.length && !Object.keys(state.answers).length)) { state.knownIds = ids; newIds = new Set(); }
    else {
      const known = new Set(state.knownIds);
      newIds = new Set(ids.filter((id) => !known.has(id)));
    }

    app.replaceChildren(noticeBox);
    examNumbers.forEach((n) => app.append(buildExamPanel(n)));
    const simuladosPanel = buildSimuladosPanel();
    summaryPanel = el('section', { class: 'panel', id: 'panel-resumo', role: 'tabpanel', 'aria-labelledby': 'tab-resumo', hidden: true, tabindex: '-1' });
    historyPanel = el('section', { class: 'panel', id: 'panel-historico', role: 'tabpanel', 'aria-labelledby': 'tab-historico', hidden: true, tabindex: '-1' });
    panels.simulados = simuladosPanel;
    panels.resumo = summaryPanel;
    panels.historico = historyPanel;
  app.append(simuladosPanel, summaryPanel, historyPanel);

    navigationController.buildTabs();
    renderNotices();
  renderStatus();
  await commit().catch(() => {});
  navigateFromHash();
  window.addEventListener('hashchange', navigateFromHash);

    if (issues.length) console.warn('Questões ignoradas por formato inválido:', issues);
  }

  boot();
})();
