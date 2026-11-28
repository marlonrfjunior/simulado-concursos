'use strict';

const MAX_EDITAL_BYTES = 12 * 1024 * 1024;
const MAX_EDITAL_CHARS = 12000;

function inputError(message, status) {
  return Object.assign(new Error(message), { status });
}

function decodeBase64(contentBase64) {
  if (
    typeof contentBase64 !== 'string'
    || !contentBase64
    || contentBase64.length % 4 !== 0
    || !/^[A-Za-z0-9+/]*={0,2}$/.test(contentBase64)
  ) {
    throw inputError('O conteúdo do arquivo está vazio ou inválido.', 400);
  }

  const bytes = Buffer.from(contentBase64, 'base64');
  if (bytes.toString('base64') !== contentBase64) {
    throw inputError('O conteúdo do arquivo está codificado incorretamente.', 400);
  }
  if (bytes.length > MAX_EDITAL_BYTES) {
    throw inputError('O edital excede o limite de 12 MB.', 413);
  }
  return bytes;
}

function normalizeText(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractEditalText(filename, contentBase64) {
  if (typeof filename !== 'string' || !/\.txt$/i.test(filename)) {
    throw inputError('Envie o edital em formato TXT.', 415);
  }

  const bytes = decodeBase64(contentBase64);
  let extracted;
  try {
    extracted = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw inputError('O arquivo TXT não contém texto UTF-8 válido.', 422);
  }

  if (extracted.includes('\u0000')) {
    throw inputError('O arquivo TXT contém dados inválidos.', 422);
  }

  const normalized = normalizeText(extracted);
  if (!normalized) {
    throw inputError('Nenhum texto foi encontrado no arquivo TXT.', 422);
  }

  const text = normalized.slice(0, MAX_EDITAL_CHARS);
  return {
    text,
    sourceCharacters: normalized.length,
    truncated: normalized.length > text.length
  };
}

module.exports = { extractEditalText, MAX_EDITAL_BYTES, MAX_EDITAL_CHARS };
