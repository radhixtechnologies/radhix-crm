const Notification = require('../models/Notification');
const Employee = require('../models/Employee');
const User = require('../models/User');
const Policy = require('../models/Policy');

/**
 * Policy Notification Service
 * Uses the unified Notification collection and embedded Policy.acknowledgments
 */

exports.notifyPolicyAssignment = async (policy, employeeIds = []) => {
    try {
        const notifications = [];

        for (const employeeId of employeeIds) {
            const employee = await Employee.findById(employeeId).populate('user');
            if (!employee || !employee.user) continue;

            const notification = await Notification.create({
                user: employee.user._id,
                type: 'info',
                title: 'New Policy Assigned',
                message: `A new ${policy.isMandatory ? 'mandatory ' : ''}policy "${policy.title}" has been assigned to you. ${policy.requiresAcknowledgment ? 'Please review and acknowledge.' : ''}`,
                actionUrl: `/hrm/policies/${policy._id}`,
            });
            notifications.push(notification);
        }

        return {
            success: true,
            notificationsSent: notifications.length,
            notifications,
            policyNotifications: [],
        };
    } catch (error) {
        console.error('Error sending policy assignment notifications:', error);
        throw error;
    }
};

exports.sendAcknowledgmentReminder = async (policy, employeeIds = []) => {
    try {
        const notifications = [];

        for (const employeeId of employeeIds) {
            const employee = await Employee.findById(employeeId).populate('user');
            if (!employee || !employee.user) continue;

            const notification = await Notification.create({
                user: employee.user._id,
                type: 'reminder',
                title: 'Policy Acknowledgment Reminder',
                message: `Reminder: Please acknowledge the ${policy.isMandatory ? 'mandatory ' : ''}policy "${policy.title}".`,
                actionUrl: `/hrm/policies/${policy._id}`,
            });
            notifications.push(notification);
        }

        return {
            success: true,
            remindersSent: notifications.length,
            notifications,
            policyNotifications: [],
        };
    } catch (error) {
        console.error('Error sending acknowledgment reminders:', error);
        throw error;
    }
};

exports.sendEscalationAlert = async (policy, employeeIds = []) => {
    try {
        const hrAdmins = await User.find({
            $or: [
                { role: 'super_admin' },
                { role: 'admin', 'modulesAccess.hrm': true },
            ],
            isActive: true,
        });

        const notifications = [];

        for (const admin of hrAdmins) {
            const notification = await Notification.create({
                user: admin._id,
                type: 'warning',
                title: 'Policy Compliance Alert',
                message: `${employeeIds.length} employee(s) have not acknowledged the mandatory policy "${policy.title}".`,
                actionUrl: `/hrm/policies/${policy._id}`,
            });
            notifications.push(notification);
        }

        return {
            success: true,
            alertsSent: notifications.length,
            notifications,
        };
    } catch (error) {
        console.error('Error sending escalation alerts:', error);
        throw error;
    }
};

exports.notifyPolicyUpdate = async (policy, employeeIds = []) => {
    try {
        const notifications = [];

        for (const employeeId of employeeIds) {
            const employee = await Employee.findById(employeeId).populate('user');
            if (!employee || !employee.user) continue;

            const notification = await Notification.create({
                user: employee.user._id,
                type: 'info',
                title: 'Policy Updated',
                message: `The policy "${policy.title}" has been updated to version ${policy.version}. ${policy.requiresAcknowledgment ? 'Please review and acknowledge the new version.' : ''}`,
                actionUrl: `/hrm/policies/${policy._id}`,
            });
            notifications.push(notification);
        }

        return {
            success: true,
            notificationsSent: notifications.length,
            notifications,
            policyNotifications: [],
        };
    } catch (error) {
        console.error('Error sending policy update notifications:', error);
        throw error;
    }
};

exports.scheduleReminders = async () => {
    try {
        const policyTargetingService = require('./policyTargetingService');
        const policies = await Policy.find({
            status: 'published',
            requiresAcknowledgment: true,
        });

        let totalReminders = 0;

        for (const policy of policies) {
            const applicableEmployeeIds = await policyTargetingService.getApplicableEmployees(
                policy.applicableTo || {}
            );
            const acknowledgedIds = new Set(
                (policy.acknowledgments || [])
                    .map((ack) => (ack.employee ? String(ack.employee) : ''))
                    .filter(Boolean)
            );
            const pendingEmployeeIds = applicableEmployeeIds.filter(
                (empId) => !acknowledgedIds.has(String(empId))
            );
            if (pendingEmployeeIds.length > 0) {
                const res = await exports.sendAcknowledgmentReminder(policy, pendingEmployeeIds);
                totalReminders += res.remindersSent;
            }
        }

        return {
            success: true,
            remindersScheduled: totalReminders,
        };
    } catch (error) {
        console.error('Error scheduling reminders:', error);
        throw error;
    }
};
