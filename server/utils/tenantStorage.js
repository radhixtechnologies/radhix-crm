const fs = require('node:fs/promises');
const path = require('node:path');

const uploadsRoot = path.resolve(__dirname, '../../uploads');

const getCompanyId = (req) => {
  const company = req.user?.company;
  const id = company?._id || company;
  const companyId = id?.toString();
  if (!companyId || !/^[a-f\d]{24}$/i.test(companyId)) {
    const error = new Error('A valid company workspace is required for file uploads');
    error.statusCode = 403;
    throw error;
  }
  return companyId;
};

const getTenantUploadDirectory = (companyId, subdirectory, root = uploadsRoot) => {
  if (!/^[a-f\d]{24}$/i.test(String(companyId || '')) || !/^[a-z\d-]+$/i.test(String(subdirectory || ''))) {
    throw new Error('Invalid tenant upload directory');
  }
  return path.join(root, 'tenants', String(companyId), String(subdirectory));
};

const getPublicUploadUrl = (filePath, root = uploadsRoot) => {
  const relativePath = path.relative(root, filePath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new Error('Uploaded file is outside the public uploads directory');
  }
  return `/uploads/${relativePath.split(path.sep).join('/')}`;
};

const getTenantStorageUsageBytes = async (companyId, root = uploadsRoot) => {
  const tenantRoot = path.join(root, 'tenants', String(companyId || ''));
  const visit = async (directory) => {
    let entries;
    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') return 0;
      throw error;
    }

    let total = 0;
    for (const entry of entries) {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        total += await visit(entryPath);
      } else if (entry.isFile()) {
        total += (await fs.stat(entryPath)).size;
      }
    }
    return total;
  };

  return visit(tenantRoot);
};

const enforceTenantStorageQuota = async (req, root = uploadsRoot) => {
  const files = [req.file, ...(Array.isArray(req.files) ? req.files : [])].filter(Boolean);
  if (!files.length) return;

  const companyId = getCompanyId(req);
  const companyRoot = path.join(root, 'tenants', companyId);
  const company = req.user.company;
  const maxStorageGB = Number(company?.subscription?.plan?.limits?.maxStorageGB);
  if (!Number.isFinite(maxStorageGB) || maxStorageGB <= 0) {
    const error = new Error('The active plan does not have a valid storage limit');
    error.statusCode = 403;
    throw error;
  }

  const companyRootResolved = path.resolve(companyRoot) + path.sep;
  if (files.some((file) => !path.resolve(file.path).startsWith(companyRootResolved))) {
    const error = new Error('Uploaded file is outside the company storage area');
    error.statusCode = 400;
    throw error;
  }

  const usedBytes = await getTenantStorageUsageBytes(companyId, root);
  const maxBytes = maxStorageGB * 1024 ** 3;
  if (usedBytes > maxBytes) {
    await Promise.all(files.map((file) => fs.unlink(file.path)));
    const error = new Error(`Storage limit reached (${maxStorageGB} GB). Upgrade your plan or remove files before uploading more.`);
    error.statusCode = 413;
    throw error;
  }

  for (const file of files) {
    file.publicUrl = getPublicUploadUrl(file.path, root);
  }
};

const withTenantStorageQuota = (uploadMiddleware) => (req, res, next) => {
  uploadMiddleware(req, res, async (uploadError) => {
    if (uploadError) {
      if (!uploadError.statusCode) {
        uploadError.statusCode = uploadError.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      }
      return next(uploadError);
    }
    try {
      await enforceTenantStorageQuota(req);
      return next();
    } catch (error) {
      return next(error);
    }
  });
};

const removeTenantUploadByUrl = async (url, companyId) => {
  if (!companyId || typeof url !== 'string') return false;
  const uploadPrefix = '/uploads/';
  if (!url.startsWith(uploadPrefix)) return false;
  const companyRoot = path.resolve(uploadsRoot, 'tenants', String(companyId));
  const filePath = path.resolve(uploadsRoot, url.slice(uploadPrefix.length));
  const relativePath = path.relative(companyRoot, filePath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) return false;

  try {
    await fs.unlink(filePath);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
};

module.exports = {
  uploadsRoot,
  getCompanyId,
  getTenantUploadDirectory,
  getPublicUploadUrl,
  getTenantStorageUsageBytes,
  enforceTenantStorageQuota,
  withTenantStorageQuota,
  removeTenantUploadByUrl,
};
