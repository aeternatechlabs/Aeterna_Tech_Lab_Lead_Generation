"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// Run with: npx tsx scripts/seed-admin.ts
// Set SEED_ADMIN_NAME, SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in your shell.
// Never commit these values or place them in source code.
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const mongoose_1 = __importDefault(require("mongoose"));
const Admin_1 = require("../src/models/Admin");
const password_1 = require("../src/utils/password");
const db_1 = require("../src/config/db");
async function main() {
    const name = process.env.SEED_ADMIN_NAME;
    const email = process.env.SEED_ADMIN_EMAIL;
    const password = process.env.SEED_ADMIN_PASSWORD;
    if (!name || !email || !password || password.length < 8) {
        throw new Error("Set SEED_ADMIN_NAME, SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (minimum 8 characters).");
    }
    await (0, db_1.connectDB)();
    const existing = await Admin_1.Admin.findOne({ email: email.toLowerCase() });
    if (existing)
        throw new Error("Admin already exists for this email.");
    await Admin_1.Admin.create({
        name,
        email: email.toLowerCase(),
        passwordHash: await (0, password_1.hashPassword)(password),
        role: "superadmin",
    });
    console.log("Initial super-admin created.");
    await mongoose_1.default.disconnect();
}
main().catch(async (error) => {
    console.error(error);
    await mongoose_1.default.disconnect().catch(() => undefined);
    process.exit(1);
});
