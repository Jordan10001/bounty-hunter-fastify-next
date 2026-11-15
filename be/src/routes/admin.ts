import type { FastifyPluginAsync } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { fail, ok, send } from '../lib/response.js';
import { idParam, pageInfo } from '../lib/request.js';
import { bountyInclude, toBounty } from '../lib/serializers.js';
import { removeUpload } from '../lib/uploads.js';
import { adminOnly, authenticate } from '../plugins/auth.js';

const adminRoutes: FastifyPluginAsync = async (app) => {
  const requireAuth = (request: any, reply: any) => authenticate(app, request, reply);
  const requireAdmin = [requireAuth, adminOnly];

  app.get('/api/admin/bounties', { preHandler: requireAdmin }, async (request, reply) => {
    const query = request.query as any, page = Math.max(1, Number(query.page) || 1), perPage = 9;
    const search = String(query.search ?? '').trim();
    const where = search ? { OR: [{ title: { contains: search } }, { name: { contains: search } }] } : {};
    const [total, rows] = await Promise.all([prisma.bounty.count({ where }), prisma.bounty.findMany({ where, include: bountyInclude, orderBy: { createdAt: 'desc' }, skip: (page - 1) * perPage, take: perPage })]);
    return send(reply, ok('Data berhasil diambil', pageInfo(page, perPage, total, rows.map(toBounty), request)));
  });

  app.delete('/api/admin/bounties/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = idParam(request);
    if (!id) return send(reply, fail('Bounty tidak ditemukan', 404));
    const bounty = await prisma.bounty.findUnique({ where: { id } });
    if (!bounty) return send(reply, fail('Bounty tidak ditemukan', 404));
    await prisma.$transaction(async (tx) => {
      await tx.claim.deleteMany({ where: { bountyId: id } });
      await tx.bounty.delete({ where: { id } });
    });
    await removeUpload(bounty.image);
    return send(reply, ok('Bounty berhasil dihapus permanen!'));
  });
};

export default adminRoutes;
