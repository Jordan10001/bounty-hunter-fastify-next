import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { fail, send } from '../lib/response.js';
import { roleOf } from '../lib/serializers.js';
import type { AuthRequest, SessionUser } from '../lib/request.js';

const cookieName = 'wfd_session';

async function issueToken(userId: number) {
  const secret = randomBytes(32).toString('hex');
  const row = await prisma.personalAccessToken.create({ data: {
    tokenableType: 'App\\Models\\User', tokenableId: userId, name: 'api-token',
    token: createHash('sha256').update(secret).digest('hex'), abilities: '["*"]',
  } });
  const plain = `${row.id}|${secret}`;
  await prisma.personalAccessToken.update({ where: { id: row.id }, data: { token: createHash('sha256').update(plain).digest('hex') } });
  return plain;
}

function setSession(app: FastifyInstance, reply: FastifyReply, user: any) {
  const session = app.jwt.sign({ id: user.id, role: roleOf(user) }, { expiresIn: '7d' });
  reply.setCookie(cookieName, session, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 7 * 24 * 60 * 60 });
}

async function authenticate(app: FastifyInstance, request: FastifyRequest, reply: FastifyReply) {
  const auth = request.headers.authorization;
  if (auth?.startsWith('Bearer ')) {
    const plain = auth.slice(7);
    const tokenId = Number(plain.split('|', 1)[0]);
    if (!Number.isInteger(tokenId)) return send(reply, fail('Unauthenticated', 401));
    const token = await prisma.personalAccessToken.findUnique({ where: { id: tokenId }, include: { user: { include: { role: true } } } });
    if (!token || token.token !== createHash('sha256').update(plain).digest('hex') || (token.expiresAt && token.expiresAt < new Date())) {
      return send(reply, fail('Unauthenticated', 401));
    }
    await prisma.personalAccessToken.update({ where: { id: token.id }, data: { lastUsedAt: new Date() } });
    (request as AuthRequest).user = { id: token.user.id, role: token.user.role.name };
    return;
  }

  const session = request.cookies[cookieName];
  if (session) {
    try {
      (request as AuthRequest).user = app.jwt.verify<SessionUser>(session);
      return;
    } catch { /* expired or malformed cookie */ }
  }
  return send(reply, fail('Unauthenticated', 401));
}

async function adminOnly(request: FastifyRequest, reply: FastifyReply) {
  const user = (request as AuthRequest).user;
  if (user?.role !== 'admin') return send(reply, fail('Forbidden', 403));
}

export { cookieName, issueToken, setSession, authenticate, adminOnly };
