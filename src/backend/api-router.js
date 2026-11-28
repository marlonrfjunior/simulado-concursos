'use strict';

const { extractEditalText } = require('./models/edital');
const { courseIdFromPath, readBody, sendJson } = require('./http-utils');

async function handleApiRequest(request, response, pathname, courses) {
  if (pathname === '/api/edital/extract') {
    if (request.method !== 'POST') {
      response.writeHead(405, { Allow: 'POST' }).end('Method not allowed');
      return true;
    }
    const payload = JSON.parse(await readBody(request));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      sendJson(response, 400, { error: 'Envie o nome e o conteúdo do arquivo do edital.' });
      return true;
    }
    sendJson(response, 200, await extractEditalText(payload.filename, payload.contentBase64));
    return true;
  }

  if (pathname === '/api/courses' && request.method === 'GET') {
    sendJson(response, 200, await courses.list());
    return true;
  }

  if (pathname === '/api/courses' && request.method === 'POST') {
    const payload = JSON.parse(await readBody(request));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      sendJson(response, 400, { error: 'O corpo deve ser um objeto JSON com o banco de questões.' });
      return true;
    }
    const bank = payload?.bank || payload;
    const testPlan = payload?.bank ? (payload.testPlan || {}) : {};
    sendJson(response, 201, await courses.create(bank, testPlan));
    return true;
  }

  const courseMatch = pathname.match(/^\/api\/courses\/([^/]+)$/);
  if (courseMatch) {
    let courseId;
    try {
      courseId = decodeURIComponent(courseMatch[1]);
    } catch {
      sendJson(response, 400, { error: 'Identificador de curso inválido.' });
      return true;
    }
    if (request.method !== 'DELETE') {
      response.writeHead(405, { Allow: 'DELETE' }).end('Method not allowed');
      return true;
    }
    sendJson(response, 200, await courses.delete(courseId));
    return true;
  }

  const configurationMatch = pathname.match(/^\/api\/courses\/([^/]+)\/configuration$/);
  if (configurationMatch) {
    let courseId;
    try {
      courseId = decodeURIComponent(configurationMatch[1]);
    } catch {
      sendJson(response, 400, { error: 'Identificador de curso inválido.' });
      return true;
    }
    if (request.method !== 'PATCH') {
      response.writeHead(405, { Allow: 'PATCH' }).end('Method not allowed');
      return true;
    }
    const settings = JSON.parse(await readBody(request));
    const configuracao = await courses.updateGenerationSettings(courseId, settings);
    sendJson(response, 200, { configuracao });
    return true;
  }

  const deleteExamMatch = pathname.match(/^\/api\/courses\/([^/]+)\/exams\/([^/]+)$/);
  if (deleteExamMatch) {
    let courseId;
    try {
      courseId = decodeURIComponent(deleteExamMatch[1]);
    } catch {
      sendJson(response, 400, { error: 'Identificador de curso inválido.' });
      return true;
    }
    if (request.method !== 'DELETE') {
      response.writeHead(405, { Allow: 'DELETE' }).end('Method not allowed');
      return true;
    }
    const examNumber = Number(deleteExamMatch[2]);
    if (!Number.isSafeInteger(examNumber) || examNumber < 1) {
      sendJson(response, 400, { error: 'Número de simulado inválido.' });
      return true;
    }
    sendJson(response, 200, await courses.deleteExam(courseId, examNumber));
    return true;
  }

  const examsMatch = pathname.match(/^\/api\/courses\/([^/]+)\/exams$/);
  if (examsMatch) {
    let courseId;
    try {
      courseId = decodeURIComponent(examsMatch[1]);
    } catch {
      sendJson(response, 400, { error: 'Identificador de curso inválido.' });
      return true;
    }
    if (request.method !== 'POST') {
      response.writeHead(405, { Allow: 'POST' }).end('Method not allowed');
      return true;
    }
    const payload = JSON.parse(await readBody(request));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      sendJson(response, 400, { error: 'O corpo deve ser um objeto JSON com a lista de questões.' });
      return true;
    }
    const result = await courses.appendQuestions(courseId, payload.questoes, payload.testPlan || {});
    sendJson(response, 201, result);
    return true;
  }

  if (pathname.startsWith('/api/courses/')) {
    const resource = pathname.endsWith('/questions') ? 'questions' : 'answers';
    const courseId = courseIdFromPath(pathname, resource);
    if (courseId === null) {
      sendJson(response, 404, { error: 'Endpoint não encontrado.' });
      return true;
    }
    const { courseDir, bank } = await courses.read(courseId);
    if (resource === 'questions' && request.method === 'GET') {
      sendJson(response, 200, bank);
      return true;
    }
    if (resource === 'answers' && request.method === 'GET') {
      sendJson(response, 200, await courses.readAnswers(courseDir, courseId));
      return true;
    }
    if (resource === 'answers' && request.method === 'PUT') {
      const data = JSON.parse(await readBody(request));
      if (!courses.validateAnswers(data, bank.configuracao.id)) {
        sendJson(response, 400, { error: 'O histórico não corresponde ao formato ou identificador deste simulado.' });
        return true;
      }
      sendJson(response, 200, await courses.saveAnswers(courseId, data));
      return true;
    }
    response.writeHead(405, { Allow: resource === 'questions' ? 'GET' : 'GET, PUT' }).end('Method not allowed');
    return true;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(response, 404, { error: 'Endpoint não encontrado.' });
    return true;
  }
  return false;
}

module.exports = { handleApiRequest };
