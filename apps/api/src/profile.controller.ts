import { Controller, Get, Header, Headers } from '@nestjs/common';
import type { ProfileResponse } from '@questera/contracts';
import { DatabaseService } from './database.service.js';
import { SessionService } from './session.service.js';

@Controller({ path: 'me', version: '1' })
export class ProfileController {
  constructor(
    private readonly database: DatabaseService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async getProfile(@Headers('authorization') authorization: string | undefined): Promise<ProfileResponse> {
    const clerkUserId = await this.sessions.authenticate(authorization);
    const select = { id: true, displayName: true, role: true } as const;
    let profile = await this.database.user.findUnique({ where: { clerkUserId }, select });
    if (!profile) {
      const displayName = await this.sessions.getDisplayName(clerkUserId);
      profile = await this.database.user.upsert({
        where: { clerkUserId },
        create: { clerkUserId, displayName },
        update: { displayName },
        select,
      });
    }

    return {
      ...profile,
      capabilities: { play: true, host: true, moderate: profile.role === 'ADMINISTRATOR' },
    };
  }
}
