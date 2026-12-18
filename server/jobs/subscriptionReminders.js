const Company = require('../models/Company');
const Notification = require('../models/Notification');
const { sendEmail } = require('../utils/emailService');

const DAY_MS = 24 * 60 * 60 * 1000;

const resolveReminderMilestone = (subscription, now = new Date()) => {
  if (!subscription) return null;
  const status = String(subscription.status || '').toLowerCase();
  if (!['trial', 'active'].includes(status)) return null;

  const rawExpiry = status === 'trial'
    ? subscription.trialEndsAt || subscription.currentPeriodEnd
    : subscription.currentPeriodEnd;
  if (!rawExpiry) return null;

  const expiry = new Date(rawExpiry);
  if (Number.isNaN(expiry.getTime())) return null;

  const msLeft = expiry.getTime() - now.getTime();
  if (msLeft <= 0) {
    return { milestone: 'expired', daysLeft: 0, shouldExpire: true, expiry };
  }

  const daysLeft = Math.ceil(msLeft / DAY_MS);
  if (status === 'trial') {
    if (daysLeft <= 1) return { milestone: 'trial_1d', daysLeft, shouldExpire: false, expiry };
    if (daysLeft <= 3) return { milestone: 'trial_3d', daysLeft, shouldExpire: false, expiry };
  } else if (status === 'active' && daysLeft <= 5) {
    return { milestone: 'active_5d', daysLeft, shouldExpire: false, expiry };
  }

  return null;
};

const buildReminderCopy = (company, evaluation) => {
  const { milestone, daysLeft, expiry } = evaluation;
  const dateText = expiry.toLocaleDateString('en-IN');
  const workspaceName = company.name || 'Your Workspace';

  if (milestone === 'expired') {
    return {
      title: `${workspaceName} subscription has ended`,
      subject: `Action Required: ${workspaceName} CRM access paused`,
      body: `Your ${company.subscription?.planSlug?.toUpperCase() || 'CRM'} workspace subscription expired on ${dateText}. Upgrade or renew from My Subscription to resume access.`,
      type: 'warning',
    };
  }
  if (milestone === 'trial_1d') {
    return {
      title: `Last day of your ${workspaceName} free trial`,
      subject: `Final Reminder: Your ${workspaceName} free trial ends tomorrow`,
      body: `Only ${daysLeft} day remaining in your free trial (ends ${dateText}). Upgrade now to avoid interruption.`,
      type: 'warning',
    };
  }
  if (milestone === 'trial_3d') {
    return {
      title: `${daysLeft} days left in your free trial`,
      subject: `${workspaceName}: ${daysLeft} days left in your Radhix CRM trial`,
      body: `Your 14-day free trial ends on ${dateText}. Choose a plan anytime inside My Subscription.`,
      type: 'info',
    };
  }
  return {
    title: `Subscription renewal due in ${daysLeft} days`,
    subject: `Renewal Reminder: ${workspaceName} CRM subscription (${dateText})`,
    body: `Your active CRM subscription expires on ${dateText}. Renew early to keep your team connected without downtime.`,
    type: 'info',
  };
};

const processSubscriptionReminders = async (deps = {}) => {
  const CompanyModel = deps.CompanyModel || Company;
  const NotificationModel = deps.NotificationModel || Notification;
  const sendEmailFn = deps.sendEmailFn || sendEmail;
  const now = deps.now || new Date();

  const candidates = await CompanyModel.find({
    'subscription.status': { $in: ['trial', 'active'] },
  }).populate('owner', 'name email');

  const appBase = (process.env.FRONTEND_URL || 'https://crm.radhix.com')
    .split(',')
    .map((s) => s.trim())
    .find(Boolean) || 'https://crm.radhix.com';
  const renewUrl = `${appBase.replace(/\/$/, '')}/subscription`;

  const stats = { checked: candidates.length, notified: 0, expired: 0 };

  for (const company of candidates) {
    const evaluation = resolveReminderMilestone(company.subscription, now);
    if (!evaluation) continue;

    if (evaluation.shouldExpire) {
      company.subscription.status = 'expired';
      stats.expired += 1;
    }

    const alreadySentSameMilestone = company.subscription.lastReminderType === evaluation.milestone;
    if (alreadySentSameMilestone) {
      if (evaluation.shouldExpire) {
        await company.save();
      }
      continue;
    }

    const copy = buildReminderCopy(company, evaluation);
    company.subscription.lastReminderType = evaluation.milestone;
    company.subscription.lastReminderSentAt = now;
    await company.save();

    if (company.owner?._id || company.owner) {
      await NotificationModel.create({
        user: company.owner._id || company.owner,
        title: copy.title,
        message: copy.body,
        type: copy.type,
        actionUrl: '/subscription',
      }).catch(() => {});
    }

    const recipientEmail = company.owner?.email || company.email;
    if (recipientEmail) {
      await sendEmailFn({
        to: recipientEmail,
        subject: copy.subject,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto;">
            <h2>${copy.title}</h2>
            <p>${copy.body}</p>
            <p style="margin: 22px 0;">
              <a href="${renewUrl}" style="display:inline-block;padding:11px 22px;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold;">
                Manage Subscription &amp; Renew →
              </a>
            </p>
          </div>
        `,
        text: `${copy.body} Visit ${renewUrl}`,
      }).catch(() => {});
    }

    stats.notified += 1;
  }

  return stats;
};

module.exports = {
  resolveReminderMilestone,
  processSubscriptionReminders,
};
