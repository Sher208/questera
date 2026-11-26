ALTER TABLE "ChallengeRun" ADD COLUMN "sessionId" UUID;

DROP INDEX "ChallengeRun_experienceId_versionNumber_playerId_key";

CREATE UNIQUE INDEX "ChallengeRun_playtest_key"
    ON "ChallengeRun"("experienceId", "versionNumber", "playerId") WHERE "sessionId" IS NULL;

CREATE UNIQUE INDEX "ChallengeRun_sessionId_playerId_key"
    ON "ChallengeRun"("sessionId", "playerId");

ALTER TABLE "ChallengeRun" ADD CONSTRAINT "ChallengeRun_sessionId_playerId_fkey"
    FOREIGN KEY ("sessionId", "playerId") REFERENCES "SessionRegistration"("sessionId", "playerId")
    ON DELETE RESTRICT ON UPDATE CASCADE;
