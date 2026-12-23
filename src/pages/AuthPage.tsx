import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, GraduationCap, KeyRound, Mail, Moon, Sun, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useAppStore } from '../store/useAppStore';
import { TEAM } from '../data/constants';
import { haptics } from '../services/haptics';

export function AuthPage({ mode }: { mode: 'signin' | 'signup' }) {
  const isSignup = mode === 'signup';
  const signIn = useAppStore((s) => s.signIn);
  const signUp = useAppStore((s) => s.signUp);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [requestedRole, setRequestedRole] = useState<'operator' | 'visitor'>('visitor');
  const [operatorKey, setOperatorKey] = useState<string>(TEAM[1]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const routeForRole = (role: string) => {
    if (from && !from.startsWith('/auth')) return from;
    if (role === 'executive' || role === 'admin') return '/admin/overview';
    if (role === 'supervisor' || role === 'operator') return '/app/dashboard';
    return '/visitor';
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isSignup) {
        const res = await signUp({ name, email, password, requestedRole, operatorKey });
        if (!res.ok) {
          haptics.warning();
          setError(res.error || 'Could not create account.');
          return;
        }
        haptics.success();
        if (res.pending) {
          toast.success('Account request submitted. Waiting for Admin approval.');
          navigate('/auth/signin');
          return;
        }
        toast.success(`Welcome, ${res.user?.name}!`);
        navigate(routeForRole(res.user?.role || 'visitor'));
      } else {
        const res = await signIn(email, password);
        if (!res.ok) {
          haptics.warning();
          setError(res.error || 'Invalid email or password.');
          return;
        }
        haptics.success();
        toast.success(`Welcome back, ${res.user?.name}!`);
        navigate(routeForRole(res.user?.role || 'visitor'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: 1120, width: '100%', margin: '0 auto' }}>
        <Link to="/" className="btn btn-ghost btn-sm" onClick={() => haptics.tap()}>
          <ArrowLeft size={14} /> Home
        </Link>
        <button
          type="button"
          className="btn-icon"
          onClick={() => {
            haptics.tap();
            toggleTheme();
          }}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 0 64px' }}>
        <motion.div
          className="auth-card"
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 280, damping: 24 }}
          style={{ width: '100%', maxWidth: 400 }}
        >
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <span className="brand-emblem" style={{ width: 42, height: 42, borderRadius: 12 }}>
                <GraduationCap size={22} />
              </span>
            </div>
            <h1 className="display-lg" style={{ fontSize: '1.85rem' }}>BMEPAP</h1>
            <p className="small muted" style={{ margin: '6px 0 0' }}>
              {isSignup ? 'Create your account' : 'Sign in to continue'}
            </p>
          </div>

          <form onSubmit={submit} className="surface" style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {isSignup && (
              <div>
                <label className="field-label" htmlFor="auth-name">Full Name</label>
                <div style={{ position: 'relative' }}>
                  <UserIcon size={15} className="muted" style={{ position: 'absolute', left: 12, top: 13 }} />
                  <input
                    id="auth-name"
                    className="input"
                    style={{ paddingLeft: 36 }}
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="field-label" htmlFor="auth-email">Email</label>
              <div style={{ position: 'relative' }}>
                <Mail size={15} className="muted" style={{ position: 'absolute', left: 12, top: 13 }} />
                <input
                  id="auth-email"
                  type="email"
                  className="input"
                  style={{ paddingLeft: 36 }}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="auth-password">Password</label>
              <div style={{ position: 'relative' }}>
                <KeyRound size={15} className="muted" style={{ position: 'absolute', left: 12, top: 13 }} />
                <input
                  id="auth-password"
                  type="password"
                  className="input"
                  style={{ paddingLeft: 36 }}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            </div>

            {isSignup && (
              <>
                <div>
                  <label className="field-label">Account Role</label>
                  <div className="choice-grid">
                    <button
                      type="button"
                      className={`choice-pill ${requestedRole === 'visitor' ? 'active' : ''}`}
                      onClick={() => setRequestedRole('visitor')}
                    >
                      Visitor
                    </button>
                    <button
                      type="button"
                      className={`choice-pill ${requestedRole === 'operator' ? 'active' : ''}`}
                      onClick={() => setRequestedRole('operator')}
                    >
                      Operator
                    </button>
                  </div>
                </div>
                {requestedRole === 'operator' && (
                  <div>
                    <label className="field-label" htmlFor="auth-opkey">Operator Profile</label>
                    <select id="auth-opkey" className="select" value={operatorKey} onChange={(e) => setOperatorKey(e.target.value)}>
                      {TEAM.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                )}
              </>
            )}

            {error && (
              <div className="badge badge-danger" style={{ width: '100%', padding: '10px 12px', borderRadius: 10, justifyContent: 'center' }}>
                {error}
              </div>
            )}

            <button type="submit" className="btn btn-primary" style={{ marginTop: 4, height: 42 }} disabled={busy}>
              {busy ? 'Please wait…' : isSignup ? 'Create Account' : 'Sign In'} <ArrowRight size={15} />
            </button>
          </form>

          <div className="small muted" style={{ marginTop: 18, textAlign: 'center' }}>
            {isSignup ? (
              <>Already have an account? <Link to="/auth/signin" style={{ color: 'var(--primary)', fontWeight: 700 }}>Sign in</Link></>
            ) : (
              <>New here? <Link to="/auth/signup" style={{ color: 'var(--primary)', fontWeight: 700 }}>Create account</Link></>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
