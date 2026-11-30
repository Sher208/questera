CREATE TABLE "ChallengeHintReveal" (
    "runId" UUID NOT NULL,
    "challengeId" UUID NOT NULL,
    "hintIndex" INTEGER NOT NULL,
    "revealedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChallengeHintReveal_pkey" PRIMARY KEY ("runId", "challengeId", "hintIndex"),
    CONSTRAINT "ChallengeHintReveal_hintIndex_check" CHECK ("hintIndex" >= 0 AND "hintIndex" < 5),
    CONSTRAINT "ChallengeHintReveal_runId_fkey" FOREIGN KEY ("runId") REFERENCES "ChallengeRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ChallengeHintReveal_revealedById_fkey" FOREIGN KEY ("revealedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
