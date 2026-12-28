const Client = require('../models/Client');
const Notification = require('../models/Notification');
const User = require('../models/User');

const DAY_MS = 24 * 60 * 60 * 1000;

const getBucket = (diffDays) => {
  if (diffDays <= 0) return 'overdue';
  if (diffDays <= 1) return '1d';
  if (diffDays <= 7) return '7d';
  if (diffDays <= 15) return '15d';
  if (diffDays <= 30) return '30d';
  return null;
};

async function runAssetRenewalReminders() {
  const now = new Date();
  const clients = await Client.find({ 'assets.renewalDate': { $ne: null } })
    .select('name company tenantCompany createdBy assets')
    .limit(500);

  let notified = 0;

  for (const client of clients) {
    let dirty = false;
    for (const asset of client.assets || []) {
      if (!asset.renewalDate || asset.status === 'retired') continue;
      const diffDays = Math.ceil((new Date(asset.renewalDate).getTime() - now.getTime()) / DAY_MS);
      const bucket = getBucket(diffDays);
      if (!bucket || asset.lastReminderBucket === bucket) continue;

      let recipientId = client.createdBy;
      if (!recipientId && client.tenantCompany) {
        const adminUser = await User.findOne({
          company: client.tenantCompany,
          role: { $in: ['admin', 'super_admin', 'sales_manager'] },
          isActive: true,
        }).select('_id').lean();
        recipientId = adminUser?._id || null;
      }

      if (recipientId) {
        const created = await Notification.create({
          user: recipientId,
          type: bucket === 'overdue' ? 'warning' : 'reminder',
          title: bucket === 'overdue' ? `Asset Expired: ${asset.name}` : `Renewal Due (${bucket}): ${asset.name}`,
          message: `${client.company || client.name} — ${asset.name} (${asset.category}) renewal is ${bucket === 'overdue' ? 'overdue' : `due in ${diffDays} day(s)`}.`,
          actionUrl: '/sales/renewals',
          isRead: false,
        }).catch((err) => {
          console.error('[Asset Renewal Cron] Notification failed:', err.message);
          return null;
        });
        if (created) notified += 1;
      }

      if (bucket === 'overdue' && asset.status !== 'expired') {
        asset.status = 'expired';
      } else if ((bucket === '7d' || bucket === '1d') && asset.status === 'active') {
        asset.status = 'expiring';
      }
      asset.lastReminderBucket = bucket;
      asset.lastReminderSentAt = new Date();
      dirty = true;
    }

    if (dirty) {
      await client.save().catch(() => {});
    }
  }

  console.log(`[Asset Renewal Cron] Processed clients, notifications created: ${notified}`);
  return { notified };
}

module.exports = runAssetRenewalReminders;
