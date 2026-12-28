const VaultDocument = require('../models/VaultDocument');
const User = require('../models/User');
const Notification = require('../models/Notification');

const runVaultExpiryReminders = async (now = new Date()) => {
  const docs = await VaultDocument.find({}).lean();
  let notified = 0;

  for (const doc of docs) {
    const daysLeft = Math.ceil((new Date(doc.expiryDate).getTime() - now.getTime()) / 86400000);
    const remindWindow = Number(doc.reminderDaysBefore) || 30;
    const isCritical = daysLeft < 0 || daysLeft === 1 || daysLeft === 7 || daysLeft === remindWindow;
    if (!isCritical) continue;

    const admins = await User.find({
      isActive: true,
      role: { $in: ['admin', 'super_admin'] },
      ...(doc.company ? { company: doc.company } : {}),
    }).select('_id').limit(5).lean();

    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const label = daysLeft < 0 ? `EXPIRED (${Math.abs(daysLeft)}d ago)` : `expiring in ${daysLeft}d`;

    for (const adm of admins) {
      const exists = await Notification.exists({
        user: adm._id,
        'relatedEntity.entityType': 'VaultDocument',
        'relatedEntity.entityId': doc._id,
        createdAt: { $gte: startOfDay },
      });
      if (exists) continue;
      await Notification.create({
        user: adm._id,
        title: `Compliance Alert: ${doc.title}`,
        message: `${doc.category.toUpperCase()} document "${doc.title}" is ${label}. Renew soon.`,
        type: 'warning',
        relatedEntity: { entityType: 'VaultDocument', entityId: doc._id },
        actionUrl: '/settings/document-vault',
      }).catch(() => {});
      notified += 1;
    }
  }
  return { checked: docs.length, notified };
};

module.exports = runVaultExpiryReminders;
