import jwt from 'jsonwebtoken';
import { User } from './models.js';

const JWT_SECRET = 'ChangeThisGeneratedDevelopmentSecretBeforeProduction_27f9c0f1d74c4a8f';
const JWT_EXPIRES_IN = '7d';

export const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
export const issueCookie = (res, userId, secure = false) => {
  const token = jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
  res.cookie('cf_session', token, { httpOnly: true, secure, sameSite: secure ? 'none' : 'lax', maxAge: 7 * 24 * 60 * 60 * 1000, path: '/' });
};
export const clearCookie = (res, secure = false) => res.clearCookie('cf_session', { httpOnly: true, secure, sameSite: secure ? 'none' : 'lax', path: '/' });
export const requireAuth = asyncRoute(async (req, res, next) => {
  const token = req.cookies?.cf_session;
  if (!token) return res.status(401).json({ message: 'Please sign in to continue.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
});
export const requireAdmin = (req, res, next) => req.user?.role === 'admin' ? next() : res.status(403).json({ message: 'Administrator access is required.' });
