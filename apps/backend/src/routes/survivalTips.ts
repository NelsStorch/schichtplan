/**
 * Öffentlich: Überlebensweisheiten für die 404-Seite. Liefert nur die aktiven Texte, die für den
 * Verband der aufrufenden Domain (bzw. der Abteilung) und die gewünschte Sprache gelten.
 * Enthält keine Personendaten, darum ohne Anmeldung und kurz zwischenspeicherbar.
 */
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { LocaleSchema } from '@schichtplan/shared';
import type { Locale as DbLocale } from '../db.js';

const QuerySchema = z.object({
  locale: LocaleSchema.optional(),
});

const ResponseSchema = z.object({
  tips: z.array(z.string()).describe('Texte der Überlebensweisheiten'),
});

/** Obergrenze, damit die Antwort klein bleibt */
const MAX_TIPS = 100;

const survivalTipRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    '/api/survival-tips',
    {
      schema: {
        tags: ['Allgemein'],
        summary: 'Überlebensweisheiten der 404-Seite',
        description:
          'Aktive Überlebensweisheiten für den Verband der Domain. Ergänzen die eingebauten Texte der 404-Seite.',
        querystring: QuerySchema,
        response: { 200: ResponseSchema },
      },
    },
    async (request, reply) => {
      const { locale } = request.query as z.output<typeof QuerySchema>;
      const organization = request.tenant?.organization ?? request.organization;
      const dbLocale = (locale ?? String(request.locale)).toUpperCase() as DbLocale;

      const rows = await fastify.prisma.survivalTip.findMany({
        where: {
          isActive: true,
          AND: [
            { OR: [{ organizations: { isEmpty: true } }, { organizations: { has: organization } }] },
            { OR: [{ locale: null }, { locale: dbLocale }] },
          ],
        },
        orderBy: { createdAt: 'asc' },
        take: MAX_TIPS,
        select: { text: true },
      });

      reply.header('Cache-Control', 'public, max-age=300');
      return { tips: rows.map((r) => r.text) };
    }
  );
};

export default survivalTipRoutes;
