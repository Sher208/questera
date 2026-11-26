CREATE TYPE "ChallengeAttemptStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "ChallengeRun" (
    "id" UUID NOT NULL,
    "experienceId" UUID NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "playerId" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ChallengeRun_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ChallengeRun_experienceId_versionNumber_fkey" FOREIGN KEY ("experienceId", "versionNumber")
        REFERENCES "ExperienceVersion"("experienceId", "number") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ChallengeRun_playerId_fkey" FOREIGN KEY ("playerId")
        REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ChallengeRun_experienceId_versionNumber_playerId_key"
    ON "ChallengeRun"("experienceId", "versionNumber", "playerId");

CREATE TABLE "ChallengeAttempt" (
    "runId" UUID NOT NULL,
    "id" UUID NOT NULL,
    "challengeId" UUID NOT NULL,
    "answer" TEXT,
    "status" "ChallengeAttemptStatus" NOT NULL,
    CONSTRAINT "ChallengeAttempt_pkey" PRIMARY KEY ("runId", "id"),
    CONSTRAINT "ChallengeAttempt_runId_fkey" FOREIGN KEY ("runId")
        REFERENCES "ChallengeRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
