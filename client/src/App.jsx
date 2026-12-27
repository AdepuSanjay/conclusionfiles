import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context.jsx';
import { AuthDialog, EmptyState, Footer, Header } from './components.jsx';
import { AdminPage, CatalogPage, CoursePage, HomePage, LearningPage, LessonPage, SupportPage } from './pages.jsx';

export default function App() {
  const { user, ready } = useAuth();
  return <><Header /><main className="site-main"><Routes>
    <Route path="/" element={<HomePage />} /><Route path="/courses" element={<CatalogPage />} /><Route path="/courses/:id" element={<CoursePage />} />
    <Route path="/learn" element={<AuthGate ready={ready} user={user}><LearningPage /></AuthGate>} /><Route path="/learn/:id" element={<AuthGate ready={ready} user={user}><LessonPage /></AuthGate>} />
    <Route path="/support" element={<AuthGate ready={ready} user={user}><SupportPage /></AuthGate>} /><Route path="/admin" element={<AuthGate ready={ready} user={user} admin><AdminPage /></AuthGate>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></main><Footer /><AuthDialog /></>;
}

function AuthGate({ children, ready, user, admin = false }) {
  const { openAuth } = useAuth();
  if (!ready) return <div className="page-wrap"><div className="skeleton skeleton-line" /></div>;
  if (!user) return <div className="page-wrap"><EmptyState title="Sign in to continue" copy="Your courses, payments, and support requests live in your account." action={<button className="button button-dark" onClick={() => openAuth()}>Sign in</button>} /></div>;
  if (admin && user.role !== 'admin') return <div className="page-wrap"><EmptyState title="Administrator access required" copy="This area is only available to Conclusion Files administrators." /></div>;
  return children;
}
