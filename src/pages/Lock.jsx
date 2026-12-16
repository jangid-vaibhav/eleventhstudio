import { useState } from 'react';
import { LogIn, KeyRound } from 'lucide-react';
import * as drive from '../lib/drive.js';
import { emailAllowed, hasPin, checkPin, markUnlocked, allowedHashes } from '../lib/lock.js';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';
import { Toaster } from 'sonner';
import { Logo } from '../components/brand.jsx';
import { APP_NAME, APP_TAGLINE, MAKER } from '../lib/brand.js';

/** First screen: Google sign-in (only allowed emails), or the offline PIN on this device. */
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
        setErr(`${email || 'This account'} isn't allowed to use ${APP_NAME} here. Sign in with an account that has access.`);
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
    if (await checkPin(pin)) { markUnlocked(); onUnlock(); } else setErr('That PIN is not right. Try again.');
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="rounded-2xl border bg-background px-6 pb-7 pt-8 text-center shadow-sm">
          <Logo className="mx-auto size-20 p-1" alt={MAKER} />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">{APP_NAME}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{APP_TAGLINE}</p>

          <div className="mt-7 space-y-3">
            {configured ? (
              <Button size="lg" className="w-full" onClick={google} disabled={busy}><LogIn />{busy ? 'Signing in…' : 'Sign in with Google'}</Button>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">Google sign-in isn't set up yet. You can use the app on this device and connect Google Drive later in Settings.</p>
                {!allowedHashes().length && <Button size="lg" className="w-full" onClick={() => { markUnlocked(); onUnlock(); }}>Open on this device</Button>}
              </>
            )}
          </div>

          {hasPin() && (
            <form onSubmit={usePin} className="mt-6 border-t pt-6">
              <p className="mb-3 text-sm text-muted-foreground">Offline? Open with your PIN.</p>
              <div className="flex gap-2">
                <Input type="password" inputMode="numeric" autoComplete="off" placeholder="PIN" value={pin} onChange={(e) => setPin(e.target.value)} aria-label="PIN" className="text-center tracking-[0.3em]" />
                <Button type="submit" variant="outline"><KeyRound />Open</Button>
              </div>
            </form>
          )}
          {err && <p className="mt-4 text-sm text-destructive" role="alert">{err}</p>}
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground">Your data stays in your own Google Drive.<br />Made by {MAKER}.</p>
      </div>
      <Toaster position="top-center" richColors />
    </main>
  );
}
