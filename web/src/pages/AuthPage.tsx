import { useState, type FormEvent } from 'react';
import { describeError } from '../api';
import { useAuth } from '../auth';

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') await login(email, password);
      else await register(name, email, password);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  const isLogin = mode === 'login';

  return (
    <div className="title-screen">
      <div className="title-stack">
        <h1 className="game-title">
          TaskFlow<span className="sparkle" aria-hidden="true">✦</span>
        </h1>
        <p className="tagline">Turn your projects into quests and clear them one by one.</p>

        <form className="window auth-card" onSubmit={submit}>
          <h3>{isLogin ? 'Continue your game' : 'Create your player'}</h3>

          {!isLogin && (
            <label>
              Player name
              <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            </label>
          )}
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={isLogin ? undefined : 8}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
            />
          </label>

          {error && <p className="error">{error}</p>}

          <button className="btn primary" disabled={busy}>
            {busy ? 'Loading…' : isLogin ? 'Log in' : 'Create account'}
          </button>
          <button
            type="button"
            className="btn link"
            onClick={() => {
              setMode(isLogin ? 'register' : 'login');
              setError(null);
            }}
          >
            {isLogin ? 'New player? Create an account' : 'Already playing? Log in'}
          </button>
        </form>
      </div>
    </div>
  );
}
