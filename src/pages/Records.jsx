import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { live, byId, RECORD_KINDS, newId } from '../lib/model.js';
import { textOf } from '../lib/extract.js';
import { buildIndex, search, snippet } from '../lib/search.js';
import { Plus, Archive, Search, LoaderCircle, FileText, X } from 'lucide-react';
import { Page, Btn, Row, List, Empty, Sheet, Text, Select, Area, DropZone, Grid, CheckRow, toast } from '../components/ui.jsx';
import { Input } from '../components/ui/input.jsx';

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
    <Sheet title={record ? 'Edit record' : 'Add old records'} description={record ? undefined : 'Files are read on this device so you can search their text later.'} onClose={onClose} footer={<>
      <Btn kind="ghost" onClick={onClose}>Cancel</Btn>
      <Btn kind="primary" onClick={submit} disabled={!!busy}>{busy ? 'Reading files…' : 'Save'}</Btn>
    </>}>
      <DropZone onFiles={(l) => setFiles((x) => [...x, ...l])} title={files.length ? 'Add more files' : 'Drop files here, or tap to choose'} hint="PDF, photos, Excel, Word or text" />
      {files.length > 0 && (
        <ul className="mt-3 space-y-1">
          {files.map((x, i) => (
            <li key={i} className="flex items-center gap-2 rounded-md bg-muted/60 py-1.5 pl-3 pr-1 text-sm">
              <FileText className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{x.name}</span>
              <button type="button" aria-label={`Remove ${x.name}`} onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))} className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-background"><X className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {files.length > 1 && !record && <CheckRow checked={separate} onChange={setSeparate}>Save each file as its own record</CheckRow>}
      {busy && <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin" />{busy}</p>}
      <div className="mt-4">
        {!(files.length > 1 && separate && !record) && <Text label="Title" value={f.title} onChange={set('title')} placeholder="e.g. Mehta Residence handover" />}
        <Grid>
          <Select label="What is it?" value={f.kind} onChange={set('kind')} options={RECORD_KINDS} />
          <Text label="Year" value={f.year} onChange={set('year')} inputMode="numeric" placeholder="Found automatically" />
          <Select label="Client" value={f.clientId} onChange={(v) => setF((x) => ({ ...x, clientId: v, projectId: '' }))} placeholder="Optional" options={clients.map((c) => [c.id, c.name])} />
          <Select label="Project" value={f.projectId} onChange={set('projectId')} placeholder="Optional" options={projects.map((p) => [p.id, p.name])} disabled={!f.clientId} />
        </Grid>
        <Text label="Tags" hint="Separate with commas, e.g. bungalow, Pune, completed" value={f.tags} onChange={set('tags')} />
        <Area label="Notes" rows={4} value={f.notes} onChange={set('notes')} placeholder="Type or paste anything: old ledger entries, what was agreed, completion details" />
      </div>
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
    <Page title="Old records" description="Old invoice books, project completion papers, agreements and notes, all searchable."
      actions={<Btn kind="primary" icon={Plus} onClick={() => setAdding(true)}>Add records</Btn>}>
      {all.length > 0 || q ? (
        <div className="mb-4 grid gap-x-4 sm:grid-cols-[minmax(0,1fr)_240px] [&>*]:min-w-0">
          <label className="relative mb-4 block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" placeholder="Search inside records" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search records" className="pl-9" />
          </label>
          <Select value={kind} onChange={setKind} placeholder="All kinds" options={RECORD_KINDS} aria-label="Kind of record" />
        </div>
      ) : null}
      {all.length === 0 && !q ? (
        <Empty icon={Archive} title="Nothing here yet" action={<Btn kind="primary" icon={Plus} onClick={() => setAdding(true)}>Add old records</Btn>}>
          Drop in a whole folder of old files. PDFs, photos, Excel sheets and Word files are read so you can search them.
        </Empty>
      ) : found ? (
        found.length === 0 ? <Empty icon={Search} title={`Nothing found for "${q}"`}>Try fewer words.</Empty> : (
          <List>{found.map(({ rec, r }) => <Row key={rec.id} to={`/records/${rec.id}`} icon={Archive} title={rec.title} sub={snippet(r.text, q, 110)} right={rec.year ? <span className="text-sm text-muted-foreground">{rec.year}</span> : null} />)}</List>
        )
      ) : (
        <List>
          {all.map((r) => <Row key={r.id} to={`/records/${r.id}`} icon={Archive} title={r.title}
            sub={[r.kind, r.clientName, `${(r.files || []).length} file${(r.files || []).length === 1 ? '' : 's'}`].filter(Boolean).join(', ')}
            right={r.year ? <span className="text-sm text-muted-foreground">{r.year}</span> : null} />)}
        </List>
      )}
      {adding && <RecordForm onClose={() => setAdding(false)} />}
    </Page>
  );
}
