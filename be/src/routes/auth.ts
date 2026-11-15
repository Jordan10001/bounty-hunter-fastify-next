import bcrypt from 'bcryptjs';
import type { FastifyPluginAsync } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { fail, ok, send } from '../lib/response.js';
import type { AuthRequest } from '../lib/request.js';
import { toUser } from '../lib/serializers.js';
import { authenticate, cookieName, issueToken, setSession } from '../plugins/auth.js';

const authRoutes: FastifyPluginAsync = async (app) => {
  app.post('/api/register', async (request, reply) => {
    const body = request.body as any;
    if (!body?.name || !body?.email || !body?.password || String(body.password).length < 8 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email))) {
      return send(reply, fail('Data registrasi tidak valid', 422, { password: ['Password minimal 8 karakter'], email: ['Email wajib valid'] }));
    }
    const exists = await prisma.user.findFirst({ where: { OR: [{ email: String(body.email) }, { name: String(body.name) }] } });
    if (exists) return send(reply, fail('Email atau username sudah digunakan', 422));
    const role = await prisma.role.findUnique({ where: { name: 'user' } });
    if (!role) return send(reply, fail('Role user belum tersedia. Jalankan seed.', 500));
    const user = await prisma.user.create({ data: { name: String(body.name), email: String(body.email), password: await bcrypt.hash(String(body.password), 12), roleId: role.id, role: undefined } as any, include: { role: true } });
    setSession(app, reply, user);
    return send(reply, ok('Pendaftaran berhasil', { user: toUser(user) }, 201));
  });

  app.post('/api/login', async (request, reply) => {
    const body = request.body as any;
    if (!body?.login || !body?.password) return send(reply, fail('The login field is required.', 422, { login: ['The login field is required.'], password: ['The password field is required.'] }));
    const login = String(body.login);
    const user = await prisma.user.findFirst({ where: login.includes('@') ? { email: login } : { name: login }, include: { role: true } });
    if (!user || !await bcrypt.compare(String(body.password), user.password)) return send(reply, fail('Unauthorized', 401));
    const token = await issueToken(user.id);
    setSession(app, reply, user);
    return send(reply, ok('Login berhasil', { token, user: toUser(user) }));
  });

  app.post('/api/logout', { preHandler: (request, reply) => authenticate(app, request, reply) }, async (request, reply) => {
    const auth = request.headers.authorization;
    if (auth?.startsWith('Bearer ')) {
      const id = Number(auth.slice(7).split('|', 1)[0]);
      if (Number.isInteger(id)) await prisma.personalAccessToken.deleteMany({ where: { id, tokenableId: (request as AuthRequest).user.id } });
    }
    reply.clearCookie(cookieName, { path: '/' });
    return send(reply, ok('Logout berhasil'));
  });
};

export default authRoutes;
