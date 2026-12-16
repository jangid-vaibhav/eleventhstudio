import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Upload, Trash2, BadgeCheck, CircleDashed } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { STATES, checkGstin, normaliseGstin } from '../lib/gst.js';
import { fyShort, fyStartYear, todayIST } from '../lib/fy.js';
import { live } from '../lib/model.js';
import { cleanImage } from '../lib/images.js';
import { APP_NAME } from '../lib/brand.js';
import { cn } from '../lib/utils.js';
import { Logo } from '../components/brand.jsx';
import { Btn, Text, Area, Select, toast } from '../components/ui.jsx';

const STEPS = ['Your business', 'GST', 'Your bills'];

/** "Eleventh Studio" → "ES", "Mehta & Rao Associates" → "MRA" */
export function initialsOf(name) {
  const words = String(name || '').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const pick = words.map((w) => (/^\d+$/.test(w) ? w : w[0])).join('').toUpperCase().slice(0, 4);
  return pick || 'INV';
}

/** A few questions on first sign-in, so bills carry the business's own details from day one. */
export default function Onboarding() {
  const { data, setBusiness } = useStore();
  const b = data.business;
  const hasBills = live(data.invoices).length > 0;
  const [step, setStep] = useState(0);
  const [f, setF] = useState({
    name: b.name, tagline: b.tagline, address: b.address,
    registered: b.gstin ? true : null, gstin: b.gstin, stateCode: b.stateCode, pan: b.pan, gstRegisteredFrom: b.gstRegisteredFrom,
    invoicePrefix: b.invoicePrefix, prefixTouched: hasBills || (b.invoicePrefix && b.invoicePrefix !== 'INV'), logo: b.logo,
  });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const g = checkGstin(f.gstin);
  const prefix = f.prefixTouched ? f.invoicePrefix : initialsOf(f.name);
  const fy = fyShort(fyStartYear(todayIST()));

  function next() {
    if (step === 0 && !f.name.trim()) return toast('Enter your business name', true);
    if (step === 1) {
      if (f.registered === null) return toast('Choose whether you are registered for GST', true);
      if (f.registered && (!f.gstin || !g.ok)) return toast(f.gstin ? g.reason : 'Enter your GSTIN', true);
      if (!f.registered && !f.stateCode) return toast('Choose your state', true);
    }
    setStep((s) => s + 1);
  }

  async function finish() {
    if (!prefix.trim()) return toast('Enter how invoice numbers should start', true);
    const gstin = f.registered ? normaliseGstin(f.gstin) : '';
    await setBusiness({
      name: f.name.trim(), tagline: f.tagline.trim(), address: f.address.trim(),
      gstin, stateCode: f.registered ? g.stateCode : f.stateCode, pan: f.registered ? g.pan : f.pan,
      gstRegisteredFrom: f.registered ? f.gstRegisteredFrom : '',
      invoicePrefix: prefix.trim().toUpperCase(), logo: f.logo, onboarded: true,
    });
    toast(`Welcome to ${APP_NAME}`);
  }

  async function pickLogo(file) {
    try { set('logo')(await cleanImage(file, { maxSize: 600 })); } catch (e) { toast(`Could not read that image: ${e.message}`, true); }
  }

  return (
    <main className="min-h-dvh bg-muted/40 px-4 py-8 sm:grid sm:place-items-center sm:py-12">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-6 flex items-center gap-3">
          <Logo className="size-9" />
          <span className="font-semibold tracking-tight">{APP_NAME}</span>
        </div>

        <div className="rounded-2xl border bg-card shadow-sm">
          <div className="px-5 pt-6 sm:px-7">
            <ol className="mb-6 grid grid-cols-3 gap-2" aria-label="Setup steps">
              {STEPS.map((label, i) => (
                <li key={label} aria-current={i === step ? 'step' : undefined}>
                  <div className={cn('h-1 rounded-full', i <= step ? 'bg-brand' : 'bg-muted')} />
                  <div className={cn('mt-2 text-xs', i === step ? 'font-medium text-foreground' : 'text-muted-foreground')}>{label}</div>
                </li>
              ))}
            </ol>

            {step === 0 && (
              <section>
                <h1 className="text-xl font-semibold tracking-tight">Tell us about your business</h1>
                <p className="mb-6 mt-1 text-sm text-muted-foreground">This is printed at the top of every bill. You can change it any time in Settings.</p>
                <Text label="Business name" value={f.name} onChange={set('name')} placeholder="e.g. Eleventh Studio" autoFocus autoComplete="organization" />
                <Text label="What you do" value={f.tagline} onChange={set('tagline')} placeholder="e.g. Architecture & Interior Design" hint="A short line under your name. Optional." />
                <Area label="Address" rows={2} value={f.address} onChange={set('address')} placeholder="Office address with PIN code" hint="Optional for now, but tax invoices need it." />
              </section>
            )}

            {step === 1 && (
              <section>
                <h1 className="text-xl font-semibold tracking-tight">Are you registered for GST?</h1>
                <p className="mb-6 mt-1 text-sm text-muted-foreground">This decides whether your bills show GST.</p>
                <div className="mb-5 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="GST registration">
                  {[[true, 'Yes, I have a GSTIN', BadgeCheck], [false, 'Not registered yet', CircleDashed]].map(([v, label, Icon]) => (
                    <button key={label} type="button" role="radio" aria-checked={f.registered === v} onClick={() => set('registered')(v)}
                      className={cn('flex min-h-14 items-center gap-3 rounded-lg border px-4 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60',
                        f.registered === v ? 'border-brand bg-brand-soft text-foreground' : 'hover:bg-accent')}>
                      <Icon className={cn('size-5 shrink-0', f.registered === v ? 'text-brand-ink' : 'text-muted-foreground')} />{label}
                    </button>
                  ))}
                </div>
                {f.registered === true && (
                  <>
                    <Text label="GSTIN" value={f.gstin} onChange={(v) => set('gstin')(v.toUpperCase())} autoCapitalize="characters" placeholder="15 characters, e.g. 27ABCDE1234F1Z5"
                      error={f.gstin && !g.ok && f.gstin.length >= 15 ? g.reason : ''}
                      hint={f.gstin && g.ok && !g.empty ? `${STATES.find(([c]) => c === g.stateCode)?.[1]} · PAN ${g.pan}` : 'Your state and PAN are read from it.'} />
                    <Text label="Registered since" type="date" value={f.gstRegisteredFrom} onChange={set('gstRegisteredFrom')} hint="Optional. Bills dated before this are made without GST." />
                  </>
                )}
                {f.registered === false && (
                  <>
                    <Select label="Your state" value={f.stateCode} onChange={set('stateCode')} placeholder="Choose…" options={STATES.map(([c, n]) => [c, n])} />
                    <Text label="PAN" value={f.pan} onChange={(v) => set('pan')(v.toUpperCase())} autoCapitalize="characters" hint="Optional" />
                  </>
                )}
              </section>
            )}

            {step === 2 && (
              <section>
                <h1 className="text-xl font-semibold tracking-tight">How your bills look</h1>
                <p className="mb-6 mt-1 text-sm text-muted-foreground">Bank details, stamp and signature can be added later in Settings.</p>
                <Text label="Invoice numbers start with" value={prefix} onChange={(v) => setF((x) => ({ ...x, invoicePrefix: v.toUpperCase().replace(/\s/g, ''), prefixTouched: true }))}
                  hint={`Your next invoice: ${prefix || '…'}/${fy}/001. Numbers restart every April.${hasBills ? ' Keep it the same as your existing bills.' : ''}`} />
                <div className="mb-2 text-sm font-medium">Logo</div>
                <div className="flex items-center gap-4">
                  <div className="flex size-20 shrink-0 items-center justify-center rounded-lg border bg-white p-2">
                    {f.logo ? <img src={f.logo} alt="Your logo" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-neutral-500">No logo</span>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border bg-background px-4 text-sm font-medium shadow-xs hover:bg-accent focus-within:ring-[3px] focus-within:ring-ring/60">
                      <Upload className="size-4" />{f.logo ? 'Replace' : 'Upload'}
                      <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const file = e.target.files[0]; e.target.value = ''; if (file) pickLogo(file); }} />
                    </label>
                    {f.logo && <Btn kind="danger" icon={Trash2} onClick={() => set('logo')('')}>Remove</Btn>}
                  </div>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Optional. A white background is removed for you.</p>
              </section>
            )}
          </div>

          <div className="mt-6 flex items-center gap-2 border-t px-5 py-4 sm:px-7">
            {step > 0 && <Btn kind="ghost" icon={ArrowLeft} onClick={() => setStep((s) => s - 1)}>Back</Btn>}
            <div className="ml-auto">
              {step < STEPS.length - 1
                ? <Btn kind="primary" onClick={next}>Continue<ArrowRight /></Btn>
                : <Btn kind="brand" icon={Check} onClick={finish}>Start using {APP_NAME}</Btn>}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
