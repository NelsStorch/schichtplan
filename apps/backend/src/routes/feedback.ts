/**
 * Öffentlich: Feedback von der Seite /feedback, auch ohne Anmeldung. Lesen können es nur globale Admins
 * (routes/adminManage/feedback.ts).
 *
 * - Der Inhalt kommt als base64url-kodiertes JSON (`payload`): Eine Fehlermeldung darf HTML oder Code
 *   enthalten, ohne dass die WAF vor der Domain die Anfrage mit 403 abweist.
 * - Kontobezug nur, wenn die Person angemeldet ist und eine E-Mail-Adresse für die Antwort angibt.
 * - Spamschutz: Bremse pro IP (nur als Hash gespeichert) und ein unsichtbares Feld (`website`).
 */
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { FEEDBACK_TYPES, FeedbackInputSchema, getOrganizationByDbType } from '@schichtplan/shared';
import type { Locale as DbLocale } from '../db.js';
import { escapeHtml, sendGenericEmail } from '../services/email.js';
import { createRateLimiter } from '../services/rateLimit.js';

const HOUR_MS = 60 * 60 * 1000;
/** Pro IP: im Lagerhaus teilen sich viele Personen eine Adresse, darum nicht zu knapp */
const submitLimiter = createRateLimiter('feedback.submitLimiter', HOUR_MS, 10);
/** Hinweis-Mails insgesamt: Bei einer Spamwelle bleibt das Postfach benutzbar, gespeichert wird trotzdem */
const mailLimiter = createRateLimiter('feedback.mailLimiter', HOUR_MS, 20);

const BodySchema = z.object({
  payload: z.string().min(1).max(30_000).describe('Feedback als JSON, UTF-8, base64url-kodiert'),
});

function decodePayload(payload: string): unknown {
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function adminFeedbackUrl(): string {
  const domain = (process.env.COOKIE_DOMAIN || process.env.DOMAIN || 'cevi-schichtplan.ch').replace(/^\./, '');
  return `https://admin.${domain}/#feedback`;
}

const feedbackRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post(
    '/api/feedback',
    {
      schema: {
        tags: ['Allgemein'],
        summary: 'Feedback senden',
        description: 'Fehler, Idee, Lob oder Frage an die Betreiber. Ohne Anmeldung möglich.',
        body: BodySchema,
      },
      preHandler: [fastify.optionalAuthenticate],
    },
    async (request, reply) => {
      const { payload } = request.body as z.output<typeof BodySchema>;
      const parsed = FeedbackInputSchema.safeParse(decodePayload(payload));
      if (!parsed.success) return reply.fail(400, 'generic.invalidInput');
      const input = parsed.data;

      if (await submitLimiter.hit(request.ip)) return reply.fail(429, 'generic.tooManyRequests');
      // Unsichtbares Feld ausgefüllt = Bot: gleiche Antwort wie sonst, aber nichts speichern
      if (input.website) return reply.status(201).send({ success: true });

      const organization = request.tenant?.organization ?? request.organization;
      const feedback = await fastify.prisma.feedback.create({
        data: {
          type: input.type,
          message: input.message,
          location: input.type === 'BUG' ? input.location : null,
          email: input.email,
          userId: input.email ? (request.user?.id ?? null) : null,
          organization,
          locale: request.locale.toUpperCase() as DbLocale,
        },
      });

      // Hinweis an die Betreiber im Hintergrund: Das Feedback ist gespeichert, auch wenn die Mail scheitert
      const to = process.env.FEEDBACK_EMAIL || process.env.PRIVACY_CONTACT_EMAIL || process.env.ADMIN_ALERT_EMAIL || '';
      if (to) {
        void (async () => {
          if (await mailLimiter.hit('all')) return;
          const label = FEEDBACK_TYPES[feedback.type];
          await sendGenericEmail({
            to,
            subject: `Neues Feedback: ${label}`,
            eyebrow: 'Feedback',
            title: `Neues Feedback: ${label}`,
            messageHtml: `<p style="margin: 0;">${escapeHtml(feedback.message).replace(/\r?\n/g, '<br>')}</p>`,
            details: [
              { label: 'Verband', value: getOrganizationByDbType(organization).name },
              ...(feedback.location ? [{ label: 'Wo', value: feedback.location }] : []),
              { label: 'Antwort an', value: feedback.email ?? 'keine Adresse angegeben' },
            ],
            ctaText: 'Im Admin-Portal öffnen',
            ctaUrl: adminFeedbackUrl(),
            organization,
          });
        })().catch((err) => request.log.error({ err }, 'Hinweis-Mail zum Feedback fehlgeschlagen'));
      }

      return reply.status(201).send({ success: true });
    }
  );
};

export default feedbackRoutes;
