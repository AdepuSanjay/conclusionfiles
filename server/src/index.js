import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import app from './app.js';
import { Category, Course, User } from './models.js';
import dns from 'node:dns';

const port = 4000;
const MONGODB_URI = 'mongodb+srv://23k91a6702_db_user:abc1234@cluster0.4wfbwuw.mongodb.net/conclusion-files?retryWrites=true&w=majority';
const JWT_SECRET = 'ChangeThisGeneratedDevelopmentSecretBeforeProduction_27f9c0f1d74c4a8f';
const ADMIN_NAME = 'Conclusion Files Admin';
const ADMIN_EMAIL = 'adepusanjay812@gmail.com';
const ADMIN_PASSWORD = 'a.sanjay@812';
try { dns.setServers(['1.1.1.1', '8.8.8.8']); } catch { /* The environment may provide a restricted DNS setup. */ }
async function migrateLegacyVideoPreviews() {
  const courses = await Course.find({ 'previewMedia.url': /\/video\/upload\// }).select('+courseVideoUrl');
  for (const course of courses) {
    const url = course.previewMedia?.url;
    if (!url) continue;
    const pathname = new URL(url).pathname;
    if (/\.(mp4|mov|webm)$/i.test(pathname)) course.courseVideoUrl = course.courseVideoUrl || url;
    else if (!(/\/so_0\//.test(pathname) && /\.(jpe?g|png|webp)$/i.test(pathname))) continue;
    course.previewMedia = undefined;
    await course.save();
  }
}
async function start() {
  await mongoose.connect(MONGODB_URI);
  await migrateLegacyVideoPreviews();
  const email = ADMIN_EMAIL.toLowerCase().trim();
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  await User.findOneAndUpdate({ email }, { $set: { name: ADMIN_NAME, role: 'admin' }, $setOnInsert: { passwordHash } }, { upsert: true, returnDocument: 'after', runValidators: true });
  const admin = await User.findOne({ email }).select('+passwordHash');
  if (admin && !admin.passwordHash) { admin.passwordHash = passwordHash; await admin.save(); }
  if ((await Category.countDocuments()) === 0) {
    const courseCount = await mongoose.model('Course').countDocuments();
    if (courseCount === 0) await Category.insertMany(['Business', 'Design', 'Technology', 'Personal Growth'].map((name) => ({ name, slug: name.toLowerCase().replaceAll(' ', '-') })));
  }
  app.listen(port, () => console.log(`Conclusion Files API listening on ${port}`));
}
start().catch((error) => { console.error('Startup failed:', error.message); process.exit(1); });
