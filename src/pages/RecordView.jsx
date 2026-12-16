import { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Pencil, Trash2, FileText, Cloud, Smartphone, ExternalLink } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { byId } from '../lib/model.js';
import { driveViewUrl } from '../lib/drive.js';
import { openBlob } from '../lib/browserPdf.js';
import { Page, Btn, Row, List, Section, Badge, toast } from '../components/ui.jsx';
import { RecordForm } from './Records.jsx';

export default function RecordView() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, remove, getLocalFile } = useStore();
  const [edit, setEdit] = useState(false);
  const r = byId(data.records, id);
  if (!r) return <Page title="Document not found" back="/clients" />;

  async function open(f) {
    if (f.driveId) { window.open(driveViewUrl(f.driveId), '_blank', 'noopener'); return; }
    const blob = await getLocalFile(f.key);
    if (blob) openBlob(blob); else toast('This file was added on another device and has not reached Google Drive yet.', true);
  }

  return (
    <Page title={r.title} back={r.clientId ? `/clients/${r.clientId}` : '/records'}
      description={<span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {r.kind && <span>{r.kind}</span>}{r.year && <span>{r.year}</span>}
        {r.clientId && <Link to={`/clients/${r.clientId}`} className="hover:underline">{r.clientName || byId(data.clients, r.clientId)?.name}</Link>}
        {r.projectId && <Link to={`/projects/${r.projectId}`} className="hover:underline">{r.projectName}</Link>}
      </span>}
      actions={<Btn kind="secondary" icon={Pencil} onClick={() => setEdit(true)}>Edit</Btn>}>
      {(r.tags || []).length > 0 && <div className="-mt-2 mb-6 flex flex-wrap gap-1.5">{r.tags.map((t) => <Badge key={t} variant="secondary">{t}</Badge>)}</div>}
      {(r.files || []).length > 0 && (
        <Section title="Files" className="mt-0">
          <List>{r.files.map((f) => (
            <Row key={f.key} icon={FileText} onClick={() => open(f)} title={f.name}
              sub={<span className="inline-flex items-center gap-1">{f.driveId ? <><Cloud className="size-3.5" />In Google Drive</> : <><Smartphone className="size-3.5" />On this device until Drive is connected</>}</span>}
              right={<ExternalLink className="size-4 text-muted-foreground" />} />
          ))}</List>
        </Section>
      )}
      {r.notes && <Section title="Notes"><p className="whitespace-pre-line text-sm leading-relaxed">{r.notes}</p></Section>}
      {r.text && <Section title="Text found in the files"><pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-xl border bg-muted/40 p-4 font-sans text-sm leading-relaxed">{r.text}</pre></Section>}
      <div className="mt-8">
        <Btn kind="danger" icon={Trash2} onClick={async () => { if (window.confirm('Delete this document? Files already in Google Drive stay there.')) { await remove('records', r.id); toast('Document deleted'); nav(r.clientId ? `/clients/${r.clientId}` : '/records'); } }}>Delete document</Btn>
      </div>
      {edit && <RecordForm record={r} onClose={() => setEdit(false)} />}
    </Page>
  );
}
