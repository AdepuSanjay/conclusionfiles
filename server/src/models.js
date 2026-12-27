import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const assetSchema = new Schema({ publicId: { type: String, required: true }, type: { type: String, enum: ['image', 'video', 'raw'], required: true }, format: String }, { _id: false });

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['user', 'admin'], default: 'user' }
}, { timestamps: true });

const categorySchema = new Schema({ name: { type: String, required: true, trim: true }, slug: { type: String, required: true, unique: true } }, { timestamps: true });
const lessonSchema = new Schema({ title: { type: String, required: true }, description: { type: String, default: '' }, video: assetSchema });
const moduleSchema = new Schema({ title: { type: String, required: true }, lessons: [lessonSchema] });
const courseSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 }, shortDescription: { type: String, required: true, maxlength: 260 },
  description: { type: String, required: true }, category: { type: Schema.Types.ObjectId, ref: 'Category', required: true }, previewMedia: { url: String, publicId: String, type: { type: String, enum: ['image', 'video'] } },
  courseVideoUrl: { type: String, select: false },
  regularPrice: { type: Number, required: true, min: 0 }, discountPrice: { type: Number, min: 0 }, outcomes: [String], modules: [moduleSchema], status: { type: String, enum: ['draft', 'published'], default: 'draft' }
}, { timestamps: true });
const orderSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, course: { type: Schema.Types.ObjectId, ref: 'Course', required: true }, amount: { type: Number, required: true },
  upiTransactionRef: { type: String, required: true, uppercase: true, trim: true }, proof: { type: assetSchema, required: true }, receiptNumber: { type: String, required: true, unique: true },
  activeOrderKey: { type: String, unique: true, sparse: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' }, reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' }, reviewedAt: Date, adminNote: { type: String, default: '' }
}, { timestamps: true });
orderSchema.index({ user: 1, course: 1, status: 1 });
orderSchema.index({ upiTransactionRef: 1 }, { unique: true });
const enrollmentSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, course: { type: Schema.Types.ObjectId, ref: 'Course', required: true }, order: { type: Schema.Types.ObjectId, ref: 'PaymentOrder', required: true }, grantedAt: { type: Date, default: Date.now } }, { timestamps: true });
enrollmentSchema.index({ user: 1, course: 1 }, { unique: true });
const supportSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, category: { type: String, enum: ['payment', 'course access', 'technical issue', 'other'], required: true },
  subject: { type: String, required: true, maxlength: 160 }, message: { type: String, required: true, maxlength: 5000 }, receiptNumber: String, attachments: [assetSchema],
  status: { type: String, enum: ['open', 'in review', 'resolved'], default: 'open' }, adminNote: { type: String, default: '' }
}, { timestamps: true });

export const User = model('User', userSchema);
export const Category = model('Category', categorySchema);
export const Course = model('Course', courseSchema);
export const PaymentOrder = model('PaymentOrder', orderSchema);
export const Enrollment = model('Enrollment', enrollmentSchema);
export const SupportRequest = model('SupportRequest', supportSchema);
