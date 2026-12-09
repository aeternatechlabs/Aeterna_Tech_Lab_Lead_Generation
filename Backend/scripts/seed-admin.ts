// Run with: npx tsx scripts/seed-admin.ts
// Set SEED_ADMIN_NAME, SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in your shell.
// Never commit these values or place them in source code.
import dotenv from "dotenv";
dotenv.config();
import mongoose from "mongoose";
import { Admin } from "../src/models/Admin";
import { hashPassword } from "../src/utils/password";
import { connectDB } from "../src/config/db";

async function main() {
  const name = process.env.SEED_ADMIN_NAME;
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!name || !email || !password || password.length < 8) {
    throw new Error(
      "Set SEED_ADMIN_NAME, SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (minimum 8 characters).",
    );
  }
  await connectDB();
  const existing = await Admin.findOne({ email: email.toLowerCase() });
  if (existing) throw new Error("Admin already exists for this email.");
  await Admin.create({
    name,
    email: email.toLowerCase(),
    passwordHash: await hashPassword(password),
    role: "superadmin",
  });
  console.log("Initial super-admin created.");
  await mongoose.disconnect();
}
main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
