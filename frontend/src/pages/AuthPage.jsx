import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, TrendingDown } from 'lucide-react';
import { authApi } from '../api';
import { SecondaryButton } from './shared';

export function AuthPage({
  mode,
  profile,
  setProfile,
  setSignedIn,
  refreshSubscriptions,
  setShowAddSubscriptionPrompt,
}) {
  const navigate = useNavigate();
  const isRegister = mode === 'register';
  const [name, setName] = useState(isRegister ? '' : profile.name);
  const [email, setEmail] = useState(profile.email);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetWorking, setResetWorking] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);
  const submitPasswordReset = async (event) => {
    event.preventDefault();
    setResetMessage('');
    if (newPassword.length < 8) {
      setResetMessage('Use at least 8 characters for the new password.');
      return;
    }
    setResetWorking(true);
    try {
      await authApi.resetPassword({ email: resetEmail.trim(), new_password: newPassword });
      setNewPassword('');
      setResetOpen(false);
      setResetSuccess(true);
    } catch (requestError) {
      const detail = requestError.response?.data?.detail;
      setResetMessage(typeof detail === 'string' ? detail : 'Could not reset your password.');
    } finally {
      setResetWorking(false);
    }
  };
  const submit = (event) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.');
      return;
    }
    if (isRegister && !name.trim()) {
      setError('Please enter your name.');
      return;
    }
    setWorking(true);
    (async () => {
      try {
        if (isRegister) {
          await authApi.register({ name: name.trim(), email: email.trim(), password });
        }
        const loginResponse = await authApi.login({ email: email.trim(), password });
        localStorage.setItem('subtrack.access_token', loginResponse.data.access_token);
        setProfile({
          name: loginResponse.data.user.name,
          email: loginResponse.data.user.email,
        });
        await refreshSubscriptions();
        setSignedIn(true);
        setShowAddSubscriptionPrompt(isRegister);
        navigate('/');
      } catch (requestError) {
        localStorage.removeItem('subtrack.access_token');
        setSignedIn(false);
        const detail = requestError.response?.data?.detail;
        setError(typeof detail === 'string' ? detail : 'Authentication failed. Please try again.');
      } finally {
        setWorking(false);
      }
    })();
  };
  return (
    <div className="auth-page">
      <aside className="auth-visual">
        <Link to="/" className="brand-mark">
          <span className="mark-icon">
            <Activity size={18} strokeWidth={2.6} />
          </span>
          <span>subtrack</span>
        </Link>
        <div className="auth-visual-copy">
          <p className="eyebrow">A LITTLE MORE CLARITY</p>
          <h1>
            Make your
            <br />
            money <em>make sense.</em>
          </h1>
          <p>Keep the small monthly things from becoming big annual surprises.</p>
          <div className="auth-mini-card">
            <div className="auth-mini-icon">
              <TrendingDown size={17} />
            </div>
            <div>
              <span>Recurring spend visibility</span>
              <strong>All in one place</strong>
            </div>
            <span className="mini-spark">↗</span>
          </div>
        </div>
        <span className="auth-copyright">© 2026 SubTrack</span>
      </aside>
      <main className="auth-content">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand">
            <Link to="/" className="brand-mark">
              <span className="mark-icon">
                <Activity size={18} />
              </span>
              <span>subtrack</span>
            </Link>
          </div>
          <div className="auth-heading">
            <span className="auth-kicker">
              {isRegister ? 'START YOUR FREE WORKSPACE' : 'WELCOME BACK'}
            </span>
            <h2>{isRegister ? 'Create your account' : 'Sign in to SubTrack'}</h2>
            <p>
              {isRegister
                ? 'Get your recurring spending under control.'
                : 'Your subscriptions are right where you left them.'}
            </p>
          </div>
          <form className="auth-form" onSubmit={submit}>
            {isRegister && (
              <label className="field-label">
                Full name
                <div className="input-icon">
                  <Activity size={16} />
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    autoComplete="name"
                    required
                  />
                </div>
              </label>
            )}
            <label className="field-label">
              Email address
              <div className="input-icon">
                <Mail size={16} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </div>
            </label>
            <label className="field-label">
              Password
              <div className="input-icon">
                <LockKeyhole size={16} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  required
                />
                <button
                  type="button"
                  className="reveal-button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            {!isRegister && (
              <div className="auth-options">
                <label className="check-label">
                  <input type="checkbox" defaultChecked /> Remember me
                </label>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setResetEmail(email);
                    setResetMessage('');
                    setResetSuccess(false);
                    setResetOpen(true);
                  }}
                >
                  Forgot password?
                </button>
              </div>
            )}
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            {resetSuccess && (
              <div className="form-info" role="status">
                Password updated. You can now sign in.
              </div>
            )}
            <button type="submit" className="button button-primary auth-submit" disabled={working}>
              {working ? (
                <>
                  <LoaderCircle className="spin" size={17} /> Opening your workspace…
                </>
              ) : isRegister ? (
                'Create account'
              ) : (
                'Sign in'
              )}
              <span>→</span>
            </button>
          </form>
          <p className="auth-switch">
            {isRegister ? 'Already have an account?' : 'New to SubTrack?'}{' '}
            <Link to={isRegister ? '/login' : '/register'}>
              {isRegister ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
          <p className="auth-terms">By continuing, you agree to our Terms and Privacy Policy.</p>
        </div>
      </main>
      {resetOpen && (
        <div className="modal-backdrop" onClick={() => setResetOpen(false)}>
          <div className="confirm-modal" onClick={(event) => event.stopPropagation()}>
            <span className="confirm-icon">
              <LockKeyhole size={20} />
            </span>
            <h2>Reset your password</h2>
            <p>Enter your account email and a new password.</p>
            <form className="auth-form" onSubmit={submitPasswordReset}>
              <label className="field-label">
                Email address
                <input
                  className="text-input"
                  type="email"
                  value={resetEmail}
                  onChange={(event) => setResetEmail(event.target.value)}
                  required
                />
              </label>
              <label className="field-label">
                New password
                <input
                  className="text-input"
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </label>
              {resetMessage && (
                <div
                  className={resetMessage.includes('updated') ? 'form-info' : 'form-error'}
                  role="alert"
                >
                  {resetMessage}
                </div>
              )}
              <div className="confirm-actions">
                <SecondaryButton type="button" onClick={() => setResetOpen(false)}>
                  Close
                </SecondaryButton>
                <button className="button button-primary" type="submit" disabled={resetWorking}>
                  {resetWorking ? 'Updating…' : 'Update password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
