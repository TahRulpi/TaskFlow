import type { Insights } from '../types';

function hpClass(score: number) {
  if (score >= 75) return '';
  if (score >= 45) return 'mid';
  return 'low';
}

export default function InsightsPanel({ insights }: { insights: Insights | null }) {
  if (!insights) {
    return (
      <div className="window stats unavailable">
        Stats are offline: the analytics service isn't responding. Your quests still save normally.
      </div>
    );
  }

  const xp = Math.round(insights.completionRate * 100);
  const hp = insights.healthScore;

  return (
    <div className="window stats">
      <div className="meter" title="Project health: progress plus how much open work is on time">
        <div className="meter-head">
          <span className="meter-label">HP</span>
          <span className="meter-value">{hp} / 100</span>
        </div>
        <div className={`bar hp ${hpClass(hp)}`} role="meter" aria-label="Project health" aria-valuenow={hp} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${hp}%` }} />
        </div>
      </div>

      <div className="meter" title="Share of quests completed">
        <div className="meter-head">
          <span className="meter-label">XP</span>
          <span className="meter-value">
            {insights.completed} / {insights.total} cleared
          </span>
        </div>
        <div className="bar xp" role="progressbar" aria-label="Quests completed" aria-valuenow={xp} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${xp}%` }} />
        </div>
      </div>

      <div className="stat">
        <strong className={insights.overdue ? 'warn' : ''}>{insights.overdue}</strong>
        <span className="muted small">Overdue</span>
      </div>
      <div className="stat">
        <strong className="epic">{insights.byPriority.high}</strong>
        <span className="muted small">Epic quests</span>
      </div>
    </div>
  );
}
