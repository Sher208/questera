BEGIN;

CREATE TABLE "UserIdentity" (
  "issuer" TEXT NOT NULL,
  "providerSubject" TEXT NOT NULL,
  "userId" UUID,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserIdentity_pkey" PRIMARY KEY ("issuer", "providerSubject"),
  CONSTRAINT "UserIdentity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "UserIdentity_userId_idx" ON "UserIdentity"("userId");

INSERT INTO "UserIdentity" ("issuer", "providerSubject", "userId", "createdAt")
SELECT 'urn:questera:legacy-clerk', "clerkUserId", "id", "createdAt" FROM "User";

ALTER TABLE "User" ALTER COLUMN "clerkUserId" DROP NOT NULL;

COMMIT;
