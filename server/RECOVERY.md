# Account security and recovery

Use a secret manager to provide a persistent MFA_ENCRYPTION_KEY on every API instance. Use 32 independently generated random bytes encoded as 64 hex characters. Preserve this key separately from the database. Losing it prevents normal authenticator verification. Local development can use the ignored server/.env.local file. Restart the API after configuration.

Open Account Security, confirm your password, scan the QR code, verify a fresh code and store the eight single-use recovery codes securely. Test a new login before closing your existing session. Existing sessions remain active.

## Daily logical archive

Supply MONGODB_URI with an explicit database, CRM_BACKUP_KEY with another independent 64-character hex key and CRM_BACKUP_DIR with an existing absolute private directory outside the repository. Restrict access to the service account. Keep the backup key separate from the archives. Set CRM_BACKUP_ENABLED=true on one always-running API instance for daily runs at 02:00 UTC. Monitor completion logs, free space and archive age. Configure retention and off-site replication separately. Incomplete .partial files are never valid backups.

Run from server with environment variables injected by your secret manager.

```sh
node jobs/databaseBackup.js backup
```

For a recovery drill, point MONGODB_URI at a separate isolated MongoDB instance with permission to create a database. Keep the same key and private archive directory. Run the following with the actual archive path.

```sh
node jobs/databaseBackup.js restore-test /private/archives/example.enc
```

The command checks authenticity before import and prints the new crm_restore_ database name on success. Compare counts, indexes and representative records before switching any application over. A failed import can leave a partial scratch database. Review and retire scratch databases after verification.

Archives contain regular collections including sensitive user data. They exclude external file storage, server credentials and system collections. Views, time series and encrypted collections are unsupported. Test special indexes and BSON types on your own dataset. TTL indexes can expire records after restore. Concurrent writes may produce inconsistent data across collections. Use a quiet window or managed point-in-time snapshots for transactional recovery.
