import type { Pool } from 'pg';
import type { Project, Task, User } from '../../domain/types.js';
import type {
  NewTask,
  NewXpEvent,
  PlayerRepository,
  ProjectRepository,
  TaskRepository,
  TaskUpdate,
  UserRepository,
  XpEvent,
} from '../interfaces.js';

/*
 * PostgreSQL repositories. Every query is parameterised ($1, $2...) so user
 * input never reaches the SQL text. Column names in dynamic UPDATEs come from
 * a fixed whitelist, never from the request.
 */

type Row = Record<string, any>;

const toUser = (r: Row): User => ({
  id: r.id,
  email: r.email,
  name: r.name,
  passwordHash: r.password_hash,
  createdAt: r.created_at,
});

const toProject = (r: Row): Project => ({
  id: r.id,
  ownerId: r.owner_id,
  name: r.name,
  description: r.description,
  createdAt: r.created_at,
});

const toTask = (r: Row): Task => ({
  id: r.id,
  projectId: r.project_id,
  title: r.title,
  description: r.description,
  status: r.status,
  priority: r.priority,
  dueDate: r.due_date,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** Build "col1 = $2, col2 = $3" from a patch, only for whitelisted columns. */
function buildSet(patch: Record<string, unknown>, columns: Record<string, string>) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(columns)) {
    if (patch[key] !== undefined) {
      values.push(patch[key]);
      sets.push(`${column} = $${values.length + 1}`); // $1 is reserved for the id
    }
  }
  return { sets, values };
}

export class PgUserRepository implements UserRepository {
  constructor(private readonly db: Pool) {}

  async findById(id: string) {
    const { rows } = await this.db.query('SELECT * FROM users WHERE id = $1', [id]);
    return rows[0] ? toUser(rows[0]) : null;
  }

  async findByEmail(email: string) {
    const { rows } = await this.db.query('SELECT * FROM users WHERE email = $1', [email]);
    return rows[0] ? toUser(rows[0]) : null;
  }

  async create(data: { email: string; name: string; passwordHash: string }) {
    const { rows } = await this.db.query(
      'INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING *',
      [data.email, data.name, data.passwordHash],
    );
    return toUser(rows[0]);
  }
}

export class PgProjectRepository implements ProjectRepository {
  constructor(private readonly db: Pool) {}

  async listByOwner(ownerId: string) {
    const { rows } = await this.db.query(
      'SELECT * FROM projects WHERE owner_id = $1 ORDER BY created_at DESC',
      [ownerId],
    );
    return rows.map(toProject);
  }

  async findById(id: string) {
    const { rows } = await this.db.query('SELECT * FROM projects WHERE id = $1', [id]);
    return rows[0] ? toProject(rows[0]) : null;
  }

  async create(data: { ownerId: string; name: string; description: string | null }) {
    const { rows } = await this.db.query(
      'INSERT INTO projects (owner_id, name, description) VALUES ($1, $2, $3) RETURNING *',
      [data.ownerId, data.name, data.description],
    );
    return toProject(rows[0]);
  }

  async update(id: string, patch: { name?: string; description?: string | null }) {
    const { sets, values } = buildSet(patch, { name: 'name', description: 'description' });
    if (sets.length === 0) return (await this.findById(id))!;
    const { rows } = await this.db.query(
      `UPDATE projects SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      [id, ...values],
    );
    return toProject(rows[0]);
  }

  async delete(id: string) {
    await this.db.query('DELETE FROM projects WHERE id = $1', [id]);
  }
}

export class PgTaskRepository implements TaskRepository {
  constructor(private readonly db: Pool) {}

  async listByProject(projectId: string, filter?: { status?: Task['status'] }) {
    const { rows } = filter?.status
      ? await this.db.query(
          'SELECT * FROM tasks WHERE project_id = $1 AND status = $2 ORDER BY created_at',
          [projectId, filter.status],
        )
      : await this.db.query('SELECT * FROM tasks WHERE project_id = $1 ORDER BY created_at', [
          projectId,
        ]);
    return rows.map(toTask);
  }

  async countByProject(projectId: string) {
    const { rows } = await this.db.query(
      'SELECT COUNT(*)::int AS count FROM tasks WHERE project_id = $1',
      [projectId],
    );
    return rows[0].count as number;
  }

  async findById(id: string) {
    const { rows } = await this.db.query('SELECT * FROM tasks WHERE id = $1', [id]);
    return rows[0] ? toTask(rows[0]) : null;
  }

  async create(data: NewTask) {
    const { rows } = await this.db.query(
      `INSERT INTO tasks (project_id, title, description, status, priority, due_date)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [data.projectId, data.title, data.description, data.status, data.priority, data.dueDate],
    );
    return toTask(rows[0]);
  }

  async update(id: string, patch: TaskUpdate) {
    const { sets, values } = buildSet(patch, {
      title: 'title',
      description: 'description',
      status: 'status',
      priority: 'priority',
      dueDate: 'due_date',
    });
    sets.push('updated_at = now()');
    const { rows } = await this.db.query(
      `UPDATE tasks SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      [id, ...values],
    );
    return toTask(rows[0]);
  }

  async delete(id: string) {
    await this.db.query('DELETE FROM tasks WHERE id = $1', [id]);
  }
}

export class PgPlayerRepository implements PlayerRepository {
  constructor(private readonly db: Pool) {}

  async recordXp(e: NewXpEvent) {
    // ON CONFLICT relies on UNIQUE(task_id): the database itself guarantees a
    // quest pays out once, even if two requests race each other.
    const { rowCount } = await this.db.query(
      `INSERT INTO xp_events (user_id, task_id, project_id, priority, on_time, amount)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (task_id) DO NOTHING`,
      [e.userId, e.taskId, e.projectId, e.priority, e.onTime, e.amount],
    );
    return rowCount === 1;
  }

  async listXpEvents(userId: string): Promise<XpEvent[]> {
    const { rows } = await this.db.query(
      'SELECT * FROM xp_events WHERE user_id = $1 ORDER BY created_at',
      [userId],
    );
    return rows.map((r: Row) => ({
      taskId: r.task_id,
      projectId: r.project_id,
      priority: r.priority,
      onTime: r.on_time,
      amount: r.amount,
      createdAt: r.created_at,
    }));
  }

  async listBadges(userId: string) {
    const { rows } = await this.db.query(
      'SELECT badge_id, earned_at FROM user_badges WHERE user_id = $1',
      [userId],
    );
    return rows.map((r: Row) => ({ badgeId: r.badge_id as string, earnedAt: r.earned_at as Date }));
  }

  async addBadges(userId: string, badgeIds: string[]) {
    if (badgeIds.length === 0) return;
    await this.db.query(
      `INSERT INTO user_badges (user_id, badge_id)
       SELECT $1, unnest($2::text[])
       ON CONFLICT DO NOTHING`,
      [userId, badgeIds],
    );
  }
}
