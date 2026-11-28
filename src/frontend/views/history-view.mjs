'use strict';

import { createCourseSettingsView } from './course-settings-view.mjs';
import { createConfirmationDialog } from '../shared/utils/dom-utils.mjs';

export function createHistoryView({
  createElement,
  createSectionBox,
  modalHost,
  appId,
  config,
  domains,
  courseApiUrl,
  questions,
  examNumbers,
  bankSignature,
  issues,
  getHistoryMessage,
  getSaveInfo,
  reconcile,
  examStats,
  historyActions,
  examAdditionForm,
  onDeleteCourse,
  onDeleteExam
}) {
  const examSelect = createElement('select', {
    class: 'form-control',
    id: 'clear-exam-select',
    'aria-label': 'Simulado para limpar'
  }, ...examNumbers.map((examNumber) => createElement('option', {
    value: examNumber,
    text: `Simulado ${examNumber}`
  })));
  const clearAnswersDialog = createConfirmationDialog(createElement, {
    id: 'clear-exam-answers-dialog',
    title: 'Limpar respostas do simulado',
    description: 'Esta ação remove as respostas salvas apenas do simulado selecionado. As questões e o histórico dos outros simulados serão mantidos.',
    confirmText: 'Limpar respostas',
    content: [createElement('label', { class: 'form-field' },
      createElement('span', { text: 'Simulado' }),
      examSelect)],
    onConfirm: () => historyActions.clearExamAnswers(Number(examSelect.value))
  });
  const deleteCourseDialog = createConfirmationDialog(createElement, {
    id: 'delete-course-dialog',
    title: 'Apagar curso permanentemente',
    description: `O curso "${config.titulo}" e todos os seus arquivos, questões e respostas serão removidos. Esta ação não pode ser desfeita.`,
    confirmText: 'Apagar curso',
    onConfirm: onDeleteCourse
  });
  const deleteExamSelect = createElement('select', {
    class: 'form-control',
    id: 'delete-exam-select',
    'aria-label': 'Simulado para apagar'
  }, ...examNumbers.map((examNumber) => createElement('option', {
    value: examNumber,
    text: `Simulado ${examNumber}`
  })));
  const deleteExamDialog = createConfirmationDialog(createElement, {
    id: 'delete-exam-dialog',
    title: 'Apagar simulado permanentemente',
    description: 'As questões e todas as respostas salvas do simulado selecionado serão removidas. Os outros simulados e suas respostas serão mantidos. Esta ação não pode ser desfeita.',
    confirmText: 'Apagar simulado',
    content: [createElement('label', { class: 'form-field' },
      createElement('span', { text: 'Simulado' }),
      deleteExamSelect)],
    onConfirm: () => onDeleteExam(Number(deleteExamSelect.value))
  });
  modalHost.append(clearAnswersDialog.dialog, deleteCourseDialog.dialog, deleteExamDialog.dialog);

  function build() {
    const stats = reconcile();
    const saveInfo = getSaveInfo();
    const nodes = [createElement('div', { class: 'panel-head' },
      createElement('h2', { text: 'Configuração e histórico' }))];
    const historyMessage = getHistoryMessage();

    if (historyMessage) {
      nodes.push(createElement('p', { class: 'msg', role: 'status', text: historyMessage }));
    }

    nodes.push(createCourseSettingsView({
      createElement,
      config,
      courseApiUrl
    }));

    const fileDetails = [
      createElement('p', { class: 'section-note' },
        'As respostas deste curso são gravadas em ',
        createElement('strong', { text: `src/resources/courses/${appId}/answers.json` }),
        '.'),
      saveInfo.error && createElement('p', {
        class: 'msg msg-bad',
        role: 'alert',
        text: `Falha ao salvar respostas: ${saveInfo.error}`
      }),
      createElement('p', { class: 'section-note', text: 'Cópia manual para backup ou transferência:' }),
      createElement('div', { class: 'btn-row' },
        createElement('button', {
          type: 'button',
          class: 'btn',
          text: 'Exportar histórico',
          onclick: historyActions.exportHistory
        }),
        createElement('button', {
          type: 'button',
          class: 'btn',
          text: 'Importar e mesclar',
          onclick: () => historyActions.importHistory(false)
        }),
        createElement('button', {
          type: 'button',
          class: 'btn btn-danger',
          text: 'Importar e substituir',
          onclick: () => historyActions.importHistory(true)
        })),
      createElement('p', {
        class: 'section-note',
        text: 'Mesclar mantém a resposta mais recente de cada questão. Substituir troca tudo pelo conteúdo do arquivo.'
      })
    ];

    const examRows = examNumbers.map((examNumber) => {
      const exam = examStats(examNumber);
      return createElement('li', {}, `Simulado ${examNumber}: ${exam.total} questões, ${exam.ok + exam.bad} respondidas`);
    });
    const bankDetails = [
      createElement('p', { class: 'section-note' },
        createElement('strong', { text: `${questions.length} questões válidas` }),
        ` em ${examNumbers.length} simulados · assinatura do banco `,
        createElement('code', { text: bankSignature })),
      createElement('ul', { class: 'hist-list' }, examRows),
      createElement('p', {
        class: 'section-note',
        text: `O banco deste curso vem de src/resources/courses/${appId}/questions.json. A assinatura muda quando uma questão é adicionada, removida ou tem seu enunciado alterado.`
      })
    ];

    const diagnostics = [];
    if (issues.length) {
      diagnostics.push(
        createElement('p', {
          class: 'msg msg-bad',
          text: `${issues.length} ${issues.length === 1 ? 'questão foi ignorada' : 'questões foram ignoradas'} por problema de formato:`
        }),
        createElement('ul', { class: 'hist-list' }, issues.slice(0, 25).map((issue) =>
          createElement('li', {},
            createElement('strong', {
              text: `${issue.text}${issue.text.length >= 110 ? '…' : ''}`
            }),
            createElement('br'),
            `Motivo: ${issue.reasons.join('; ')}`)))
      );
      if (issues.length > 25) {
        diagnostics.push(createElement('p', {
          class: 'section-note',
          text: `E mais ${issues.length - 25}. Veja o console do navegador para a lista completa.`
        }));
      }
    } else {
      diagnostics.push(createElement('p', {
        class: 'section-note',
        text: 'Nenhuma questão ignorada: todas as linhas do questions.json têm formato válido.'
      }));
    }

    const unusable = stats.orphan + stats.stale;
    if (unusable) {
      diagnostics.push(
        createElement('p', {
          class: 'msg',
          text: `${unusable} ${unusable === 1 ? 'resposta salva não se aplica' : 'respostas salvas não se aplicam'} mais ao banco atual (${stats.orphan} de questões removidas ou com enunciado alterado, ${stats.stale} cujas alternativas mudaram). ${unusable === 1 ? 'Ela não entra' : 'Elas não entram'} nas contas, mas continua guardada no histórico. Para editar uma questão sem perder a resposta, mantenha seu campo id estável em questions.json.`
        }),
        createElement('div', { class: 'btn-row' },
          createElement('button', {
            type: 'button',
            class: 'btn btn-danger',
            text: 'Descartar respostas que não se aplicam',
            onclick: historyActions.discardUnusable
          }))
      );
    }

    const diagnosticSections = [
      createElement('section', { class: 'diagnostic-subsection' },
        createElement('h3', { text: 'Banco de questões carregado' }),
        ...bankDetails),
      createElement('section', { class: 'diagnostic-subsection' },
        createElement('h3', { text: 'Arquivo de histórico' }),
        ...fileDetails),
      createElement('section', { class: 'diagnostic-subsection' },
        createElement('h3', { text: 'Validação e respostas salvas' }),
        ...diagnostics)
    ];
    diagnosticSections.push(createElement('section', { class: 'diagnostic-subsection' },
      createElement('h3', { text: 'Ações do curso' }),
      createElement('p', {
        class: 'section-note',
        text: 'As ações abaixo alteram ou removem dados salvos. Revise a confirmação antes de continuar. O curso precisa manter pelo menos um simulado.'
      }),
      createElement('div', { class: 'btn-row' },
        createElement('button', {
          type: 'button',
          class: 'btn btn-danger',
          'data-action': 'clear-exam-answers',
          text: 'Limpar respostas do simulado',
          onclick: clearAnswersDialog.open
        }),
        createElement('button', {
          type: 'button',
          class: 'btn btn-danger',
          'data-action': 'delete-exam',
          disabled: examNumbers.length <= 1,
          text: 'Apagar simulado',
          onclick: deleteExamDialog.open
        }),
        createElement('button', {
          type: 'button',
          class: 'btn btn-danger',
          'data-action': 'delete-course',
          text: 'Apagar curso',
          onclick: deleteCourseDialog.open
        }))));
    nodes.push(createSectionBox(createElement, 'Diagnóstico', ...diagnosticSections));
    nodes.push(examAdditionForm.buildExamAdditionForm({
      APP_ID: appId,
      CONFIG: config,
      DOMAINS: domains,
      COURSE_API: courseApiUrl,
      examNumbers,
      questions
    }));
    return nodes;
  }

  return { build };
}
