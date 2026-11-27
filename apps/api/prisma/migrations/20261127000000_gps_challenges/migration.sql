CREATE TYPE "LocationResult" AS ENUM ('VERIFIED', 'OUTSIDE_RADIUS', 'LOW_ACCURACY', 'STALE');
ALTER TABLE "ChallengeAttempt" ADD COLUMN "locationResult" "LocationResult";
