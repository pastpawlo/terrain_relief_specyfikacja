import { useState } from 'react';
import HomeScreen from './components/HomeScreen.jsx';
import Editor from './components/Editor.jsx';
import { hasMapbox, hasORS } from './lib/util/env.js';

export default function App() {
  const [editingId, setEditingId] = useState(null);

  return (
    <div className="app">
      <div className="topbar">
        <h1>Terrain Relief Generator</h1>
        <span style={{ color: 'var(--muted)', fontSize: 12 }}>v1.0 · Bambu Lab X2D + AMS</span>
        <div className="spacer" />
        {editingId != null && (
          <button onClick={() => setEditingId(null)}>← Moje projekty</button>
        )}
      </div>

      {(!hasMapbox() || !hasORS()) && (
        <div className="warn-banner">
          Brak kluczy API:
          {!hasMapbox() && ' VITE_MAPBOX_TOKEN (mapa + wysokości)'}
          {!hasORS() && ' VITE_ORS_API_KEY (routing)'}
          . Skopiuj <code>.env.example</code> → <code>.env</code> i uzupełnij (instrukcja w README).
          Import GPX i podgląd UI działają bez kluczy.
        </div>
      )}

      {editingId == null ? (
        <HomeScreen onOpen={setEditingId} />
      ) : (
        <Editor projectId={editingId} onClose={() => setEditingId(null)} />
      )}
    </div>
  );
}
