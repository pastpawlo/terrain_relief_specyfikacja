import { useLiveQuery } from 'dexie-react-hooks';
import { listProjects, createProject, duplicateProject, renameProject, deleteProject } from '../db/db.js';

export default function HomeScreen({ onOpen }) {
  const projects = useLiveQuery(listProjects, [], []);

  async function handleNew() {
    const id = await createProject('Nowy projekt');
    onOpen(id);
  }

  async function handleDuplicate(p) {
    await duplicateProject(p.id, `${p.name} (kopia)`);
  }

  async function handleRename(p) {
    const name = prompt('Nowa nazwa projektu:', p.name);
    if (name) await renameProject(p.id, name);
  }

  async function handleDelete(p) {
    if (confirm(`Usunąć projekt "${p.name}"?`)) await deleteProject(p.id);
  }

  return (
    <div className="home">
      <h2>Moje projekty</h2>
      <p style={{ color: 'var(--muted)', fontSize: 13 }}>
        Pamiątki 3D z trasą wyścigu — od wyboru obszaru mapy do gotowego pliku .3MF dla Bambu Studio.
      </p>
      <div className="project-grid">
        <div className="project-card new-card" onClick={handleNew}>+ Nowy projekt</div>
        {projects.map((p) => (
          <div className="project-card" key={p.id}>
            <h3>{p.name}</h3>
            <div className="meta">
              Utworzono: {new Date(p.createdAt).toLocaleDateString('pl-PL')}
              {p.area?.sizePreset ? ` · ${p.area.sizePreset}` : ''}
              {p.route?.points?.length ? ' · trasa' : ''}
            </div>
            <div className="actions">
              <button className="primary" onClick={() => onOpen(p.id)}>Otwórz</button>
              <button onClick={() => handleDuplicate(p)}>Duplikuj</button>
              <button onClick={() => handleRename(p)}>Zmień nazwę</button>
              <button onClick={() => handleDelete(p)}>Usuń</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
