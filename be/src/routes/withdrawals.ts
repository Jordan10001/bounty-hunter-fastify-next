import type { FastifyPluginAsync } from 'fastify';
import { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { fail, ok, send } from '../lib/response.js';
import { AuthRequest } from '../lib/request.js';
import { asMoney, toWithdrawal } from '../lib/serializers.js';
import { authenticate } from '../plugins/auth.js';

const withdrawalsRoutes: FastifyPluginAsync = async (app) => {
  const requireAuth = (request: any, reply: any) => authenticate(app, request, reply);

  app.get('/api/withdrawals', { preHandler: requireAuth }, async (request, reply) => {
    const rows = await prisma.withdrawal.findMany({ where: { userId: (request as AuthRequest).user.id }, orderBy: { createdAt: 'desc' } });
    return send(reply, ok('Data berhasil diambil', rows.map(toWithdrawal)));
  });

  app.post('/api/withdrawals', { preHandler: requireAuth }, async (request, reply) => {
    if ((request as AuthRequest).user.role === 'admin') return send(reply, fail('Admin tidak dapat mengajukan penarikan.', 403));
    const amount = asMoney((request.body as any)?.amount), userId = (request as AuthRequest).user.id;
    if (amount.lessThan(10000)) return send(reply, fail('Minimal penarikan adalah Rp 10.000.', 422));
    const tax = amount.mul(0.1).toDecimalPlaces(2), net = amount.sub(tax);
    try {
      const withdrawal = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const changed = await tx.user.updateMany({ where: { id: userId, reward: { gte: amount } }, data: { reward: { decrement: amount } } });
        if (!changed.count) throw new Error('INSUFFICIENT_BALANCE');
        return tx.withdrawal.create({ data: { userId, amount, tax, netAmount: net, status: 'pending' } });
      });
      return send(reply, ok('Permintaan withdraw berhasil dikirim!', toWithdrawal(withdrawal), 201));
    } catch { return send(reply, fail('Saldo tidak mencukupi untuk penarikan ini.', 422)); }
  });
};

export default withdrawalsRoutes;
