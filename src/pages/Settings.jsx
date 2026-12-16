import { useEffect, useState } from 'react';
import { Building2, ReceiptText, Landmark, Image as ImageIcon, Cloud, Lock, DatabaseBackup, Upload, Trash2, RefreshCw, FolderOpen, LogOut, Download, ArchiveRestore, KeyRound } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { STATES, checkGstin, stateFromGstin, normaliseGstin } from '../lib/gst.js';
import { cleanImage } from '../lib/images.js';
import { getClientId, setClientId, folderFor, driveFolderUrl } from '../lib/drive.js';
import { setPin, hasPin, lockNow } from '../lib/lock.js';
import { normaliseData } from '../lib/model.js';
import { mergeData } from '../lib/merge.js';
import { downloadText } from '../lib/browserPdf.js';
import { todayIST } from '../lib/fy.js';
import { Page, Btn, Text, Area, Select, Grid, CheckRow, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter, toast } from '../components/ui.jsx';

const SECTIONS = {
  business: ['name', 'tagline', 'address', 'gstin', 'stateCode', 'pan', 'gstRegisteredFrom', 'phone', 'email', 'website'],
  bills: ['invoicePrefix', 'proformaPrefix', 'defaultSac', 'defaultGstRate', 'roundToRupee', 'showUpiQr', 'terms'],
  bank: ['bank'],
};

function SectionCard({ icon: Icon, title, description, children, footer, id }) {
  return (
    <Card id={id} className="mb-6 scroll-mt-20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Icon className="size-4 text-muted-foreground" />{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
      {footer && <CardFooter>{footer}</CardFooter>}
    </Card>
  );
}

const STRENGTH = [['0.08', 'Gentle'], ['0.18', 'Normal'], ['0.32', 'Strong']];

function ImageSlot({ label, hint, value, onChange, removeWhite = true, fallback }) {
  const [file, setFile] = useState(null);
  const [strength, setStrength] = useState('0.18');
  async function run(f, s) {
    try { onChange(await cleanImage(f, { removeWhite, strength: Number(s) })); } catch (err) { toast(`Could not read that image: ${err.message}`, true); }
  }
  return (
    <div className="flex flex-col gap-4 border-b py-4 first:pt-0 last:border-0 last:pb-0 sm:flex-row sm:items-center">
      <div className="flex h-24 w-full shrink-0 items-center justify-center rounded-lg border bg-[repeating-conic-gradient(#f1f1ef_0%_25%,#fff_0%_50%)] bg-[length:14px_14px] p-2 sm:w-40">
        {value ? <img src={value} alt={label} className="max-h-full max-w-full object-contain" /> : fallback ? <img src={fallback} alt="" className="max-h-full max-w-full object-contain opacity-60" /> : <span className="text-xs text-muted-foreground">None yet</span>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-medium">{label}</div>
        <div className="text-sm text-muted-foreground">{hint}</div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-sm font-medium shadow-xs hover:bg-accent focus-within:ring-[3px] focus-within:ring-ring/60">
            <Upload className="size-4" />{value ? 'Replace' : 'Upload'}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { setFile(f); run(f, strength); } }} />
          </label>
          {removeWhite && file && (
            <div className="inline-flex h-9 items-center rounded-md bg-muted p-0.5 text-sm" role="group" aria-label="Background removal">
              {STRENGTH.map(([v, l]) => (
                <button key={v} type="button" onClick={() => { setStrength(v); run(file, v); }}
                  className={`h-8 rounded px-2.5 ${strength === v ? 'bg-background font-medium shadow-xs' : 'text-muted-foreground'}`}>{l}</button>
              ))}
            </div>
          )}
          {value && <Btn kind="danger" size="sm" icon={Trash2} onClick={() => { setFile(null); onChange(''); }}>Remove</Btn>}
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
  const dirty = (sec) => SECTIONS[sec].some((k) => JSON.stringify(b[k]) !== JSON.stringify(data.business[k]));

  useEffect(() => { if (location.hash.includes('drive')) setTimeout(() => document.getElementById('drive')?.scrollIntoView({ behavior: 'smooth' }), 50); }, []);

  async function saveSection(sec) {
    if (sec === 'business' && b.gstin && !g.ok) return toast(g.reason, true);
    const patch = Object.fromEntries(SECTIONS[sec].map((k) => [k, b[k]]));
    if (sec === 'business') patch.gstin = normaliseGstin(b.gstin);
    if (sec === 'bills') patch.defaultGstRate = Number(b.defaultGstRate);
    await setBusiness(patch);
    toast('Saved');
  }
  const saveImage = (k) => async (v) => { setB((x) => ({ ...x, [k]: v })); await setBusiness({ [k]: v }); toast(v ? 'Image saved' : 'Image removed'); };
  const SaveBtn = ({ sec }) => <Btn kind="primary" onClick={() => saveSection(sec)} disabled={!dirty(sec)}>{dirty(sec) ? 'Save changes' : 'Saved'}</Btn>;

  async function restore(file) {
    try {
      const incoming = normaliseData(JSON.parse(await file.text()));
      if (!window.confirm('Restore from this backup?\n\nIt is combined with what is here now. Nothing current is lost.')) return;
      await replaceAll(mergeData(data, incoming));
      toast('Backup restored');
    } catch (e) { toast(`That file is not a backup from this app (${e.message})`, true); }
  }

  return (
    <Page title="Settings">
      <SectionCard icon={Building2} title="Your business" description="Printed at the top of every bill." footer={<SaveBtn sec="business" />}>
        <Grid>
          <Text label="Firm name" value={b.name} onChange={set('name')} />
          <Text label="Line under the name" value={b.tagline} onChange={set('tagline')} />
        </Grid>
        <Area label="Address" rows={2} value={b.address} onChange={set('address')} />
        <Grid>
          <Text label="GSTIN" value={b.gstin} onChange={(v) => setB((x) => ({ ...x, gstin: v.toUpperCase(), stateCode: stateFromGstin(v) || x.stateCode }))}
            error={b.gstin && !g.ok ? g.reason : ''} hint={b.gstin && g.ok ? 'Looks right. State filled in.' : ''} autoCapitalize="characters" />
          <Select label="State" value={b.stateCode} onChange={set('stateCode')} placeholder="Choose…" options={STATES.map(([c, n]) => [c, `${n} (${c})`])} />
          <Text label="PAN" value={b.pan} onChange={(v) => set('pan')(v.toUpperCase())} autoCapitalize="characters" />
          <Text label="GST registered from" type="date" value={b.gstRegisteredFrom} onChange={set('gstRegisteredFrom')} hint="Bills dated before this are non-GST" />
        </Grid>
        <Grid cols={3}>
          <Text label="Phone" type="tel" value={b.phone} onChange={set('phone')} />
          <Text label="Email" type="email" value={b.email} onChange={set('email')} />
          <Text label="Website" value={b.website} onChange={set('website')} />
        </Grid>
      </SectionCard>

      <SectionCard icon={ReceiptText} title="Bills" description="Numbering, tax and the small print." footer={<SaveBtn sec="bills" />}>
        <Grid>
          <Text label="Invoice numbers start with" hint={`Like ${b.invoicePrefix || '11S'}/26-27/001. Restarts every April.`} value={b.invoicePrefix} onChange={set('invoicePrefix')} />
          <Text label="Proforma numbers start with" hint={`Like ${b.proformaPrefix || 'PI'}/26-27/001`} value={b.proformaPrefix} onChange={set('proformaPrefix')} />
          <Text label="SAC code" value={b.defaultSac} onChange={set('defaultSac')} hint="998391 is architectural services" inputMode="numeric" />
          <Select label="GST rate" value={String(b.defaultGstRate)} onChange={set('defaultGstRate')} options={[['18', '18%'], ['12', '12%'], ['5', '5%']]} />
        </Grid>
        <CheckRow checked={b.roundToRupee !== false} onChange={set('roundToRupee')}>Round the total to the nearest rupee</CheckRow>
        <CheckRow checked={b.showUpiQr !== false} onChange={set('showUpiQr')}>Print a UPI QR code on bills, so clients can scan and pay</CheckRow>
        <Area label="Terms printed on bills" rows={3} value={b.terms} onChange={set('terms')} className="mt-2" />
      </SectionCard>

      <SectionCard icon={Landmark} title="Bank details" description="Printed on every bill so clients know where to pay." footer={<SaveBtn sec="bank" />}>
        <Grid>
          <Text label="Account name" value={b.bank.accountName} onChange={setBank('accountName')} />
          <Text label="Account number" value={b.bank.accountNumber} onChange={setBank('accountNumber')} inputMode="numeric" />
        </Grid>
        <Grid cols={3}>
          <Text label="IFSC" value={b.bank.ifsc} onChange={(v) => setBank('ifsc')(v.toUpperCase())} autoCapitalize="characters" />
          <Text label="Bank" value={b.bank.bankName} onChange={setBank('bankName')} />
          <Text label="Branch" value={b.bank.branch} onChange={setBank('branch')} />
        </Grid>
        <Text label="UPI ID" value={b.bank.upi} onChange={setBank('upi')} placeholder="e.g. 11studio@okhdfcbank" hint="Used for the QR code on bills" />
      </SectionCard>

      <SectionCard icon={ImageIcon} title="Logo, stamp and signature" description="Photograph them on plain white paper. The background is removed for you; if marks remain, try Strong.">
        <ImageSlot label="Logo" hint="Top left of every bill. The studio logo is used until you upload another." value={b.logo} onChange={saveImage('logo')} fallback="logo.png" />
        <ImageSlot label="Stamp" hint="Printed above Authorised signatory." value={b.stamp} onChange={saveImage('stamp')} />
        <ImageSlot label="Signature" hint="Printed above Authorised signatory. Skip it if your stamp already has the signature." value={b.signature} onChange={saveImage('signature')} />
      </SectionCard>

      <SectionCard id="drive" icon={Cloud} title="Google Drive" description="Everything is kept in the 11 Studio Billing folder of your Drive. The app can only see files it made."
        footer={sync.signedIn ? <>
          <Btn kind="primary" icon={RefreshCw} onClick={() => syncNow()}>Save now</Btn>
          <Btn kind="secondary" icon={FolderOpen} onClick={async () => window.open(driveFolderUrl(await folderFor([])), '_blank', 'noopener')}>Open folder</Btn>
          <Btn kind="ghost" icon={LogOut} className="sm:ml-auto" onClick={() => { if (window.confirm('Disconnect Google Drive on this device? Your data stays in Drive.')) disconnect(); }}>Disconnect</Btn>
        </> : <Btn kind="primary" icon={Cloud} onClick={async () => { try { setClientId(clientId); await connect(); toast('Connected to Google Drive'); } catch (e) { toast(e.message, true); } }}>Connect Google Drive</Btn>}>
        {sync.signedIn ? (
          <div className="space-y-1 text-sm">
            <p>Connected{sync.email ? ` as ${sync.email}` : ''}.</p>
            <p className="text-muted-foreground">{sync.message}{sync.lastSync ? `. Last saved ${new Date(sync.lastSync).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}{sync.pending ? `. ${sync.pending} file${sync.pending === 1 ? '' : 's'} waiting to upload.` : ''}</p>
          </div>
        ) : (
          <>
            <p className="mb-4 text-sm">{sync.state === 'auth' ? sync.message : 'Not connected. Right now your data is only on this device.'}</p>
            {!import.meta.env.VITE_GOOGLE_CLIENT_ID && (
              <Text label="Google OAuth Client ID" value={clientId} onChange={setCid} placeholder="1234-abc.apps.googleusercontent.com"
                hint="Normally set when the site is published (see README, Google setup)." />
            )}
          </>
        )}
      </SectionCard>

      <SectionCard icon={Lock} title="Lock" description="The app asks for Google sign-in when it opens. A PIN lets you open it on this device when you're offline."
        footer={<>
          <Btn kind="primary" icon={KeyRound} onClick={async () => { if (!/^\d{4,8}$/.test(pin)) return toast('Use 4 to 8 digits', true); await setPin(pin); setPinTxt(''); setPinOn(true); toast('PIN saved'); }}>{pinOn ? 'Change PIN' : 'Save PIN'}</Btn>
          {pinOn && <Btn kind="ghost" onClick={async () => { await setPin(''); setPinOn(false); toast('PIN removed'); }}>Remove PIN</Btn>}
          <Btn kind="ghost" icon={Lock} className="sm:ml-auto" onClick={() => { lockNow(); location.reload(); }}>Lock now</Btn>
        </>}>
        <div className="max-w-xs"><Text label={pinOn ? 'New PIN' : 'PIN'} type="password" inputMode="numeric" value={pin} onChange={setPinTxt} autoComplete="new-password" placeholder="4 to 8 digits" className="mb-0" /></div>
      </SectionCard>

      <SectionCard icon={DatabaseBackup} title="Backup" description="One file with everything: clients, bills, payments, records and settings. Google Drive also keeps a weekly copy in its Backups folder."
        footer={<>
          <Btn kind="secondary" icon={Download} onClick={() => downloadText(JSON.stringify(data, null, 1), `11 Studio backup ${todayIST()}.json`, 'application/json')}>Download backup</Btn>
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border bg-background px-4 text-sm font-medium shadow-xs hover:bg-accent focus-within:ring-[3px] focus-within:ring-ring/60">
            <ArchiveRestore className="size-4" />Restore from backup
            <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); }} />
          </label>
        </>} />
    </Page>
  );
}
