import { useState } from 'react';
import * as drive from '../lib/drive.js';
import { emailAllowed, hasPin, checkPin, markUnlocked, allowedHashes } from '../lib/lock.js';

/**
 * First screen. Sign in with Google (only allowed emails get in). If offline and a PIN is set on this device, the PIN works too.
 * If no Google Client ID has been set up yet, the owner can continue to Settings to finish setup.
 */
export default function LockScreen({ onUnlock }) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState('');
  const configured = !!drive.getClientId();

  async function google() {
    setErr('');
    setBusy(true);
    try {
      await drive.signIn({ interactive: true });
      const email = drive.signedInEmail();
      if (!(await emailAllowed(email))) {
        drive.signOut();
        setErr(`${email || 'This account'} does not have access to 11 Studio Billing.`);
        return;
      }
      markUnlocked();
      onUnlock();
    } catch (e) {
      setErr(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  async function usePin(e) {
    e.preventDefault();
    if (await checkPin(pin)) { markUnlocked(); onUnlock(); } else setErr('Wrong PIN.');
  }

  return (
    <div className="lock">
      <div className="lock-box">
        <h1>11 Studio</h1>
        <p className="muted">Billing</p>
        {configured ? (
          <button type="button" className="btn btn-primary btn-big" onClick={google} disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in with Google'}
          </button>
        ) : (
          <>
            <p className="small muted" style={{ marginTop: '1.5rem' }}>Google sign-in is not set up yet. You can start on this device and connect Google Drive later in Settings.</p>
            {!allowedHashes().length && (
              <button type="button" className="btn btn-primary btn-big" onClick={() => { markUnlocked(); onUnlock(); }}>Start on this device</button>
            )}
          </>
        )}
        {hasPin() && (
          <form onSubmit={usePin} style={{ marginTop: '1.5rem' }}>
            <p className="small muted">Offline? Use your PIN</p>
            <input type="password" inputMode="numeric" autoComplete="off" placeholder="PIN" value={pin} onChange={(e) => setPin(e.target.value)} aria-label="PIN" style={{ textAlign: 'center' }} />
            <button type="submit" className="btn">Unlock</button>
          </form>
        )}
        {err && <p className="field-error" style={{ marginTop: '1rem' }}>{err}</p>}
      </div>
    </div>
  );
}
