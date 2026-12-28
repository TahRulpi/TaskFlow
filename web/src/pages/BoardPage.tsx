import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { describeError, gql, rest } from '../api';
import BossBar from '../components/BossBar';
import InsightsPanel from '../components/InsightsPanel';
import QuestHelper from '../components/QuestHelper';
import TaskCard from '../components/TaskCard';
import { usePlayer } from '../player';
import {
  RARITY,
  STATUSES,
  type Boss,
  type Insights,
  type Project,
  type Reward,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '../types';

// One GraphQL round trip loads the project, its tasks and insights from the analytics service.
const BOARD_QUERY = /* GraphQL */ `
  query Board($id: ID!) {
    project(id: $id) {
      id name description createdAt
      tasks { id title description status priority dueDate }
      boss { name icon maxHp hp defeated }
      insights {
        total completed completionRate overdue healthScore
        byStatus { todo in_progress done }
        byPriority { low medium high }
      }
    }
  }
`;

type Board = Project & { tasks: Task[]; insights: Insights | null; boss: Boss };

export default function BoardPage() {
  const { id } = useParams<{ id: string }>();
  const [board, setBoard] = useState<Board | null | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ title: string; reward: Reward | null } | null>(null);
  const { refresh: refreshPlayer } = usePlayer();
  const toastTimer = useRef<number | undefined>(undefined);
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await gql<{ project: Board | null }>(BOARD_QUERY, { id });
      setBoard(data.project);
    } catch (err) {
      setError(describeError(err));
    }
  }, [id]);

  useEffect(() => {
    void load();
    return () => window.clearTimeout(toastTimer.current);
  }, [load]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    setNotice(null);
    try {
      await action();
      await load();
      return true;
    } catch (err) {
      setError(describeError(err));
      return false;
    }
  }

  function addTask(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      await rest('POST', `/projects/${id}/tasks`, { title, priority, dueDate: dueDate || null });
      setTitle('');
      setDueDate('');
    });
  }

  async function move(task: Task, status: TaskStatus) {
    if (task.status === status) return;
    let reward: Reward | null = null;
    const ok = await run(async () => {
      // The server decides the reward; the browser only displays it.
      const updated = await rest<Task & { reward: Reward | null }>('PATCH', `/tasks/${task.id}`, { status });
      reward = updated.reward;
    });
    if (ok && status === 'done') {
      // The one celebratory moment: shown only when the user completes a quest.
      setToast({ title: task.title, reward });
      void refreshPlayer();
      const r = reward as Reward | null;
      const extra = r && (r.leveledUp || r.newBadges.length > 0 || r.bossDefeated);
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), extra ? 4200 : 2600);
    }
  }

  const remove = (task: Task) => run(() => rest('DELETE', `/tasks/${task.id}`));

  // Drag and drop between columns. The card's buttons still do the same thing
  // for keyboard and touch users, who can't drag.
  function drop(e: DragEvent, status: TaskStatus) {
    e.preventDefault();
    setDragOver(null);
    const task = board?.tasks.find((t) => t.id === e.dataTransfer.getData('text/task-id'));
    if (task) void move(task, status);
  }

  function questsAdded(count: number) {
    setNotice(`${count} ${count === 1 ? 'quest' : 'quests'} added to Available.`);
    void load();
  }

  if (board === undefined) return <p className="muted">Loading…</p>;
  if (board === null)
    return (
      <div className="window empty">
        <h3>Project not found</h3>
        <p className="muted">
          It may have been deleted. <Link to="/" className="btn link">Back to projects</Link>
        </p>
      </div>
    );

  return (
    <div>
      <Link to="/" className="back">
        ◂ All projects
      </Link>
      <div className="page-head">
        <h2>{board.name}</h2>
        {board.description && <p className="muted">{board.description}</p>}
      </div>

      <BossBar boss={board.boss} />
      <InsightsPanel insights={board.insights} />

      <form className="window inline-form add-quest" onSubmit={addTask}>
        <input placeholder="Describe a new quest" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)} aria-label="Priority">
          {(Object.keys(RARITY) as TaskPriority[]).map((p) => (
            <option key={p} value={p}>
              {RARITY[p].name} ({RARITY[p].hint.toLowerCase()})
            </option>
          ))}
        </select>
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} aria-label="Due date" />
        <button className="btn primary">Add quest</button>
      </form>
      <QuestHelper projectId={board.id} onAdded={questsAdded} />
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {error && <p className="error">{error}</p>}

      <div className="board">
        {STATUSES.map((col) => {
          const tasks = board.tasks.filter((t) => t.status === col.key);
          return (
            <section
              key={col.key}
              className={`window column col-${col.key} ${dragOver === col.key ? 'drop-target' : ''}`}
              aria-label={col.label}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(col.key);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(null);
              }}
              onDrop={(e) => drop(e, col.key)}
            >
              <header>
                <h3>
                  <span className="column-icon" aria-hidden="true">{col.icon}</span>
                  {col.label}
                </h3>
                <span className="counter">{tasks.length}</span>
              </header>
              <div className="column-body">
                {tasks.map((t) => (
                  <TaskCard key={t.id} task={t} onMove={move} onDelete={remove} />
                ))}
                {tasks.length === 0 && (
                  <p className="column-empty">
                    {col.key === 'todo' && 'No quests waiting. Add one above.'}
                    {col.key === 'in_progress' && 'Start a quest to see it here.'}
                    {col.key === 'done' && 'Completed quests land here.'}
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {toast && (
        <div className="window toast" role="status">
          <div className="toast-row">
            <span>Quest complete: {toast.title}</span>
            {toast.reward ? (
              <span className="xp-gain">+{toast.reward.xpGained} XP ♡</span>
            ) : (
              <span className="muted small">XP already earned</span>
            )}
          </div>
          {toast.reward?.leveledUp && (
            <div className="toast-row level-up">✨ Level up! You reached Lv {toast.reward.level}</div>
          )}
          {toast.reward?.bossDefeated && (
            <div className="toast-row boss-win">
              🏆 You defeated the {toast.reward.bossDefeated.name}! <span aria-hidden="true">{toast.reward.bossDefeated.icon}</span>
            </div>
          )}
          {toast.reward?.newBadges.map((b) => (
            <div key={b.id} className="toast-row badge-unlock">
              <span aria-hidden="true">{b.icon}</span> Badge unlocked: {b.name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
