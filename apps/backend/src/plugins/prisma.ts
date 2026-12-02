import { FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';
import { createPrismaClient, type PrismaClient } from '../db.js';
import { getRateLimitStore, setRateLimitStore } from '../services/rateLimit.js';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

const prismaPlugin: FastifyPluginAsync = async (fastify) => {
  const prisma = createPrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

  await prisma.$connect();

  fastify.decorate('prisma', prisma);
  // Versuchsbremsen zählen in der DB, damit sie über alle Backend-Instanzen gelten
  setRateLimitStore(prisma);

  fastify.addHook('onClose', async () => {
    if (getRateLimitStore() === prisma) setRateLimitStore(null);
    await prisma.$disconnect();
  });
};

export default fp(prismaPlugin);
