-- Give existing drafts an explicit format. Published snapshots remain immutable
-- and use the contract's Challenge List default when no format was stored.
UPDATE "Experience"
SET "draft" = '{"format":"CHALLENGE_LIST","stops":[]}'::jsonb || "draft"
WHERE NOT ("draft" ? 'format') OR NOT ("draft" ? 'stops');
