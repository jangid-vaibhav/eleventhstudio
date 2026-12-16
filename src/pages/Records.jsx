import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { live, byId, RECORD_KINDS, newId } from '../lib/model.js';
import { textOf } from '../lib/extract.js';
import { buildIndex, search, snippet } from '../lib/search.js';
import { Page, Btn, Row, Empty, Sheet, Text, Select, Area, DropZone, toast } from '../components/ui.jsx';

const guessYear = (s) => (String(s).match(/\b(20[0-3]\d|19[89]\d)\b/) || [])[1] || '';

export function RecordForm({ record, onClose }) {
  const { data, save, saveMany, keepFile } = useStore();
  const [f, setF] = useState(() => record ? { ...record, tags: (record.tags || []).join(', ') } : { title: '', kind: RECORD_KINDS[1], clientId: '', projectId: '', year: '', tags: '', notes: '' });
  const [files, setFiles] = useState([]);
  const [separate, setSeparate] = useState(true);
  const [busy, setBusy] = useState('');
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const clients = live(data.clients).sort((a, b) => a.name.localeCompare(b.name));
  const projects = live(data.projects).filter((p) => p.clientId === f.clientId);

  async function submit() {
    if (!record && !files.length && !f.notes.trim()) return toast('Add files or type some notes', true);
    const base = {
      kind: f.kind, clientId: f.clientId, projectId: f.projectId,
      clientName: byId(data.clients, f.clientId)?.name || '', projectName: byId(data.projects, f.projectId)?.name || '',
      tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean),
    };
    try {
      if (record) {
        const extra = await readAll(files, record.id);
        await save('records', { ...record, ...base, title: f.title || record.title, year: f.year, notes: f.notes,
          files: [...(record.files || []), ...extra.entries], text: [record.text, extra.text].filter(Boolean).join('\n\n') });
      } else if (files.length > 1 && separate) {
        const recs = [];
        for (const file of files) {
          const id = newId('rec_');
          const r = await readAll([file], id);
          recs.push({ id, ...base, title: file.name.replace(/\.[^.]+$/, ''), year: f.year || guessYear(file.name) || guessYear(r.text), notes: f.notes, files: r.entries, text: r.text });
        }
        await saveMany({ records: recs });
      } else {
        const id = newId('rec_');
        const r = await readAll(files, id);
        await save('records', { id, ...base, title: f.title || files[0]?.name.replace(/\.[^.]+$/, '') || 'Note', year: f.year || guessYear(files[0]?.name) || guessYear(r.text),
          notes: f.notes, files: r.entries, text: r.text });
      }
      toast('Saved – it is now searchable');
      onClose();
    } catch (e) {
      toast(e.message, true);
    } finally { setBusy(''); }
  }

  async function readAll(list, recordId) {
    const entries = [];
    const texts = [];
    for (const file of list) {
      setBusy(`Reading ${file.name}…`);
      try { texts.push(await textOf(file, setBusy)); } catch { /* keep the file even if text can't be read */ }
      entries.push(await keepFile(file, { collection: 'records', recordId, folder: ['Imports'] }));
    }
    return { entries, text: texts.filter(Boolean).join('\n\n').slice(0, 300000) };
  }

  return (
    <Sheet title={record ? 'Edit record' : 'Add old records'} onClose={onClose} footer={<>
      <Btn kind="ghost" onClick={onClose}>Cancel</Btn>
      <Btn kind="primary" onClick={submit} disabled={!!busy}>{busy ? 'Working…' : 'Save'}</Btn>
    </>}>
      <DropZone onFiles={(l) => setFiles((x) => [...x, ...l])}>
        <strong>{files.length ? `${files.length} file${files.length > 1 ? 's' : ''} chosen – add more?` : 'Drop files here, or tap to choose'}</strong>
        PDF, photos, Excel, Word, text
      </DropZone>
      {files.length > 0 && <p className="small muted">{files.map((x) => x.name).join(', ')}</p>}
      {files.length > 1 && !record && (
        <label className="check"><input type="checkbox" checked={separate} onChange={(e) => setSeparate(e.target.checked)} /> Save each file as its own record</label>
      )}
      {busy && <p className="notice" role="status">{busy}</p>}
      {!(files.length > 1 && separate && !record) && <Text label="Title" value={f.title} onChange={set('title')} placeholder="e.g. Mehta Residence – handover" />}
      <div className="grid2">
        <Select label="What is it?" value={f.kind} onChange={set('kind')} options={RECORD_KINDS} />
        <Text label="Year" value={f.year} onChange={set('year')} inputMode="numeric" placeholder="Found automatically" />
      </div>
      <div className="grid2">
        <Select label="Client (optional)" value={f.clientId} onChange={(v) => setF((x) => ({ ...x, clientId: v, projectId: '' }))} placeholder="—" options={clients.map((c) => [c.id, c.name])} />
        <Select label="Project (optional)" value={f.projectId} onChange={set('projectId')} placeholder="—" options={projects.map((p) => [p.id, p.name])} />
      </div>
      <Text label="Tags" hint="Comma separated, e.g. bungalow, Pune, completed" value={f.tags} onChange={set('tags')} />
      <Area label="Notes" rows={4} value={f.notes} onChange={set('notes')} placeholder="Type or paste anything – old ledger entries, what was agreed, completion details…" />
    </Sheet>
  );
}

export default function Records() {
  const { data } = useStore();
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const index = useMemo(() => buildIndex(data).filter((i) => i.type === 'Old record'), [data]);
  const all = live(data.records).filter((r) => !kind || r.kind === kind).sort((a, b) => String(b.year || '').localeCompare(String(a.year || '')) || (a.title || '').localeCompare(b.title || ''));
  const found = q ? search(index, q, { limit: 200 }).map((r) => ({ rec: byId(data.records, r.id), r })).filter((x) => x.rec && (!kind || x.rec.kind === kind)) : null;

  return (
    <Page title="Old records" actions={<Btn kind="primary" onClick={() => setAdding(true)}>+ Add</Btn>}>
      <p className="muted">Your old invoice books, project completion papers, agreements and notes – all in one searchable place.</p>
      <div className="grid2">
        <input type="search" placeholder="Search inside records" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search records" style={{ marginBottom: '1rem' }} />
        <Select label="" value={kind} onChange={setKind} placeholder="All kinds" options={RECORD_KINDS} />
      </div>
      {all.length === 0 && !q ? (
        <Empty action={<Btn kind="primary" onClick={() => setAdding(true)}>Add old records</Btn>}>Nothing here yet. Drop in your old files – PDFs, photos, Excel sheets or notes.</Empty>
      ) : found ? (
        found.length === 0 ? <Empty>Nothing found for “{q}”.</Empty> : (
          <div className="list">{found.map(({ rec, r }) => <Row key={rec.id} to={`/records/${rec.id}`} title={rec.title} sub={<span className="result-snip">{r.subtitle}<br />{snippet(r.text, q)}</span>} />)}</div>
        )
      ) : (
        <div className="list">
          {all.map((r) => <Row key={r.id} to={`/records/${r.id}`} title={r.title} sub={[r.kind, r.year, r.clientName, `${(r.files || []).length} file${(r.files || []).length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')} />)}
        </div>
      )}
      {adding && <RecordForm onClose={() => setAdding(false)} />}
    </Page>
  );
}
