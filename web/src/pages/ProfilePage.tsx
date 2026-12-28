import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import WeeklyXpChart from '../components/WeeklyXpChart';
import { usePlayer } from '../player';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ProfilePage({ name }: { name: string }) {
  const { player, refresh } = usePlayer();

  useEffect(() => {
    void refresh(); // streaks depend on today's date, so always load fresh numbers
  }, [refresh]);

  if (!player) return <p className="muted">Loading…</p>;

  const pct = Math.round((player.xpIntoLevel / player.xpForNextLevel) * 100);
  const earned = player.badges.filter((b) => b.earnedAt).length;

  return (
    <div>
      <Link to="/" className="back">
        ◂ All projects
      </Link>

      <section className="window profile-hero">
        <span className={`avatar big ${player.loadout.frame}`} aria-hidden="true">
          {name.charAt(0).toUpperCase()}
        </span>
        <div className="profile-main">
          <h2>{name}</h2>
          <p className="profile-level">Level {player.level}</p>
          <div className="meter">
            <div className="meter-head">
              <span className="meter-label">XP</span>
              <span className="meter-value">
                {player.xpIntoLevel} / {player.xpForNextLevel}
              </span>
            </div>
            <div
              className="bar xp"
              role="progressbar"
              aria-label={`Progress to level ${player.level + 1}`}
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div style={{ width: `${pct}%` }} />
            </div>
            <span className="muted small">
              {player.xpForNextLevel - player.xpIntoLevel} XP to level {player.level + 1}
            </span>
          </div>
        </div>
      </section>

      <div className="profile-stats">
        <div className="window stat">
          <strong>{player.totalXp}</strong>
          <span className="muted small">Total XP</span>
        </div>
        <div className="window stat">
          <strong>{player.questsCompleted}</strong>
          <span className="muted small">Quests completed</span>
        </div>
        <div className="window stat">
          <strong className={player.currentStreak ? 'warm' : ''}>🔥 {player.currentStreak}</strong>
          <span className="muted small">Day streak</span>
        </div>
        <div className="window stat">
          <strong>{player.longestStreak}</strong>
          <span className="muted small">Best streak</span>
        </div>
      </div>

      <WeeklyXpChart days={player.weeklyXp} />

      <section className="window badges">
        <header className="badges-head">
          <h3>Badges</h3>
          <span className="counter">
            {earned} / {player.badges.length}
          </span>
        </header>
        <ul className="badge-grid">
          {player.badges.map((b) => (
            <li key={b.id} className={b.earnedAt ? 'badge earned' : 'badge locked'}>
              <span className="badge-icon" aria-hidden="true">
                {b.earnedAt ? b.icon : '🔒'}
              </span>
              <span className="badge-name">{b.name}</span>
              <span className="badge-desc">{b.description}</span>
              <span className="badge-when">{b.earnedAt ? `Earned ${formatDate(b.earnedAt)}` : 'Locked'}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
