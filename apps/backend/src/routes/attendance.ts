import { timingSafeEqual } from 'node:crypto';
import { shiftDisplayTitle } from '../services/shiftDto.js';
import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  CheckinSchema,
  DEFAULT_CATERING_EARLY_HOURS,
  DEFAULT_CATERING_TOKEN_ITEMS,
  SetAttendanceSchema,
  type AttendanceStatus,
  type CheckinResultDto,
} from '@schichtplan/shared';
import { managerFlags } from '../services/eventAccess.js';
import {
  ensureCateringTokensForSignups,
  getHelperCateringTokens,
} from '../services/cateringTokens.js';
import {
  checkinUrl,
  createQrCode,
  generateCheckinToken,
  isInCheckinWindow,
  personLabel,
} from '../services/attendance.js';
import { createRateLimiter } from '../services/rateLimit.js';
import { liveEvents } from '../services/liveEvents.js';

// Der Code ist nicht erratbar (144 Bit), die Bremse hält nur Skripte und Tippfehler-Schleifen auf.
const checkinIpLimiter = createRateLimiter('attendance.checkinIpLimiter', 10 * 60 * 1000, 60);

function sameToken(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const attendanceRoutes: FastifyPluginAsync = async (fastify) => {
  async function findEvent(tenantId: string, slug: string) {
    return fastify.prisma.event.findUnique({
      where: { departmentId_slug: { departmentId: tenantId, slug } },
      include: { organizers: true },
    });
  }

  async function performerLabel(userId: string): Promise<string> {
    const performer = await fastify.prisma.user.findUnique({
      where: { id: userId },
      select: { firstName: true, lastName: true, nickname: true },
    });
    return performer ? `${personLabel(performer)} (OK)` : 'OK';
  }

  // Anwesenheit einer Eintragung setzen (Abteilungsleitung, Planung oder Event-OK)
  fastify.put<{ Params: { slug: string; signupId: string } }>(
    '/api/events/:slug/signups/:signupId/attendance',
    {
      schema: {
        tags: ['Anwesenheit'],
        summary: 'Anwesenheit einer Eintragung setzen',
        description: 'Setzt den Anwesenheitsstatus (z. B. PRESENT, ABSENT_EXCUSED, ABSENT_UNEXCUSED) für eine Schicht-Eintragung durch das OK.',
        security: [{ bearerAuth: [] }],
        params: z.object({
          slug: z.string().describe('Slug des Anlasses'),
          signupId: z.string().uuid().describe('ID der Schicht-Eintragung'),
        }),
        body: SetAttendanceSchema,
      },
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      if (!request.tenant) {
        return reply.fail(400, 'department.missingContext');
      }
      const event = await findEvent(request.tenant.id, request.params.slug);
      if (!event) {
        return reply.fail(404, 'event.notFound');
      }
      const flags = await managerFlags(fastify.prisma, event, request.user);
      if (!flags.can.ATTENDANCE) {
        return reply.fail(403, 'attendance.onlyOk');
      }
      if (event.attendanceMode === 'OFF') {
        return reply.fail(400, 'attendance.disabled');
      }

      const input = request.body as z.output<typeof SetAttendanceSchema>;
      const { status } = input;

      const signup = await fastify.prisma.shiftSignup.findUnique({
        where: { id: request.params.signupId },
        include: {
          shift: true,
          task: true,
          user: { select: { firstName: true, lastName: true, nickname: true } },
        },
      });
      if (!signup || signup.shift.eventId !== event.id) {
        return reply.fail(404, 'signup.signupNotFound');
      }

      const byName = await performerLabel(request.user.id);
      const updated = await fastify.prisma.shiftSignup.update({
        where: { id: signup.id },
        data: status
          ? {
              attendance: status,
              attendanceAt: new Date(),
              attendanceSource: 'OK',
              attendanceByName: byName,
              ...(status === 'PRESENT'
                ? { replacementWantedAt: null, replacementNote: null, replacementByName: null }
                : {}),
            }
          : { attendance: null, attendanceAt: null, attendanceSource: null, attendanceByName: null },
      });

      if (status === 'PRESENT' && event.cateringTokensEnabled) {
        try {
          await ensureCateringTokensForSignups(fastify.prisma, {
            signupIds: [signup.id],
            enabled: event.cateringTokensEnabled,
            tokenItems: event.cateringTokenItems ?? [...DEFAULT_CATERING_TOKEN_ITEMS],
          });
        } catch (catErr) {
          request.log.error(catErr, 'Fehler beim Erzeugen von Verpflegungs-Tokens');
        }
      }

      try {
        await fastify.prisma.shiftSignupLog.create({
          data: {
            eventId: event.id,
            shiftId: signup.shiftId,
            action: 'ATTENDANCE',
            attendance: status,
            helperUserId: signup.userId,
            helperName: personLabel(signup.user, signup.guestName),
            performedByUserId: request.user.id,
            performedByName: byName,
            shiftTitle: shiftDisplayTitle(signup.shift, signup.task),
            shiftStartTime: signup.shift.startTime,
            shiftEndTime: signup.shift.endTime,
            taskTitle: signup.task?.title || null,
          },
        });
      } catch (logErr) {
        request.log.error(logErr, 'Fehler beim Protokollieren der Anwesenheit');
      }

      liveEvents.notify(event.slug, 'SLOT_UPDATED', signup.shiftId, event.departmentId);

      return {
        id: updated.id,
        attendance: updated.attendance as AttendanceStatus | null,
        attendanceAt: updated.attendanceAt?.toISOString() ?? null,
        attendanceSource: updated.attendanceSource as 'OK' | 'QR' | null,
        attendanceByName: updated.attendanceByName,
      };
    }
  );

  // Selbst-Check-in per QR-Code: hakt die eigenen Schichten ab, die gerade im Check-in-Fenster liegen
  fastify.post<{ Params: { slug: string } }>(
    '/api/events/:slug/checkin',
    {
      schema: {
        tags: ['Anwesenheit'],
        summary: 'Selbst-Check-in per QR-Code',
        description: 'Hakt Schichten der angemeldeten Person als anwesend ab, deren Beginn im aktuellen Zeitfenster liegt.',
        security: [{ bearerAuth: [] }],
        params: z.object({
          slug: z.string().describe('Slug des Anlasses'),
        }),
        body: CheckinSchema,
      },
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      if (!request.tenant) {
        return reply.fail(400, 'department.missingContext');
      }
      if (await checkinIpLimiter.hit(`ip:${request.ip}`)) {
        return reply.fail(429, 'generic.tooManyAttempts');
      }
      const input = request.body as z.output<typeof CheckinSchema>;

      const event = await findEvent(request.tenant.id, request.params.slug);
      if (!event) {
        return reply.fail(404, 'event.notFound');
      }
      if (event.attendanceMode !== 'OK_AND_QR') {
        return reply.fail(403, 'attendance.selfCheckInDisabled', undefined, { code: 'CHECKIN_DISABLED' });
      }
      if (!event.checkinToken || !sameToken(input.code, event.checkinToken)) {
        return reply.fail(403, 'attendance.qrInvalid', undefined, { code: 'INVALID_CODE' });
      }

      const me = await fastify.prisma.user.findUnique({
        where: { id: request.user.id },
        select: { firstName: true, lastName: true, nickname: true },
      });
      const signups = await fastify.prisma.shiftSignup.findMany({
        where: { userId: request.user.id, shift: { eventId: event.id } },
        include: { shift: true, task: true },
        orderBy: { shift: { startTime: 'asc' } },
      });

      const now = new Date();
      const earlyMin = event.checkinEarlyMinutes ?? 30;
      const lateMin = event.checkinLateMinutes ?? 30;
      const due = signups.filter((s) => isInCheckinWindow(s.shift.startTime, s.shift.endTime, now, earlyMin, lateMin));
      const toMark = due.filter((s) => s.attendance !== 'PRESENT');
      const myName = personLabel(me);

      if (toMark.length > 0) {
        await fastify.prisma.shiftSignup.updateMany({
          where: { id: { in: toMark.map((s) => s.id) } },
          data: {
            attendance: 'PRESENT',
            attendanceAt: now,
            attendanceSource: 'QR',
            attendanceByName: myName,
            replacementWantedAt: null,
            replacementNote: null,
            replacementByName: null,
          },
        });
        try {
          await fastify.prisma.shiftSignupLog.createMany({
            data: toMark.map((s) => ({
              eventId: event.id,
              shiftId: s.shiftId,
              action: 'ATTENDANCE',
              attendance: 'PRESENT',
              helperUserId: request.user.id,
              helperName: myName,
              // performedByName leer = selbstständig (per QR-Code)
              performedByUserId: request.user.id,
              performedByName: null,
              shiftTitle: shiftDisplayTitle(s.shift, s.task),
              shiftStartTime: s.shift.startTime,
              shiftEndTime: s.shift.endTime,
              taskTitle: s.task?.title || null,
            })),
          });
        } catch (logErr) {
          request.log.error(logErr, 'Fehler beim Protokollieren des Check-ins');
        }
      }

      let cateringTokens = undefined;
      if (event.cateringTokensEnabled) {
        try {
          cateringTokens = await getHelperCateringTokens(fastify.prisma, {
            eventId: event.id,
            userId: request.user.id,
            enabled: event.cateringTokensEnabled,
            tokenItems: event.cateringTokenItems ?? [...DEFAULT_CATERING_TOKEN_ITEMS],
            earlyHours: event.cateringEarlyHours ?? DEFAULT_CATERING_EARLY_HOURS,
            now,
          });
        } catch (catErr) {
          request.log.error(catErr, 'Fehler beim Laden von Verpflegungs-Tokens beim Check-in');
        }
      }

      if (due.length > 0) {
        liveEvents.notify(event.slug, 'SLOT_UPDATED', undefined, event.departmentId);
      }

      const next = due.length === 0 ? signups.find((s) => s.shift.startTime > now) : undefined;
      const result: CheckinResultDto = {
        eventTitle: event.title,
        checkinEarlyMinutes: earlyMin,
        checkinLateMinutes: lateMin,
        checkedIn: due.map((s) => ({
          signupId: s.id,
          shiftTitle: s.shift.title,
          taskTitle: s.task?.title || null,
          startTime: s.shift.startTime.toISOString(),
          endTime: s.shift.endTime.toISOString(),
          alreadyPresent: s.attendance === 'PRESENT',
        })),
        nextShift: next
          ? {
              shiftTitle: next.shift.title,
              startTime: next.shift.startTime.toISOString(),
              endTime: next.shift.endTime.toISOString(),
            }
          : null,
        cateringTokens,
      };
      return result;
    }
  );

  // Neuen Check-in-Code erzeugen (alte QR-Codes werden ungültig). Wie die Anlass-Einstellungen:
  // nur Abteilungsleitung und OK-Leitung.
  fastify.post<{ Params: { slug: string } }>(
    '/api/events/:slug/checkin-token',
    {
      schema: {
        tags: ['Anwesenheit'],
        summary: 'Neuen Check-in-Code erzeugen',
        description: 'Erzeugt einen neuen Geheimcode für den QR-Code-Check-in. Bestehende QR-Codes verlieren ihre Gültigkeit.',
        security: [{ bearerAuth: [] }],
        params: z.object({
          slug: z.string().describe('Slug des Anlasses'),
        }),
      },
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      if (!request.tenant) {
        return reply.fail(400, 'department.missingContext');
      }
      const event = await findEvent(request.tenant.id, request.params.slug);
      if (!event) {
        return reply.fail(404, 'event.notFound');
      }
      const flags = await managerFlags(fastify.prisma, event, request.user);
      if (!flags.can.SETTINGS) {
        return reply.fail(403, 'attendance.qrRenewForbidden');
      }
      if (event.attendanceMode !== 'OK_AND_QR') {
        return reply.fail(400, 'attendance.selfCheckInDisabled');
      }
      const updated = await fastify.prisma.event.update({
        where: { id: event.id },
        data: { checkinToken: generateCheckinToken() },
      });
      request.log.info({ userId: request.user.id, eventId: event.id }, 'Neuer Check-in-Code erzeugt');
      return { checkinToken: updated.checkinToken };
    }
  );

  // QR-Code für den Selbst-Check-in im Cevi-Stil (SVG zum Anzeigen, A4-PDF zum Ausdrucken)
  fastify.get<{ Params: { slug: string }; Querystring: { format?: string } }>(
    '/api/events/:slug/checkin-qr',
    {
      schema: {
        tags: ['Anwesenheit'],
        summary: 'QR-Code für den Selbst-Check-in abrufen',
        description: 'Liefert den Check-in-QR-Code im SVG- oder PDF-Format für das OK zum Aushängen am Anlass.',
        security: [{ bearerAuth: [] }],
        params: z.object({
          slug: z.string().describe('Slug des Anlasses'),
        }),
        querystring: z.object({
          format: z.enum(['svg', 'pdf']).optional().describe('Ausgabeformat (svg oder pdf, Standard svg)'),
        }),
      },
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      if (!request.tenant) {
        return reply.fail(400, 'department.missingContext');
      }
      const event = await findEvent(request.tenant.id, request.params.slug);
      if (!event) {
        return reply.fail(404, 'event.notFound');
      }
      const flags = await managerFlags(fastify.prisma, event, request.user);
      if (!flags.can.ATTENDANCE) {
        return reply.fail(403, 'attendance.qrOnlyOk');
      }
      if (event.attendanceMode !== 'OK_AND_QR' || !event.checkinToken) {
        return reply.fail(400, 'attendance.selfCheckInDisabled');
      }

      const format = request.query.format === 'pdf' ? 'pdf' : 'svg';
      let file: Buffer;
      try {
        const qrColor = request.tenant.qrCustomColors && request.tenant.qrColorPrimary
          ? request.tenant.qrColorPrimary
          : request.tenant.primaryColor;
        const qrSecondary = request.tenant.qrCustomColors && request.tenant.qrColorSecondary
          ? request.tenant.qrColorSecondary
          : request.tenant.secondaryColor;

        file = await createQrCode(format, {
          text: checkinUrl(request.tenant.slug, event.slug, event.checkinToken, request.tenant.organization),
          title: event.title,
          subtitle: 'Anwesenheit: QR-Code scannen und einchecken',
          color: qrColor,
          secondaryColor: qrSecondary,
          qrStyle: (request.tenant.qrStyle as 'CORNERS' | 'GRADIENT' | 'SOLID') || 'CORNERS',
          logoUrl: event.logoUrl || request.tenant.logoUrl,
          departmentName: request.tenant.name,
          checkinEarlyMinutes: event.checkinEarlyMinutes ?? 30,
          checkinLateMinutes: event.checkinLateMinutes ?? 30,
          prisma: fastify.prisma,
          organization: request.tenant.organization,
          locale: request.locale,
        });
      } catch (err) {
        request.log.error(err, 'QR-Code konnte nicht erzeugt werden');
        return reply.fail(502, 'attendance.qrGenerationFailed');
      }

      // Enthält den geheimen Code: nicht zwischenspeichern
      reply.header('Cache-Control', 'no-store');
      reply.header('X-Content-Type-Options', 'nosniff');
      if (format === 'pdf') {
        reply.header('Content-Type', 'application/pdf');
        reply.header('Content-Disposition', `attachment; filename="check-in-${event.slug}.pdf"`);
      } else {
        reply.header('Content-Type', 'image/svg+xml');
        reply.header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      }
      return reply.send(file);
    }
  );
};

export default attendanceRoutes;
