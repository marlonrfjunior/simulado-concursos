import { createFormField } from '../shared/utils/dom-utils.mjs';
import { saveCourseConfiguration } from '../services/course-api.mjs';

const FIELD_LABELS = {
  id: 'Identificador do curso',
  titulo: 'Título do curso',
  descricao: 'Descrição',
  nomeProva: 'Nome da prova',
  banca: 'Banca ou entidade responsável',
  tipoProva: 'Tipo de prova',
  idioma: 'Idioma',
  dificuldade: 'Nível de dificuldade',
  questoesPorSimulado: 'Questões por simulado',
  alternativasPorQuestao: 'Alternativas por questão',
  preferenciaRespostas: 'Preferência de respostas',
  contextoEstudo: 'Contexto de estudo',
  conteudoProgramatico: 'Conteúdo programático',
  fontesAutorizadas: 'Fontes autorizadas',
  conteudosEvitar: 'Conteúdos a evitar',
  tiposQuestoes: 'Tipos e estilos de questão (JSON)',
  editalArquivo: 'Arquivo do edital',
  editalTexto: 'Texto do edital',
  notaCorte: 'Nota de corte',
  valor: 'Pontuação de corte',
  escala: 'Pontuação máxima',
  valorMinimo: 'Pontuação mínima da escala',
  tempoProvaMinutos: 'Duração da prova (minutos)',
  modalidadeProva: 'Modalidade de aplicação',
  taxaExameUSD: 'Taxa do exame (USD)',
  validadeCertificacaoMeses: 'Validade da certificação (meses)',
  versaoGuiaExame: 'Versão do guia do exame',
  dataVigenciaGuia: 'Vigência do guia do exame',
  perfilCandidato: 'Perfil do candidato'
};

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function displayLabel(key) {
  return FIELD_LABELS[key] || key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (letter) => letter.toLocaleUpperCase('pt-BR'));
}

function flattenConfig(value, path = []) {
  return Object.entries(value).flatMap(([key, child]) => {
    const childPath = [...path, key];
    return isRecord(child)
      ? flattenConfig(child, childPath)
      : [{ path: childPath, key, value: child }];
  });
}

function valueAtPath(object, path) {
  return path.reduce((value, key) => value?.[key], object);
}

function setAtPath(object, path, value) {
  let target = object;
  for (const key of path.slice(0, -1)) target = target[key];
  target[path.at(-1)] = value;
}

export function createCourseSettingsView({ createElement: el, config, courseApiUrl }) {
  const form = el('form', { class: 'course-settings-form' });
  const fields = flattenConfig(config);
  const controls = [];
  let savedConfig = structuredClone(config);
  const status = el('p', {
    class: 'course-settings-status',
    role: 'status',
    'aria-live': 'polite'
  });
  const saveButton = el('button', {
    type: 'submit',
    class: 'btn btn-primary',
    disabled: true,
    text: 'Salvar informações do curso'
  });

  function readConfig() {
    const next = structuredClone(savedConfig);
    for (const { path, initialValue, control } of controls) {
      let value;
      if (Array.isArray(initialValue)) {
        try {
          value = JSON.parse(control.value);
          if (!Array.isArray(value)) throw new Error('O valor deve ser uma lista JSON.');
        } catch (error) {
          throw new Error(`${displayLabel(path.at(-1))}: ${error.message}`);
        }
      } else if (typeof initialValue === 'number') {
        value = control.value.trim() ? Number(control.value) : null;
        if (value !== null && !Number.isFinite(value)) {
          throw new Error(`${displayLabel(path.at(-1))} precisa ser um número válido.`);
        }
      } else if (initialValue === null) {
        value = control.value.trim() || null;
      } else {
        value = control.value;
      }
      setAtPath(next, path, value);
    }
    return next;
  }

  function updateDirtyState() {
    try {
      saveButton.disabled = JSON.stringify(readConfig()) === JSON.stringify(savedConfig);
    } catch {
      saveButton.disabled = false;
    }
  }

  fields.forEach(({ path, key, value }) => {
    const readonly = key === 'id';
    const isArray = Array.isArray(value);
    const isLongText = typeof value === 'string' &&
      (value.length > 100 || ['contextoEstudo', 'conteudoProgramatico', 'fontesAutorizadas', 'conteudosEvitar', 'editalTexto', 'perfilCandidato'].includes(key));
    const tag = isArray || isLongText ? 'textarea' : 'input';
    const type = typeof value === 'number' ? 'number' : 'text';
    const controlValue = isArray
      ? JSON.stringify(value, null, 2)
      : value == null ? '' : String(value);
    const field = createFormField(el, path.map(displayLabel).join(' · '), path.join('.'), {
      tag,
      type,
      value: controlValue,
      required: ['id', 'titulo', 'questoesPorSimulado', 'alternativasPorQuestao'].includes(key),
      readonly,
      min: type === 'number' ? '0' : undefined,
      step: type === 'number' && Number.isInteger(value) ? '1' : 'any',
      placeholder: isArray ? 'JSON válido' : ''
    });
    const control = field.children[1];
    if (tag === 'textarea') control.value = controlValue;
    if (readonly) control.setAttribute('aria-readonly', 'true');
    control.addEventListener('input', updateDirtyState);
    control.addEventListener('change', updateDirtyState);
    controls.push({ path, initialValue: value, control });
    form.append(field);
  });

  form.append(saveButton, status);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity() || saveButton.disabled) return;
    saveButton.disabled = true;
    status.textContent = 'Salvando informações do curso…';
    try {
      const nextConfig = readConfig();
      const result = await saveCourseConfiguration(courseApiUrl, { configuracao: nextConfig });
      Object.keys(config).forEach((key) => { delete config[key]; });
      Object.assign(config, result.configuracao);
      savedConfig = structuredClone(result.configuracao);
      controls.forEach(({ path, initialValue }, index) => {
        controls[index].initialValue = valueAtPath(savedConfig, path);
      });
      status.textContent = 'Informações do curso salvas.';
      updateDirtyState();
    } catch (error) {
      status.textContent = `Não foi possível salvar as informações do curso: ${error.message || error}`;
      saveButton.disabled = false;
    }
  });

  return el('details', { class: 'summary-block summary-disclosure course-info-disclosure' },
    el('summary', { class: 'section-title', text: 'Informações do curso' }),
    el('div', { class: 'config-disclosure-content' },
      el('p', {
        class: 'section-note',
        text: 'Edite os metadados e parâmetros do curso. O identificador é fixo para preservar os arquivos e o histórico.'
      }),
      form));
}
