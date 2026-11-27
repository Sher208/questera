import { BadRequestException, Controller, HttpCode, Post, RawBodyRequest, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { ProfileService } from './profile.service.js';
import { SessionService } from './session.service.js';

@Controller({ path: 'webhooks/clerk', version: '1' })
export class IdentityWebhookController {
  constructor(private readonly sessions: SessionService, private readonly profiles: ProfileService) {}

  @Post()
  @HttpCode(204)
  async receive(@Req() request: RawBodyRequest<IncomingMessage>) {
    if (!request.rawBody) throw new BadRequestException('Expected a JSON webhook.');
    const headers = new Headers();
    for (const name of ['svix-id', 'svix-timestamp', 'svix-signature']) {
      const value = request.headers[name];
      if (typeof value === 'string') headers.set(name, value);
    }
    const identity = await this.sessions.deletedIdentity(new Request('https://localhost', {
      method: 'POST', headers, body: new Uint8Array(request.rawBody),
    }));
    if (identity) await this.profiles.revoke(identity);
  }
}
