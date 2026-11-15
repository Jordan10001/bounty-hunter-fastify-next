import type { FastifyPluginAsync } from 'fastify';
import { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { fail, ok, send } from '../lib/response.js';
import { AuthRequest, idParam, pageInfo } from '../lib/request.js';
import { bountyInclude, toBounty } from '../lib/serializers.js';
import { bountyInput, removeUpload } from '../lib/uploads.js';
import { authenticate } from '../plugins/auth.js';

const bountiesRoutes: FastifyPluginAsync = async (app) => {
  const requireAuth = (request: any, reply: any) => authenticate(app, request, reply);

  app.get('/api/bounties', { preHandler: requireAuth }, async (request, reply) => {
    const query = request.query as any;
    const page = Math.max(1, Number(query.page) || 1), perPage = 10;
    const authUser = (request as AuthRequest).user;
    const search = String(query.search ?? '').trim();
    const where: Prisma.BountyWhereInput = { deletedAt: null, isClaimed: false, userId: { not: authUser.id } };
    if (search) where.OR = [{ title: { contains: search } }, { name: { contains: search } }];
    const [total, rows] = await Promise.all([prisma.bounty.count({ where }), prisma.bounty.findMany({ where, include: bountyInclude, orderBy: { createdAt: 'desc' }, skip: (page - 1) * perPage, take: perPage })]);
    return send(reply, ok('Data berhasil diambil', pageInfo(page, perPage, total, rows.map(toBounty), request)));
  });

  app.get('/api/my/bounties', { preHandler: requireAuth }, async (request, reply) => {
    const rows = await prisma.bounty.findMany({ where: { userId: (request as AuthRequest).user.id, deletedAt: null }, orderBy: { createdAt: 'desc' } });
    return send(reply, ok('Data berhasil diambil', rows.map(toBounty)));
  });

  app.post('/api/bounties', { preHandler: requireAuth }, async (request, reply) => {
    if ((request as AuthRequest).user.role === 'admin') return send(reply, fail('Admin tidak diizinkan membuat bounty.', 403));
    try {
      const data = await bountyInput(request);
      const bounty = await prisma.bounty.create({ data: { ...data, userId: (request as AuthRequest).user.id }, include: bountyInclude });
      return send(reply, ok('Bounty berhasil dibuat!', toBounty(bounty), 201));
    } catch (error) { return send(reply, fail(error instanceof Error ? error.message : String(error), 422)); }
  });

  app.get('/api/bounties/:id', { preHandler: requireAuth }, async (request, reply) => {
    const id = idParam(request);
    if (!id) return send(reply, fail('Bounty tidak ditemukan', 404));
    const bounty = await prisma.bounty.findFirst({ where: { id, deletedAt: null }, include: bountyInclude });
    if (!bounty) return send(reply, fail('Bounty tidak ditemukan', 404));
    return send(reply, ok('Data berhasil diambil', toBounty(bounty)));
  });

  app.patch('/api/bounties/:id', { preHandler: requireAuth }, async (request, reply) => {
    const id = idParam(request), user = (request as AuthRequest).user;
    if (!id) return send(reply, fail('Bounty tidak ditemukan', 404));
    const existing = await prisma.bounty.findFirst({ where: { id, deletedAt: null } });
    if (!existing) return send(reply, fail('Bounty tidak ditemukan', 404));
    if (user.role !== 'admin' && existing.userId !== user.id) return send(reply, fail('Forbidden', 403));
    try {
      const data = await bountyInput(request, existing);
      const bounty = await prisma.bounty.update({ where: { id }, data, include: bountyInclude });
      if (existing.image !== data.image) await removeUpload(existing.image);
      return send(reply, ok('Bounty berhasil diperbarui!', toBounty(bounty)));
    } catch (error) { return send(reply, fail(error instanceof Error ? error.message : String(error), 422)); }
  });

  app.delete('/api/bounties/:id', { preHandler: requireAuth }, async (request, reply) => {
    const id = idParam(request), user = (request as AuthRequest).user;
    if (!id) return send(reply, fail('Bounty tidak ditemukan', 404));
    const bounty = await prisma.bounty.findFirst({ where: { id, deletedAt: null } });
    if (!bounty) return send(reply, fail('Bounty tidak ditemukan', 404));
    if (user.role !== 'admin' && bounty.userId !== user.id) return send(reply, fail('Forbidden', 403));
    await prisma.bounty.update({ where: { id }, data: { deletedAt: new Date() } });
    await removeUpload(bounty.image);
    return send(reply, ok('Bounty berhasil dihapus!'));
  });

  app.post('/api/bounties/:id/claim', { preHandler: requireAuth }, async (request, reply) => {
    const id = idParam(request), user = (request as AuthRequest).user;
    if (!id) return send(reply, fail('Bounty tidak ditemukan.', 404));
    if (user.role === 'admin') return send(reply, fail('Admin tidak diizinkan untuk melakukan klaim bounty.', 403));
    try {
      await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const changed = await tx.bounty.updateMany({ where: { id, userId: { not: user.id }, isClaimed: false, deletedAt: null }, data: { isClaimed: true } });
        if (!changed.count) throw new Error('CLAIM_UNAVAILABLE');
        await tx.claim.create({ data: { bountyId: id, hunterId: user.id, status: 'pending' } });
      });
      return send(reply, ok('Bounty berhasil diklaim!', null, 201));
    } catch {
      const found = await prisma.bounty.findFirst({ where: { id, deletedAt: null } });
      if (!found) return send(reply, fail('Bounty tidak ditemukan.', 404));
      if (found.userId === user.id) return send(reply, fail('Tidak bisa klaim bounty milik sendiri.', 403));
      return send(reply, fail('Bounty sudah diklaim orang lain.', 422));
    }
  });
};

export default bountiesRoutes;
