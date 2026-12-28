import { useState } from 'react';

type Day = { day: string; xp: number };

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
const fullDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * XP per day for the last week: one series, so no legend. Bars rise from a
 * shared baseline; hovering or focusing a day shows its exact XP, and a
 * screen-reader table carries the same numbers.
 */
export default function WeeklyXpChart({ days }: { days: Day[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.xp), 0);
  const total = days.reduce((sum, d) => sum + d.xp, 0);
  const scale = max > 0 ? max : 1;
  const best = max > 0 ? days.findIndex((d) => d.xp === max) : -1;

  return (
    <section className="window week">
      <header className="badges-head">
        <h3>This week</h3>
        <span className="muted small">{total} XP in 7 days</span>
      </header>

      {total === 0 ? (
        <p className="muted week-empty">No XP this week yet. Finish a quest and it shows up here.</p>
      ) : (
        <div className="week-chart" aria-hidden="true">
          {days.map((d, i) => (
            <div
              key={d.day}
              className={`week-col ${active === i ? 'active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
            >
              <div className="week-plot">
                {active === i && (
                  <span className="week-tip">
                    {fullDate(d.day)}: <strong>{d.xp} XP</strong>
                  </span>
                )}
                {/* direct label only on the best day, not on every bar */}
                {i === best && active !== i && <span className="week-label">{d.xp}</span>}
                <div className="week-bar" style={{ height: `${(d.xp / scale) * 100}%` }} />
              </div>
              <span className={`week-day ${i === days.length - 1 ? 'today' : ''}`}>
                {i === days.length - 1 ? 'Today' : weekday(d.day)}
              </span>
            </div>
          ))}
        </div>
      )}

      <table className="sr-only">
        <caption>XP earned per day, last 7 days</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">XP</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <td>{fullDate(d.day)}</td>
              <td>{d.xp}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
