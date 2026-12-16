import { useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { STATES, checkGstin, normaliseGstin, stateFromGstin } from '../lib/gst.js';
import { Trash2 } from 'lucide-react';
import { Sheet, Btn, Text, Area, Select, Money, Grid, toast } from '../components/ui.jsx';
import { todayIST } from '../lib/fy.js';

export function ClientForm({ client, onClose, onSaved }) {
  const { save, remove } = useStore();
  const [f, setF] = useState(() => client ? { ...client } : { name: '', gstin: '', stateCode: '', address: '', contactPerson: '', phone: '', email: '', notes: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const g = checkGstin(f.gstin);

  function onGstin(v) {
    const st = stateFromGstin(v);
    setF((x) => ({ ...x, gstin: v.toUpperCase(), stateCode: st || x.stateCode }));
  }

  async function submit() {
    if (!f.name.trim()) return toast('Enter the client name', true);
    if (f.gstin && !g.ok && !window.confirm(`${g.reason}\n\nSave anyway?`)) return;
    const rec = await save('clients', { ...f, name: f.name.trim(), gstin: normaliseGstin(f.gstin) });
    toast('Client saved');
    onSaved?.(rec);
    onClose();
  }

  return (
    <Sheet title={client ? 'Edit client' : 'New client'} onClose={onClose} footer={<>
      {client && <Btn kind="danger" icon={Trash2} className="mr-auto" onClick={async () => { if (window.confirm(`Delete ${client.name}? Their bills stay.`)) { await remove('clients', client.id); onClose(); } }}>Delete</Btn>}
      <Btn kind="ghost" onClick={onClose}>Cancel</Btn>
      <Btn kind="primary" onClick={submit}>Save</Btn>
    </>}>
      <Text label="Client / company name" value={f.name} onChange={set('name')} autoFocus />
      <Text label="GSTIN" hint={f.gstin ? (g.ok ? 'Looks right' : '') : 'Leave empty if the client is not GST registered'} error={f.gstin && !g.ok ? g.reason : ''} value={f.gstin} onChange={onGstin} autoCapitalize="characters" />
      <Select label="State" hint="Filled in from the GSTIN" value={f.stateCode} onChange={set('stateCode')} placeholder="Choose…" options={STATES.map(([c, n]) => [c, `${n} (${c})`])} />
      <Area label="Address" rows={2} value={f.address} onChange={set('address')} />
      <Grid>
        <Text label="Contact person" value={f.contactPerson} onChange={set('contactPerson')} />
        <Text label="Phone" type="tel" value={f.phone} onChange={set('phone')} />
      </Grid>
      <Text label="Email" type="email" value={f.email} onChange={set('email')} />
      <Area label="Notes" rows={2} value={f.notes} onChange={set('notes')} />
    </Sheet>
  );
}

export function ProjectForm({ project, clientId, onClose, onSaved }) {
  const { data, save, remove } = useStore();
  const [f, setF] = useState(() => project ? { ...project } : { clientId: clientId || '', name: '', location: '', siteStateCode: '', fee: null, status: 'Ongoing', startDate: todayIST(), notes: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const clients = data.clients.filter((c) => !c.deleted).sort((a, b) => a.name.localeCompare(b.name));

  async function submit() {
    if (!f.clientId) return toast('Choose the client', true);
    if (!f.name.trim()) return toast('Enter the project name', true);
    const rec = await save('projects', { ...f, name: f.name.trim() });
    toast('Project saved');
    onSaved?.(rec);
    onClose();
  }

  return (
    <Sheet title={project ? 'Edit project' : 'New project'} onClose={onClose} footer={<>
      {project && <Btn kind="danger" icon={Trash2} className="mr-auto" onClick={async () => { if (window.confirm(`Delete project ${project.name}? Its bills stay.`)) { await remove('projects', project.id); onClose(); } }}>Delete</Btn>}
      <Btn kind="ghost" onClick={onClose}>Cancel</Btn>
      <Btn kind="primary" onClick={submit}>Save</Btn>
    </>}>
      <Select label="Client" value={f.clientId} onChange={set('clientId')} placeholder="Choose…" options={clients.map((c) => [c.id, c.name])} />
      <Text label="Project name" value={f.name} onChange={set('name')} autoFocus />
      <Money label="Total fee (before GST)" hint="Optional. Used to show how much is still to be billed." value={f.fee} onChange={set('fee')} allowEmpty />
      <Grid>
        <Text label="Site / location" value={f.location} onChange={set('location')} />
        <Select label="Site state" hint="For building work, GST follows the site's state" value={f.siteStateCode} onChange={set('siteStateCode')} placeholder="Same as client" options={STATES.map(([c, n]) => [c, n])} />
      </Grid>
      <Grid>
        <Select label="Status" value={f.status} onChange={set('status')} options={['Ongoing', 'Completed', 'On hold']} />
        <Text label="Start date" type="date" value={f.startDate} onChange={set('startDate')} />
      </Grid>
      <Area label="Notes" rows={2} value={f.notes} onChange={set('notes')} />
    </Sheet>
  );
}
