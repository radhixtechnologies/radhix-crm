const { createHash } = require('node:crypto');
const { getIstDayRange } = require('../utils/followUpSync');
const mongoose = require('mongoose');
const WorkflowRule = require('../models/WorkflowRule');
const Employee = require('../models/Employee');
const Lead = require('../models/Lead');
const FollowUp = require('../models/FollowUp');
const Notification = require('../models/Notification');
const Company = require('../models/Company');
const User = require('../models/User');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const DEFAULT_WORKFLOWS = [
  {
    name: 'Auto Round-Robin Lead Assignment',
    description: 'Distributes all newly captured leads equally among active sales representatives',
    triggerEvent: 'lead_created',
    actionType: 'round_robin_assign',
    actionConfig: { assignedRoles: ['sales_employee'] },
    isActive: false,
  },
  {
    name: 'Automatic 24-Hour Welcome Follow-up',
    description: 'Automatically creates a follow-up reminder for sales rep 24 hours after lead creation',
    triggerEvent: 'lead_created',
    actionType: 'auto_schedule_followup',
    actionConfig: { followUpHours: 24 },
    isActive: true,
  },
  {
    name: 'Hot Lead Instant Notification Alert',
    description: 'Notifies sales team immediately when a high-value or hot inquiry is registered',
    triggerEvent: 'lead_score_high',
    actionType: 'notify_sales_rep',
    actionConfig: {
      notificationTitle: '🔥 High-Intent Lead Detected!',
      notificationMessage: 'A new high-score lead requires urgent attention.',
    },
    isActive: true,
  },
  {
    name: 'Auto-Elevate High Value Inquiries to Hot',
    description: 'Automatically marks inquiries with deal value over ₹50,000 as Hot Temperature',
    triggerEvent: 'lead_created',
    actionType: 'set_lead_temperature',
    actionConfig: { targetTemperature: 'hot' },
    isActive: true,
  },
];

// Helper to atomically seed defaults once & prevent duplicates across concurrent mounts
const seedDefaultsForCompany = async (companyId, userId) => {
  if (!companyId) return;
  const existing = await WorkflowRule.find({ company: companyId }).select('name triggerEvent actionType createdAt isActive').sort({ createdAt: 1 }).lean();

  // Remove exact duplicate rule rows created by prior non-atomic seeding
  const seenKeys = new Set();
  const duplicateIds = [];
  for (const rule of existing) {
    const key = `${rule.triggerEvent}::${rule.actionType}::${String(rule.name || '').trim().toLowerCase()}`;
    if (seenKeys.has(key)) {
      duplicateIds.push(rule._id);
    } else {
      seenKeys.add(key);
    }
  }
  if (duplicateIds.length > 0) {
    await WorkflowRule.deleteMany({ _id: { $in: duplicateIds } }).catch(() => {});
  }

  if (existing.length === 0) {
    const ops = DEFAULT_WORKFLOWS.map((w) => ({
      updateOne: {
        filter: { company: companyId, triggerEvent: w.triggerEvent, actionType: w.actionType, name: w.name },
        update: { $setOnInsert: { ...w, company: companyId, createdBy: userId } },
        upsert: true,
      },
    }));
    await WorkflowRule.bulkWrite(ops, { ordered: false }).catch((err) => {
      if (err?.code !== 11000 && !err?.writeErrors?.every?.((e) => e.code === 11000)) {
        throw err;
      }
    });
  }
};

// GET /api/workflows
exports.getWorkflows = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    if (companyId) {
      await seedDefaultsForCompany(companyId, req.user._id);
    }

    const query = await applyTenantScope({}, req.user, 'default');
    const rawWorkflows = await WorkflowRule.find(query).sort({ createdAt: -1 });
    const seen = new Set();
    const workflows = rawWorkflows.filter((w) => {
      const k = `${w.company || 'global'}::${w.triggerEvent}::${w.actionType}::${String(w.name || '').trim().toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    res.json({ success: true, data: workflows });
  } catch (error) {
    console.error('Error fetching workflows:', error);
    res.status(500).json({ success: false, message: 'Server error fetching workflows' });
  }
};

// POST /api/workflows
exports.createWorkflow = async (req, res) => {
  try {
    const { name, description, triggerEvent, actionType, actionConfig, isActive } = req.body;
    if (!name || !triggerEvent || !actionType) {
      return res.status(400).json({ success: false, message: 'Name, trigger, and action are required' });
    }

    const companyId = await getTenantCompanyId(req.user);
    if (!['lead_created','lead_status_changed','lead_score_high'].includes(triggerEvent) ||
        !['round_robin_assign','auto_schedule_followup','notify_sales_rep','set_lead_temperature'].includes(actionType)) {
      return res.status(400).json({ success: false, message: 'Unsupported workflow' });
    }
    const hours = Number(actionConfig?.followUpHours ?? 24);
    if (actionType === 'auto_schedule_followup' && (!Number.isInteger(hours) || hours < 1 || hours > 168)) {
      return res.status(400).json({ success: false, message: 'Choose a delay of 1 to 168 hours.' });
    }
    const workflow = await WorkflowRule.create({
      name,
      description,
      triggerEvent,
      actionType,
      actionConfig: actionConfig || {},
      isActive: isActive !== undefined ? isActive : true,
      company: companyId || null,
      createdBy: req.user._id,
    });

    res.status(201).json({ success: true, data: workflow });
  } catch (error) {
    if (error.name === 'ValidationError') return res.status(400).json({ success: false, message: 'Invalid rule conditions' });
    console.error('Error creating workflow:', error);
    res.status(500).json({ success: false, message: 'Failed to create workflow rule' });
  }
};

// PUT /api/workflows/:id/toggle
exports.toggleWorkflow = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid workflow id' });
    }
    const workflow = await WorkflowRule.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));
    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Workflow not found' });
    }

    workflow.isActive = !workflow.isActive;
    await workflow.save();

    res.json({ success: true, data: workflow });
  } catch (error) {
    console.error('Error toggling workflow:', error);
    res.status(500).json({ success: false, message: 'Failed to toggle workflow' });
  }
};

// DELETE /api/workflows/:id
exports.deleteWorkflow = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid workflow id' });
    }
    const workflow = await WorkflowRule.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));
    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Workflow not found' });
    }

    await workflow.deleteOne();
    res.json({ success: true, message: 'Workflow rule removed successfully' });
  } catch (error) {
    console.error('Error deleting workflow:', error);
    res.status(500).json({ success: false, message: 'Failed to delete workflow' });
  }
};

/**
 * Resolve eligible active Sales employees for a tenant strictly within that company.
 */
const getEligibleSalesEmployees = async (companyTarget) => {
  const baseFilter = { status: 'active', deletedAt: null };
  const sortOrder = { createdAt: 1, _id: 1 };

  if (!companyTarget) {
    const sales = await Employee.find({ ...baseFilter, department: 'Sales', company: null }).sort(sortOrder);
    return sales;
  }

  const companyUsers = await User.find({ company: companyTarget }).select('_id').lean();
  const companyUserIds = companyUsers.map((u) => u._id);
  const companyScopeOr = [
    { company: companyTarget },
    ...(companyUserIds.length > 0 ? [{ user: { $in: companyUserIds } }] : []),
  ];

  // Strict tenant-scoped Sales employees first (case-insensitive)
  const salesEmployees = await Employee.find({
    ...baseFilter,
    department: { $regex: /sales/i },
    $or: companyScopeOr,
  }).sort(sortOrder);
  if (salesEmployees.length > 0) return salesEmployees;

  // Fallback to any active employees belonging strictly to this tenant company
  return Employee.find({ ...baseFilter, $or: companyScopeOr }).sort(sortOrder).limit(50);
};

/**
 * ENGINE: Execute active workflow triggers
 * Called internally on Lead creation, score update, or status change
 */
exports.executeWorkflowEngine = async (triggerEvent, lead, extraContext = {}) => {
  try {
    const ruleQuery = { triggerEvent, isActive: true };
    if (lead?.tenantCompany) {
      await seedDefaultsForCompany(lead.tenantCompany, lead.createdBy);
      ruleQuery.company = lead.tenantCompany;
    } else {
      ruleQuery.company = null;
    }

    const rules = await WorkflowRule.find(ruleQuery);
    const openingScore = lead.qualificationScore || 0;
    rules.sort((a, b) => Number(b.actionType === 'round_robin_assign') - Number(a.actionType === 'round_robin_assign'));

    for (const rule of rules) {
      try {
        if (rule.actionConfig?.stage && rule.actionConfig.stage !== lead.status) continue;
        if (openingScore < (rule.actionConfig?.minScore || 0)) continue;
        switch (rule.actionType) {
          case 'round_robin_assign': {
            if (!lead.assignedTo) {
              const companyTarget = lead.tenantCompany || rule.company;
              const salesEmployees = await getEligibleSalesEmployees(companyTarget);

              if (salesEmployees.length > 0) {
                const updatedRule = await WorkflowRule.findByIdAndUpdate(
                  rule._id,
                  { $inc: { executionCount: 1 }, $set: { lastExecutedAt: new Date() } },
                  { new: true }
                );
                const counter = Math.max(0, (updatedRule?.executionCount || 1) - 1);
                const targetIdx = counter % salesEmployees.length;
                const assignedEmployee = salesEmployees[targetIdx];

                await Lead.findByIdAndUpdate(lead._id, { assignedTo: assignedEmployee._id });
                lead.assignedTo = assignedEmployee._id;

                if (assignedEmployee.user) {
                  await Notification.create({
                    user: assignedEmployee.user?._id || assignedEmployee.user,
                    title: '🎯 New Lead Assigned',
                    message: `Lead "${lead.name}" has been assigned to you.`,
                    type: 'reminder',
                    relatedEntity: { entityType: 'lead', entityId: lead._id },
                    actionUrl: `/sales/leads/${lead._id}`,
                  }).catch(() => {});
                }
              }
            }
            break;
          }

          case 'auto_schedule_followup': {
            const hours = Number(rule.actionConfig?.followUpHours ?? 24);
            if (!Number.isFinite(hours) || hours <= 0) break;
            const current = await Lead.findOne({
              _id: lead._id, tenantCompany: rule.company || null, isDeleted: { $ne: true },
              status: { $in: ['new', 'contacted', 'qualified'] }, followUpDate: null,
            }).select('assignedTo createdBy name status');
            if (!current?.assignedTo) break;
            const creator = current.createdBy || rule.createdBy || (await Employee.findById(current.assignedTo))?.user;
            if (!creator || await FollowUp.exists({ type: 'lead', relatedId: current._id, status: { $in: ['pending', 'overdue'] } })) break;
            const due = new Date(Date.now() + hours * 3600000);
            const scheduledDate = getIstDayRange(due).start;
            const scheduledTime = new Date(due.getTime() + 19800000).toISOString().slice(11, 16);
            // A replay of the same event cannot create a second task.
            const key = [current._id, triggerEvent, triggerEvent === 'lead_created' ? '' : current.status].join(':');
            const taskId = new mongoose.Types.ObjectId(createHash('sha256').update(key).digest('hex').slice(0, 24));
            const inserted = await FollowUp.updateOne({ _id: taskId }, { $setOnInsert: {
              company: rule.company || null, type: 'lead', relatedId: current._id,
              title: 'Follow-up: ' + current.name, description: 'Scheduled by ' + rule.name,
              scheduledDate, scheduledTime, typeOfFollowUp: 'call', status: 'pending',
              assignedTo: current.assignedTo, createdBy: creator,
            } }, { upsert: true, runValidators: true });
            if (!inserted.upsertedCount) break;
            const linked = await Lead.updateOne({
              _id: current._id, followUpDate: null, assignedTo: current.assignedTo,
              status: current.status, isDeleted: { $ne: true },
            }, { $set: { followUpDate: scheduledDate, followUpTime: scheduledTime } });
            if (!linked.matchedCount) {
              await FollowUp.deleteOne({ _id: taskId, status: 'pending', scheduledDate, scheduledTime });
              break;
            }
            await WorkflowRule.updateOne({ _id: rule._id }, { $inc: { executionCount: 1 }, $set: { lastExecutedAt: new Date() } });
            break;
          }

          case 'set_lead_temperature': {
            const minVal = rule.actionConfig?.minValue ?? 50000;
            if (lead.value && lead.value >= minVal) {
              const targetTemp = rule.actionConfig?.targetTemperature || 'hot';
              await Lead.findByIdAndUpdate(lead._id, {
                leadTemperature: targetTemp, qualificationScore: Lead.scoreTemperature(targetTemp),
              }, { runValidators: true });
              lead.leadTemperature = targetTemp;
              lead.qualificationScore = Lead.scoreTemperature(targetTemp);

              rule.executionCount += 1;
              rule.lastExecutedAt = new Date();
              await rule.save();
            }
            break;
          }

          case 'notify_sales_rep': {
            if (lead.assignedTo) {
              const employee = await Employee.findById(lead.assignedTo);
              if (employee?.user) {
                await Notification.create({
                  user: employee.user,
                  title: rule.actionConfig?.notificationTitle || '🔥 High-Intent Lead Alert',
                  message: `Lead ${lead.name} needs quick follow-up.`,
                  type: 'reminder',
                  relatedEntity: { entityType: 'lead', entityId: lead._id },
                  actionUrl: `/sales/leads/${lead._id}`,
                }).catch(() => {});

                rule.executionCount += 1;
                rule.lastExecutedAt = new Date();
                await rule.save();
              }
            }
            break;
          }

          default:
            break;
        }
      } catch (ruleErr) {
        console.warn(`[Workflow Engine] Error executing rule ${rule.name}:`, ruleErr.message);
      }
    }
    if ((triggerEvent === 'lead_created' || (triggerEvent === 'lead_status_changed' && openingScore < 70)) &&
        lead.qualificationScore >= 70 && !['lost', 'converted'].includes(lead.status)) {
      await exports.executeWorkflowEngine('lead_score_high', lead, extraContext);
    }
  } catch (engineErr) {
    console.error('[Workflow Engine] Execution failed:', engineErr.message);
  }
};

