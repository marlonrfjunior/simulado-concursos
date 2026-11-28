import { buildAdditionalExamPrompt } from '../models/course-model.mjs';
import { addCourseExams, saveCourseConfiguration } from '../services/course-api.mjs';
import {
  copyText,
  createFormField,
  createPromptDelayNotice,
  createPromptDestinationControl
} from '../shared/utils/dom-utils.mjs';

export function createExamAdditionFormBuilder({ el, box }) {
  function buildExamAdditionForm({ APP_ID, CONFIG, DOMAINS, COURSE_API, examNumbers, questions }) {
    const form = el('form', { class: 'course-creator', novalidate: false });
    const promptDelayNotice = createPromptDelayNotice(el);
    const field = (label, key, options = {}) =>
      createFormField(el, label, key, { ...options, selectPlaceholder: '' });
    const firstExam = Math.min(...examNumbers);
    const firstExamQuestions = questions.filter((question) => question.exam === firstExam);
    const questionsPerExam = Number(CONFIG.questoesPorSimulado) || firstExamQuestions.length || 1;
    const firstQuestion = firstExamQuestions[0] || questions[0];
    const alternativeCount = Number(CONFIG.alternativasPorQuestao) ||
      ((firstQuestion?.ok.length || 1) + (firstQuestion?.no.length || 3));
    const savedSettings = el('div', { class: 'course-form-grid' },
      field('Questões por simulado', 'questoesPorSimulado', {
        type: 'number', min: '1', value: String(questionsPerExam), required: true, readonly: true
      }),
      field('Alternativas por questão', 'alternativasPorQuestao', {
        type: 'number', min: '2', value: String(alternativeCount), required: true, readonly: true
      }));
    const editSettings = el('button', {
      type: 'button',
      class: 'btn btn-edit-settings',
      'aria-label': 'Editar configurações dos simulados',
      'aria-pressed': 'false',
      title: 'Editar configurações'
    },
    el('svg', { class: 'ui-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
      el('path', { d: 'M12 20h9' }),
      el('path', { d: 'M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z' })));
    const generationFields = el('div', { class: 'course-form-grid' },
      field('Quantos novos simulados?', 'simulados', {
        type: 'number', min: '1', value: '1', required: true
      }),
      field('Nível de dificuldade', 'nivel', {
        tag: 'select',
        value: 'medium',
        options: [
          ['easy', 'Fácil'],
          ['medium', 'Médio'],
          ['hard', 'Difícil'],
          ['very-hard', 'Muito difícil'],
          ['jedi', 'Jedi']
        ],
        required: true
      }),
      field('Tamanho do enunciado', 'tamanhoEnunciado', {
        tag: 'select',
        value: 'medium',
        options: [
          ['short', 'Pequeno'],
          ['medium', 'Médio'],
          ['long', 'Longo']
        ],
        required: true
      }),
      savedSettings);
    let promptText = '';
    const file = el('input', {
      class: 'form-control',
      type: 'file',
      accept: '.json,application/json',
      disabled: true,
      'aria-label': 'Arquivo JSON com novos simulados'
    });
    const copy = el('button', { type: 'button', class: 'btn', hidden: true, text: 'Copiar prompt' });
    const submitUpload = el('button', { type: 'button', class: 'btn btn-primary', disabled: true, text: 'Validar e adicionar questões' });
    const status = el('p', { class: 'study-prompt-status', role: 'status', 'aria-live': 'polite' });
    const promptDestination = createPromptDestinationControl(el, {
      onStorageError: () => {
        status.textContent = 'Não foi possível salvar a IA preferida neste navegador. A escolha continuará disponível nesta tela.';
      }
    });
    const openPrompt = promptDestination.createOpenLink();
    const value = (key) => form.querySelector(`[data-field="${key}"]`).value.trim();
    const lastExam = Math.max(0, ...examNumbers);

    editSettings.addEventListener('click', () => {
      const inputs = [
        form.querySelector('[data-field="questoesPorSimulado"]'),
        form.querySelector('[data-field="alternativasPorQuestao"]')
      ];
      const editable = inputs[0].readOnly;
      inputs.forEach((input) => { input.readOnly = !editable; });
      editSettings.setAttribute('aria-pressed', String(editable));
      editSettings.title = editable ? 'Salvar configurações ao gerar o prompt' : 'Editar configurações';
      status.textContent = editable
        ? 'Configurações desbloqueadas. As alterações serão salvas ao gerar o prompt.'
        : 'Configurações bloqueadas.';
    });

    form.append(
     
      generationFields,
      el('button', { type: 'submit', class: 'btn btn-primary', text: 'Gerar prompt para novos simulados' }),
      el('div', { class: 'course-prompt-step', hidden: true },
        el('h4', { text: '1. Copie o prompt e abra a IA escolhida' }),
        promptDestination.element,
        el('div', { class: 'toolbar' }, copy, openPrompt),
        el('h4', { text: '2. Envie o arquivo JSON retornado' }),
        file,
        submitUpload),
      status,
      promptDelayNotice.dialog);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const settings = {
        questoesPorSimulado: Number(value('questoesPorSimulado')),
        alternativasPorQuestao: Number(value('alternativasPorQuestao'))
      };
      status.textContent = 'Salvando as configurações do curso…';
      try {
        const result = await saveCourseConfiguration(COURSE_API, settings);
        Object.assign(CONFIG, result.configuracao || settings);
        form.querySelector('[data-field="questoesPorSimulado"]').readOnly = true;
        form.querySelector('[data-field="alternativasPorQuestao"]').readOnly = true;
        editSettings.setAttribute('aria-pressed', 'false');
        editSettings.title = 'Editar configurações';
        promptText = buildAdditionalExamPrompt({
          courseId: APP_ID,
          courseConfig: CONFIG,
          domains: Object.entries(DOMAINS),
          lastExam,
          examCount: Number(value('simulados')),
          questionsPerExam: settings.questoesPorSimulado,
          alternativeCount: settings.alternativasPorQuestao,
          difficultyLevel: value('nivel'),
          statementLength: value('tamanhoEnunciado')
        });
        copy.hidden = false;
        file.disabled = false;
        form.querySelector('.course-prompt-step').hidden = false;
        status.textContent = 'Configurações salvas. O prompt usa somente os dados já definidos para este curso.';
      } catch (error) {
        status.textContent = `Não foi possível salvar as configurações ou gerar o prompt: ${error.message || error}`;
      }
    });

    copy.addEventListener('click', async () => {
      try {
        await copyText(promptText);
        status.textContent = 'Prompt copiado. Abra a IA escolhida e cole-o no chat.';
        promptDelayNotice.showOnce();
      } catch {
        status.textContent = 'Não foi possível copiar o prompt. Verifique as permissões do navegador e tente novamente.';
      }
    });

    file.addEventListener('change', () => {
      submitUpload.disabled = !file.files || !file.files.length;
    });

    submitUpload.addEventListener('click', async () => {
      const selectedFile = file.files && file.files[0];
      if (!selectedFile) return;
      submitUpload.disabled = true;
      status.textContent = 'Validando os novos simulados…';
      try {
        const payload = JSON.parse(await selectedFile.text());
        if (!payload || !Array.isArray(payload.questoes)) {
          throw new Error('O arquivo deve ser um JSON com uma lista “questoes”.');
        }
        const testPlan = {
          simulados: Number(value('simulados')),
          questoesPorSimulado: Number(value('questoesPorSimulado')),
          alternativasPorQuestao: Number(value('alternativasPorQuestao'))
        };
        const result = await addCourseExams(COURSE_API, payload.questoes, testPlan);
        status.replaceChildren(
          el('span', { text: `${result.validation.percent}% OK: ${result.validation.passed}/${result.validation.total} verificações estruturais. ${result.adicionadas} questões adicionadas.` }),
          ' ',
          el('button', { type: 'button', class: 'link-btn', text: 'Atualizar curso', onclick: () => location.reload() }));
      } catch (error) {
        status.textContent = `Não foi possível adicionar questões: ${error.message || error}`;
        submitUpload.disabled = false;
      }
    });

    return box('Adicionar novo simulado ao curso', form);
  }
  return { buildExamAdditionForm };
}
