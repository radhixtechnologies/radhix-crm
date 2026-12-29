const mongoose = require('mongoose');
const Policy = require('../models/Policy');

/**
 * Normalizes legacy `acknowledgements` (British spelling) entries onto the
 * embedded `Policy.acknowledgments` array defined in `server/models/Policy.js`.
 */
async function migratePolicyAcknowledgments() {
    try {
        console.log('Checking legacy policy acknowledgements...\n');

        if (mongoose.connection.readyState === 0) {
            const dbUri = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/crm';
            await mongoose.connect(dbUri);
            console.log('Connected to database');
        }

        const policies = await Policy.collection.find({
            acknowledgements: { $exists: true, $ne: [] },
        }).toArray();

        let totalMigrated = 0;
        let totalSkipped = 0;
        let errors = 0;

        for (const policy of policies) {
            const existingIds = new Set(
                (policy.acknowledgments || []).map((a) => (a.employee ? String(a.employee) : ''))
            );
            const toAdd = [];

            for (const ack of policy.acknowledgements || []) {
                const empKey = ack.employee ? String(ack.employee) : '';
                if (!empKey || existingIds.has(empKey)) {
                    totalSkipped++;
                    continue;
                }
                toAdd.push({
                    employee: ack.employee,
                    user: ack.user || undefined,
                    comments: ack.comments || '',
                    acknowledgedAt: ack.acknowledgedAt || new Date(),
                });
                existingIds.add(empKey);
                totalMigrated++;
            }

            if (toAdd.length > 0) {
                try {
                    await Policy.updateOne(
                        { _id: policy._id },
                        { $push: { acknowledgments: { $each: toAdd } } }
                    );
                } catch (err) {
                    errors++;
                    console.error(`Error updating policy ${policy._id}: ${err.message}`);
                }
            }
        }

        console.log(JSON.stringify({ success: errors === 0, policiesChecked: policies.length, totalMigrated, totalSkipped, errors }, null, 2));
        return { success: errors === 0, totalMigrated, totalSkipped, errors };
    } catch (error) {
        console.error('Migration failed:', error);
        throw error;
    }
}

// Run migration if executed directly
if (require.main === module) {
    migratePolicyAcknowledgments()
        .then(() => {
            console.log('\nClosing database connection...');
            mongoose.connection.close();
            process.exit(0);
        })
        .catch((error) => {
            console.error('Migration error:', error);
            mongoose.connection.close();
            process.exit(1);
        });
}

module.exports = migratePolicyAcknowledgments;
