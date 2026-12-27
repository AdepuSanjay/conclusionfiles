import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowUpRight, BookOpen, Check, ChevronRight, GraduationCap, LogOut, Menu, X } from 'lucide-react';
import { useAuth, useToast } from './context.jsx';
import { messageFrom } from './api.js';

export function Header() {
  const { user, openAuth, logout } = useAuth(); const notify = useToast(); const [menuOpen, setMenuOpen] = useState(false);
  const signOut = async () => { try { await logout(); notify('You are signed out.'); } catch (error) { notify(messageFrom(error), 'error'); } };
  const links = [['Home', '/'], ['Courses', '/courses'], ['My Learning', '/learn'], ['Support', '/support'], ...(user?.role === 'admin' ? [['Admin', '/admin']] : [])];
  return <header className="site-header"><div className="header-inner"><Link to="/" className="brand"><span className="brand-mark">CF</span><span>Conclusion<br /><b>Files</b></span></Link><button className="icon-button mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'}>{menuOpen ? <X /> : <Menu />}</button><nav className={menuOpen ? 'main-nav nav-open' : 'main-nav'} aria-label="Main navigation">{links.map(([label, path]) => <NavLink key={path} to={path} onClick={() => setMenuOpen(false)} className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>{label}</NavLink>)}</nav><div className="header-actions">{user ? <><span className="user-greeting">{user.name.split(' ')[0]}</span><button className="icon-button" onClick={signOut} title="Sign out" aria-label="Sign out"><LogOut size={18} /></button></> : <button className="button button-quiet header-signin" onClick={() => openAuth()}>Sign in <ArrowUpRight size={16} /></button>}</div></div></header>;
}
export function Footer() { return <footer className="site-footer"><div className="footer-inner"><Link to="/" className="brand footer-brand"><span className="brand-mark">CF</span><span>Conclusion<br /><b>Files</b></span></Link><p>Practical learning for what comes next.</p><span>© {new Date().getFullYear()} Conclusion Files</span></div></footer>; }
export function CourseCard({ course, owned = false }) {
  const price = course.discountPrice ?? course.regularPrice;
  return <Link to={`/courses/${course._id}`} className="course-card"><div className="course-image">{course.previewMedia?.url ? <CoursePreview media={course.previewMedia} autoPlay /> : <div className="cover-placeholder"><BookOpen size={34} /><span>Field notes<br />for your next move</span></div>}{course.discountPrice != null && !owned && <span className="discount-tag">Special price</span>}</div><div className="course-card-copy"><span className="eyebrow">{course.category?.name || 'Course'}</span><h3>{course.title}</h3><p>{course.shortDescription}</p><div className="card-bottom"><span className={owned ? 'price owned-course-label' : 'price'}>{owned ? 'In your library' : <>₹{price?.toLocaleString('en-IN')} {course.discountPrice != null && <s>₹{course.regularPrice?.toLocaleString('en-IN')}</s>}</>}</span><span className="circle-arrow"><ArrowUpRight size={17} /></span></div></div></Link>;
}
export function inferPreviewType(url = '') {
  try {
    const parsed = new URL(url);
    if (/\.(mp4|mov|webm)$/i.test(parsed.pathname)) return 'video';
    if (/\.(jpe?g|png|webp|gif)$/i.test(parsed.pathname)) return 'image';
    return parsed.pathname.includes('/video/upload/') ? 'video' : 'image';
  } catch { return 'image'; }
}
export function CoursePreview({ media, alt = '', className = '', autoPlay = false }) {
  if (media?.type === 'video' || inferPreviewType(media?.url) === 'video') return <video className={className} src={media.url} controls={!autoPlay} autoPlay={autoPlay} loop={autoPlay} muted playsInline preload={autoPlay ? 'auto' : 'metadata'} aria-label={alt || 'Course video preview'} onClick={(event) => event.stopPropagation()} />;
  return <img className={className} src={media?.url} alt={alt} loading="lazy" />;
}
export function PageIntro({ eyebrow, title, copy, action }) { return <div className="page-intro"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{copy && <p>{copy}</p>}</div>{action}</div>; }
export function LoadingState({ label = 'Loading' }) { return <div className="loading-grid" aria-label={label}>{[1, 2, 3].map((n) => <div key={n} className="skeleton-card"><div className="skeleton skeleton-image" /><div className="skeleton skeleton-line short" /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line" /></div>)}</div>; }
export function EmptyState({ icon: Icon = GraduationCap, title, copy, action }) { return <div className="empty-state"><span className="empty-icon"><Icon size={25} /></span><h2>{title}</h2><p>{copy}</p>{action}</div>; }
export function InlineError({ message, retry }) { return <div className="inline-error" role="alert"><span>{message}</span>{retry && <button className="text-button" onClick={retry}>Try again</button>}</div>; }
export function AuthDialog() {
  const { authOpen, setAuthOpen, authMode, setAuthMode, authenticate } = useAuth(); const notify = useToast(); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  if (!authOpen) return null;
  const submit = async (event) => { event.preventDefault(); setBusy(true); setError(''); const form = new FormData(event.currentTarget); const values = Object.fromEntries(form.entries());
    try { await authenticate(authMode, values); notify(authMode === 'login' ? 'Welcome back.' : 'Your account is ready.'); }
    catch (issue) { setError(messageFrom(issue)); } finally { setBusy(false); }
  };
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setAuthOpen(false)}><section className="dialog auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="dialog-close icon-button" onClick={() => setAuthOpen(false)} aria-label="Close"><X size={19} /></button><span className="eyebrow">Conclusion Files account</span><h2 id="auth-title">{authMode === 'login' ? 'Welcome back.' : 'Start learning.'}</h2><p className="muted">{authMode === 'login' ? 'Sign in to pick up where you left off.' : 'Create your account to purchase and access courses.'}</p><form onSubmit={submit} className="form-stack">{authMode === 'register' && <label>Name<input name="name" autoComplete="name" minLength="2" maxLength="100" required /></label>}<label>Email address<input name="email" type="email" autoComplete="email" required /></label><label>Password<input name="password" type="password" minLength={authMode === 'register' ? 8 : undefined} autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} required /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-dark full-button" disabled={busy}>{busy ? 'Please wait…' : authMode === 'login' ? 'Sign in' : 'Create account'}{!busy && <ChevronRight size={17} />}</button></form><p className="auth-switch">{authMode === 'login' ? 'New here?' : 'Already have an account?'} <button className="text-button" onClick={() => { setError(''); setAuthMode(authMode === 'login' ? 'register' : 'login'); }}>{authMode === 'login' ? 'Create an account' : 'Sign in'}</button></p></section></div>;
}
export function StatusBadge({ status }) { return <span className={`status-badge status-${status?.replaceAll(' ', '-')}`}>{status}</span>; }
export function Price({ value }) { return <>₹{Number(value || 0).toLocaleString('en-IN')}</>; }
export function FieldError({ children }) { return children ? <small className="field-error">{children}</small> : null; }
export function SuccessMark() { return <span className="success-mark"><Check size={17} /></span>; }
