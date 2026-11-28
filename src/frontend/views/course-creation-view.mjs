import {
  buildAdditionalExamPrompt,
  buildCourseInformationPrompt,
  createCourseId
} from '../models/course-model.mjs';
import { createCourse } from '../services/course-api.mjs';
import {
  copyText,
  createFormField,
  createPromptDelayNotice,
  createPromptDestinationControl
} from '../shared/utils/dom-utils.mjs';
import { isRecord } from './course-creation-fields.mjs';
import { createCourseReviewEditor } from './course-review-editor.mjs';

const COURSE_STEPS = [
  'Consolidar informações',
  'Revisar dados do curso',
  'Gerar primeiro simulado'
];

export function createCourseCreator({ el }) {
  function buildCourseCreator(catalogCourseIds = []) {
    const form = el('form', { class: 'course-creator', novalidate: false });
    const field = (label, key, options = {}) => createFormField(el, label, key, {
      ...options,
      selectPlaceholder: options.tag === 'select' ? 'Selecione…' : undefined
    });
    const reviewEditor = createCourseReviewEditor({
      el,
      field,
      catalogCourseIds,
      onDraftChange: () => invalidateExamPrompt()
    });
    const progress = el('ol', {
      class: 'course-progress',
      'aria-label': 'Etapas da criação do curso'
    });
    const status = el('p', {
      class: 'study-prompt-status',
      role: 'status',
      'aria-live': 'polite'
    });
    const promptDestination = createPromptDestinationControl(el, {
      onStorageError: () => setStepStatus(
        'Não foi possível salvar a IA preferida neste navegador. A escolha continuará disponível nesta tela.',
        true
      )
    });
    const promptDelayNotice = createPromptDelayNotice(el);
    const titleField = field('Nome do curso ou da prova', 'course-title', { required: true });
    const organizationField = field('Órgão responsável pela prova', 'course-organization', {
      required: true,
      placeholder: 'Ex.: Ministério da Educação'
    });
    const editalUrlField = field('Link do edital ou página oficial', 'edital-url', {
      type: 'url',
      placeholder: 'https://…'
    });
    const copyInformationPrompt = el('button', {
      type: 'button',
      class: 'btn',
      hidden: true,
      text: 'Copiar prompt'
    });
    const openInformationPrompt = promptDestination.createOpenLink();
    const informationPromptSection = el('div', {
      class: 'course-prompt-step',
      hidden: true
    },
    el('h4', { text: 'Copie o prompt e abra a IA escolhida' }),
    el('div', { class: 'toolbar' }, copyInformationPrompt, openInformationPrompt));

    const consolidationResponse = el('textarea', {
      class: 'form-control course-ai-response',
      rows: '10',
      placeholder: 'Cole aqui o JSON retornado pela IA, sem Markdown, ou selecione um arquivo .json.',
      'aria-label': 'JSON consolidado retornado pela IA'
    });
    const consolidationFile = el('input', {
      class: 'form-control',
      type: 'file',
      accept: '.json,application/json',
      'aria-label': 'Arquivo JSON com informações do curso'
    });
    const importConsolidation = el('button', {
      type: 'button',
      class: 'btn btn-primary',
      text: 'Importar e revisar os dados'
    });
    const consolidationImportSection = el('div', {
      class: 'course-prompt-step',
      hidden: true
    },
    el('h4', { text: 'Importe a resposta JSON da IA' }),
    el('label', { class: 'form-field' },
      el('span', { text: 'Selecionar arquivo .json (opcional)' }),
      consolidationFile),
    el('p', { class: 'section-note', text: 'Se a IA não gerar um arquivo, você ainda pode colar a resposta abaixo.' }),
    consolidationResponse,
    importConsolidation);
    const courseEditor = reviewEditor.element;
    const missingFieldsNote = el('p', {
      class: 'course-missing-note',
      role: 'status',
      'aria-live': 'polite',
      hidden: true
    });
    const finishReview = el('button', {
      type: 'button',
      class: 'btn btn-primary',
      text: 'Finalizar revisão e gerar prompt do primeiro simulado'
    });
    const backToConsolidation = el('button', {
      type: 'button',
      class: 'btn',
      text: 'Voltar à consolidação'
    });
    const stageTwo = el('section', { class: 'course-stage', hidden: true },
      el('h3', { text: '2. Revise as informações do curso' }),
      el('p', {
        class: 'section-note',
        text: 'Confira os dados importados e edite o que for necessário. Campos obrigatórios que faltarem aparecem destacados em vermelho.'
      }),
      missingFieldsNote,
      courseEditor,
      el('div', { class: 'toolbar' }, backToConsolidation, finishReview));

    const copyExamPrompt = el('button', {
      type: 'button',
      class: 'btn',
      hidden: true,
      text: 'Copiar prompt'
    });
    const openExamPrompt = promptDestination.createOpenLink();
    const examFile = el('input', {
      class: 'form-control',
      type: 'file',
      accept: '.json,application/json',
      disabled: true,
      'aria-label': 'Arquivo JSON com o primeiro simulado'
    });
    const uploadExam = el('button', {
      type: 'button',
      class: 'btn btn-primary',
      disabled: true,
      text: 'Validar e criar curso'
    });
    const backToReview = el('button', {
      type: 'button',
      class: 'btn',
      text: 'Voltar à revisão'
    });
    const stageThreeContent = el('div', { class: 'course-prompt-step' },
    el('h4', { text: 'Copie o prompt e abra a IA escolhida para gerar somente o primeiro simulado' }),
    el('div', { class: 'toolbar' }, copyExamPrompt, openExamPrompt),
    el('h4', { text: 'Envie o JSON de questões retornado' }),
    examFile,
    el('div', { class: 'toolbar' }, backToReview, uploadExam));
    const stageThree = el('section', { class: 'course-stage', hidden: true },
      el('h3', { text: '3. Gere o primeiro simulado' }),
      el('p', {
        class: 'section-note',
        text: 'Copie o prompt, abra a IA escolhida e, quando ela retornar, envie o JSON de questões para validar e criar o curso.'
      }),
      stageThreeContent);
    const loadingMessage = el('p', { text: '' });
    const loadingPage = el('section', {
      class: 'course-loading-page',
      role: 'status',
      'aria-live': 'polite',
      'aria-busy': 'true',
      hidden: true
    },
    el('span', { class: 'course-loading-spinner', 'aria-hidden': 'true' }),
    el('h3', { text: 'Aguarde um momento' }),
    loadingMessage);

    let informationPromptText = '';
    let examPromptText = '';
    let stageOne;
    let activePage = 1;

    function setProgress(completedCount, currentStep) {
      progress.replaceChildren(...COURSE_STEPS.map((label, index) => {
        const complete = index < completedCount;
        const current = index + 1 === currentStep;
        return el('li', {
          class: `course-progress-step${complete ? ' is-complete' : ''}${current ? ' is-current' : ''}`,
          'aria-current': current ? 'step' : null,
          'data-state': complete ? 'complete' : current ? 'current' : 'upcoming'
        },
        el('span', { class: 'course-progress-icon', 'aria-hidden': 'true', text: complete ? '✓' : String(index + 1) }),
        el('span', { text: label }));
      }));
    }
    setProgress(0, 1);

    function showPage(page) {
      activePage = page;
      stageOne.hidden = page !== 1;
      stageTwo.hidden = page !== 2;
      stageThree.hidden = page !== 3;
      loadingPage.hidden = page !== 'loading';
      status.hidden = page === 'loading';
    }

    function showLoading(message) {
      loadingMessage.textContent = message;
      showPage('loading');
    }

    function waitForLoadingScreen() {
      return new Promise((resolve) => setTimeout(resolve, 350));
    }

    function setStepStatus(message, isError = false) {
      status.textContent = message;
      status.classList.toggle('msg-bad', isError);
      if (isError) status.setAttribute('role', 'alert');
      else status.setAttribute('role', 'status');
    }

    function invalidateConsolidationPrompt() {
      const hadPrompt = Boolean(informationPromptText);
      informationPromptText = '';
      copyInformationPrompt.hidden = true;
      informationPromptSection.hidden = true;
      consolidationImportSection.hidden = true;
      courseEditor.hidden = true;
      consolidationResponse.value = '';
      consolidationFile.value = '';
      if (hadPrompt) {
        showPage(1);
        setProgress(0, 1);
        setStepStatus('Os dados iniciais foram alterados. Gere novamente o prompt de consolidação.');
      }
    }

    function invalidateExamPrompt() {
      const hadPrompt = Boolean(examPromptText);
      examPromptText = '';
      copyExamPrompt.hidden = true;
      examFile.value = '';
      examFile.disabled = true;
      uploadExam.disabled = true;
      if (hadPrompt) {
        if (activePage === 3) showPage(2);
        setProgress(1, 2);
        setStepStatus('Os dados foram alterados. Gere novamente o prompt antes de enviar as questões.');
      }
    }

    async function copyPrompt(text, feedback) {
      try {
        await copyText(text);
        setStepStatus(feedback);
        promptDelayNotice.showOnce();
      } catch {
        setStepStatus('Não foi possível copiar o prompt. Verifique as permissões do navegador e tente novamente.', true);
      }
    }

    const titleControl = titleField.querySelector('[data-field="course-title"]');
    const organizationControl = organizationField.querySelector('[data-field="course-organization"]');
    const editalUrlControl = editalUrlField.querySelector('[data-field="edital-url"]');
    titleControl.addEventListener('input', invalidateConsolidationPrompt);
    organizationControl.addEventListener('input', invalidateConsolidationPrompt);
    editalUrlControl.addEventListener('input', invalidateConsolidationPrompt);

    stageOne = el('section', { class: 'course-stage' },
      el('h3', { text: '1. Consolide as informações do curso' }),
      el('p', {
        class: 'section-note',
        text: 'Informe o curso e o órgão responsável. Gere um prompt para sua IA e, quando ela retornar, cole o JSON abaixo para importar os dados.'
      }),
      el('div', { class: 'course-form-grid' }, titleField, organizationField, editalUrlField),
      el('button', {
        type: 'submit',
        class: 'btn btn-primary',
        text: 'Gerar prompt de consolidação'
      }),
      informationPromptSection,
      consolidationImportSection);

    form.append(
      progress,
      promptDestination.element,
      stageOne,
      stageTwo,
      stageThree,
      loadingPage,
      status
    );
    showPage(1);
    titleControl.focus();

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!titleControl.reportValidity() || !organizationControl.reportValidity()
        || !editalUrlControl.reportValidity()) return;
      informationPromptText = buildCourseInformationPrompt({
        title: titleControl.value.trim(),
        organization: organizationControl.value.trim(),
        editalUrl: editalUrlControl.value.trim()
      });
      copyInformationPrompt.hidden = false;
      informationPromptSection.hidden = false;
      consolidationImportSection.hidden = false;
      setProgress(0, 1);
      setStepStatus('Prompt pronto. Envie-o à sua IA e cole aqui a resposta JSON para revisar.');
    });

    copyInformationPrompt.addEventListener('click', () =>
      copyPrompt(informationPromptText, 'Prompt copiado. Abra a IA escolhida e cole-o no chat.'));

    consolidationFile.addEventListener('change', async () => {
      const selectedFile = consolidationFile.files?.[0];
      if (!selectedFile) return;
      try {
        const content = await selectedFile.text();
        JSON.parse(content);
        consolidationResponse.value = content;
        setStepStatus('Arquivo JSON carregado. Clique em “Importar e revisar os dados” para continuar.');
      } catch (error) {
        consolidationResponse.value = '';
        setStepStatus(`Não foi possível ler o arquivo JSON de consolidação: ${error.message || error}`, true);
      }
    });
    consolidationResponse.addEventListener('input', () => {
      consolidationFile.value = '';
    });

    importConsolidation.addEventListener('click', async () => {
      importConsolidation.disabled = true;
      showLoading('Validando o JSON do consolidado e preparando os dados para revisão…');
      await waitForLoadingScreen();
      try {
        const parsed = JSON.parse(consolidationResponse.value);
        if (!isRecord(parsed) || !isRecord(parsed.configuracao)) {
          throw new Error('O JSON deve conter o objeto “configuracao”.');
        }
        if (!Object.hasOwn(parsed.configuracao, 'notaCorte')) {
          throw new Error('O JSON deve incluir “configuracao.notaCorte”: informe os dados oficiais ou use null quando não houver nota publicada.');
        }
        if (parsed.dominios != null && !isRecord(parsed.dominios)) {
          throw new Error('“dominios” deve ser um objeto com os domínios do curso.');
        }
        if (parsed.configuracao.notaCorte != null && !isRecord(parsed.configuracao.notaCorte)) {
          throw new Error('“configuracao.notaCorte” deve ser um objeto ou null.');
        }
        const title = titleControl.value.trim();
        const config = {
          ...parsed.configuracao,
          id: createCourseId(title, catalogCourseIds),
          titulo: title,
          nomeProva: parsed.configuracao.nomeProva ?? '',
          descricao: parsed.configuracao.descricao ?? '',
          banca: parsed.configuracao.banca || organizationControl.value.trim(),
          tipoProva: parsed.configuracao.tipoProva ?? '',
          idioma: parsed.configuracao.idioma ?? '',
          dificuldade: parsed.configuracao.dificuldade ?? '',
          questoesPorSimulado: parsed.configuracao.questoesPorSimulado ?? null,
          alternativasPorQuestao: parsed.configuracao.alternativasPorQuestao ?? null,
          preferenciaRespostas: parsed.configuracao.preferenciaRespostas ?? '',
          notaCorte: parsed.configuracao.notaCorte || {
            valor: null,
            escala: null,
            valorMinimo: null,
            descricao: ''
          },
          contextoEstudo: parsed.configuracao.contextoEstudo ?? '',
          conteudoProgramatico: parsed.configuracao.conteudoProgramatico ?? '',
          fontesAutorizadas: parsed.configuracao.fontesAutorizadas ?? '',
          conteudosEvitar: parsed.configuracao.conteudosEvitar ?? '',
          tiposQuestoes: Array.isArray(parsed.configuracao.tiposQuestoes)
            ? parsed.configuracao.tiposQuestoes
            : [],
          tempoProvaMinutos: parsed.configuracao.tempoProvaMinutos ?? null,
          modalidadeProva: parsed.configuracao.modalidadeProva ?? '',
          taxaExameUSD: parsed.configuracao.taxaExameUSD ?? null,
          validadeCertificacaoMeses: parsed.configuracao.validadeCertificacaoMeses ?? null,
          versaoGuiaExame: parsed.configuracao.versaoGuiaExame ?? '',
          dataVigenciaGuia: parsed.configuracao.dataVigenciaGuia ?? '',
          perfilCandidato: parsed.configuracao.perfilCandidato ?? ''
        };
        const domains = Object.fromEntries(Object.entries(parsed.dominios || {}));
        reviewEditor.render(config, domains);
        setProgress(1, 2);
        showPage(2);
        setStepStatus('Consolidado importado. Revise e complete os campos destacados antes de continuar.');
      } catch (error) {
        showPage(1);
        setStepStatus(`Não foi possível importar o consolidado: ${error.message || error}`, true);
      } finally {
        importConsolidation.disabled = false;
      }
    });

    backToConsolidation.addEventListener('click', () => {
      setProgress(0, 1);
      showPage(1);
    });

    finishReview.addEventListener('click', async () => {
      reviewEditor.updateValidation();
      let draft;
      try {
        draft = reviewEditor.validateDraft();
      } catch (error) {
        reviewEditor.scrollToFirstInvalid();
        setStepStatus(`Revise os dados do curso: ${error.message || error}`, true);
        return;
      }

      finishReview.disabled = true;
      showLoading('Validando os dados revisados e preparando o prompt do primeiro simulado…');
      await waitForLoadingScreen();
      try {
        const { config, domains } = draft;
        examPromptText = buildAdditionalExamPrompt({
          courseId: config.id,
          courseConfig: config,
          domains: Object.entries(domains),
          lastExam: 0,
          examCount: 1,
          questionsPerExam: config.questoesPorSimulado,
          alternativeCount: config.alternativasPorQuestao
        });
        copyExamPrompt.hidden = false;
        examFile.disabled = false;
        setProgress(2, 3);
        showPage(3);
        setStepStatus('Dados validados. Copie o prompt e envie o JSON do primeiro simulado quando estiver pronto.');
      } catch (error) {
        showPage(2);
        setStepStatus(`Revise os dados do curso: ${error.message || error}`, true);
      } finally {
        finishReview.disabled = false;
      }
    });

    backToReview.addEventListener('click', () => {
      setProgress(1, 2);
      showPage(2);
    });

    copyExamPrompt.addEventListener('click', () =>
      copyPrompt(examPromptText, 'Prompt copiado. Abra a IA escolhida e cole-o no chat.'));

    examFile.addEventListener('change', () => {
      uploadExam.disabled = !examFile.files || !examFile.files.length;
    });

    uploadExam.addEventListener('click', async () => {
      const selectedFile = examFile.files?.[0];
      if (!selectedFile) return;
      uploadExam.disabled = true;
      showLoading('Validando as questões do JSON e criando o curso. Estamos conferindo o formato, as quantidades e a consistência das respostas…');
      try {
        const payload = JSON.parse(await selectedFile.text());
        if (!isRecord(payload) || !Array.isArray(payload.questoes)) {
          throw new Error('O arquivo deve ser um JSON com uma lista “questoes”.');
        }
        const { config, domains } = reviewEditor.validateDraft();
        const testPlan = {
          simulados: 1,
          questoesPorSimulado: config.questoesPorSimulado,
          alternativasPorQuestao: config.alternativasPorQuestao,
          respostaUnica: /únic|unic/i.test(config.preferenciaRespostas),
          configuracao: config,
          dominios: Object.values(domains).map(({ nome, peso }) => ({ nome, peso }))
        };
        await createCourse(
          { configuracao: config, dominios: domains, questoes: payload.questoes },
          testPlan
        );
        setProgress(3, 3);
        showLoading('Curso criado com sucesso. Retornando à página inicial…');
        await waitForLoadingScreen();
        window.location.assign('/');
      } catch (error) {
        showPage(3);
        setStepStatus(`Não foi possível criar o curso: ${error.message || error}`, true);
        uploadExam.disabled = false;
      }
    });

    return el('article', { class: 'course-card course-create-card' },
      el('h3', { text: 'Novo curso' }),
      form,
      promptDelayNotice.dialog);
  }
  return { buildCourseCreator };
}
