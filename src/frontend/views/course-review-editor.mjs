'use strict';

import { createCourseId, validateStyleCards } from '../models/course-model.mjs';
import {
  displayLabel,
  displayPathLabel,
  flattenConfig,
  isRecord,
  NUMERIC_FIELDS,
  readDomains,
  REQUIRED_CONFIG_FIELDS,
  serializeDomains,
  setAtPath
} from './course-creation-fields.mjs';

export function createCourseReviewEditor({ el, field, catalogCourseIds, onDraftChange }) {
  const element = el('div', { class: 'course-review-editor', hidden: true });
  let importedConfig = null;
  let domainsInput;
  let domainsField;
  let styleCards;
  let styleSection;
  let styleTotal;
  let styleCardIndex = 0;
  let configControls = [];
  let generatedIdControl;

  function updateStyleTotal() {
    const cards = [...styleCards.querySelectorAll('.style-card')].map((card) => ({
      descricao: card.querySelector('[data-style-description]').value.trim(),
      percentual: Number(card.querySelector('[data-style-percentage]').value)
    }));
    const validation = validateStyleCards(cards);
    styleTotal.textContent = `Total: ${Number(validation.total.toFixed(1))}%${validation.valid ? ' · composição válida' : ' · ajuste para somar 100%'}`;
    styleTotal.classList.toggle('is-valid', validation.valid);
    styleTotal.classList.toggle('is-invalid', !validation.valid);
    if (styleSection) styleSection.classList.toggle('is-missing', !validation.valid);
  }

  function cutoffHasDetails() {
    return configControls.some(({ path, control }) =>
      path[0] === 'notaCorte' && control.value.trim() !== '');
  }

  function isRequiredConfigField(path) {
    const key = path.at(-1);
    return REQUIRED_CONFIG_FIELDS.has(key)
      || (path[0] === 'notaCorte' && ['valor', 'escala'].includes(key) && cutoffHasDetails());
  }

  function updateValidation() {
    const missing = [];
    configControls.forEach(({ path, control, fieldControl }) => {
      const key = path.at(-1);
      const required = isRequiredConfigField(path);
      const value = typeof control.value === 'string' ? control.value.trim() : control.value;
      const isMissing = required && (value === '' || value === null || value === undefined);
      control.required = required;
      if (path[0] === 'notaCorte') {
        fieldControl.children[0].textContent = `${displayPathLabel(path)}${required ? '' : ' (opcional)'}`;
      }
      fieldControl.classList.toggle('is-missing', isMissing);
      control.setAttribute('aria-invalid', String(isMissing));
      if (isMissing) missing.push(displayLabel(key));
    });

    const domainValidation = domainsInput ? readDomains(domainsInput.value) : { errors: [] };
    if (domainsField) {
      const domainsMissing = domainValidation.errors.length > 0;
      domainsField.classList.toggle('is-missing', domainsMissing);
      domainsInput.setAttribute('aria-invalid', String(domainsMissing));
      if (domainsMissing) missing.push('Domínios e pesos');
    }

    if (styleSection) {
      const stylesValidation = validateStyleCards([...styleCards.querySelectorAll('.style-card')].map((card) => ({
        descricao: card.querySelector('[data-style-description]').value.trim(),
        percentual: Number(card.querySelector('[data-style-percentage]').value)
      })));
      styleSection.classList.toggle('is-missing', !stylesValidation.valid);
      if (!stylesValidation.valid) missing.push('Tipos e estilos de questão');
    }

    return [...new Set(missing)];
  }

  function scrollToFirstInvalid() {
    const firstMissing = configControls.find(({ path, control }) =>
      isRequiredConfigField(path) && !control.value.trim());
    if (firstMissing) {
      firstMissing.fieldControl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      firstMissing.control.focus();
      return;
    }
    if (readDomains(domainsInput.value).errors.length) {
      domainsField.scrollIntoView({ behavior: 'smooth', block: 'center' });
      domainsInput.focus();
      return;
    }
    const styles = [...styleCards.querySelectorAll('.style-card')];
    if (!validateStyleCards(styles.map((card) => ({
      descricao: card.querySelector('[data-style-description]').value.trim(),
      percentual: Number(card.querySelector('[data-style-percentage]').value)
    }))).valid) {
      styleSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
      styleCards.querySelector('[data-style-description]').focus();
    }
  }

  function addStyleCard({ descricao = '', percentual = styleCardIndex ? 0 : 100 } = {}) {
    const index = styleCardIndex++;
    const description = el('input', {
      class: 'form-control',
      type: 'text',
      required: true,
      placeholder: 'Ex.: Questões situacionais com análise de caso',
      'data-style-description': ''
    });
    description.value = descricao;
    const percentage = el('input', {
      class: 'form-control',
      type: 'number',
      min: '0',
      max: '100',
      step: '0.1',
      required: true,
      'aria-label': 'Percentual deste estilo',
      'data-style-percentage': ''
    });
    percentage.value = String(percentual);
    const card = el('article', { class: 'style-card' },
      el('label', { class: 'form-field' },
        el('span', { text: `Descrição do estilo ${index + 1}` }),
        description),
      el('label', { class: 'form-field style-percent-field' },
        el('span', { text: 'Percentual' }),
        el('span', { class: 'style-percent-control' }, percentage, el('span', { text: '%' }))),
      el('button', {
        type: 'button',
        class: 'link-btn',
        text: 'Remover',
        'aria-label': `Remover estilo ${index + 1}`,
        onclick: () => {
          card.remove();
          updateStyleTotal();
          updateValidation();
          onDraftChange();
        }
      }));
    styleCards.append(card);
    return card;
  }

  function render(config, domains) {
    importedConfig = structuredClone(config);
    configControls = [];
    generatedIdControl = null;
    styleCardIndex = 0;
    const configurationFields = el('div', { class: 'course-form-grid' });
    styleCards = el('div', {
      class: 'style-card-list',
      'aria-label': 'Tipos e estilos de questão'
    });
    styleTotal = el('p', { class: 'style-total', role: 'status', 'aria-live': 'polite' });
    const styles = Array.isArray(config.tiposQuestoes) ? config.tiposQuestoes : [];
    if (styles.length) styles.forEach((style) => addStyleCard(style));
    else addStyleCard({ descricao: '', percentual: 100 });
    styleSection = el('section', { class: 'style-section' },
      el('h4', { text: 'Tipos e estilos de questão' }),
      el('p', { class: 'section-note', text: 'A soma dos percentuais precisa ser 100%.' }),
      styleCards,
      el('div', { class: 'toolbar' },
        el('button', {
          type: 'button',
          class: 'btn',
          text: 'Adicionar estilo',
          onclick: () => {
            addStyleCard({ percentual: 0 });
            updateStyleTotal();
            updateValidation();
            onDraftChange();
          }
        })),
      styleTotal);
    styleCards.addEventListener('input', updateStyleTotal);
    styleCards.addEventListener('input', onDraftChange);
    styleCards.addEventListener('input', updateValidation);
    styleCards.addEventListener('change', updateValidation);
    updateStyleTotal();

    flattenConfig(config).forEach(({ path, key, value }) => {
      if (key === 'tiposQuestoes') return;
      const readonly = key === 'id';
      const isBoolean = typeof value === 'boolean';
      const isArray = Array.isArray(value);
      const isNumeric = typeof value === 'number' || NUMERIC_FIELDS.has(key);
      const isLongText = typeof value === 'string' &&
        (value.length > 100 || [
          'contextoEstudo', 'conteudoProgramatico', 'fontesAutorizadas',
          'conteudosEvitar', 'editalTexto', 'perfilCandidato'
        ].includes(key));
      const tag = isArray || isLongText ? 'textarea' : 'input';
      const controlValue = isArray
        ? JSON.stringify(value, null, 2)
        : value == null ? '' : String(value);
      const cutoffHasData = isRecord(config.notaCorte) && [
        config.notaCorte.valor,
        config.notaCorte.escala,
        config.notaCorte.valorMinimo,
        config.notaCorte.descricao
      ].some((cutoffValue) => cutoffValue !== null && cutoffValue !== undefined
        && String(cutoffValue).trim() !== '');
      const cutoffRequired = path[0] === 'notaCorte' && cutoffHasData
        && ['valor', 'escala'].includes(key);
      const required = key === 'id' || key === 'titulo'
        || REQUIRED_CONFIG_FIELDS.has(key) || cutoffRequired;
      const label = displayPathLabel(path);
      const fieldControl = isBoolean
        ? el('label', { class: 'form-field' },
          el('span', { text: label }),
          el('input', {
            class: 'form-control',
            type: 'checkbox',
            checked: value,
            'data-field': path.join('.')
          }))
        : field(label, path.join('.'), {
          tag,
          type: isNumeric ? 'number' : 'text',
          value: controlValue,
          required,
          readonly,
          min: isNumeric ? '0' : undefined,
          step: isNumeric && Number.isInteger(value) ? '1' : 'any',
          placeholder: isArray ? 'JSON válido' : ''
        });
      const control = fieldControl.children[1];
      if (tag === 'textarea') control.value = controlValue;
      if (isBoolean) control.checked = value;
      if (readonly) control.setAttribute('aria-readonly', 'true');
      if (key === 'titulo') {
        control.addEventListener('input', () => {
          generatedIdControl.value = createCourseId(control.value, catalogCourseIds);
        });
      }
      const handleDraftChange = () => {
        updateValidation();
        onDraftChange();
      };
      control.addEventListener('input', handleDraftChange);
      control.addEventListener('change', handleDraftChange);
      if (key === 'id') generatedIdControl = control;
      configControls.push({ path, initialValue: value, control, fieldControl });
      configurationFields.append(fieldControl);
    });

    domainsInput = el('textarea', {
      class: 'form-control',
      rows: '6',
      required: true,
      'aria-label': 'Domínios e pesos do curso',
      placeholder: '1 | Conhecimentos gerais | 60\n2 | Conhecimentos específicos | 40'
    });
    domainsInput.value = serializeDomains(domains);
    const handleDomainChange = () => {
      updateValidation();
      onDraftChange();
    };
    domainsInput.addEventListener('input', handleDomainChange);
    domainsInput.addEventListener('change', handleDomainChange);
    domainsField = el('label', { class: 'form-field' },
      el('span', { text: 'Domínios e pesos (chave | nome | percentual)' }),
      domainsInput);
    const editorDetails = el('details', {
      class: 'hist-box config-disclosure',
      open: true
    },
    el('summary', { class: 'section-title', text: 'Dados gerais do curso' }),
    el('div', { class: 'config-disclosure-content' },
      configurationFields,
      styleSection));
    const domainsDetails = el('details', {
      class: 'hist-box config-disclosure',
      open: true
    },
    el('summary', { class: 'section-title', text: 'Domínios e pesos' }),
    el('div', { class: 'config-disclosure-content' }, domainsField));
    element.replaceChildren(editorDetails, domainsDetails);
    element.hidden = false;
    updateStyleTotal();
    updateValidation();
  }

  function buildCourseConfig() {
    const config = structuredClone(importedConfig);
    for (const { path, initialValue, control } of configControls) {
      let value;
      if (typeof initialValue === 'boolean') {
        value = control.checked;
      } else if (Array.isArray(initialValue)) {
        try {
          value = JSON.parse(control.value);
          if (!Array.isArray(value)) throw new Error('O valor deve ser uma lista JSON.');
        } catch (error) {
          throw new Error(`${displayLabel(path.at(-1))}: ${error.message}`);
        }
      } else if (typeof initialValue === 'number' || NUMERIC_FIELDS.has(path.at(-1))) {
        value = control.value.trim() ? Number(control.value) : null;
        if (value !== null && !Number.isFinite(value)) {
          throw new Error(`${displayLabel(path.at(-1))} precisa ser um número válido.`);
        }
      } else if (initialValue === null) {
        value = control.value.trim() || null;
      } else {
        value = control.value.trim();
      }
      setAtPath(config, path, value);
    }
    config.id = createCourseId(config.titulo, catalogCourseIds);
    config.tiposQuestoes = [...styleCards.querySelectorAll('.style-card')].map((card) => ({
      descricao: card.querySelector('[data-style-description]').value.trim(),
      percentual: Number(card.querySelector('[data-style-percentage]').value)
    }));
    if (isRecord(config.notaCorte)) {
      const cut = config.notaCorte;
      const hasDetails = [cut.valor, cut.escala, cut.valorMinimo, cut.descricao]
        .some((value) => value !== null && value !== undefined && String(value).trim() !== '');
      if (!hasDetails) delete config.notaCorte;
    }
    return config;
  }

  function validateDraft() {
    const config = buildCourseConfig();
    if (!config.titulo?.trim() || !config.nomeProva?.trim()) {
      throw new Error('Informe o título do curso e o nome da prova.');
    }
    if (!config.banca?.trim() || !config.tipoProva?.trim() || !config.idioma?.trim() || !config.dificuldade?.trim()
      || !config.preferenciaRespostas?.trim()) {
      throw new Error('Preencha tipo de prova, idioma, dificuldade e preferência de respostas.');
    }
    if (!Number.isInteger(config.questoesPorSimulado) || config.questoesPorSimulado < 1) {
      throw new Error('Questões por simulado deve ser um inteiro positivo.');
    }
    if (!Number.isInteger(config.alternativasPorQuestao) || config.alternativasPorQuestao < 2) {
      throw new Error('Alternativas por questão deve ser um inteiro igual ou maior que 2.');
    }
    if (config.notaCorte && !isRecord(config.notaCorte)) {
      throw new Error('Nota de corte deve ser um objeto com valor e escala.');
    }
    if (isRecord(config.notaCorte)) {
      const hasValue = config.notaCorte.valor !== null && config.notaCorte.valor !== '';
      const hasScale = config.notaCorte.escala !== null && config.notaCorte.escala !== '';
      const hasDetails = [
        config.notaCorte.valor,
        config.notaCorte.escala,
        config.notaCorte.valorMinimo,
        config.notaCorte.descricao
      ].some((value) => value !== null && value !== undefined && String(value).trim() !== '');
      if (hasDetails && (!hasValue || !hasScale)) {
        throw new Error('Para incluir nota de corte, preencha tanto o valor quanto a escala.');
      }
    }
    const domainResult = readDomains(domainsInput.value);
    if (domainResult.errors.length) throw new Error(domainResult.errors.join(' '));
    const styleValidation = validateStyleCards(config.tiposQuestoes);
    if (!styleValidation.valid) throw new Error(styleValidation.errors.join(' '));
    return { config, domains: domainResult.domains };
  }

  return {
    element,
    render,
    updateValidation,
    scrollToFirstInvalid,
    validateDraft
  };
}
