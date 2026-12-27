import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Category, Course, User } from './models.js';

const MONGODB_URI = 'mongodb+srv://23k91a6702_db_user:abc1234@cluster0.4wfbwuw.mongodb.net/conclusion-files?retryWrites=true&w=majority';
const ADMIN_NAME = 'Conclusion Files Admin';
const ADMIN_EMAIL = 'adepusanjay812@gmail.com';
const ADMIN_PASSWORD = 'a.sanjay@812';
let initialization;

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

async function initializeDatabase() {
  if (mongoose.connection.readyState !== 1) await mongoose.connect(MONGODB_URI);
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
}

export function initialize() {
  if (!initialization) {
    initialization = initializeDatabase().catch((error) => {
      initialization = undefined;
      throw error;
    });
  }
  return initialization;
}
