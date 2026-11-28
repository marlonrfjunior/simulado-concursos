'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { extractEditalText, MAX_EDITAL_BYTES, MAX_EDITAL_CHARS } = require('../../../src/backend/models/edital');

test('extrai texto UTF-8 de TXT e limita o conteúdo para o prompt', async () => {
  const result = await extractEditalText('edital.txt', Buffer.from('EDITAL DE TESTE\r\n\n\nConteúdo').toString('base64'));
  assert.match(result.text, /EDITAL DE TESTE\n\nConteúdo/);
  assert.equal(result.truncated, false);

  const longText = 'a'.repeat(MAX_EDITAL_CHARS + 20);
  const truncated = await extractEditalText('edital.txt', Buffer.from(longText).toString('base64'));
  assert.equal(truncated.text.length, MAX_EDITAL_CHARS);
  assert.equal(truncated.sourceCharacters, longText.length);
  assert.equal(truncated.truncated, true);
});

test('rejeita formatos não TXT, dados inválidos, UTF-8 inválido e arquivos acima do limite', async () => {
  await assert.rejects(extractEditalText('edital.docx', Buffer.from('x').toString('base64')), {
    status: 415,
    message: 'Envie o edital em formato TXT.'
  });
  await assert.rejects(extractEditalText('edital.pdf', Buffer.from('%PDF-1.4').toString('base64')), { status: 415 });
  await assert.rejects(extractEditalText('edital.txt', ''), { status: 400 });
  await assert.rejects(extractEditalText('edital.txt', '%%%='), { status: 400 });
  await assert.rejects(extractEditalText('edital.txt', Buffer.from([0xff]).toString('base64')), { status: 422 });
  const oversized = Buffer.alloc(MAX_EDITAL_BYTES + 1).toString('base64');
  await assert.rejects(extractEditalText('edital.txt', oversized), { status: 413 });
  await assert.rejects(extractEditalText('edital.txt', Buffer.from(' \n ').toString('base64')), { status: 422 });
});
