-- CreateEnum
CREATE TYPE "SessionVisibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateTable
CREATE TABLE "GameSession" (
    "id" UUID NOT NULL,
    "experienceId" UUID NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "hostId" UUID NOT NULL,
    "visibility" "SessionVisibility" NOT NULL,
    "inviteDigest" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "allowLateEntry" BOOLEAN NOT NULL,

    CONSTRAINT "GameSession_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GameSession_capacity_check" CHECK ("capacity" > 0),
    CONSTRAINT "GameSession_schedule_check" CHECK ("endsAt" > "startsAt"),
    CONSTRAINT "GameSession_invitation_check" CHECK (
        ("visibility" = 'PRIVATE' AND "inviteDigest" IS NOT NULL AND "inviteDigest" ~ '^[a-f0-9]{64}$')
        OR ("visibility" = 'PUBLIC' AND "inviteDigest" IS NULL)
    )
);

-- CreateTable
CREATE TABLE "SessionRegistration" (
    "sessionId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SessionRegistration_pkey" PRIMARY KEY ("sessionId","playerId")
);

-- CreateIndex
CREATE INDEX "GameSession_visibility_startsAt_id_idx" ON "GameSession"("visibility", "startsAt", "id");

-- AddForeignKey
ALTER TABLE "GameSession" ADD CONSTRAINT "GameSession_experienceId_versionNumber_fkey" FOREIGN KEY ("experienceId", "versionNumber") REFERENCES "ExperienceVersion"("experienceId", "number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameSession" ADD CONSTRAINT "GameSession_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionRegistration" ADD CONSTRAINT "SessionRegistration_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GameSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionRegistration" ADD CONSTRAINT "SessionRegistration_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
