import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { SurvivalTipInputSchema, type SurvivalTipDto } from '@schichtplan/shared';
import { recordAdminAction } from '../../services/adminAudit.js';
import type { Locale as DbLocale, OrganizationType } from '../../db.js';

type TipRow = {
  id: string;
  text: string;
  organizations: OrganizationType[];
  locale: DbLocale | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const toDto = (row: TipRow): SurvivalTipDto => ({
  id: row.id,
  text: row.text,
  organizations: row.organizations,
  locale: row.locale ? (row.locale.toLowerCase() as SurvivalTipDto['locale']) : null,
  isActive: row.isActive,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const toDbLocale = (locale: string | null) => (locale ? (locale.toUpperCase() as DbLocale) : null);

/** Kurzbeschreibung fürs Protokoll */
const scopeLabel = (organizations: string[]) => (organizations.length === 0 ? 'alle Verbände' : organizations.join(', '));

const IdParamsSchema = z.object({ id: z.string().uuid() });

/** Überlebensweisheiten der 404-Seite verwalten (nur globale Admins) */
const adminSurvivalTipRoutes: FastifyPluginAsync = async (fastify) => {
  const guard = { preHandler: [fastify.requireGlobalAdmin] };
  const base = {
    tags: ['Administration'],
    security: [{ bearerAuth: [] }],
  };

  fastify.get(
    '/api/admin/survival-tips',
    { ...guard, schema: { ...base, summary: 'Überlebensweisheiten der 404-Seite auflisten (Admin)' } },
    async () => {
      const rows = await fastify.prisma.survivalTip.findMany({ orderBy: { createdAt: 'asc' } });
      return rows.map(toDto);
    }
  );

  fastify.post(
    '/api/admin/survival-tips',
    {
      ...guard,
      schema: { ...base, summary: 'Überlebensweisheit anlegen (Admin)', body: SurvivalTipInputSchema },
    },
    async (request, reply) => {
      const input = request.body as z.output<typeof SurvivalTipInputSchema>;
      const row = await fastify.prisma.survivalTip.create({
        data: {
          text: input.text,
          organizations: [...new Set(input.organizations)],
          locale: toDbLocale(input.locale),
          isActive: input.isActive,
        },
      });
      await recordAdminAction(fastify.prisma, request, {
        action: 'SURVIVAL_TIP_CREATE',
        targetType: 'SURVIVAL_TIP',
        targetId: row.id,
        targetLabel: row.text.slice(0, 80),
        details: { organizations: scopeLabel(row.organizations), locale: row.locale, isActive: row.isActive },
      });
      return reply.status(201).send(toDto(row));
    }
  );

  fastify.put(
    '/api/admin/survival-tips/:id',
    {
      ...guard,
      schema: {
        ...base,
        summary: 'Überlebensweisheit ändern (Admin)',
        params: IdParamsSchema,
        body: SurvivalTipInputSchema,
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.output<typeof IdParamsSchema>;
      const input = request.body as z.output<typeof SurvivalTipInputSchema>;
      const existing = await fastify.prisma.survivalTip.findUnique({ where: { id } });
      if (!existing) return reply.status(404).send({ error: 'Überlebensweisheit nicht gefunden' });
      const row = await fastify.prisma.survivalTip.update({
        where: { id },
        data: {
          text: input.text,
          organizations: [...new Set(input.organizations)],
          locale: toDbLocale(input.locale),
          isActive: input.isActive,
        },
      });
      await recordAdminAction(fastify.prisma, request, {
        action: 'SURVIVAL_TIP_UPDATE',
        targetType: 'SURVIVAL_TIP',
        targetId: row.id,
        targetLabel: row.text.slice(0, 80),
        details: { organizations: scopeLabel(row.organizations), locale: row.locale, isActive: row.isActive },
      });
      return toDto(row);
    }
  );

  fastify.delete(
    '/api/admin/survival-tips/:id',
    { ...guard, schema: { ...base, summary: 'Überlebensweisheit löschen (Admin)', params: IdParamsSchema } },
    async (request, reply) => {
      const { id } = request.params as z.output<typeof IdParamsSchema>;
      const existing = await fastify.prisma.survivalTip.findUnique({ where: { id } });
      if (!existing) return reply.status(404).send({ error: 'Überlebensweisheit nicht gefunden' });
      await fastify.prisma.survivalTip.delete({ where: { id } });
      await recordAdminAction(fastify.prisma, request, {
        action: 'SURVIVAL_TIP_DELETE',
        targetType: 'SURVIVAL_TIP',
        targetId: id,
        targetLabel: existing.text.slice(0, 80),
      });
      return reply.status(204).send();
    }
  );
};

export default adminSurvivalTipRoutes;
