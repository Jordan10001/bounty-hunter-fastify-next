import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import staticFiles from '@fastify/static';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance } from 'fastify';
import { uploadDir } from '../lib/uploads.js';

async function registerPlugins(app: FastifyInstance) {
  const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
  await app.register(cookie, { secret: process.env.COOKIE_SECRET ?? 'local-cookie-secret-change-me-please' });
  await app.register(cors, { origin: webOrigin.split(',').map((value) => value.trim()), credentials: true });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'local-development-secret-change-me' });
  await app.register(multipart, { limits: { fileSize: 2 * 1024 * 1024, files: 1 } });
  await app.register(staticFiles, { root: uploadDir, prefix: '/uploads/' });
  await app.register(swagger, { openapi: { info: { title: 'WFD Project API', version: '1.0.0' } } });
  await app.register(swaggerUi, { routePrefix: '/docs' });
}

export { registerPlugins };
