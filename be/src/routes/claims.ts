import type { FastifyPluginAsync } from 'fastify';
import { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { fail, ok, send } from '../lib/response.js';
import { AuthRequest, idParam, pageInfo } from '../lib/request.js';
import { bountyInclude, toBounty, toClaim } from '../lib/serializers.js';
import { adminOnly, authenticate } from '../plugins/auth.js';

const claimsRoutes: FastifyPluginAsync = async (app) => {
  const requireAuth = (request: any, reply: any) => authenticate(app, request, reply);
  const requireAdmin = [requireAuth, adminOnly];

  app.get('/api/claims', { preHandler: requireAuth }, async (request, reply) => {
    const claims = await prisma.claim.findMany({ where: { hunterId: (request as AuthRequest).user.id }, orderBy: { createdAt: 'desc' }, include: { bounty: { include: bountyInclude } } });
    return send(reply, ok('Data berhasil diambil', claims.map(toClaim)));
  });

  app.get('/api/admin/claims', { preHandler: requireAdmin }, async (request, reply) => {
    const query = request.query as any, page = Math.max(1, Number(query.page) || 1), perPage = 15;
    const validStatuses = ['pending', 'success', 'failed'];
    if (query.status && query.status !== 'all' && !validStatuses.includes(query.status)) return send(reply, fail('Filter status tidak valid.', 422));
    const where: Prisma.ClaimWhereInput = query.status && query.status !== 'all' ? { status: query.status } : {};
    const [total, rows] = await Promise.all([prisma.claim.count({ where }), prisma.claim.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * perPage, take: perPage, include: { bounty: { include: bountyInclude }, hunter: { select: { id: true, name: true, email: true } } } })]);
    return send(reply, ok('Data berhasil diambil', pageInfo(page, perPage, total, rows.map(toClaim), request)));
  });

  app.post('/api/admin/claims/:id/approve', { preHandler: requireAdmin }, async (request, reply) => {
    const id = idParam(request);
    if (!id) return send(reply, fail('Klaim tidak ditemukan', 404));
    try {
      await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const claim = await tx.claim.findUnique({ where: { id }, include: { bounty: true } });
        if (!claim || claim.status !== 'pending') throw new Error('CLAIM_INVALID');
        const changed = await tx.claim.updateMany({ where: { id, status: 'pending' }, data: { status: 'success' } });
        if (!changed.count) throw new Error('CLAIM_INVALID');
        await tx.user.update({ where: { id: claim.hunterId }, data: { reward: { increment: claim.bounty.price } } });
      });
      return send(reply, ok('Klaim berhasil diapprove! Reward telah dikirim ke hunter.'));
    } catch { return send(reply, fail('Klaim tidak dapat diproses.', 422)); }
  });

  app.post('/api/admin/claims/:id/reject', { preHandler: requireAdmin }, async (request, reply) => {
    const id = idParam(request);
    if (!id) return send(reply, fail('Klaim tidak ditemukan', 404));
    try {
      await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const claim = await tx.claim.findUnique({ where: { id } });
        if (!claim || claim.status !== 'pending') throw new Error('CLAIM_INVALID');
        const changed = await tx.claim.updateMany({ where: { id, status: 'pending' }, data: { status: 'failed' } });
        if (!changed.count) throw new Error('CLAIM_INVALID');
        await tx.bounty.update({ where: { id: claim.bountyId }, data: { isClaimed: false } });
      });
      return send(reply, ok('Klaim berhasil direject. Bounty kembali tersedia.'));
    } catch { return send(reply, fail('Klaim tidak dapat diproses.', 422)); }
  });
};

export default claimsRoutes;
