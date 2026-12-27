import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { describeError, gql, rest } from '../api';
import type { Project } from '../types';

const PROJECTS_QUERY = /* GraphQL */ `
  query Projects {
    projects { id name description createdAt taskCount }
  }
`;

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const data = await gql<{ projects: Project[] }>(PROJECTS_QUERY);
      setProjects(data.projects);
    } catch (err) {
      setError(describeError(err));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await rest<Project>('POST', '/projects', { name, description: description || null });
      setName('');
      setDescription('');
      await load();
    } catch (err) {
      setError(describeError(err));
    }
  }

  async function remove(project: Project) {
    if (!confirm(`Delete "${project.name}" and all its quests? This can't be undone.`)) return;
    await rest('DELETE', `/projects/${project.id}`);
    await load();
  }

  return (
    <div>
      <div className="page-head">
        <h2>Choose a project</h2>
        <p className="muted">Each project is its own quest board. Pick one to continue, or start a new one.</p>
      </div>

      <form className="window inline-form new-project" onSubmit={create}>
        <input placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input
          placeholder="Short description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <button className="btn primary">Start project</button>
      </form>
      {error && <p className="error">{error}</p>}

      {projects === null ? (
        <p className="muted">Loading…</p>
      ) : projects.length === 0 ? (
        <div className="window empty">
          <h3>No projects yet</h3>
          <p className="muted">Name your first project above to open its quest board.</p>
        </div>
      ) : (
        <div className="grid">
          {projects.map((p) => (
            <div key={p.id} className="window project-card">
              <Link to={`/projects/${p.id}`} className="project-link">
                <h3>{p.name}</h3>
                {p.description && <p>{p.description}</p>}
              </Link>
              <div className="project-foot">
                <span className="quest-count">
                  {p.taskCount} quest{p.taskCount === 1 ? '' : 's'}
                </span>
                <button className="btn ghost small danger" onClick={() => remove(p)} aria-label={`Delete ${p.name}`}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
