import type { FastifyPluginAsync } from 'fastify';
import adminRoutes from './admin.js';
import authRoutes from './auth.js';
import bountiesRoutes from './bounties.js';
import claimsRoutes from './claims.js';
import homeRoutes from './home.js';
import profileRoutes from './profile.js';
import withdrawalsRoutes from './withdrawals.js';

const routes: FastifyPluginAsync = async (app) => {
  app.get('/health', async () => ({ status: 'ok' }));
  await app.register(homeRoutes);
  await app.register(authRoutes);
  await app.register(profileRoutes);
  await app.register(bountiesRoutes);
  await app.register(claimsRoutes);
  await app.register(adminRoutes);
  await app.register(withdrawalsRoutes);
};

export default routes;
