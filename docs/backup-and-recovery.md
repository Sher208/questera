# Backup and recovery

Use a PostgreSQL client at least as new as the server. Use a TLS-verified migration or backup role and provide credentials through an untracked service file and `.pgpass` with mode 0600. For these examples configure `questera-backup` and `questera-restore` in the PostgreSQL service file. Select only Questera schemas. On Supabase avoid dumping provider-owned schemas. The application tables currently live in `public`. A schema-filtered dump may exclude PostGIS extension definitions, so enable PostGIS on the destination first.

```sh
umask 077
backup="questera-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --dbname=service=questera-backup --format=custom --schema=public \
  --no-owner --no-acl --file="$backup"
pg_restore --list "$backup"
sha256sum "$backup" > "$backup.sha256"
```

Schedule the dump daily using cron or a systemd timer on a trusted host. Alert on failures and on a missed successful backup. Encrypt backups before upload with the team's backup public key and send the encrypted dump and checksum to a private off-site S3-compatible bucket with an independently scoped credential. The following commands use an `age` public recipient and a separately configured rclone S3 remote.

```sh
age -r "$BACKUP_RECIPIENT" -o "$backup.age" "$backup"
age -r "$BACKUP_RECIPIENT" -o "$backup.sha256.age" "$backup.sha256"
rclone copyto "$backup.age" "offsite:questera-backups/db/$backup.age"
rclone copyto "$backup.sha256.age" "offsite:questera-backups/db/$backup.sha256.age"
```

Keep the decryption key off the Pi and recovery-test it. Decrypt the dump and checksum into a restricted working directory before restoring. Apply a retention policy to the backup bucket, for example seven daily and four weekly copies within applicable quotas. Copy media independently to a private backup destination under identical keys. PostgreSQL backups alone cannot recover photos. If an exact restore point is needed, pause writes while taking the DB snapshot and syncing referenced objects.

Restore to an isolated compatible database first. If using an existing environment, create a new database for the restore to avoid overwriting it.

```sh
sha256sum --check "$backup.sha256"
psql 'service=questera-restore' -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS postgis'
pg_restore --dbname=service=questera-restore --schema=public \
  --no-owner --no-acl --exit-on-error --single-transaction "$backup"
```

Reapply target-specific least-privilege grants. Run Prisma migration status, compare row counts and verify identity mappings, evidence keys, sample object contents and protected flows using an isolated backend. Point it at a restored private media bucket and test an actual photo. Record restore time and the age of the recovered snapshot. Repeat after provider changes and periodically. No backup schedule or external monitor is provisioned by this repository.
