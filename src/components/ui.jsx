// App building blocks, made from the shadcn-style primitives in ./ui/
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast as sonner } from 'sonner';
import { ArrowLeft, Upload, Info, TriangleAlert, ChevronRight } from 'lucide-react';
import { cn } from '../lib/utils.js';
import { formatINR, toPaise, toRupees } from '../lib/money.js';
import { STATUS_LABEL } from '../lib/model.js';
import { Button } from './ui/button.jsx';
import { Input, Textarea, NativeSelect } from './ui/input.jsx';
import { Badge } from './ui/badge.jsx';
import { Dialog, DialogContent } from './ui/dialog.jsx';
import { APP_NAME } from '../lib/brand.js';
import { Tabs as RTabs, TabsList, TabsTrigger } from './ui/tabs.jsx';

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter, CardAction } from './ui/card.jsx';
export { Button, Badge };

export function Page({ title, description, back, actions, children, wide = false }) {
  const nav = useNavigate();
  useEffect(() => { document.title = title ? `${title} – ${APP_NAME}` : APP_NAME; }, [title]);
  return (
    <main className={cn('mx-auto w-full px-4 pb-10 pt-5 sm:px-6 lg:px-10 lg:pt-9', wide ? 'max-w-6xl' : 'max-w-4xl')}>
      {back && (
        <button type="button" onClick={() => (window.history.length > 1 ? nav(-1) : nav(back))}
          className="-ml-1 mb-2 inline-flex items-center gap-1 rounded-md px-1 py-1 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">
          <ArrowLeft className="size-4" /> Back
        </button>
      )}
      {(title || actions) && (
        <header className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            {title && <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">{title}</h1>}
            {description && <div className="mt-1 text-sm text-muted-foreground">{description}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </main>
  );
}

const KIND = { primary: 'default', secondary: 'outline', ghost: 'ghost', danger: 'ghost-destructive', accent: 'brand', default: 'default', outline: 'outline' };

/** Button. `to` makes it a link. kind: primary | secondary | ghost | danger | accent. big: larger. icon: lucide icon. */
export function Btn({ kind = 'secondary', to, big, size, icon: Icon, children, className, ...rest }) {
  const props = { variant: KIND[kind] || kind, size: size || (big ? 'lg' : 'default'), className };
  const inner = <>{Icon && <Icon />}{children}</>;
  if (to) return <Button asChild {...props}><Link to={to} {...rest}>{inner}</Link></Button>;
  return <Button {...props} {...rest}>{inner}</Button>;
}

export function Field({ label, hint, error, children, className }) {
  return (
    <label className={cn('mb-4 flex min-w-0 flex-col gap-1.5', className)}>
      {label && <span className="text-sm font-medium">{label}</span>}
      {children}
      {error ? <span className="text-xs text-destructive">{error}</span> : hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function Text({ label, hint, error, value, onChange, className, ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      <Input value={value ?? ''} aria-invalid={!!error || undefined} onChange={(e) => onChange(e.target.value)} {...rest} />
    </Field>
  );
}

export function Area({ label, hint, value, onChange, rows = 3, className, ...rest }) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Textarea rows={rows} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />
    </Field>
  );
}

export function Select({ label, hint, value, onChange, options, placeholder, className, ...rest }) {
  return (
    <Field label={label} hint={hint} className={className}>
      <NativeSelect value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>))}
      </NativeSelect>
    </Field>
  );
}

/** Money input: shows rupees, gives back paise (integer). */
export function Money({ label, hint, value, onChange, allowEmpty = false, className, ...rest }) {
  const show = (v) => (v === null || v === undefined ? '' : String(toRupees(v)));
  const [txt, setTxt] = useState(show(value));
  const last = useRef(value);
  useEffect(() => { if (value !== last.current) { setTxt(show(value)); last.current = value; } }, [value]);
  return (
    <Field label={label} hint={hint} className={className}>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
        <Input
          inputMode="decimal"
          className="num pl-7 text-right"
          value={txt}
          placeholder={allowEmpty ? 'Not set' : '0'}
          onFocus={(e) => { if (txt === '0') e.target.select(); }}
          onChange={(e) => {
            const t = e.target.value.replace(/[^\d.,]/g, '');
            setTxt(t);
            const p = t.trim() === '' && allowEmpty ? null : toPaise(t);
            last.current = p;
            onChange(p);
          }}
          onBlur={() => { if (txt !== '') setTxt(String(toRupees(toPaise(txt)))); }}
          {...rest}
        />
      </div>
    </Field>
  );
}

export function Amount({ value, className = '', whole = false }) {
  return <span className={cn('num whitespace-nowrap', className)}>{formatINR(value, { decimals: !whole })}</span>;
}

const STATUS_VARIANT = { paid: 'paid', converted: 'paid', unpaid: 'due', 'part-paid': 'due', cancelled: 'muted', awaiting: 'secondary' };
export function Status({ status }) {
  return <Badge variant={STATUS_VARIANT[status] || 'secondary'}>{STATUS_LABEL[status] || status}</Badge>;
}

export function Stat({ label, value, note, to, icon: Icon }) {
  const inner = (
    <>
      <span className="flex items-center gap-2 text-sm text-muted-foreground">{Icon && <Icon className="size-4" />}{label}</span>
      <span className="num font-display mt-2 text-[1.65rem] font-semibold leading-none tracking-tight">{formatINR(value, { decimals: false })}</span>
      {note && <span className="mt-2 text-xs text-muted-foreground">{note}</span>}
    </>
  );
  const cls = 'flex flex-col rounded-xl border bg-card p-4 shadow-xs';
  return to ? <Link to={to} className={cn(cls, 'transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60')}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

export function Empty({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-10 text-center">
      {Icon && <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-muted"><Icon className="size-5 text-muted-foreground" /></div>}
      {title && <p className="font-medium">{title}</p>}
      {children && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function List({ children, className }) {
  return <div className={cn('overflow-hidden rounded-xl border bg-card shadow-xs [&>*+*]:border-t', className)}>{children}</div>;
}

export function Row({ to, title, sub, right, rightSub, onClick, icon: Icon, chevron }) {
  const body = (
    <>
      {Icon && <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted"><Icon className="size-4 text-muted-foreground" /></span>}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{title}</span>
        {sub && <span className="truncate text-sm text-muted-foreground">{sub}</span>}
      </span>
      {(right || rightSub) && (
        <span className="flex shrink-0 flex-col items-end gap-1 text-right">
          {right}
          {rightSub && <span className="text-xs text-muted-foreground">{rightSub}</span>}
        </span>
      )}
      {chevron && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
    </>
  );
  const cls = 'flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/50 focus-visible:bg-accent/60 focus-visible:outline-none';
  if (to) return <Link className={cls} to={to}>{body}</Link>;
  if (onClick) return <button type="button" className={cls} onClick={onClick}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

export function Section({ title, action, children, className }) {
  return (
    <section className={cn('mt-8', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Notice({ children, tone = 'info', action, className }) {
  const Icon = tone === 'warn' ? TriangleAlert : Info;
  return (
    <div className={cn('mb-4 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm',
      tone === 'warn' ? 'border-brand/40 bg-brand-soft text-brand-ink' : 'bg-muted/60', className)} role={tone === 'warn' ? 'alert' : undefined}>
      <Icon className="size-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

export function Grid({ cols = 2, children, className }) {
  const c = cols === 3 ? 'sm:grid-cols-3' : cols === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2';
  return <div className={cn('grid grid-cols-1 gap-x-4 [&>*]:min-w-0', c, className)}>{children}</div>;
}

/** Dialog shown while mounted. Bottom sheet on phones. */
export function Sheet({ title, description, onClose, children, footer }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={title} description={description} footer={footer}>{children}</DialogContent>
    </Dialog>
  );
}

/** Segmented control. options: [[value, label, Icon?]] */
export function Tabs({ value, onChange, options, className }) {
  return (
    <RTabs value={value} onValueChange={onChange} className={cn('mb-5', className)}>
      <TabsList>
        {options.map(([v, l, Icon]) => <TabsTrigger key={v} value={v}>{Icon && <Icon />}{l}</TabsTrigger>)}
      </TabsList>
    </RTabs>
  );
}

export function Totals({ rows, total, words }) {
  return (
    <dl className="num grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="text-right">{v}</dd></div>
      ))}
      <div className="col-span-2 my-1 border-t" />
      <dt className="text-base font-semibold">Total</dt><dd className="text-right text-lg font-semibold">{total}</dd>
      {words && <dd className="col-span-2 mt-1 text-xs text-muted-foreground">{words}</dd>}
    </dl>
  );
}

export const toast = (text, error = false) => (error ? sonner.error(text) : sonner.success(text));

export function DropZone({ onFiles, accept, multiple = true, title = 'Drop files here, or tap to choose', hint }) {
  const [over, setOver] = useState(false);
  const input = useRef(null);
  return (
    <div
      className={cn('flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60',
        over ? 'border-brand bg-brand-soft' : 'border-input bg-muted/30 hover:bg-muted/60')}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }}
      onClick={() => input.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current?.click())}
    >
      <input ref={input} type="file" hidden multiple={multiple} accept={accept} onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
      <span className="flex size-10 items-center justify-center rounded-full bg-background shadow-xs"><Upload className="size-5 text-muted-foreground" /></span>
      <span className="font-medium">{title}</span>
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </div>
  );
}

export function CheckRow({ checked, onChange, children }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input type="checkbox" className="size-5 shrink-0 accent-[var(--primary)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
