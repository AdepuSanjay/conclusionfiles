import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);
const ToastContext = createContext(() => {});
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const nextAction = useRef(null);
  useEffect(() => { api.get('/auth/me').then(({ data }) => setUser(data.user)).catch(() => {}).finally(() => setReady(true)); }, []);
  const openAuth = (callback, mode = 'login') => { nextAction.current = callback || null; setAuthMode(mode); setAuthOpen(true); };
  const authenticate = async (mode, values) => {
    const { data } = await api.post(`/auth/${mode}`, values);
    setUser(data.user); setAuthOpen(false); const action = nextAction.current; nextAction.current = null; action?.(); return data.user;
  };
  const logout = async () => { await api.post('/auth/logout'); setUser(null); };
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const notify = (message, kind = 'success') => { setToast({ message, kind }); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(null), 4200); };
  return <AuthContext.Provider value={{ user, ready, authOpen, authMode, setAuthMode, setAuthOpen, openAuth, authenticate, logout }}><ToastContext.Provider value={notify}>{children}{toast && <div role="status" className={`toast toast-${toast.kind}`}>{toast.message}</div>}</ToastContext.Provider></AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
export const useToast = () => useContext(ToastContext);
