import {
  BadRequestException, Body, ConflictException, Controller, Get, Header, Headers, Post,
} from '@nestjs/common';
import {
  experienceDraftSchema, publicationSchema, studioMutationSchema,
  type StudioExperience, type StudioResponse,
} from '@questera/contracts';
import { DatabaseService } from './database.service.js';
import type { Experience } from './generated/prisma/client.js';
import { ProfileService } from './profile.service.js';

function toStudioExperience(row: Experience): StudioExperience {
  return {
    id: row.id,
    revision: row.revision,
    publishedVersion: row.publishedVersion,
    draft: experienceDraftSchema.parse(row.draft),
  };
}

@Controller({ path: 'studio', version: '1' })
export class StudioController {
  constructor(private readonly db: DatabaseService, private readonly profiles: ProfileService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async load(@Headers('authorization') authorization: string | undefined): Promise<StudioResponse> {
    const { id: ownerId } = await this.profiles.getProfile(authorization);
    const now = new Date();
    const [cities, experiences, sessions] = await Promise.all([
      this.db.city.findMany({ where: { enabled: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, timeZone: true } }),
      this.db.experience.findMany({ where: { ownerId }, orderBy: { updatedAt: 'desc' } }),
      this.db.gameSession.findMany({
        where: {
          hostId: ownerId, unlistedAt: null, cancelledAt: null, endsAt: { gt: now },
          OR: [{ allowLateEntry: true }, { startsAt: { gt: now } }],
        },
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        select: { id: true, experienceId: true, startsAt: true, visibility: true, format: true },
      }),
    ]);
    return {
      cities,
      experiences: experiences.map(toStudioExperience),
      shareableSessions: sessions.map(session => ({ ...session, startsAt: session.startsAt.toISOString() })),
    };
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  async save(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    const { id: ownerId } = await this.profiles.getProfile(authorization);
    const parsed = studioMutationSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(formatIssues(parsed.error.issues));
    const { draft, baseline, publish } = parsed.data;
    if (publish) {
      const validation = publicationSchema.safeParse(draft);
      if (!validation.success) throw new BadRequestException(formatIssues(validation.error.issues));
    }

    return this.db.$transaction(async (tx) => {
      const city = await tx.city.findFirst({ where: { id: draft.cityId, enabled: true } });
      if (!city) throw new BadRequestException('Choose an enabled city.');
      const changes = { cityId: city.id, draft };
      let row: Experience;
      if (baseline) {
        const result = await tx.experience.updateManyAndReturn({
          where: { id: baseline.id, revision: baseline.revision, ownerId },
          data: { ...changes, revision: { increment: 1 }, publishedVersion: { increment: publish ? 1 : 0 } },
        });
        if (!result[0]) throw new ConflictException('This draft is unavailable or has changed. Reload Studio before saving again.');
        row = result[0];
      } else {
        row = await tx.experience.create({ data: { ...changes, ownerId, publishedVersion: publish ? 1 : 0 } });
      }
      if (publish) {
        await tx.experienceVersion.create({
          data: {
            experienceId: row.id,
            number: row.publishedVersion,
            snapshot: { ...draft, city: { id: city.id, name: city.name, timeZone: city.timeZone } },
          },
        });
      }
      return toStudioExperience(row);
    });
  }
}

function formatIssues(issues: { path: PropertyKey[]; message: string }[]) {
  return issues.map(({ path, message }) => `${path.map(String).join('.')}: ${message}`);
}
