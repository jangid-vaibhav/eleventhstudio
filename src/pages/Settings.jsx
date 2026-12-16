import { useEffect, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { STATES, checkGstin, stateFromGstin, normaliseGstin } from '../lib/gst.js';
import { cleanImage } from '../lib/images.js';
import { getClientId, setClientId, folderFor, driveFolderUrl } from '../lib/drive.js';
import { setPin, hasPin, lockNow } from '../lib/lock.js';
import { normaliseData } from '../lib/model.js';
import { mergeData } from '../lib/merge.js';
import { downloadText } from '../lib/browserPdf.js';
import { todayIST } from '../lib/fy.js';
import { Page, Btn, Text, Area, Select, toast } from '../components/ui.jsx';

function ImageSlot({ label, hint, value, onChange, removeWhite = true }) {
  return (
    <div className="img-slot">
      <div className="img-prev">{value ? <img src={value} alt={label} /> : <span className="small muted">None</span>}</div>
      <div style={{ flex: 1 }}>
        <strong>{label}</strong>
        <div className="small muted">{hint}</div>
        <div style={{ display: 'flex', gap: '.5rem', marginTop: '.4rem', flexWrap: 'wrap' }}>
          <label className="btn">
            {value ? 'Change' : 'Upload'}
            <input type="file" accept="image/*" hidden onChange={async (e) => {
              const file = e.target.files[0];
              e.target.value = '';
              if (!file) return;
              try { onChange(await cleanImage(file, { removeWhite })); } catch (err) { toast('Could not read that image: ' + err.message, true); }
            }} />
          </label>
          {value && <Btn kind="ghost" onClick={() => onChange('')}>Remove</Btn>}
        </div>
      </div>
    </div>
  );
}

export default function Settings() {
  const { data, setBusiness, sync, connect, disconnect, syncNow, replaceAll } = useStore();
  const [b, setB] = useState(data.business);
  const [clientId, setCid] = useState(getClientId());
  const [pin, setPinTxt] = useState('');
  const [pinOn, setPinOn] = useState(hasPin());
  const set = (k) => (v) => setB((x) => ({ ...x, [k]: v }));
  const setBank = (k) => (v) => setB((x) => ({ ...x, bank: { ...x.bank, [k]: v } }));
  const g = checkGstin(b.gstin);
  const changed = JSON.stringify(b) !== JSON.stringify(data.business);

  useEffect(() => { if (location.hash.includes('drive')) document.getElementById('drive')?.scrollIntoView(); }, []);

  async function saveAll() {
    if (b.gstin && !g.ok) return toast(g.reason, true);
    await setBusiness({ ...b, gstin: normaliseGstin(b.gstin), defaultGstRate: Number(b.defaultGstRate) });
    toast('Saved');
  }
  const saveImage = (k) => async (v) => { setB((x) => ({ ...x, [k]: v })); await setBusiness({ [k]: v }); toast('Saved'); };

  async function restore(file) {
    try {
      const incoming = normaliseData(JSON.parse(await file.text()));
      const mode = window.confirm('Restore from backup?\n\nOK = combine with what is here now (nothing is lost)\nCancel = do nothing');
      if (!mode) return;
      await replaceAll(mergeData(data, incoming));
      toast('Backup restored');
    } catch (e) { toast('That file is not a valid backup: ' + e.message, true); }
  }

  return (
    <Page title="Settings">
      <h3>Your business</h3>
      <div className="card">
        <div className="grid2">
          <Text label="Firm name" value={b.name} onChange={set('name')} />
          <Text label="Line under the name" value={b.tagline} onChange={set('tagline')} />
        </div>
        <Area label="Address" rows={2} value={b.address} onChange={set('address')} />
        <div className="grid2">
          <Text label="GSTIN" value={b.gstin} onChange={(v) => setB((x) => ({ ...x, gstin: v.toUpperCase(), stateCode: stateFromGstin(v) || x.stateCode }))}
            error={b.gstin && !g.ok ? g.reason : ''} hint={b.gstin && g.ok ? '✓ Looks right' : ''} />
          <Select label="State" value={b.stateCode} onChange={set('stateCode')} placeholder="Choose…" options={STATES.map(([c, n]) => [c, `${n} (${c})`])} />
        </div>
        <div className="grid2">
          <Text label="PAN" value={b.pan} onChange={(v) => set('pan')(v.toUpperCase())} />
          <Text label="GST registered from" type="date" value={b.gstRegisteredFrom} onChange={set('gstRegisteredFrom')} hint="Bills before this date are non-GST" />
        </div>
        <div className="grid3">
          <Text label="Phone" value={b.phone} onChange={set('phone')} />
          <Text label="Email" value={b.email} onChange={set('email')} />
          <Text label="Website" value={b.website} onChange={set('website')} />
        </div>
      </div>

      <h3>Bills</h3>
      <div className="card">
        <div className="grid2">
          <Text label="Invoice number start" hint={`Numbers look like ${b.invoicePrefix || '11S'}/25-26/001`} value={b.invoicePrefix} onChange={set('invoicePrefix')} />
          <Text label="Proforma number start" hint={`Like ${b.proformaPrefix || 'PI'}/25-26/001`} value={b.proformaPrefix} onChange={set('proformaPrefix')} />
        </div>
        <div className="grid2">
          <Text label="SAC code" value={b.defaultSac} onChange={set('defaultSac')} hint="998391 = architectural services" />
          <Select label="GST rate" value={String(b.defaultGstRate)} onChange={set('defaultGstRate')} options={[['18', '18%'], ['12', '12%'], ['5', '5%']]} />
        </div>
        <label className="check"><input type="checkbox" checked={b.roundToRupee !== false} onChange={(e) => set('roundToRupee')(e.target.checked)} /> Round the total to the nearest rupee</label>
        <Area label="Terms printed on bills" rows={3} value={b.terms} onChange={set('terms')} />
      </div>

      <h3>Bank details (printed on bills)</h3>
      <div className="card">
        <div className="grid2">
          <Text label="Account name" value={b.bank.accountName} onChange={setBank('accountName')} />
          <Text label="Account number" value={b.bank.accountNumber} onChange={setBank('accountNumber')} inputMode="numeric" />
        </div>
        <div className="grid3">
          <Text label="IFSC" value={b.bank.ifsc} onChange={(v) => setBank('ifsc')(v.toUpperCase())} />
          <Text label="Bank" value={b.bank.bankName} onChange={setBank('bankName')} />
          <Text label="Branch" value={b.bank.branch} onChange={setBank('branch')} />
        </div>
        <Text label="UPI ID" value={b.bank.upi} onChange={setBank('upi')} />
      </div>

      <div className="actions" style={{ position: 'sticky', bottom: 76, background: '#fff', padding: '.5rem 0', zIndex: 5 }}>
        <Btn kind="primary" className="btn-big" onClick={saveAll} disabled={!changed}>{changed ? 'Save changes' : 'All saved'}</Btn>
      </div>

      <h3>Logo, stamp and signature</h3>
      <div className="card">
        <p className="small muted">Take a photo on white paper – the white background is removed automatically.</p>
        <ImageSlot label="Logo" hint="Top left of every bill" value={b.logo} onChange={saveImage('logo')} />
        <ImageSlot label="Stamp" hint="Above “Authorised signatory”" value={b.stamp} onChange={saveImage('stamp')} />
        <ImageSlot label="Signature" hint="Above “Authorised signatory”" value={b.signature} onChange={saveImage('signature')} />
      </div>

      <h3 id="drive">Google Drive</h3>
      <div className="card">
        {sync.signedIn ? (
          <>
            <p>Connected{sync.email ? ` as ${sync.email}` : ''}. Everything is saved in the <strong>11 Studio Billing</strong> folder in your Drive.</p>
            <p className="small muted">{sync.message}{sync.lastSync ? ` · Last saved ${new Date(sync.lastSync).toLocaleString('en-IN')}` : ''}{sync.pending ? ` · ${sync.pending} file(s) waiting to upload` : ''}</p>
            <div className="actions">
              <Btn kind="primary" onClick={() => syncNow()}>Save now</Btn>
              <Btn onClick={async () => window.open(driveFolderUrl(await folderFor([])), '_blank', 'noopener')}>Open folder in Drive</Btn>
              <Btn kind="ghost" onClick={() => { if (window.confirm('Disconnect Google Drive on this device? Your data stays in Drive.')) disconnect(); }}>Disconnect</Btn>
            </div>
          </>
        ) : (
          <>
            <p>{sync.state === 'auth' ? sync.message : 'Not connected. Right now your data is only on this device.'}</p>
            <Text label="Google OAuth Client ID" value={clientId} onChange={setCid} placeholder="xxxxxxxx.apps.googleusercontent.com"
              hint="Usually set for you when the site is published. See README → Google setup." />
            <Btn kind="primary" className="btn-big" onClick={async () => {
              try { setClientId(clientId); await connect(); toast('Connected to Google Drive'); } catch (e) { toast(e.message, true); }
            }}>Connect Google Drive</Btn>
          </>
        )}
        <p className="small muted" style={{ marginTop: '.75rem' }}>The app can only see files it created itself – nothing else in your Drive.</p>
      </div>

      <h3>Lock</h3>
      <div className="card">
        <p className="small muted">The app always asks for Google sign-in when opened. A PIN lets you open it on this device when you are offline.</p>
        <div className="grid2">
          <Text label={pinOn ? 'Change PIN' : 'Set a PIN'} type="password" inputMode="numeric" value={pin} onChange={setPinTxt} autoComplete="new-password" />
        </div>
        <div className="actions">
          <Btn onClick={async () => { if (pin.length < 4) return toast('Use at least 4 digits', true); await setPin(pin); setPinTxt(''); setPinOn(true); toast('PIN set'); }}>Save PIN</Btn>
          {pinOn && <Btn kind="ghost" onClick={async () => { await setPin(''); setPinOn(false); toast('PIN removed'); }}>Remove PIN</Btn>}
          <Btn kind="ghost" onClick={() => { lockNow(); location.reload(); }}>Lock now</Btn>
        </div>
      </div>

      <h3>Backup</h3>
      <div className="card">
        <p className="small muted">One file with everything (clients, bills, payments, records, settings). Google Drive also keeps a weekly copy in the Backups folder.</p>
        <div className="actions">
          <Btn onClick={() => downloadText(JSON.stringify(data, null, 1), `11 Studio backup ${todayIST()}.json`, 'application/json')}>Download backup</Btn>
          <label className="btn">Restore from backup<input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); }} /></label>
        </div>
      </div>
    </Page>
  );
}
