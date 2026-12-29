import { createRequire } from 'node:module';
import { ORGANIZATION_DOMAINS } from '@schichtplan/shared';
import { z } from 'zod';
import Fastify, { FastifyError, FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import compress from '@fastify/compress';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import type { Locale } from '@schichtplan/i18n';

import prismaPlugin from './plugins/prisma.js';
import clusterBusPlugin from './plugins/clusterBus.js';
import jwtPlugin from './plugins/jwt.js';
import tenantPlugin from './plugins/tenant.js';
import i18nPlugin, { errorTranslator, type ErrorKey, type ErrorTranslator } from './plugins/i18n.js';
import statsPlugin from './plugins/stats.js';
import docsPlugin from './plugins/docs.js';

import healthRoutes from './routes/health.js';
import survivalTipRoutes from './routes/survivalTips.js';
import feedbackRoutes from './routes/feedback.js';
import authRoutes from './routes/auth.js';
import passwordResetRoutes from './routes/passwordReset.js';
import departmentRoutes from './routes/departments.js';
import eventRoutes from './routes/events.js';
import eventParticipationRoutes from './routes/eventParticipation.js';
import shiftRoutes from './routes/shifts.js';
import shiftSignupRoutes from './routes/shiftSignup.js';
import shiftsMyRoutes from './routes/shiftsMy.js';
import attendanceRoutes from './routes/attendance.js';
import replacementRoutes from './routes/replacement.js';
import eventMessageRoutes from './routes/eventMessages.js';
import adminRoutes from './routes/admin.js';
import adminManageRoutes from './routes/adminManage.js';
import uploadRoutes from './routes/uploads.js';
import calendarRoutes from './routes/calendar.js';
import statsRoutes from './routes/stats.js';
import { isDatabaseOverloadError, sendServerAlert } from './services/serverAlert.js';
import eventTemplateRoutes from './routes/eventTemplates.js';
import taskDefinitionRoutes from './routes/taskDefinitions.js';
import pushRoutes from './routes/push.js';
import cateringRoutes from './routes/catering.js';

// pino-pretty ist optional: fehlt es (z. B. im Dev-Container), wird normal geloggt statt zu crashen.
function hasPinoPretty(): boolean {
  try {
    createRequire(import.meta.url).resolve('pino-pretty');
    return true;
  } catch {
    return false;
  }
}

export const ALLOWED_PLATFORM_DOMAINS: readonly string[] = ORGANIZATION_DOMAINS;

/** Darf diese Herkunft (Origin-Header) mit Cookies auf die API zugreifen? */
export function isAllowedOrigin(origin: string, rootDomain: string, allowLocalhost: boolean): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  const ownRoot = rootDomain.toLowerCase().replace(/^\./, '');
  // Die anderen Verbands-Domains in derselben Umgebung: Staging (dev.…) nur dev.-Domains, Produktion nur Prod-Domains
  const isStaging = ownRoot.startsWith('dev.') || ownRoot.includes('.dev.');
  const roots = new Set([ownRoot, ...ALLOWED_PLATFORM_DOMAINS.map((d) => (isStaging ? `dev.${d}` : d))]);

  if (url.protocol === 'https:') {
    if (!isStaging && (host.startsWith('dev.') || host.includes('.dev.'))) return false;
    for (const r of roots) {
      if (host === r || host.endsWith(`.${r}`)) return true;
    }
  }

  return (
    allowLocalhost &&
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost'))
  );
}

// Standardmeldungen von Zod auf Deutsch (z. B. «Ungültig: UUID» statt «Invalid UUID»).
// Eigene Meldungen in den Schemas haben Vorrang und bleiben unverändert.
z.config(z.locales.de());

/** Zod-Sprachpakete für Validierungsmeldungen in anderen Sprachen */
const ZOD_LOCALES: Record<Locale, ReturnType<typeof z.locales.de>> = {
  de: z.locales.de(),
  fr: z.locales.fr(),
  it: z.locales.it(),
  en: z.locales.en(),
};

/**
 * Meldung einer ungültigen Eingabe in der Sprache der Anfrage. Deutsch: wie bisher (auch eigene Meldungen der
 * Schemas). Andere Sprachen: Zods Standardmeldung in dieser Sprache, rekonstruiert aus dem Issue (eigene
 * deutsche Meldungen der Schemas wandern erst später in die Kataloge).
 */
export function validationMessage(
  entry: { keyword?: string; message?: string; params?: Record<string, unknown> } | undefined,
  locale: Locale
): string | null {
  if (!entry) return null;
  if (locale === 'de') return entry.message || null;
  try {
    const issue = { ...(entry.params ?? {}), code: entry.keyword } as Parameters<ReturnType<typeof z.locales.de>['localeError']>[0];
    const out = ZOD_LOCALES[locale].localeError(issue);
    const message = typeof out === 'string' ? out : out?.message;
    return message || null;
  } catch {
    return null;
  }
}

/** Meldungen für Fehler, die Fastify selbst auslöst (nach Code, sonst nach Status) */
const FASTIFY_ERROR_KEYS: Record<string, ErrorKey> = {
  FST_ERR_CTP_BODY_TOO_LARGE: 'generic.tooLarge',
  FST_ERR_CTP_INVALID_MEDIA_TYPE: 'generic.unsupportedMedia',
  FST_ERR_CTP_INVALID_CONTENT_LENGTH: 'generic.badRequest',
  FST_ERR_CTP_EMPTY_JSON_BODY: 'generic.emptyBody',
  FST_ERR_CTP_INVALID_JSON_BODY: 'generic.invalidJson',
  NOT_FOUND: 'generic.notFound',
};
const STATUS_KEYS: Record<number, ErrorKey> = {
  400: 'generic.badRequest',
  401: 'generic.unauthorized',
  403: 'generic.forbidden',
  404: 'generic.notFound',
  405: 'generic.methodNotAllowed',
  413: 'generic.tooLarge',
  415: 'generic.unsupportedMedia',
  429: 'generic.tooManyRequests',
};

/**
 * Einheitliches Fehlerformat wie in den Routen: `error` ist die Meldung fürs Frontend, `code` maschinenlesbar.
 * Nie die Originalmeldung von Fastify übernehmen (englisch, kann Interna nennen).
 */
export function clientErrorBody(statusCode: number, code?: string, t: ErrorTranslator = errorTranslator('de')) {
  const message = t((code && FASTIFY_ERROR_KEYS[code]) || STATUS_KEYS[statusCode] || 'generic.unprocessable');
  return { statusCode, code: code || `HTTP_${statusCode}`, error: message, message };
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    bodyLimit: 2 * 1024 * 1024, // Normale JSON-Anfragen sind klein; nur /api/uploads erlaubt mehr (siehe routes/uploads.ts)
    logger: process.env.NODE_ENV === 'development' && hasPinoPretty() ? {
      transport: {
        target: 'pino-pretty',
        options: {
          translateTime: 'HH:MM:ss Z',
          ignore: 'pid,hostname',
        },
      },
    } : true,
    // Traefik Reverse-Proxy & interne Docker-Netze (schichtplan_prod_proxy, app, data):
    // Nur private/lokale Netze als Proxies vertrauen (verhindert IP-Spoofing via X-Forwarded-For von extern).
    trustProxy: ['loopback', 'linklocal', 'uniquelocal'],
  });

  // Base plugins
  // Mit Cookies nur für die eigene Domain (alle Subdomains) und lokal für localhost
  const rootDomain = (process.env.COOKIE_DOMAIN || process.env.DOMAIN || 'cevi-schichtplan.ch').replace(/^\./, '');
  const allowLocalhost = process.env.NODE_ENV !== 'production';
  await app.register(cors, {
    origin: (origin, cb) => {
      cb(null, !origin || isAllowedOrigin(origin, rootDomain, allowLocalhost));
    },
    credentials: true,
  });

  await app.register(helmet, {
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
      },
    },
  });

  await app.register(compress);

  // Grosszügiges globales Limit pro IP als Sicherheitsnetz gegen Scraping und Dauerlast.
  // Die strengen Bremsen (Login, 2FA, PIN usw.) gelten zusätzlich und bleiben unverändert.
  await app.register(rateLimit, {
    global: true,
    max: Number(process.env.RATE_LIMIT_MAX) || 300,
    timeWindow: '1 minute',
    // Health-Checks von Docker/Monitoring nie bremsen
    allowList: (request) => request.url === '/health' || request.url.startsWith('/api/health'),
    errorResponseBuilder: (request, context) => ({
      statusCode: context.statusCode,
      error: request.t('generic.rateLimited'),
    }),
  });

  // Custom core plugins
  await app.register(prismaPlugin);
  await app.register(clusterBusPlugin);
  await app.register(statsPlugin);
  await app.register(jwtPlugin);
  await app.register(tenantPlugin);
  await app.register(i18nPlugin);
  await app.register(docsPlugin);

  // Zentraler Fehler-Handler für Server-Fehler & Admin-Webhook-Alarme.
  // Muss VOR den Routen stehen: Fastify gibt ihn nur an Plugins weiter, die danach registriert werden.
  app.setErrorHandler(async (error: FastifyError, request, reply) => {
    const statusCode = error.statusCode || 500;

    // Ungültige Eingaben aus den Routenschemata: wie bisher als {error: "Meldung"} melden,
    // denn das Frontend zeigt `error` direkt an (sonst stünde dort nur «Bad Request»).
    if (hasZodFastifySchemaValidationErrors(error)) {
      const message = validationMessage(error.validation[0], request.locale) || request.t('generic.invalidInput');
      return reply.status(400).send({ statusCode: 400, code: 'FST_ERR_VALIDATION', error: message, message });
    }

    // Nur das Routenmuster (z. B. /api/events/:slug), nie die echte Adresse mit Namen, Zugangs- oder Check-in-Codes
    const route = `${request.method} ${request.routeOptions?.url ?? '(unbekannte Route)'}`;
    if (isDatabaseOverloadError(error)) {
      void sendServerAlert({
        category: 'DB_OVERLOAD',
        level: 'CRITICAL',
        title: 'Datenbank kurzzeitig überlastet / nicht erreichbar',
        message: `Die Datenbank antwortet nicht oder der Connection-Pool ist erschöpft bei ${route}.`,
        error,
        context: {
          route,
          host: request.headers.host,
        },
      }).catch(() => {});
    } else if (statusCode >= 500) {
      void sendServerAlert({
        category: 'SERVER_ERROR',
        level: 'CRITICAL',
        title: `Serverfehler 500 bei ${route}`,
        message: error.message || 'Unerwarteter interner Serverfehler',
        error,
        context: {
          route,
          host: request.headers.host,
        },
      }).catch(() => {});
    }

    if (statusCode >= 500) {
      request.log.error(error);
      const message = request.t('generic.internal');
      return reply.status(statusCode).send({
        statusCode,
        code: 'INTERNAL',
        error: message,
        // Details nur ausserhalb von Produktion (nie Stacktraces oder SQL nach aussen)
        message: process.env.NODE_ENV === 'production' ? message : error.message,
      });
    }

    // Übrige Fehler von Fastify selbst (ungültiges JSON, zu grosser Body, falscher Content-Type ...):
    // gleiches Format wie alle anderen Fehler, mit deutscher Meldung statt «Bad Request»
    return reply.status(statusCode).send(clientErrorBody(statusCode, error.code, request.t));
  });

  // Unbekannte Routen: gleiches Format (sonst «Route GET:/api/x not found» auf Englisch)
  app.setNotFoundHandler((request, reply) => {
    reply.status(404).send(clientErrorBody(404, 'NOT_FOUND', request.t));
  });

  // Application routes
  await app.register(healthRoutes);
  await app.register(survivalTipRoutes);
  await app.register(feedbackRoutes);
  await app.register(authRoutes);
  await app.register(passwordResetRoutes);
  await app.register(departmentRoutes);
  await app.register(eventRoutes);
  await app.register(eventParticipationRoutes);
  await app.register(shiftRoutes);
  await app.register(shiftSignupRoutes);
  await app.register(shiftsMyRoutes);
  await app.register(attendanceRoutes);
  await app.register(replacementRoutes);
  await app.register(eventMessageRoutes);
  await app.register(eventTemplateRoutes);
  await app.register(taskDefinitionRoutes);
  await app.register(adminRoutes);
  await app.register(adminManageRoutes);
  await app.register(uploadRoutes);
  await app.register(calendarRoutes);
  await app.register(statsRoutes);
  await app.register(pushRoutes);
  await app.register(cateringRoutes);


  return app;
}
