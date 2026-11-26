ALTER TABLE "ChallengeAttempt"
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "reviewedAt" TIMESTAMP(3),
  ADD COLUMN "feedback" TEXT;

CREATE TABLE "PhotoEvidence" (
  "runId" UUID NOT NULL,
  "attemptId" UUID NOT NULL,
  "objectKey" TEXT NOT NULL UNIQUE,
  "digest" TEXT NOT NULL,
  "byteSize" INTEGER NOT NULL,
  CONSTRAINT "PhotoEvidence_pkey" PRIMARY KEY ("runId", "attemptId"),
  CONSTRAINT "PhotoEvidence_attempt_fkey" FOREIGN KEY ("runId", "attemptId")
    REFERENCES "ChallengeAttempt"("runId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "SessionReferencePhoto" (
  "sessionId" UUID NOT NULL,
  "challengeId" UUID NOT NULL,
  "objectKey" TEXT NOT NULL UNIQUE,
  CONSTRAINT "SessionReferencePhoto_pkey" PRIMARY KEY ("sessionId", "challengeId"),
  CONSTRAINT "SessionReferencePhoto_sessionId_fkey" FOREIGN KEY ("sessionId")
    REFERENCES "GameSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
