import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import AuthPage from './pages/AuthPage';
import BoardPage from './pages/BoardPage';
import ProfilePage from './pages/ProfilePage';
import ProjectsPage from './pages/ProjectsPage';
import ShopPage from './pages/ShopPage';
import { PlayerProvider, usePlayer } from './player';

function PlayerChip({ name }: { name: string }) {
  const { player } = usePlayer();
  const pct = player ? Math.round((player.xpIntoLevel / player.xpForNextLevel) * 100) : 0;

  return (
    <Link to="/profile" className="player" aria-label={`Open ${name}'s profile`}>
      <span className={`avatar ${player?.loadout.frame ?? ''}`} aria-hidden="true">
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="player-info">
        <span className="player-name">{name}</span>
        {player && (
          <span className="player-level">
            <span className="level-tag">Lv {player.level}</span>
            <span className="mini-bar" aria-hidden="true">
              <span style={{ width: `${pct}%` }} />
            </span>
            {player.currentStreak > 0 && (
              <span className="streak" title={`${player.currentStreak}-day streak`}>
                🔥 {player.currentStreak}
              </span>
            )}
          </span>
        )}
      </span>
    </Link>
  );
}

function ShopLink() {
  const { player } = usePlayer();
  return (
    <Link to="/shop" className="btn ghost small shop-link" aria-label={player ? `Shop, ${player.coins} coins` : 'Shop'}>
      🎀 Shop{player && <span className="coins"> 💰 {player.coins}</span>}
    </Link>
  );
}

export default function App() {
  const { user, loading, logout } = useAuth();

  if (loading) return <div className="center muted">Loading…</div>;
  if (!user) return <AuthPage />;

  return (
    <PlayerProvider>
      <div className="app">
        <header className="topbar">
          <Link to="/" className="brand">
            <span className="logo" aria-hidden="true">♡</span> TaskFlow
          </Link>
          <div className="topbar-right">
            <ShopLink />
            <PlayerChip name={user.name} />
            <button className="btn ghost small" onClick={logout}>
              Log out
            </button>
          </div>
        </header>
        <main className="content">
          <Routes>
            <Route path="/" element={<ProjectsPage />} />
            <Route path="/projects/:id" element={<BoardPage />} />
            <Route path="/profile" element={<ProfilePage name={user.name} />} />
            <Route path="/shop" element={<ShopPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </PlayerProvider>
  );
}
