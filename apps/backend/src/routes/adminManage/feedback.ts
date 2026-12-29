import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  FEEDBACK_TYPES,
  FeedbackStatusSchema,
  type AdminFeedbackListDto,
  type AppLocale,
  type FeedbackType,
} from '@schichtplan/shared';
import { recordAdminAction } from '../../services/adminAudit.js';
import { personLabel } from '../../services/profile.js';

const IdParamsSchema = z.object({ id: z.string().uuid() });
const ListQuerySchema = z.object({
  status: FeedbackStatusSchema.optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
const UpdateSchema = z.object({ status: FeedbackStatusSchema });

/** Fürs Protokoll ohne Text und E-Mail-Adresse: Es wird länger aufbewahrt als das Feedback selbst */
const auditLabel = (type: FeedbackType) => `Feedback (${FEEDBACK_TYPES[type]})`;

/** Feedback von /feedback lesen und bearbeiten (nur globale Admins) */
const adminFeedbackRoutes: FastifyPluginAsync = async (fastify) => {
  const guard = { preHandler: [fastify.requireGlobalAdmin] };
  const base = { tags: ['Administration'], security: [{ bearerAuth: [] }] };

  fastify.get(
    '/api/admin/feedback',
    { ...guard, schema: { ...base, summary: 'Feedback auflisten (Admin)', querystring: ListQuerySchema } },
    async (request): Promise<AdminFeedbackListDto> => {
      const { status, page, pageSize } = request.query as z.output<typeof ListQuerySchema>;
      const [rows, groups] = await Promise.all([
        fastify.prisma.feedback.findMany({
          where: { status },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          include: { user: { select: { id: true, firstName: true, lastName: true, nickname: true } } },
        }),
        fastify.prisma.feedback.groupBy({ by: ['status'], _count: { _all: true } }),
      ]);
      const counts = { NEW: 0, IN_PROGRESS: 0, DONE: 0 };
      for (const g of groups) counts[g.status] = g._count._all;
      return {
        items: rows.map((row) => ({
          id: row.id,
          type: row.type,
          status: row.status,
          message: row.message,
          location: row.location,
          email: row.email,
          user: row.user ? { id: row.user.id, name: personLabel(row.user) } : null,
          organization: row.organization,
          locale: row.locale.toLowerCase() as AppLocale,
          createdAt: row.createdAt.toISOString(),
        })),
        counts,
        total: status ? counts[status] : counts.NEW + counts.IN_PROGRESS + counts.DONE,
        page,
        pageSize,
      };
    }
  );

  fastify.patch(
    '/api/admin/feedback/:id',
    {
      ...guard,
      schema: { ...base, summary: 'Status eines Feedbacks ändern (Admin)', params: IdParamsSchema, body: UpdateSchema },
    },
    async (request, reply) => {
      const { id } = request.params as z.output<typeof IdParamsSchema>;
      const { status } = request.body as z.output<typeof UpdateSchema>;
      const existing = await fastify.prisma.feedback.findUnique({ where: { id }, select: { type: true, status: true } });
      if (!existing) return reply.fail(404, 'generic.notFound');
      await fastify.prisma.feedback.update({ where: { id }, data: { status } });
      await recordAdminAction(fastify.prisma, request, {
        action: 'FEEDBACK_UPDATE',
        targetType: 'FEEDBACK',
        targetId: id,
        targetLabel: auditLabel(existing.type),
        details: { before: existing.status, status },
      });
      return { success: true };
    }
  );

  fastify.delete(
    '/api/admin/feedback/:id',
    { ...guard, schema: { ...base, summary: 'Feedback löschen (Admin)', params: IdParamsSchema } },
    async (request, reply) => {
      const { id } = request.params as z.output<typeof IdParamsSchema>;
      const existing = await fastify.prisma.feedback.findUnique({ where: { id }, select: { type: true } });
      if (!existing) return reply.fail(404, 'generic.notFound');
      await fastify.prisma.feedback.delete({ where: { id } });
      await recordAdminAction(fastify.prisma, request, {
        action: 'FEEDBACK_DELETE',
        targetType: 'FEEDBACK',
        targetId: id,
        targetLabel: auditLabel(existing.type),
      });
      return reply.status(204).send();
    }
  );
};

export default adminFeedbackRoutes;
