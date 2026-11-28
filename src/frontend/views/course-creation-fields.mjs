'use strict';

export const COURSE_FIELDS = {
  id: 'Identificador do curso',
  titulo: 'Título do curso',
  nomeProva: 'Nome da prova',
  descricao: 'Descrição curta',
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
  perfilCandidato: 'Perfil do candidato',
  editalTexto: 'Texto do edital'
};

export const NUMERIC_FIELDS = new Set([
  'questoesPorSimulado',
  'alternativasPorQuestao',
  'valor',
  'escala',
  'valorMinimo',
  'tempoProvaMinutos',
  'taxaExameUSD',
  'validadeCertificacaoMeses'
]);

export const REQUIRED_CONFIG_FIELDS = new Set([
  'nomeProva',
  'banca',
  'tipoProva',
  'idioma',
  'dificuldade',
  'questoesPorSimulado',
  'alternativasPorQuestao',
  'preferenciaRespostas'
]);

export function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function displayPathLabel(path) {
  if (path[0] === 'notaCorte' && path[1] === 'descricao') {
    return 'Nota de corte · Unidade e condições';
  }
  return path.map(displayLabel).join(' · ');
}

export function displayLabel(key) {
  return COURSE_FIELDS[key] || key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (letter) => letter.toLocaleUpperCase('pt-BR'));
}

export function flattenConfig(value, path = []) {
  return Object.entries(value).flatMap(([key, child]) => {
    const childPath = [...path, key];
    return isRecord(child)
      ? flattenConfig(child, childPath)
      : [{ path: childPath, key, value: child }];
  });
}

export function setAtPath(object, path, value) {
  let target = object;
  for (const key of path.slice(0, -1)) {
    if (!isRecord(target[key])) target[key] = {};
    target = target[key];
  }
  target[path.at(-1)] = value;
}

export function readDomains(text) {
  const rows = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const domains = {};
  const errors = [];
  rows.forEach((line, index) => {
    const [key, name, rawWeight, ...extra] = line.split('|').map((part) => part.trim());
    const weightText = rawWeight?.replace(/%$/, '').trim();
    const weight = Number(weightText);
    if (!key || !/^[1-9]\d*$/.test(key) || !name || !weightText || !Number.isFinite(weight)
      || weight < 0 || weight > 100 || extra.length || Object.hasOwn(domains, key)) {
      errors.push(`Domínio na linha ${index + 1}: use “chave numérica | nome | peso percentual” sem repetir chaves.`);
      return;
    }
    domains[key] = { nome: name, peso: weight };
  });
  if (!rows.length) errors.push('Informe pelo menos um domínio.');
  else if (!errors.length) {
    const total = Object.values(domains).reduce((sum, domain) => sum + domain.peso, 0);
    if (Math.abs(total - 100) >= 0.001) {
      errors.push(`Os pesos dos domínios devem somar 100% (total atual: ${Number(total.toFixed(2))}%).`);
    }
  }
  return { domains, errors };
}

export function serializeDomains(domains) {
  return Object.entries(domains)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([key, domain]) => `${key} | ${domain.nome} | ${domain.peso}`)
    .join('\n');
}
