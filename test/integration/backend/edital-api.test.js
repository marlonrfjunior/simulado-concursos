'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createServer } = require('../../../src/backend/server');
const { ensureCourseStore } = require('../../../src/backend/models/course-store');

test('integration: extrai edital local via API e propaga erros de leitura', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'simulado-edital-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const { coursesDir } = await ensureCourseStore(root);
  const server = await createServer(coursesDir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const url = `http://127.0.0.1:${server.address().port}/api/edital/extract`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: 'edital.txt',
      contentBase64: Buffer.from('Conteúdo programático\\nDireito Administrativo').toString('base64')
    })
  });
  assert.equal(response.status, 200);
  const extracted = await response.json();
  assert.match(extracted.text, /Direito Administrativo/);
  assert.equal(extracted.truncated, false);

  const unsupported = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: 'edital.docx', contentBase64: Buffer.from('x').toString('base64') })
  });
  assert.equal(unsupported.status, 415);
  assert.match((await unsupported.json()).error, /formato TXT/);
});
