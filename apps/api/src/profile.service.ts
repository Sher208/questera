import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { ProfileResponse } from '@questera/contracts';
import { RuntimeConfig } from './config.js';
import { DatabaseService } from './database.service.js';
import { IdentityProvider, type VerifiedIdentity } from './identity-provider.js';
import type { Prisma } from './generated/prisma/client.js';

const select = { id: true, displayName: true, role: true } as const;
const legacyIssuer = 'urn:questera:legacy-clerk';

@Injectable()
export class ProfileService {
  constructor(
    private readonly database: DatabaseService,
    private readonly sessions: IdentityProvider,
    private readonly config: RuntimeConfig,
  ) {}

  async getProfile(authorization: string | undefined): Promise<ProfileResponse> {
    const identity = await this.sessions.authenticate(authorization);
    const key = this.key(identity);
    const existing = await this.database.userIdentity.findUnique({
      where: { issuer_providerSubject: key }, include: { user: { select } },
    });
    if (existing?.revokedAt) throw new UnauthorizedException();
    const profile = existing?.user ?? await this.database.$transaction(async tx => {
      await this.lockIdentity(tx, identity);
      const current = await tx.userIdentity.findUnique({
        where: { issuer_providerSubject: key }, include: { user: { select } },
      });
      if (current?.revokedAt) throw new UnauthorizedException();
      if (current?.user) return current.user;
      const legacy = await this.legacyIdentity(tx, identity);
      if (legacy?.user) {
        const { user } = await tx.userIdentity.update({
          where: { issuer_providerSubject: { ...key, issuer: legacyIssuer } },
          data: { issuer: key.issuer }, include: { user: { select } },
        });
        if (user) return user;
      }
      // Only first sign-in needs the provider profile. Bound the time the transaction holds its lock.
      const displayName = await this.sessions.getDisplayName(identity);
      return tx.user.create({ data: { displayName, identities: { create: key } }, select });
    });

    return { ...profile, capabilities: { play: true, host: true, moderate: profile.role === 'ADMINISTRATOR' } };
  }

  async revoke(identity: VerifiedIdentity) {
    const key = this.key(identity);
    await this.database.$transaction(async tx => {
      await this.lockIdentity(tx, identity);
      const legacy = await this.legacyIdentity(tx, identity);
      const revokedAt = new Date();
      await tx.userIdentity.upsert({
        where: { issuer_providerSubject: key },
        create: { ...key, revokedAt, userId: legacy?.userId },
        update: {},
      });
      await tx.userIdentity.updateMany({ where: { ...key, revokedAt: null }, data: { revokedAt } });
    });
  }

  private key(identity: VerifiedIdentity) {
    return { issuer: identity.issuer, providerSubject: identity.subject };
  }

  private async lockIdentity(tx: Prisma.TransactionClient, identity: VerifiedIdentity) {
    const key = JSON.stringify([identity.issuer, identity.subject]);
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }

  private legacyIdentity(tx: Prisma.TransactionClient, identity: VerifiedIdentity) {
    if (identity.issuer !== this.config.values.legacyIdentityIssuer) return undefined;
    return tx.userIdentity.findUnique({
      where: { issuer_providerSubject: { issuer: legacyIssuer, providerSubject: identity.subject } },
      include: { user: { select } },
    });
  }
}
