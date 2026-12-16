import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatINR, toPaise, toRupees } from '../lib/money.js';
import { STATUS_LABEL } from '../lib/model.js';

export function Page({ title, back, actions, children }) {
  useEffect(() => { document.title = title ? `${title} · 11 Studio Billing` : '11 Studio Billing'; }, [title]);
  return (
    <main className="page">
      {(title || actions) && (
        <header className="page-head">
          <div>
            {back && <Link className="back" to={back}>← Back</Link>}
            {title && <h1>{title}</h1>}
          </div>
          {actions && <div className="page-actions">{actions}</div>}
        </header>
      )}
      {children}
    </main>
  );
}

export function Btn({ kind = 'secondary', to, children, className = '', ...rest }) {
  const cls = `btn btn-${kind} ${className}`;
  if (to) return <Link className={cls} to={to} {...rest}>{children}</Link>;
  return <button type="button" className={cls} {...rest}>{children}</button>;
}

export function Field({ label, hint, error, children, className = '' }) {
  return (
    <label className={`field ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Text({ label, hint, error, value, onChange, className, ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      <input value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />
    </Field>
  );
}

export function Area({ label, hint, value, onChange, rows = 3, ...rest }) {
  return (
    <Field label={label} hint={hint}>
      <textarea rows={rows} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />
    </Field>
  );
}

export function Select({ label, hint, value, onChange, options, placeholder, className, ...rest }) {
  return (
    <Field label={label} hint={hint} className={className}>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (Array.isArray(o)
          ? <option key={o[0]} value={o[0]}>{o[1]}</option>
          : <option key={o} value={o}>{o}</option>))}
      </select>
    </Field>
  );
}

/** Money input: shows rupees, gives back paise (integer). */
export function Money({ label, hint, value, onChange, allowEmpty = false, className, ...rest }) {
  const [txt, setTxt] = useState(value === null || value === undefined ? '' : String(toRupees(value)));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      setTxt(value === null || value === undefined ? '' : String(toRupees(value)));
      last.current = value;
    }
  }, [value]);
  return (
    <Field label={label} hint={hint} className={className}>
      <div className="money-input">
        <span>₹</span>
        <input
          inputMode="decimal"
          value={txt}
          placeholder={allowEmpty ? 'Not set' : '0'}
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

export function Amount({ value, className = '' }) {
  return <span className={`amt ${className}`}>{formatINR(value)}</span>;
}

export function Status({ status }) {
  return <span className={`pill pill-${status}`}>{STATUS_LABEL[status] || status}</span>;
}

export function Stat({ label, value, note, to }) {
  const inner = (
    <>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{formatINR(value, { decimals: false })}</span>
      {note && <span className="stat-note">{note}</span>}
    </>
  );
  return to ? <Link to={to} className="stat">{inner}</Link> : <div className="stat">{inner}</div>;
}

export function Empty({ children, action }) {
  return <div className="empty"><p>{children}</p>{action}</div>;
}

export function Row({ to, title, sub, right, rightSub, onClick }) {
  const body = (
    <>
      <span className="row-main"><span className="row-title">{title}</span>{sub && <span className="row-sub">{sub}</span>}</span>
      <span className="row-side">{right}{rightSub && <span className="row-sub">{rightSub}</span>}</span>
    </>
  );
  if (to) return <Link className="row" to={to}>{body}</Link>;
  return <button type="button" className="row" onClick={onClick}>{body}</button>;
}

export function Sheet({ title, onClose, children, footer }) {
  const id = useId();
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.classList.add('no-scroll');
    return () => { window.removeEventListener('keydown', k); document.body.classList.remove('no-scroll'); };
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="sheet-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Tabs({ value, onChange, options }) {
  return (
    <div className="tabs" role="tablist">
      {options.map(([v, l]) => (
        <button key={v} type="button" role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

let toastSet;
export function Toaster() {
  const [msg, setMsg] = useState(null);
  toastSet = setMsg;
  useEffect(() => {
    if (!msg) return undefined;
    const t = setTimeout(() => setMsg(null), msg.error ? 6000 : 2800);
    return () => clearTimeout(t);
  }, [msg]);
  return msg ? <div className={`toast ${msg.error ? 'toast-error' : ''}`} role="status">{msg.text}</div> : null;
}
export const toast = (text, error = false) => toastSet?.({ text, error, at: Date.now() });

export function DropZone({ onFiles, accept, multiple = true, children }) {
  const [over, setOver] = useState(false);
  const input = useRef(null);
  return (
    <div
      className={`drop ${over ? 'over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }}
      onClick={() => input.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
    >
      <input ref={input} type="file" hidden multiple={multiple} accept={accept} onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
      {children}
    </div>
  );
}

export const confirmAsk = (msg) => window.confirm(msg);
