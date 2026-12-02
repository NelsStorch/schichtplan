import type { FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';
import { CLUSTER_CHANNEL, setClusterPublisher, startClusterListener } from '../services/clusterBus.js';

/**
 * Verbindet diese Backend-Instanz mit den anderen (services/clusterBus.ts): Senden über den
 * normalen Prisma-Pool, Empfangen über eine eigene Postgres-Verbindung mit LISTEN.
 */
const clusterBusPlugin: FastifyPluginAsync = async (fastify) => {
  const publish = (text: string) => fastify.prisma.$executeRaw`SELECT pg_notify(${CLUSTER_CHANNEL}, ${text})`;
  setClusterPublisher(publish, fastify.log);

  const connectionString = process.env.DATABASE_URL;
  const listener = connectionString ? startClusterListener(connectionString, fastify.log) : null;

  fastify.addHook('onClose', async () => {
    setClusterPublisher(null);
    await listener?.stop();
  });
};

export default fp(clusterBusPlugin, { name: 'cluster-bus' });
