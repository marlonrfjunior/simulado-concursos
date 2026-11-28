'use strict';

import { copyText, createPromptDestinationControl } from '../shared/utils/dom-utils.mjs';
import {
  buildCourseStudyPrompt,
  buildErrorStudyPrompt,
  calculateDomainStats
} from '../models/summary-model.mjs';

export function createSummaryView({
  el,
  CONFIG,
  DOMAINS,
  questions,
  answerOf,
  numberInExam,
  examTitle,
  openExam,
  focusCard,
  announce,
  fmt
}) {
  function domainStats(sourceQuestions = questions) {
    return calculateDomainStats(sourceQuestions, DOMAINS, answerOf);
  }

  function kpi(label, value, tone = '') {
    return el('div', { class: `kpi ${tone}` },
      el('dt', { text: label }),
      el('dd', { text: String(value) }));
  }

  function chartRow(row, topIds) {
    const rank = topIds.indexOf(row.key);
    const pct = (count) => `${row.answered ? (count / row.answered) * 100 : 0}%`;
    const foot = row.answered
      ? [
        el('span', {}, 'Acertos ', el('b', { text: row.ok })),
        el('span', {}, 'Erros ', el('b', { text: row.bad })),
        el('span', {}, 'Respondidas ', el('b', { text: row.answered })),
        el('span', {}, 'Taxa de erro ', el('b', { text: `${fmt(row.errorRate * 100, 0)}%` })),
        el('span', {}, 'Índice de prioridade ', el('b', { text: fmt(row.priority) }))
      ]
      : [el('span', { text: 'Ainda sem respostas neste domínio.' })];

    return el('li', { class: `row${rank === 0 ? ' top' : ''}` },
      el('div', { class: 'row-head' },
        el('span', { class: 'row-name', text: `D${row.key} · ${row.nome}` }),
        el('span', { class: 'row-weight', text: `${fmt(row.peso)}% da prova` }),
        rank >= 0 && el('span', {
          class: 'row-tag',
          text: rank === 0 ? 'Estudar primeiro' : `Prioridade ${rank + 1}`
        })),
      el('div', {
        class: 'bar',
        role: 'img',
        'aria-label': row.answered
          ? `${row.ok} acertos e ${row.bad} erros entre ${row.answered} questões respondidas`
          : 'Ainda sem respostas neste domínio'
      },
      el('span', { class: 'b-ok', style: `width:${pct(row.ok)}` }),
      el('span', { class: 'b-bad', style: `width:${pct(row.bad)}` })),
      el('p', { class: 'row-foot' }, foot));
  }

  function resultCard(title, counts, overall = false) {
    const pct = counts.answered ? (counts.correct - counts.wrong) / counts.answered * 100 : 0;
    return el('article', {
      class: `exam-result-card${overall ? ' exam-result-total' : ''}`,
      'aria-label': title
    },
    el('h4', { class: 'exam-result-title', text: title }),
    el('dl', { class: 'exam-result-metrics' },
      kpi('Respondidas', counts.answered),
      kpi('Acertos', counts.correct, 'ok'),
      kpi('Erros', counts.wrong, 'bad'),
      //TO-DO: Refazer conforme o aproveitamento necessário para cada curso
      kpi('Percentual de Aproveitamento', pct.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%', pct > 72 ? 'ok' : 'bad'))); 
  }

  function summaryCard(title, className, ...children) {
    return el('details', { class: `summary-block summary-disclosure ${className}` },
      el('summary', { class: 'section-title', text: title }),
      ...children);
  }

  function buildExamResults() {
    const examNumbers = [...new Set(questions.map((question) => question.exam))]
      .sort((a, b) => Number(a) - Number(b));
    const answered = questions.filter((question) => answerOf(question));
    if (!answered.length) {
      return summaryCard('Resultado por simulado', 'summary-results-section',
        el('p', { class: 'empty', text: 'Responda algumas questões nos simulados para ver aqui seus resultados.' }));
    }

    const cards = examNumbers.map((exam) => {
      const examQuestions = questions.filter((question) => question.exam === exam);
      const answers = examQuestions.filter((question) => answerOf(question));
      if (!answers.length) return null;
      const correct = answers.filter((question) => answerOf(question).correct).length;
      return resultCard(`Simulado ${exam}`, {
        answered: answers.length,
        correct,
        wrong: answers.length - correct
      });
    }).filter(Boolean);
    const correct = answered.filter((question) => answerOf(question).correct).length;
    cards.push(resultCard('Todos os simulados', {
      answered: answered.length,
      correct,
      wrong: answered.length - correct
    }, true));
    return summaryCard('Resultado por simulado', 'summary-results-section',
      el('div', { class: 'summary-results' }, cards));
  }

  function buildStudyPrompt(wrongAnswers, errorRows, sectionTitle) {
    return buildErrorStudyPrompt({
      wrongAnswers,
      errorRows,
      sectionTitle,
      domains: DOMAINS,
      answerOf,
      numberInExam,
      config: CONFIG,
      examTitle
    });
  }

  function buildCoursePrompt() {
    return buildCourseStudyPrompt({ config: CONFIG, domains: DOMAINS, examTitle });
  }

  async function copyStudyPrompt(text, status) {
    if (!text) return;
    try {
      await copyText(text);
      status.textContent = 'Prompt copiado. Abra a IA escolhida e cole-o no chat.';
      announce(status.textContent);
    } catch (error) {
      status.textContent = `Não foi possível copiar o prompt: ${error.message || error}`;
      announce(status.textContent);
    }
  }

  function buildSummary() {
    const container = el('div', { class: 'panel-head' }, el('h2', { text: 'Consolidado' }));
    const promptDestination = createPromptDestinationControl(el, {
      onStorageError: () => announce(
        'Não foi possível salvar a IA preferida neste navegador. A escolha continuará disponível nesta tela.'
      )
    });
    const rows = domainStats();
    const ranked = rows.filter((row) => row.answered > 0)
      .sort((a, b) => b.priority - a.priority || b.bad - a.bad);
    const unanswered = rows.filter((row) => row.answered === 0)
      .sort((a, b) => b.peso - a.peso);
    const topIds = ranked.filter((row) => row.bad > 0).slice(0, 3).map((row) => row.key);
    const answered = rows.reduce((sum, row) => sum + row.answered, 0);

    const cutoff = CONFIG.notaCorte
      && Number.isFinite(CONFIG.notaCorte.valor)
      && Number.isFinite(CONFIG.notaCorte.escala)
      ? `Nota de corte configurada: ${fmt(CONFIG.notaCorte.valor)} de ${fmt(CONFIG.notaCorte.escala)}${CONFIG.notaCorte.descricao ? ` (${CONFIG.notaCorte.descricao})` : ''}. Os resultados são referências baseadas nas questões respondidas, não uma conversão direta.`
      : 'Os resultados são referências baseadas nas questões respondidas; não representam uma nota oficial nem uma conversão de escala.';
    const chart = el('ol', {
      class: 'chart',
      'aria-label': 'Desempenho por domínio, do maior para o menor índice de prioridade'
    }, [...ranked, ...unanswered].map((row) => chartRow(row, topIds)));
    const legend = el('p', { class: 'legend' },
      el('span', {}, el('i', { style: 'background:var(--ok)' }), 'Acertos'),
      el('span', {}, el('i', { style: 'background:var(--bad)' }), 'Erros'));
    const wrongs = questions.filter((question) => answerOf(question) && !answerOf(question).correct);
    const errorRows = ranked.filter((row) => row.bad > 0);
    const domainBlock = summaryCard('Desempenho por domínio', 'summary-domain-section',
      ...(answered === 0
        ? [el('p', { class: 'empty', text: 'Ainda não há respostas para calcular o desempenho por domínio.' })]
        : [el('p', {
        class: 'section-note',
        text: 'O gráfico e os índices consideram somente questões respondidas. A taxa de erro é calculada entre as respondidas; domínios sem respostas aparecem apenas como pendentes. Ordenado pelo índice de prioridade: peso do domínio na prova multiplicado pela sua taxa de erro.'
      }),
      el('p', { class: 'section-note', text: cutoff }),
      legend,
      chart]));
    const examNumbers = [...new Set(questions.map((question) => question.exam))]
      .sort((a, b) => Number(a) - Number(b));
    function buildPriorityGroup(title, sourceQuestions, rowsForGroup, isExam = false) {
      const priorityRows = rowsForGroup.filter((row) => row.bad > 0)
        .sort((a, b) => b.priority - a.priority || b.bad - a.bad)
        .slice(0, 3);
      const groupAnswers = sourceQuestions.filter((question) => answerOf(question));
      const groupWrongs = sourceQuestions.filter((question) =>
        answerOf(question) && !answerOf(question).correct);
      const groupPrompt = buildStudyPrompt(groupWrongs, priorityRows, title);
      const promptStatus = el('p', { class: 'study-prompt-status', role: 'status', 'aria-live': 'polite' });
      const openPrompt = promptDestination.createOpenLink({ enabled: groupWrongs.length > 0 });
      const status = groupAnswers.length === 0
        ? { label: 'Sem resposta', state: 'unanswered' }
        : groupWrongs.length === 0
          ? { label: 'Sem erros', state: 'perfect' }
          : { label: `${groupWrongs.length} ${groupWrongs.length === 1 ? 'erro' : 'erros'}`, state: 'errors' };
      function priorityRow(row, index) {
        return el('li', { class: 'priority-item-card' },
          el('div', { class: 'priority-main' },
            el('strong', { text: row.nome }),
            el('small', { text: index === 0 ? 'Estudar primeiro' : `Prioridade ${index + 1}` })),
          el('div', { class: 'priority-metrics' },
            el('span', { class: 'priority-metric' }, el('strong', { text: 'Erros ' }), el('b', { text: row.bad })),
            el('span', { class: 'priority-metric' }, el('strong', { text: 'Respondidas ' }), el('b', { text: row.answered })),
            el('span', { class: 'priority-metric' }, el('strong', { text: 'Peso na prova ' }), el('b', { text: `${fmt(row.peso)}%` }))));
      }
      const priorityItems = priorityRows.length
        ? el('ol', { class: 'priority' }, priorityRows.map(priorityRow))
        : el('p', { class: 'empty', text: `Nenhuma questão errada em ${title} até agora.` });
      const content = [
        priorityItems,
        el('p', {
          class: 'section-note',
          text: groupWrongs.length
            ? 'Copie um prompt para gerar material personalizado com base nos erros deste recorte.'
            : 'O material será disponibilizado quando houver questões erradas neste recorte.'
        }),
        el('div', { class: 'toolbar' },
          el('button', {
            type: 'button',
            class: 'btn btn-primary',
            text: 'Copiar prompt do material de estudo dos erros',
            disabled: groupWrongs.length === 0,
            onclick: () => copyStudyPrompt(groupPrompt, promptStatus)
          }),
          openPrompt),
        promptStatus
      ];
      if (isExam) {
        return el('details', {
          class: 'study-priority-group study-priority-exam',
          'data-state': status.state
        },
        el('summary', { class: 'study-prompt-title' },
          el('span', { class: 'study-priority-name', text: title }),
          el('span', {
            class: `priority-status priority-status-${status.state}`,
            text: status.label
          })),
        ...content);
      }

      return el('section', { class: 'study-priority-group study-priority-consolidated' },
        el('h4', { class: 'study-prompt-title', text: title }),
        ...content);
    }

    const priorityGroups = examNumbers.map((exam) => {
      const examQuestions = questions.filter((question) => question.exam === exam);
      return buildPriorityGroup(`Simulado ${exam}`, examQuestions, domainStats(examQuestions), true);
    });
    priorityGroups.push(buildPriorityGroup('Consolidado', questions, rows));
    const coursePromptStatus = el('p', { class: 'study-prompt-status', role: 'status', 'aria-live': 'polite' });
    priorityGroups.push(el('section', { class: 'course-study-material' },
      el('p', {
        class: 'section-note',
        text: 'Gere um material abrangente com base no conteúdo e nos domínios cadastrados do curso, independentemente dos seus resultados.'
      }),
      el('button', {
        type: 'button',
        class: 'btn btn-primary',
        text: 'Copiar prompt do material de estudos',
        onclick: () => copyStudyPrompt(buildCoursePrompt(), coursePromptStatus)
      }),
      promptDestination.createOpenLink(),
      coursePromptStatus));
    const priorityBlock = summaryCard('O que estudar primeiro', 'priority-block',
      el('p', {
        class: 'section-note',
        text: 'Veja as prioridades e escolha sua IA. Copie o prompt correspondente e abra o site da IA para colá-lo no chat.'
      }),
      promptDestination.element,
      el('div', { class: 'priority-groups' }, priorityGroups));

    const wrongContent = [];
    if (!wrongs.length) {
      wrongContent.push(el('p', {
        class: 'empty',
        text: 'Nenhum erro até agora. Continue respondendo para validar os demais domínios.'
      }));
    } else {
      errorRows.forEach((row) => {
        const items = wrongs.filter((question) => String(question.domain) === String(row.key));
        wrongContent.push(el('div', { class: 'wrong-group' },
          el('h4', { text: `D${row.key} · ${row.nome}` }),
          el('ul', { class: 'wrong-items' }, items.map((question) => el('li', {},
            el('span', {
              text: `Simulado ${question.exam}, questão ${numberInExam[question.id]}: ${question.q.length > 90 ? `${question.q.slice(0, 90)}…` : question.q}`
            }),
            el('button', {
              type: 'button',
              class: 'link-btn',
              text: 'Revisar',
              'aria-label': `Revisar simulado ${question.exam}, questão ${numberInExam[question.id]}`,
              onclick: () => {
                openExam(question.exam);
                requestAnimationFrame(() => focusCard(question.id));
              }
            }))))));
      });
    }
    const wrongQuestionsBlock = summaryCard('Questões que você errou', 'wrong-questions-block', ...wrongContent);
    const nodes = [
      container,
      buildExamResults(),
      domainBlock,
      priorityBlock,
      wrongQuestionsBlock
    ];
    return nodes;
  }

  return { buildSummary, domainStats };
}
