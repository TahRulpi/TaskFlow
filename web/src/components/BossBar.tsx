import type { Boss } from '../types';

/** The project's boss. Finishing quests deals their XP as damage. */
export default function BossBar({ boss }: { boss: Boss }) {
  if (boss.maxHp === 0) {
    return (
      <div className="window boss waiting">
        <span className="boss-icon" aria-hidden="true">{boss.icon}</span>
        <p>
          <strong>{boss.name}</strong> is waiting. Add quests to give it HP, then finish them to defeat it.
        </p>
      </div>
    );
  }

  const pct = Math.round((boss.hp / boss.maxHp) * 100);
  return (
    <div className={`window boss ${boss.defeated ? 'defeated' : ''}`}>
      <span className="boss-icon" aria-hidden="true">{boss.defeated ? '🏆' : boss.icon}</span>
      <div className="boss-main">
        <div className="meter-head">
          <span className="boss-name">{boss.defeated ? `${boss.name} defeated!` : `Boss: ${boss.name}`}</span>
          <span className="meter-value">
            {boss.hp} / {boss.maxHp} HP
          </span>
        </div>
        <div
          className="bar boss-hp"
          role="meter"
          aria-label={`${boss.name} health`}
          aria-valuenow={boss.hp}
          aria-valuemin={0}
          aria-valuemax={boss.maxHp}
        >
          <div style={{ width: `${pct}%` }} />
        </div>
        <span className="muted small">
          {boss.defeated
            ? 'Every quest is done. Add more quests to summon it again.'
            : 'Each finished quest hits it: Common 10, Rare 25, Epic 50.'}
        </span>
      </div>
    </div>
  );
}
