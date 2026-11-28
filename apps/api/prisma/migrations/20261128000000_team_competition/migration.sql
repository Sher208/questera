BEGIN;

CREATE TYPE "SessionFormat" AS ENUM ('SOLO', 'TEAM');
CREATE TYPE "SessionCompetition" AS ENUM ('COMPLETION', 'FASTEST_FINISH');
CREATE TYPE "SessionModerationAction" AS ENUM ('UNLIST', 'CANCEL');

ALTER TABLE "GameSession"
  ADD COLUMN "format" "SessionFormat" NOT NULL DEFAULT 'SOLO',
  ADD COLUMN "competition" "SessionCompetition" NOT NULL DEFAULT 'COMPLETION',
  ADD COLUMN "reviewMinutes" INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN "unlistedAt" TIMESTAMP(3),
  ADD COLUMN "cancelledAt" TIMESTAMP(3),
  ADD CONSTRAINT "GameSession_reviewMinutes_check" CHECK ("reviewMinutes" BETWEEN 0 AND 1440);

CREATE TABLE "SessionTeam" (
  "sessionId" UUID NOT NULL,
  "id" UUID NOT NULL,
  "captainId" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "inviteDigest" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SessionTeam_pkey" PRIMARY KEY ("sessionId", "id"),
  CONSTRAINT "SessionTeam_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GameSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SessionTeam_sessionId_captainId_fkey" FOREIGN KEY ("sessionId", "captainId")
    REFERENCES "SessionRegistration"("sessionId", "playerId") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SessionTeam_sessionId_captainId_key" ON "SessionTeam"("sessionId", "captainId");
CREATE UNIQUE INDEX "SessionTeam_inviteDigest_key" ON "SessionTeam"("inviteDigest");

ALTER TABLE "SessionRegistration"
  ADD COLUMN "teamId" UUID,
  ADD CONSTRAINT "SessionRegistration_sessionId_teamId_fkey" FOREIGN KEY ("sessionId", "teamId")
    REFERENCES "SessionTeam"("sessionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "SessionRegistration_sessionId_teamId_idx" ON "SessionRegistration"("sessionId", "teamId");

ALTER TABLE "ChallengeAttempt" ADD COLUMN "submittedById" UUID;
UPDATE "ChallengeAttempt" AS attempt SET "submittedById" = run."playerId"
  FROM "ChallengeRun" AS run WHERE attempt."runId" = run."id";
ALTER TABLE "ChallengeAttempt"
  ALTER COLUMN "submittedById" SET NOT NULL,
  ADD CONSTRAINT "ChallengeAttempt_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ChallengeRun"
  ALTER COLUMN "playerId" DROP NOT NULL,
  ADD COLUMN "teamId" UUID,
  ADD COLUMN "completedAt" TIMESTAMP(3),
  ADD CONSTRAINT "ChallengeRun_actor_check" CHECK (
    ("playerId" IS NOT NULL AND "teamId" IS NULL)
    OR ("playerId" IS NULL AND "teamId" IS NOT NULL AND "sessionId" IS NOT NULL)
  ),
  ADD CONSTRAINT "ChallengeRun_sessionId_teamId_fkey" FOREIGN KEY ("sessionId", "teamId")
    REFERENCES "SessionTeam"("sessionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "ChallengeRun_sessionId_teamId_key" ON "ChallengeRun"("sessionId", "teamId");

CREATE TABLE "SessionModeration" (
  "sessionId" UUID NOT NULL,
  "action" "SessionModerationAction" NOT NULL,
  "adminId" UUID NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SessionModeration_pkey" PRIMARY KEY ("sessionId", "action"),
  CONSTRAINT "SessionModeration_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GameSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SessionModeration_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

COMMIT;
