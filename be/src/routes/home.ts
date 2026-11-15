import type { FastifyPluginAsync } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { ok, send } from '../lib/response.js';
import { bountyInclude, toBounty, toUser } from '../lib/serializers.js';

const homeRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/home', async (_request, reply) => {
    const [activeBounties, successGroups, pendingClaims, latestBounties, topHunters] = await Promise.all([
      prisma.bounty.count({ where: { deletedAt: null } }),
      prisma.claim.groupBy({ by: ['hunterId'], where: { status: 'success' } }),
      prisma.claim.count({ where: { status: 'pending' } }),
      prisma.bounty.findMany({ where: { deletedAt: null, isClaimed: false }, orderBy: { createdAt: 'desc' }, take: 3, include: bountyInclude }),
      prisma.user.findMany({ where: { claims: { some: { status: 'success' } } }, orderBy: { reward: 'desc' }, take: 3, include: { role: true } }),
    ]);
    return send(reply, ok('Data berhasil diambil', { stats: { active_bounties: activeBounties, total_hunters: successGroups.length, pending_claims: pendingClaims }, latest_bounties: latestBounties.map(toBounty), top_hunters: topHunters.map(toUser) }));
  });
};

export default homeRoutes;
