const fs = require('fs');
const path = require('path');
const { getTenantUploadDirectory } = require('./tenantStorage');
const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');

/**
 * Storage provider abstraction supporting existing tenant-scoped local disk
 * storage out of the box, with configuration detection for S3 / Cloudflare R2.
 * Existing `/uploads/...` URLs remain 100% compatible.
 */
const isCloudStorageConfigured = () =>
  Boolean(
    process.env.S3_BUCKET &&
    process.env.S3_ACCESS_KEY_ID &&
    process.env.S3_SECRET_ACCESS_KEY
  );

const getStorageConfigSummary = () => {
  const cloudReady = isCloudStorageConfigured();
  return {
    activeProvider: cloudReady ? 's3-compatible-configured' : 'local-disk',
    cloudConfigured: cloudReady,
    bucket: cloudReady ? process.env.S3_BUCKET : null,
    region: cloudReady ? process.env.S3_REGION || 'auto' : null,
    endpointHost: (() => {
      if (!cloudReady || !process.env.S3_ENDPOINT) return null;
      try {
        return new URL(process.env.S3_ENDPOINT).host;
      } catch {
        return 'custom';
      }
    })(),
    uploadsRootExists: fs.existsSync(UPLOADS_ROOT),
    note: cloudReady
      ? 'S3/R2 env keys detected. Install @aws-sdk/client-s3 and enable cloud PUT streaming when migrating historical /uploads files.'
      : 'Using local tenant-scoped disk storage (/uploads). Set S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_ENDPOINT, S3_REGION for Cloudflare R2 or AWS S3.',
  };
};

const saveBufferLocally = ({ companyId, folder = 'general', filename, buffer }) => {
  const dir = getTenantUploadDirectory(companyId, folder);
  fs.mkdirSync(dir, { recursive: true });
  const safeName = `${Date.now()}-${path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const fullPath = path.join(dir, safeName);
  fs.writeFileSync(fullPath, buffer);
  const relative = path.relative(UPLOADS_ROOT, fullPath).replace(/\\/g, '/');
  return {
    provider: 'local',
    key: relative,
    url: `/uploads/${relative}`,
    bytes: buffer.length,
  };
};

module.exports = {
  isCloudStorageConfigured,
  getStorageConfigSummary,
  saveBufferLocally,
};
