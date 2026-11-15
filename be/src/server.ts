import 'dotenv/config';
import Fastify from 'fastify';
import { mkdir } from 'node:fs/promises';
import { prisma } from './lib/prisma.js';
import { uploadDir } from './lib/uploads.js';
import { fail, send } from './lib/response.js';
import { registerPlugins } from './plugins/register.js';
import routes from './routes/index.js';

const app = Fastify({ logger: true, bodyLimit: 3 * 1024 * 1024 });

await mkdir(uploadDir, { recursive: true });
await registerPlugins(app);
await app.register(routes);

app.setErrorHandler((error, _request, reply) => {
  app.log.error(error);
  const errorMessage = error instanceof Error ? error.message : String(error);
  if (errorMessage.includes('File too large')) return send(reply, fail('Ukuran foto maksimal 2MB', 422));
  return send(reply, fail('Terjadi kesalahan pada server', 500));
});

app.addHook('onClose', async () => prisma.$disconnect());

const port = Number(process.env.PORT ?? 4000);
await app.listen({ port, host: process.env.HOST ?? '0.0.0.0' });
