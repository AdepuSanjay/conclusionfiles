import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import bcrypt from 'bcryptjs';
import { body, validationResult } from 'express-validator';
import mongoose from 'mongoose';
import { User, Category, Course, PaymentOrder, Enrollment, SupportRequest } from './models.js';
import { asyncRoute, clearCookie, issueCookie, requireAdmin, requireAuth } from './security.js';
import { privateAssetUrl, publicPreviewUrl, removeAsset, uploadBuffer, validateFile } from './storage.js';
import { sendPaymentNotification } from './mailer.js';

const app = express();
const origins = ['http://localhost:5173', 'http://localhost:5174', 'https://conclusionfiles.vercel.app'];
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: origins, credentials: true, methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type'] }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Too many attempts. Please wait a few minutes and try again.' } });
const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false });
const memoryUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 4, fields: 30 } });
const courseUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 120 * 1024 * 1024, files: 1 } });
const respondValidation = (req, res, next) => { const result = validationResult(req); if (!result.isEmpty()) return res.status(400).json({ message: result.array()[0].msg }); next(); };
const safeUser = (user) => ({ id: user.id, name: user.name, email: user.email, role: user.role });
const inferMediaTypeFromUrl = (url = '') => {
  try {
    const pathname = new URL(url).pathname;
    if (/\.(mp4|mov|webm)$/i.test(pathname)) return 'video';
    if (/\.(jpe?g|png|webp|gif)$/i.test(pathname)) return 'image';
    return pathname.includes('/video/upload/') ? 'video' : 'image';
  } catch { return 'image'; }
};
const previewMediaForResponse = (media) => {
  if (!media) return null;
  const asset = media.toObject?.() ?? media;
  if (inferMediaTypeFromUrl(media.url) === 'video' || asset.type === 'video') return null;
  return media.publicId ? { ...asset, type: 'image', url: publicPreviewUrl({ ...asset, type: 'image' }) } : media.url ? { ...asset, type: 'image' } : null;
};
const publicCourse = (course) => {
  const data = course.toObject();
  delete data.courseVideoUrl;
  return { ...data, category: course.category, previewMedia: previewMediaForResponse(course.previewMedia), modules: course.modules.map((m) => ({ title: m.title, lessons: m.lessons.map((l) => ({ title: l.title, description: l.description })) })) };
};
const currentPrice = (course) => course.discountPrice != null ? course.discountPrice : course.regularPrice;
const requireFile = (req, field) => req.files?.find((file) => file.fieldname === field);
const findCourse = async (id) => mongoose.isValidObjectId(id) ? Course.findById(id).populate('category') : null;

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/', (req, res) => res.json({ ok: true, service: 'Conclusion Files API' }));
app.get('/api/config', (req, res) => res.json({ upiId: '8897714968@axl', payeeName: 'Conclusion Files' }));
app.post('/api/auth/register', authLimiter, body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters.'), body('email').trim().isEmail().withMessage('Enter a valid email address.'), body('password').isLength({ min: 8, max: 128 }).withMessage('Password must be at least 8 characters.'), respondValidation, asyncRoute(async (req, res) => {
  const email = req.body.email.toLowerCase().trim();
  if (await User.exists({ email })) return res.status(409).json({ message: 'An account with that email already exists.' });
  const user = await User.create({ name: req.body.name.trim(), email, passwordHash: await bcrypt.hash(req.body.password, 12) });
  issueCookie(res, user.id, req.secure); res.status(201).json({ user: safeUser(user) });
}));
app.post('/api/auth/login', authLimiter, body('email').trim().isEmail().withMessage('Enter a valid email address.'), body('password').notEmpty().withMessage('Password is required.'), respondValidation, asyncRoute(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase().trim() }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) return res.status(401).json({ message: 'Email or password is incorrect.' });
  issueCookie(res, user.id, req.secure); res.json({ user: safeUser(user) });
}));
app.post('/api/auth/logout', (req, res) => { clearCookie(res, req.secure); res.status(204).end(); });
app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: safeUser(req.user) }));

app.get('/api/courses/categories', asyncRoute(async (req, res) => res.json({ categories: await Category.find().sort('name').lean() })));
app.get('/api/courses', asyncRoute(async (req, res) => {
  const filter = { status: 'published' };
  if (req.query.category) { const category = await Category.findOne({ slug: req.query.category }); if (!category) return res.json({ courses: [] }); filter.category = category._id; }
  if (req.query.search?.trim()) filter.$or = ['title', 'shortDescription', 'description'].map((key) => ({ [key]: { $regex: req.query.search.trim().slice(0, 80), $options: 'i' } }));
  const courses = await Course.find(filter).populate('category').sort('-createdAt');
  res.json({ courses: courses.map(publicCourse) });
}));
app.get('/api/courses/:id', asyncRoute(async (req, res) => {
  const course = await findCourse(req.params.id);
  if (!course || course.status !== 'published') return res.status(404).json({ message: 'Course not found.' });
  res.json({ course: publicCourse(course) });
}));

app.post('/api/orders', requireAuth, uploadLimiter, memoryUpload.any(), asyncRoute(async (req, res) => {
  let proof;
  try {
    if (req.files?.length !== 1 || req.files[0].fieldname !== 'proof') return res.status(400).json({ message: 'Upload exactly one payment screenshot.' });
    const course = await findCourse(req.body.courseId);
    if (!course || course.status !== 'published') return res.status(404).json({ message: 'Course is not available.' });
    const transactionRef = String(req.body.upiTransactionRef || '').trim().toUpperCase();
    if (!/^(?:\d{12}|[A-Z0-9]{6,30})$/.test(transactionRef)) return res.status(400).json({ message: 'Enter a valid UPI transaction reference.' });
    if (await Enrollment.exists({ user: req.user.id, course: course.id })) return res.status(409).json({ message: 'You already have access to this course.' });
    if (await PaymentOrder.exists({ user: req.user.id, course: course.id, status: { $in: ['pending', 'approved'] } })) return res.status(409).json({ message: 'A pending or approved order already exists for this course.' });
    if (await PaymentOrder.exists({ upiTransactionRef: transactionRef })) return res.status(409).json({ message: 'This transaction reference has already been submitted.' });
    const file = requireFile(req, 'proof');
    if (!file) return res.status(400).json({ message: 'Upload your payment screenshot.' });
    await validateFile(file, 'image');
    proof = await uploadBuffer(file, { folder: 'payment-proofs', privateAsset: true });
    const order = await PaymentOrder.create({ user: req.user.id, course: course.id, activeOrderKey: `${req.user.id}:${course.id}`, amount: currentPrice(course), upiTransactionRef: transactionRef, proof, receiptNumber: `CF-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}` });
    try {
      await sendPaymentNotification({ studentName: req.user.name, studentEmail: req.user.email, courseTitle: course.title, amount: order.amount, transactionRef, receiptNumber: order.receiptNumber });
    } catch (emailError) {
      console.error('Payment notification email failed:', emailError.message);
    }
    res.status(201).json({ order: { id: order.id, receiptNumber: order.receiptNumber, amount: order.amount, status: order.status, createdAt: order.createdAt }, message: 'Payment submitted. Access will be granted after admin review.' });
  } catch (error) { if (proof) await removeAsset(proof).catch(() => {}); throw error; }
}));
app.get('/api/orders/mine', requireAuth, asyncRoute(async (req, res) => {
  const orders = await PaymentOrder.find({ user: req.user.id }).populate('course', 'title').sort('-createdAt').lean();
  res.json({ orders: orders.map(({ proof, ...order }) => order) });
}));

app.get('/api/learning', requireAuth, asyncRoute(async (req, res) => {
  const enrollments = await Enrollment.find({ user: req.user.id }).populate({ path: 'course', populate: { path: 'category' } }).sort('-grantedAt');
  res.json({ courses: enrollments.map((entry) => ({ enrollmentId: entry.id, grantedAt: entry.grantedAt, course: publicCourse(entry.course) })) });
}));
app.get('/api/learning/:courseId', requireAuth, asyncRoute(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.courseId)) return res.status(404).json({ message: 'Course not found.' });
  const allowedAccess = req.user.role === 'admin' || await Enrollment.exists({ user: req.user.id, course: req.params.courseId });
  if (!allowedAccess) return res.status(403).json({ message: 'This course is not unlocked on your account.' });
  const course = await Course.findById(req.params.courseId).populate('category').select('+courseVideoUrl');
  if (!course) return res.status(404).json({ message: 'Course not found.' });
  res.json({ course: { ...publicCourse(course), hasCourseVideo: Boolean(course.courseVideoUrl), modules: course.modules.map((m) => ({ title: m.title, lessons: m.lessons.map((l) => ({ id: l.id, title: l.title, description: l.description, hasVideo: Boolean(l.video?.publicId) })) })) } });
}));
app.get('/api/learning/:courseId/preview-video', requireAuth, asyncRoute(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.courseId)) return res.status(404).json({ message: 'Course not found.' });
  const allowedAccess = req.user.role === 'admin' || await Enrollment.exists({ user: req.user.id, course: req.params.courseId });
  if (!allowedAccess) return res.status(403).json({ message: 'Course access is required.' });
  const course = await Course.findById(req.params.courseId).select('+courseVideoUrl');
  if (!course?.courseVideoUrl) return res.status(404).json({ message: 'Course video not found.' });
  let videoUrl;
  try { videoUrl = new URL(course.courseVideoUrl); } catch { return res.status(503).json({ message: 'Course video URL is invalid.' }); }
  if (videoUrl.protocol !== 'https:' || videoUrl.hostname !== 'res.cloudinary.com' || !videoUrl.pathname.includes('/video/upload/')) return res.status(503).json({ message: 'Course video source is not an allowed Cloudinary URL.' });
  const headers = {};
  if (req.headers.range) headers.range = req.headers.range;
  const upstream = await fetch(videoUrl, { method: req.method, headers, redirect: 'error' });
  if (!upstream.ok && upstream.status !== 206) return res.status(upstream.status === 404 ? 404 : 502).json({ message: 'Course video is currently unavailable.' });
  res.status(upstream.status);
  for (const header of ['accept-ranges', 'content-length', 'content-range', 'content-type']) {
    const value = upstream.headers.get(header);
    if (value) res.setHeader(header, value);
  }
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Length, Content-Range');
  if (upstream.body && req.method !== 'HEAD') Readable.fromWeb(upstream.body).pipe(res);
  else res.end();
}));
app.get('/api/learning/:courseId/lessons/:lessonId/video', requireAuth, asyncRoute(async (req, res) => {
  const allowedAccess = req.user.role === 'admin' || await Enrollment.exists({ user: req.user.id, course: req.params.courseId });
  if (!allowedAccess) return res.status(403).json({ message: 'Course access is required.' });
  const course = await Course.findById(req.params.courseId);
  const lesson = course?.modules.flatMap((m) => m.lessons).find((item) => item.id === req.params.lessonId);
  if (!lesson?.video?.publicId) return res.status(404).json({ message: 'Lesson video not found.' });
  res.json({ url: privateAssetUrl(lesson.video, 300) });
}));

app.post('/api/support', requireAuth, uploadLimiter, memoryUpload.any(), asyncRoute(async (req, res) => {
  const uploaded = [];
  try {
    const category = ['payment', 'course access', 'technical issue', 'other'].includes(req.body.category) ? req.body.category : null;
    const subject = String(req.body.subject || '').trim(); const message = String(req.body.message || '').trim();
    if (!category || subject.length < 3 || subject.length > 160 || message.length < 10 || message.length > 5000) return res.status(400).json({ message: 'Choose a category and provide a subject and message.' });
    const files = req.files || [];
    if (files.length > 3) return res.status(400).json({ message: 'Attach no more than 3 files.' });
    if (files.some((file) => file.fieldname !== 'attachments')) return res.status(400).json({ message: 'Use the attachment field for support files.' });
    for (const file of files) { await validateFile(file, 'attachment'); uploaded.push(await uploadBuffer(file, { folder: 'support-attachments', privateAsset: true, resourceType: file.mimetype === 'application/pdf' ? 'raw' : 'image' })); }
    const ticket = await SupportRequest.create({ user: req.user.id, category, subject, message, receiptNumber: String(req.body.receiptNumber || '').trim(), attachments: uploaded });
    res.status(201).json({ request: ticket, message: 'Your support request has been received.' });
  } catch (error) { await Promise.all(uploaded.map(removeAsset).map((promise) => promise.catch(() => {}))); throw error; }
}));
app.get('/api/support/mine', requireAuth, asyncRoute(async (req, res) => res.json({ requests: await SupportRequest.find({ user: req.user.id }).select('-attachments.publicId').sort('-createdAt').lean() })));
app.get('/api/files/:kind/:id/:index?', requireAuth, asyncRoute(async (req, res) => {
  let asset;
  if (req.params.kind === 'proof' && req.user.role === 'admin') asset = (await PaymentOrder.findById(req.params.id))?.proof;
  if (req.params.kind === 'attachment') {
    const ticket = await SupportRequest.findById(req.params.id);
    if (ticket && (req.user.role === 'admin' || String(ticket.user) === req.user.id)) asset = ticket.attachments[Number(req.params.index || 0)];
  }
  if (!asset) return res.status(404).json({ message: 'File not found.' });
  res.redirect(302, privateAssetUrl(asset, 120));
}));

app.get('/api/admin/stats', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const [pendingPayments, approvedSales, totalSubmissions] = await Promise.all([PaymentOrder.countDocuments({ status: 'pending' }), PaymentOrder.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]), PaymentOrder.countDocuments()]);
  res.json({ pendingPayments, approvedSales: approvedSales[0]?.total || 0, totalSubmissions });
}));
app.get('/api/admin/orders', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const filter = req.query.status && ['pending', 'approved', 'rejected'].includes(req.query.status) ? { status: req.query.status } : {};
  res.json({ orders: await PaymentOrder.find(filter).populate('user', 'name email').populate('course', 'title').sort('-createdAt').lean() });
}));
app.patch('/api/admin/orders/:id/:action', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  if (!['approve', 'reject'].includes(req.params.action)) return res.status(400).json({ message: 'Choose approve or reject.' });
  const status = req.params.action === 'approve' ? 'approved' : 'rejected';
  const session = await mongoose.startSession();
  try {
    let reviewed;
    await session.withTransaction(async () => {
      const update = { $set: { status, reviewedBy: req.user.id, reviewedAt: new Date(), adminNote: String(req.body.adminNote || '').slice(0, 2000) } };
      if (status === 'rejected') update.$unset = { activeOrderKey: 1 };
      reviewed = await PaymentOrder.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, update, { returnDocument: 'after', session });
      if (!reviewed) throw Object.assign(new Error('This order has already been reviewed or does not exist.'), { status: 409 });
      if (status === 'approved') await Enrollment.updateOne({ user: reviewed.user, course: reviewed.course }, { $setOnInsert: { user: reviewed.user, course: reviewed.course, order: reviewed._id } }, { upsert: true, session });
    });
    res.json({ order: reviewed, message: status === 'approved' ? 'Payment approved and course access granted.' : 'Payment rejected.' });
  } finally { await session.endSession(); }
}));
app.get('/api/admin/courses', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const courses = await Course.find().select('+courseVideoUrl').populate('category').sort('-updatedAt');
  res.json({ courses: courses.map((course) => ({ ...course.toObject(), previewMedia: previewMediaForResponse(course.previewMedia) })) });
}));
const normalizeCourseInput = (body) => {
  const description = String(body.description || '').trim();
  const submittedPreview = body.previewMedia && typeof body.previewMedia === 'object' ? body.previewMedia : {};
  const legacyPreviewUrl = String(submittedPreview.url || '').trim();
  const courseVideoUrl = String(body.courseVideoUrl || (inferMediaTypeFromUrl(legacyPreviewUrl) === 'video' ? legacyPreviewUrl : '')).trim();
  const thumbnailUrl = String(body.thumbnailUrl || (inferMediaTypeFromUrl(legacyPreviewUrl) === 'image' ? legacyPreviewUrl : '')).trim();
  return { title: String(body.title || '').trim(), shortDescription: String(body.shortDescription || description.slice(0, 260)).trim(), description, category: body.category, courseVideoUrl, regularPrice: Number(body.regularPrice ?? 0), discountPrice: body.discountPrice === '' || body.discountPrice == null ? undefined : Number(body.discountPrice), outcomes: Array.isArray(body.outcomes) ? body.outcomes.map(String).filter(Boolean).slice(0, 30) : [], modules: Array.isArray(body.modules) ? body.modules.map((module) => ({ title: String(module.title || '').trim(), lessons: Array.isArray(module.lessons) ? module.lessons.map((lesson) => ({ title: String(lesson.title || '').trim(), description: String(lesson.description || ''), ...(lesson.video?.publicId ? { video: lesson.video } : {}) })) : [] })) : [], status: body.status === 'published' ? 'published' : 'draft', previewMedia: thumbnailUrl ? { url: thumbnailUrl, ...(submittedPreview.publicId ? { publicId: String(submittedPreview.publicId) } : {}), type: 'image' } : undefined };
};
const resolveCategoryId = async (value) => {
  const categoryValue = String(value || '').trim();
  if (mongoose.isValidObjectId(categoryValue)) {
    const existing = await Category.findById(categoryValue);
    if (existing) return existing._id;
  }
  if (categoryValue.length < 2 || categoryValue.length > 80) throw Object.assign(new Error('Enter a category name between 2 and 80 characters.'), { status: 400 });
  const slug = categoryValue.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  if (!slug) throw Object.assign(new Error('Enter a category name using letters or numbers.'), { status: 400 });
  const category = await Category.findOneAndUpdate({ slug }, { $setOnInsert: { name: categoryValue, slug } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
  return category._id;
};
const validateCourseInput = async (input) => {
  if (input.title.length < 3 || input.shortDescription.length < 10 || input.description.length < 20 || !mongoose.isValidObjectId(input.category) || !Number.isFinite(input.regularPrice) || input.regularPrice < 0 || (input.discountPrice != null && (!Number.isFinite(input.discountPrice) || input.discountPrice < 0 || input.discountPrice > input.regularPrice))) throw Object.assign(new Error('Check the title, descriptions, category, and pricing fields.'), { status: 400 });
  if (!(await Category.exists({ _id: input.category }))) throw Object.assign(new Error('Choose a valid category.'), { status: 400 });
  if (input.previewMedia?.url) {
    let previewUrl;
    try { previewUrl = new URL(input.previewMedia.url); } catch { throw Object.assign(new Error('Enter a valid Cloudinary preview URL.'), { status: 400 }); }
    if (previewUrl.protocol !== 'https:' || previewUrl.hostname !== 'res.cloudinary.com' || !previewUrl.pathname.includes('/image/upload/')) throw Object.assign(new Error('Use a separate HTTPS Cloudinary image URL for the thumbnail, not a frame URL derived from the video.'), { status: 400 });
  }
  if (input.courseVideoUrl) {
    let videoUrl;
    try { videoUrl = new URL(input.courseVideoUrl); } catch { throw Object.assign(new Error('Enter a valid Cloudinary course video URL.'), { status: 400 }); }
    if (videoUrl.protocol !== 'https:' || videoUrl.hostname !== 'res.cloudinary.com' || !videoUrl.pathname.includes('/video/upload/')) throw Object.assign(new Error('Course video URLs must use HTTPS Cloudinary video delivery URLs.'), { status: 400 });
  }
};
app.post('/api/admin/courses', requireAuth, requireAdmin, asyncRoute(async (req, res) => { const input = normalizeCourseInput(req.body); input.category = await resolveCategoryId(input.category); await validateCourseInput(input); res.status(201).json({ course: await Course.create(input) }); }));
app.put('/api/admin/courses/:id', requireAuth, requireAdmin, asyncRoute(async (req, res) => { const input = normalizeCourseInput(req.body); input.category = await resolveCategoryId(input.category); await validateCourseInput(input); const course = await Course.findByIdAndUpdate(req.params.id, input, { returnDocument: 'after', runValidators: true }); if (!course) return res.status(404).json({ message: 'Course not found.' }); res.json({ course }); }));
app.patch('/api/admin/courses/:id/publish', requireAuth, requireAdmin, asyncRoute(async (req, res) => { const course = await Course.findById(req.params.id); if (!course) return res.status(404).json({ message: 'Course not found.' }); if (course.status === 'draft' && currentPrice(course) <= 0) return res.status(400).json({ message: 'Set a course price above ₹0 before publishing.' }); course.status = course.status === 'published' ? 'draft' : 'published'; await course.save(); res.json({ course }); }));
app.delete('/api/admin/courses/:id', requireAuth, requireAdmin, asyncRoute(async (req, res) => { if (await Enrollment.exists({ course: req.params.id })) return res.status(409).json({ message: 'This course has enrollments and cannot be deleted. Unpublish it instead.' }); const course = await Course.findByIdAndDelete(req.params.id); if (!course) return res.status(404).json({ message: 'Course not found.' }); res.status(204).end(); }));
app.post('/api/admin/media', requireAuth, requireAdmin, uploadLimiter, courseUpload.single('file'), asyncRoute(async (req, res) => {
  if (!req.file || !['preview', 'video'].includes(req.body.kind)) return res.status(400).json({ message: 'Choose a file and media type.' });
  const kind = req.body.kind; const detected = await validateFile(req.file, kind === 'video' ? 'video' : 'image');
  const asset = await uploadBuffer(req.file, { folder: kind === 'video' ? 'course-videos' : 'course-previews', privateAsset: kind === 'video', resourceType: kind === 'video' ? 'video' : 'image' });
  if (kind === 'preview') asset.url = publicPreviewUrl(asset);
  res.status(201).json({ asset, mime: detected.mime });
}));
app.get('/api/admin/support', requireAuth, requireAdmin, asyncRoute(async (req, res) => res.json({ requests: await SupportRequest.find().populate('user', 'name email').sort('-createdAt').lean() })));
app.patch('/api/admin/support/:id', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const status = ['open', 'in review', 'resolved'].includes(req.body.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ message: 'Choose a valid request status.' });
  const request = await SupportRequest.findByIdAndUpdate(req.params.id, { $set: { status, adminNote: String(req.body.adminNote || '').slice(0, 3000) } }, { returnDocument: 'after' });
  if (!request) return res.status(404).json({ message: 'Support request not found.' }); res.json({ request });
}));

app.use((req, res) => res.status(404).json({ message: 'That API route was not found.' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const cloudinaryStatus = error?.http_code || error?.error?.http_code;
  if (cloudinaryStatus === 403) return res.status(503).json({ message: 'Cloudinary denied this upload. Check that the API key allows uploads and the Cloudinary account is enabled for image uploads.' });
  if (cloudinaryStatus === 401) return res.status(503).json({ message: 'File storage is temporarily unavailable. Please check Cloudinary credentials.' });
  const status = error.status || (error instanceof multer.MulterError ? 400 : error.code === 11000 ? 409 : 500);
  const message = error instanceof multer.MulterError ? (error.code === 'LIMIT_FILE_SIZE' ? 'The file is larger than the allowed size.' : 'The uploaded files exceed the allowed limits.') : error.code === 11000 ? 'A duplicate order or transaction reference already exists.' : status === 500 ? 'Something went wrong. Please try again.' : error.message;
  if (status === 500) console.error(error);
  res.status(status).json({ message });
});
export default app;
