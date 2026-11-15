import bcrypt from 'bcryptjs';
import type { FastifyPluginAsync } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { fail, ok, send } from '../lib/response.js';
import { toUser } from '../lib/serializers.js';
import type { AuthRequest } from '../lib/request.js';
import { authenticate } from '../plugins/auth.js';

const profileRoutes: FastifyPluginAsync = async (app) => {
  const requireAuth = (request: any, reply: any) => authenticate(app, request, reply);

  app.get('/api/profile', { preHandler: requireAuth }, async (request, reply) => {
    const user = await prisma.user.findUnique({ where: { id: (request as AuthRequest).user.id }, include: { role: true } });
    return send(reply, ok('Data berhasil diambil', toUser(user)));
  });

  app.patch('/api/profile', { preHandler: requireAuth }, async (request, reply) => {
    const body = request.body as any;
    const userId = (request as AuthRequest).user.id;
    const data: any = {};
    if (body?.name) data.name = String(body.name);
    if (body?.email) data.email = String(body.email);
    try {
      const user = await prisma.user.update({ where: { id: userId }, data, include: { role: true } });
      return send(reply, ok('Profil berhasil diperbarui', toUser(user)));
    } catch { return send(reply, fail('Email atau username sudah digunakan', 422)); }
  });

  app.put('/api/profile/password', { preHandler: requireAuth }, async (request, reply) => {
    const body = request.body as any;
    const user = await prisma.user.findUnique({ where: { id: (request as AuthRequest).user.id } });
    if (!user || !await bcrypt.compare(String(body?.current_password ?? ''), user.password)) return send(reply, fail('Password saat ini salah.', 422));
    if (String(body?.new_password ?? '').length < 8) return send(reply, fail('Password baru minimal 8 karakter.', 422));
    await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(String(body.new_password), 12) } });
    return send(reply, ok('Password berhasil diperbarui!'));
  });
};

export default profileRoutes;
