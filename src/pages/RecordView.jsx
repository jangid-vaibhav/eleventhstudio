import { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { byId } from '../lib/model.js';
import { driveViewUrl } from '../lib/drive.js';
import { openBlob } from '../lib/browserPdf.js';
import { Page, Btn, Row, toast } from '../components/ui.jsx';
import { RecordForm } from './Records.jsx';

export default function RecordView() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, remove, getLocalFile } = useStore();
  const [edit, setEdit] = useState(false);
  const r = byId(data.records, id);
  if (!r) return <Page title="Record not found" back="/records" />;

  async function open(f) {
    if (f.driveId) { window.open(driveViewUrl(f.driveId), '_blank', 'noopener'); return; }
    const blob = await getLocalFile(f.key);
    if (blob) openBlob(blob); else toast('This file is on another device and has not reached Google Drive yet.', true);
  }

  return (
    <Page title={r.title} back="/records" actions={<Btn onClick={() => setEdit(true)}>Edit</Btn>}>
      <p className="muted" style={{ marginTop: '-.75rem' }}>
        {[r.kind, r.year].filter(Boolean).join(' · ')}
        {r.clientId && <> · <Link to={`/clients/${r.clientId}`}>{r.clientName || byId(data.clients, r.clientId)?.name}</Link></>}
        {r.projectId && <> · <Link to={`/projects/${r.projectId}`}>{r.projectName}</Link></>}
      </p>
      {(r.tags || []).length > 0 && <p>{r.tags.map((t) => <span key={t} className="pill" style={{ marginRight: 6 }}>{t}</span>)}</p>}
      {(r.files || []).length > 0 && (
        <>
          <h3>Files</h3>
          <div className="list">{r.files.map((f) => <Row key={f.key} onClick={() => open(f)} title={f.name} sub={f.driveId ? 'In Google Drive' : 'On this device – will go to Drive when connected'} right={<span className="muted">Open ›</span>} />)}</div>
        </>
      )}
      {r.notes && <><h3>Notes</h3><p style={{ whiteSpace: 'pre-line' }}>{r.notes}</p></>}
      {r.text && <><h3>Text found in the files</h3><div className="pre">{r.text}</div></>}
      <div className="actions" style={{ marginTop: '2rem' }}>
        <Btn kind="ghost" className="btn-danger" onClick={async () => { if (window.confirm('Delete this record? Files already in Google Drive stay there.')) { await remove('records', r.id); nav('/records'); } }}>Delete</Btn>
      </div>
      {edit && <RecordForm record={r} onClose={() => setEdit(false)} />}
    </Page>
  );
}
