import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, Headers,
  NotFoundException, Param, ParseUUIDPipe, Post, Query,
} from '@nestjs/common';
import { experienceDraftSchema, moderateSessionSchema } from '@questera/contracts';
import { DatabaseService } from './database.service.js';
import { ProfileService } from './profile.service.js';
import { lockSession, reviewEndsAt, sessionStatus } from './session-policy.js';

@Controller({ path: 'moderation/sessions', version: '1' })
export class SessionModerationController {
  constructor(private readonly db: DatabaseService, private readonly profiles: ProfileService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Headers('authorization') auth: string | undefined,
    @Query('after', new ParseUUIDPipe({ optional: true })) after?: string,
  ) {
    await this.requireAdmin(auth);
    const sessions = await this.db.gameSession.findMany({
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      ...(after && { cursor: { id: after }, skip: 1 }),
      take: 51,
      include: {
        version: { select: { snapshot: true } }, host: { select: { displayName: true } },
        moderation: { orderBy: { createdAt: 'asc' }, select: { action: true, reason: true, createdAt: true } },
      },
    });
    const now = new Date();
    const page = sessions.slice(0, 50);
    return {
      sessions: page.map(session => ({
        id: session.id, title: experienceDraftSchema.parse(session.version.snapshot).title,
        host: session.host.displayName, startedAt: session.startsAt, status: sessionStatus(session, now),
        visibility: session.visibility, unlisted: !!session.unlistedAt, moderation: session.moderation,
        canCancel: !session.cancelledAt && now < reviewEndsAt(session),
        canUnlist: session.visibility === 'PUBLIC' && !session.unlistedAt && !session.cancelledAt && now < session.endsAt,
      })),
      nextCursor: sessions.length > page.length ? page.at(-1)?.id : null,
    };
  }

  @Post(':id')
  @Header('Cache-Control', 'private, no-store')
  async moderate(
    @Headers('authorization') auth: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const adminId = await this.requireAdmin(auth);
    const parsed = moderateSessionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Choose an action and enter a reason of up to 1000 characters.');
    const { action, reason } = parsed.data;
    return this.db.$transaction(async tx => {
      const session = await lockSession(tx, id, 'write');
      if (!session) throw new NotFoundException();
      const now = new Date();
      if (action === 'UNLIST') {
        if (session.unlistedAt) return { action };
        if (session.visibility !== 'PUBLIC' || session.cancelledAt || now >= session.endsAt) {
          throw new ConflictException('This session cannot be unlisted.');
        }
        await tx.gameSession.update({ where: { id }, data: { unlistedAt: now } });
        await tx.sessionTeamRequest.updateMany({
          where: { sessionId: id, status: 'PENDING', recipient: { registrations: { none: { sessionId: id } } } },
          data: { status: 'UNAVAILABLE' },
        });
      } else {
        if (session.cancelledAt) return { action };
        if (now >= reviewEndsAt(session)) throw new ConflictException('This session has finalized.');
        await tx.gameSession.update({ where: { id }, data: { cancelledAt: now } });
      }
      await tx.sessionModeration.create({ data: { sessionId: id, action, adminId, reason, createdAt: now } });
      return { action };
    });
  }

  private async requireAdmin(auth: string | undefined) {
    const profile = await this.profiles.getProfile(auth);
    if (!profile.capabilities.moderate) throw new ForbiddenException();
    return profile.id;
  }
}
