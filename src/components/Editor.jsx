import { useEffect, useRef, useState, useCallback } from 'react';
import { getProject, saveProject } from '../db/db.js';
import MapStep from './MapStep.jsx';
import PreviewStep from './PreviewStep.jsx';
import PrintConfigurator from './PrintConfigurator.jsx';
import ExportStep from './ExportStep.jsx';

const STEPS = [
  { id: 'map', label: '1 · Obszar mapy' },
  { id: 'preview', label: '2 · Trasa i podgląd 3D' },
  { id: 'print', label: '3 · Konfigurator druku' },
  { id: 'export', label: '4 · Eksport' },
];

export default function Editor({ projectId }) {
  const [project, setProject] = useState(null);
  const [step, setStep] = useState('map');
  const saveTimer = useRef(null);

  useEffect(() => {
    getProject(projectId).then(setProject);
  }, [projectId]);

  // Aktualizuje fragment projektu i zapisuje (debounce 400ms).
  const update = useCallback((patch) => {
    setProject((prev) => {
      const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => saveProject({ ...next }), 400);
      return next;
    });
  }, []);

  if (!project) return <div className="center-msg"><div className="spinner" /></div>;

  const hasArea = Boolean(project.area?.bounds);

  return (
    <div className="editor" style={{ flexDirection: 'column' }}>
      <div className="steps">
        {STEPS.map((s) => {
          const disabled = s.id !== 'map' && !hasArea;
          return (
            <button
              key={s.id}
              className={`step-tab ${step === s.id ? 'active' : ''}`}
              disabled={disabled}
              onClick={() => setStep(s.id)}
            >
              {s.label}
            </button>
          );
        })}
        <div className="spacer" style={{ flex: 1 }} />
        <span style={{ color: 'var(--muted)', fontSize: 12, alignSelf: 'center' }}>
          {project.name} · zapisywane automatycznie
        </span>
      </div>

      <div className="editor-body">
        {step === 'map' && (
          <MapStep project={project} update={update} onNext={() => setStep('preview')} />
        )}
        {step === 'preview' && hasArea && (
          <PreviewStep project={project} update={update} onNext={() => setStep('print')} />
        )}
        {step === 'print' && hasArea && (
          <PrintConfigurator project={project} update={update} onNext={() => setStep('export')} />
        )}
        {step === 'export' && hasArea && (
          <ExportStep project={project} />
        )}
      </div>
    </div>
  );
}
