import { createClerkClient } from '@clerk/backend';
import { verifyWebhook } from '@clerk/backend/webhooks';
import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { RuntimeConfig } from './config.js';
import { IdentityProvider, type VerifiedIdentity } from './identity-provider.js';

@Injectable()
export class SessionService implements IdentityProvider {
  private readonly settings;
  private readonly clerk;

  constructor(config: RuntimeConfig) {
    this.settings = config.values.auth;
    const settings = this.settings;
    this.clerk = settings && createClerkClient({ secretKey: settings.secretKey, publishableKey: settings.publishableKey });
  }

  async authenticate(authorization: string | undefined): Promise<VerifiedIdentity> {
    if (!authorization || !/^Bearer [\w.-]+$/i.test(authorization)) throw new UnauthorizedException();
    const settings = this.settings;
    if (!this.clerk || !settings) throw new ServiceUnavailableException('Authentication is disabled.');

    const request = new Request(settings.issuer, { headers: { authorization } });
    const state = await this.clerk.authenticateRequest(request, {
      acceptsToken: 'session_token',
      issuer: settings.issuer,
      audience: settings.audience,
      jwtKey: settings.jwtKey,
      authorizedParties: settings.authorizedParties,
    });
    const session = state.toAuth({ treatPendingAsSignedOut: true });
    const claims = session?.sessionClaims;
    if (!session?.userId || claims?.iss !== settings.issuer ||
      !claims.azp || !settings.authorizedParties.includes(claims.azp)) {
      throw new UnauthorizedException();
    }
    return { issuer: settings.issuer, subject: session.userId };
  }

  async getDisplayName(identity: VerifiedIdentity) {
    if (!this.clerk || identity.issuer !== this.settings?.issuer) throw new ServiceUnavailableException();
    const user = await this.clerk.users.getUser(identity.subject);
    return [user.firstName, user.lastName].filter(Boolean).join(' ') || null;
  }

  async deletedIdentity(request: Request): Promise<VerifiedIdentity | undefined> {
    const settings = this.settings;
    if (!settings?.webhookSecret) throw new NotFoundException();
    const event = await verifyWebhook(request, { signingSecret: settings.webhookSecret }).catch(() => {
      throw new BadRequestException('Invalid webhook signature.');
    });
    if (event.type === 'user.deleted' && event.data.id) {
      return { issuer: settings.issuer, subject: event.data.id };
    }
  }
}
