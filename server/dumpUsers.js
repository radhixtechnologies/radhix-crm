const mongoose = require('mongoose');
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
require('dotenv').config();
const User = require('./models/User');
const Role = require('./models/Role');
const fs = require('fs');

async function run() {
    try {
        const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
        if (!uri) throw new Error('Set MONGODB_URI in server/.env before exporting users');
        await mongoose.connect(uri);
        const users = await User.find({}).populate('role');
        let out = '';
        users.forEach(u => {
            const roleSlug = u.role ? u.role.slug : 'no-role';
            const modules = (u.role && u.role.modules) ? u.role.modules.join(',') : 'no-modules';
            out += `${u.name} | ${u.email} | ${roleSlug} | ${modules}\n`;
        });
        fs.writeFileSync('users_utf8.txt', out);
    } catch (e) {
        process.exitCode = 1;
        fs.writeFileSync('error.txt', e.stack);
    } finally {
        await mongoose.disconnect();
    }
}
run();
