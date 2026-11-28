BEGIN;

CREATE TYPE "SessionTeamRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'UNAVAILABLE');

CREATE TABLE "SessionTeamRequest" (
  "id" UUID NOT NULL,
  "sessionId" UUID NOT NULL,
  "teamId" UUID NOT NULL,
  "recipientId" UUID NOT NULL,
  "status" "SessionTeamRequestStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SessionTeamRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SessionTeamRequest_sessionId_teamId_fkey" FOREIGN KEY ("sessionId", "teamId")
    REFERENCES "SessionTeam"("sessionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SessionTeamRequest_recipientId_fkey" FOREIGN KEY ("recipientId")
    REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SessionTeamRequest_sessionId_teamId_recipientId_key"
  ON "SessionTeamRequest"("sessionId", "teamId", "recipientId");
CREATE INDEX "SessionTeamRequest_recipientId_status_createdAt_idx"
  ON "SessionTeamRequest"("recipientId", "status", "createdAt");

COMMIT;
