// Fenêtres « Importer » et « Exporter » un code Path of Building.
import { useEffect, useState } from 'react';
import { get, post } from '../api.js';
import { Modal } from './Window.jsx';

export function ImportModal({ onClose, showToast, setBuild, refreshList, onFait }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await post('/api/pob/import', { code, name: name || undefined });
      setBuild(r.build);
      refreshList();
      showToast(r.warnings.length ? `Importé avec ${r.warnings.length} avertissement(s) : ${r.warnings.slice(0, 3).join(' · ')}` : 'Build importé.', r.warnings.length ? 'error' : 'info');
      onClose();
      onFait?.(r.build);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Importer un build Path of Building" onClose={onClose}>
      <label className="champ">
        <span>Code d'export Path of Building (PoE2), ou lien pobb.in / poe.ninja</span>
        <textarea className="input code-box" value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
      </label>
      <label className="champ">
        <span>Nom du build (facultatif)</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="dialog-actions">
        <button className="btn ghost" onClick={onClose}>Annuler</button>
        <button className="btn principal" disabled={!code.trim() || busy} onClick={go}>{busy ? 'Import en cours…' : 'Importer'}</button>
      </div>
    </Modal>
  );
}

export function ExportModal({ onClose, build, showToast }) {
  const [code, setCode] = useState('');
  useEffect(() => {
    get(`/api/builds/${build.id}/pob`).then((r) => setCode(r.code)).catch((e) => showToast(e.message, 'error'));
  }, [build.id]);
  return (
    <Modal title="Exporter vers Path of Building" onClose={onClose}>
      <label className="champ">
        <span>Copiez ce code, puis dans Path of Building PoE2 : <i>Import/Export Build</i>, <i>Import from code</i>.</span>
        <textarea className="input code-box" readOnly value={code} onFocus={(e) => e.target.select()} />
      </label>
      <div className="dialog-actions">
        <button className="btn principal" disabled={!code} onClick={() => navigator.clipboard.writeText(code).then(() => showToast('Code copié.'), () => showToast('Copie impossible : sélectionnez le texte et copiez-le à la main.', 'error'))}>Copier le code</button>
      </div>
    </Modal>
  );
}
