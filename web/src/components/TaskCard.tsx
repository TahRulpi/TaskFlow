import { RARITY, STATUSES, type Task, type TaskStatus } from '../types';

interface Props {
  task: Task;
  onMove(task: Task, status: TaskStatus): void;
  onDelete(task: Task): void;
}

function isOverdue(task: Task) {
  if (!task.dueDate || task.status === 'done') return false;
  return task.dueDate < new Date().toISOString().slice(0, 10);
}

export default function TaskCard({ task, onMove, onDelete }: Props) {
  const index = STATUSES.findIndex((s) => s.key === task.status);
  const prev = STATUSES[index - 1];
  const next = STATUSES[index + 1];
  const rarity = RARITY[task.priority];
  const overdue = isOverdue(task);

  return (
    <article
      className={`task r-${task.priority} ${task.status === 'done' ? 'is-done' : ''}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/task-id', task.id);
        e.dataTransfer.effectAllowed = 'move';
        e.currentTarget.classList.add('dragging');
      }}
      onDragEnd={(e) => e.currentTarget.classList.remove('dragging')}
    >
      <div className="task-top">
        <span className="rarity" title={rarity.hint}>
          {rarity.name}
        </span>
        {task.dueDate && <span className={overdue ? 'due overdue' : 'due'}>{overdue ? `Overdue: ${task.dueDate}` : `Due ${task.dueDate}`}</span>}
      </div>
      <p className="task-title">{task.title}</p>
      <div className="task-actions">
        {prev && (
          <button className="btn ghost small" onClick={() => onMove(task, prev.key)} aria-label={`Move to ${prev.label}`}>
            ◂ {prev.label}
          </button>
        )}
        {next && (
          <button className="btn ghost small" onClick={() => onMove(task, next.key)} aria-label={`Move to ${next.label}`}>
            {next.key === 'done' ? 'Complete' : next.label} ▸
          </button>
        )}
        <button className="btn ghost small danger" onClick={() => onDelete(task)} aria-label={`Delete ${task.title}`}>
          ✕
        </button>
      </div>
    </article>
  );
}
