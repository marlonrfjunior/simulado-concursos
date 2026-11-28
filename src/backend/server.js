'use strict';

const http = require('node:http');
const path = require('node:path');
const { ensureCourseStore, listCourses } = require('./models/course-store');
const { createCourseController } = require('./controllers/course-controller');
const { handleApiRequest } = require('./api-router');
const { sendJson, serveStatic } = require('./http-utils');

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 4173;
const ROOT = path.resolve(__dirname, '../..');

async function createServer(coursesDir) {
  const courses = createCourseController(coursesDir);
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, `http://${HOST}:${PORT}`);
    try {
      if (await handleApiRequest(request, response, url.pathname, courses)) return;
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed');
        return;
      }
      await serveStatic(request, response, url.pathname);
    } catch (error) {
      if (response.headersSent || response.destroyed) return;
      const status = error.status || (error instanceof SyntaxError ? 400 : 500);
      sendJson(response, status, {
        error: error.message || 'Falha ao processar a solicitação.',
        ...(error.details ? { details: error.details.slice(0, 30) } : {})
      });
    }
  });
}

async function start() {
  const { coursesDir, migrated, warnings = [] } = await ensureRunnableCourseStore(ROOT);
  if (migrated) console.log('Simulado existente migrado para src/resources/courses; os JSON originais foram preservados.');
  warnings.forEach((warning) => console.warn(`Aviso: ${warning}`));
  const server = await createServer(coursesDir);
  server.listen(PORT, HOST, () => {
    console.log(`Catálogo de simulados disponível em http://${HOST}:${PORT}`);
  });
}

async function ensureRunnableCourseStore(root) {
  try {
    return await ensureCourseStore(root);
  } catch (error) {
    if (error.code !== 'LEGACY_BANK_INVALID') throw error;

    const coursesDir = path.join(root, 'src', 'resources', 'courses');
    const { courses } = await listCourses(coursesDir);
    if (!courses.length) throw error;
    return {
      coursesDir,
      migrated: false,
      warnings: [`${error.message}. O arquivo legado foi preservado; iniciando com os cursos válidos já instalados.`]
    };
  }
}

if (require.main === module) {
  start().catch((error) => {
    console.error(`Não foi possível iniciar o catálogo: ${error.message || error}`);
    process.exitCode = 1;
  });
}

module.exports = { createServer, ensureRunnableCourseStore, start };
