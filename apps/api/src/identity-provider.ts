export type VerifiedIdentity = { issuer: string; subject: string };

export abstract class IdentityProvider {
  abstract authenticate(authorization: string | undefined): Promise<VerifiedIdentity>;
  abstract getDisplayName(identity: VerifiedIdentity): Promise<string | null>;
}
