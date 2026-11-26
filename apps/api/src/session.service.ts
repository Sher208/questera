import { createClerkClient } from '@clerk/backend';
import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';

@Injectable()
export class SessionService {
  private readonly secretKey = process.env.CLERK_SECRET_KEY;
  private readonly publishableKey = process.env.CLERK_PUBLISHABLE_KEY;
  private readonly issuer = process.env.CLERK_ISSUER;
  private readonly authorizedParties = (process.env.CLERK_AUTHORIZED_PARTIES ?? '')
    .split(',').map((origin) => origin.trim()).filter(Boolean);

  private readonly clerk = this.secretKey && this.publishableKey
    ? createClerkClient({ secretKey: this.secretKey, publishableKey: this.publishableKey })
    : undefined;

  async authenticate(authorization: string | undefined) {
    if (!authorization || !/^Bearer [\w.-]+$/i.test(authorization)) {
      throw new UnauthorizedException();
    }
    if (!this.clerk || !this.issuer || !this.authorizedParties.length) {
      throw new ServiceUnavailableException('Set up Clerk to enable authentication.');
    }

    const request = new Request('http://127.0.0.1:3001/api/v1/me', {
      headers: { authorization },
    });
    const state = await this.clerk.authenticateRequest(request, {
      acceptsToken: 'session_token',
      issuer: this.issuer,
      authorizedParties: this.authorizedParties,
    });
    const session = state.toAuth({ treatPendingAsSignedOut: true });
    const origin = session?.sessionClaims?.azp;
    if (!session?.userId || !origin || !this.authorizedParties.includes(origin)) {
      throw new UnauthorizedException();
    }
    return session.userId;
  }

  async getDisplayName(userId: string) {
    if (!this.clerk) throw new ServiceUnavailableException();
    const user = await this.clerk.users.getUser(userId);
    return [user.firstName, user.lastName].filter(Boolean).join(' ') || null;
  }
}
