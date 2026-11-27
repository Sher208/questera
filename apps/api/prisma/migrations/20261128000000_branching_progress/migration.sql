ALTER TABLE "ChallengeRun" ADD COLUMN "activeChallengeId" UUID;

UPDATE "ChallengeRun" AS run
SET "activeChallengeId" = (version.snapshot -> 'challenges' -> run.position ->> 'id')::uuid
FROM "ExperienceVersion" AS version
WHERE version."experienceId" = run."experienceId"
  AND version.number = run."versionNumber"
  AND run.position > 0;
