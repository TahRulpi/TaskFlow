import { useEffect, useState, type FormEvent } from 'react';
import { describeError, rest } from '../api';
import { RARITY, type QuestPlan } from '../types';

interface Props {
  projectId: string;
  /** Called after the chosen quests were saved. */
  onAdded(count: number): void;
}

/**
 * Turns a goal into suggested quests. Nothing is saved until the player picks
 * quests and clicks Add: AI output is a suggestion a human reviews, and each
 * quest then goes through the normal, validated "create task" endpoint.
 */
export default function QuestHelper({ projectId, onAdded }: Props) {
  const [open, setOpen] = useState(false);
  const [goal, setGoal] = useState('');
  const [plan, setPlan] = useState<QuestPlan | null>(null);
  const [picked, setPicked] = useState<boolean[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiEnabled, setAiEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    if (!open || aiEnabled !== null) return;
    rest<{ aiEnabled: boolean }>('GET', '/ai/status')
      .then((s) => setAiEnabled(s.aiEnabled))
      .catch(() => setAiEnabled(false));
  }, [open, aiEnabled]);

  async function suggest(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await rest<QuestPlan>('POST', '/ai/plan', { goal });
      setPlan(result);
      setPicked(result.quests.map(() => true));
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function addPicked() {
    if (!plan) return;
    const chosen = plan.quests.filter((_, i) => picked[i]);
    setBusy(true);
    setError(null);
    try {
      for (const q of chosen) {
        await rest('POST', `/projects/${projectId}/tasks`, q);
      }
      onAdded(chosen.length);
      setPlan(null);
      setGoal('');
      setOpen(false);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button className="btn ghost helper-open" onClick={() => setOpen(true)}>
        ✨ Plan quests from a goal
      </button>
    );
  }

  const count = picked.filter(Boolean).length;
  return (
    <section className="window helper" aria-label="Quest Helper">
      <header className="helper-head">
        <h3>✨ Quest Helper</h3>
        <button className="btn ghost small" onClick={() => setOpen(false)} aria-label="Close Quest Helper">
          ✕
        </button>
      </header>
      <form className="inline-form" onSubmit={suggest}>
        <input
          placeholder="Your goal, e.g. Launch my portfolio website"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          maxLength={300}
          required
          aria-label="Goal"
        />
        <button className="btn primary" disabled={busy}>
          {busy && !plan ? 'Planning…' : 'Suggest quests'}
        </button>
      </form>
      <p className="muted small helper-note">
        {aiEnabled
          ? 'Suggestions come from Claude. Review them before adding: nothing is saved until you click Add.'
          : 'Using the built-in planner. Nothing is saved until you click Add.'}
      </p>
      {error && <p className="error">{error}</p>}

      {plan && (
        <>
          <ul className="plan">
            {plan.quests.map((q, i) => (
              <li key={i}>
                <label>
                  <input
                    type="checkbox"
                    checked={picked[i] ?? false}
                    onChange={(e) => setPicked((p) => p.map((v, j) => (j === i ? e.target.checked : v)))}
                  />
                  <span className={`rarity-chip r-${q.priority}`}>{RARITY[q.priority].name}</span>
                  <span className="plan-title">{q.title}</span>
                  <span className="due">Due {q.dueDate}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="helper-foot">
            <span className="muted small">{plan.source === 'ai' ? 'Planned by Claude' : 'Planned by the built-in planner'}</span>
            <button className="btn primary" onClick={addPicked} disabled={busy || count === 0}>
              Add {count} {count === 1 ? 'quest' : 'quests'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
