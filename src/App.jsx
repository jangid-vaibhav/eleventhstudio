import { useEffect, useState } from 'react';
import { HashRouter, Route, Routes, useNavigate, Link, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import {
  House, ReceiptText, Users, ChartColumn, Settings as SettingsIcon,
  Search as SearchIcon, Cloud, CloudOff, RefreshCw, CloudAlert,
} from 'lucide-react';
import { StoreProvider, useStore } from './lib/store.jsx';
import { cn } from './lib/utils.js';
import LockScreen from './pages/Lock.jsx';
import { isUnlocked } from './lib/lock.js';
import Home from './pages/Home.jsx';
import Bills from './pages/Bills.jsx';
import BillEdit from './pages/BillEdit.jsx';
import BillView from './pages/BillView.jsx';
import Clients from './pages/Clients.jsx';
import ClientView from './pages/ClientView.jsx';
import ProjectView from './pages/ProjectView.jsx';
import Payments from './pages/Payments.jsx';
import Reports from './pages/Reports.jsx';
import Import from './pages/Import.jsx';
import Records from './pages/Records.jsx';
import RecordView from './pages/RecordView.jsx';
import Settings from './pages/Settings.jsx';
import Search from './pages/Search.jsx';
import Onboarding from './pages/Onboarding.jsx';
import { Logo, ThemeToggle, useTheme } from './components/brand.jsx';
import { APP_NAME, MAKER } from './lib/brand.js';

// Five places, the same on phone and computer. Payments, imports and documents live inside them.
export const NAV = [
  ['/', 'Home', House],
  ['/bills', 'Bills', ReceiptText],
  ['/clients', 'Clients', Users],
  ['/reports', 'Reports', ChartColumn],
  ['/settings', 'Settings', SettingsIcon],
];
const MOBILE_NAV = NAV;
// pages without their own menu item still light up their parent
const PARENT = [['/invoices', '/bills'], ['/import', '/bills'], ['/payments', '/'], ['/projects', '/clients'], ['/records', '/clients']];

function SyncStatus({ compact = false }) {
  const { sync } = useStore();
  let Icon = CloudOff, label = 'Not connected to Google Drive', tone = 'text-muted-foreground';
  if (sync.signedIn) {
    if (sync.state === 'syncing') { Icon = RefreshCw; label = 'Saving to Google Drive…'; }
    else if (sync.state === 'error') { Icon = CloudAlert; label = sync.message; tone = 'text-destructive'; }
    else { Icon = Cloud; label = sync.email ? `Saved to Drive · ${sync.email}` : 'Saved to Google Drive'; tone = 'text-paid'; }
  } else if (sync.state === 'auth') { Icon = CloudAlert; label = 'Google sign-in expired – reconnect'; tone = 'text-brand-ink'; }
  return (
    <Link to="/settings#drive" title={label} aria-label={label}
      className={cn('flex min-w-0 items-center gap-2 rounded-md text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60', compact ? 'size-10 justify-center' : 'px-2 py-2')}>
      <Icon className={cn('size-4 shrink-0', tone, sync.state === 'syncing' && 'animate-spin')} />
      {!compact && <span className="truncate text-muted-foreground">{label}</span>}
    </Link>
  );
}

function Shell({ theme, setTheme }) {
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const current = PARENT.find(([p]) => pathname.startsWith(p))?.[1]
    || NAV.map(([to]) => to).filter((to) => to !== '/' && pathname.startsWith(to))[0] || (pathname === '/' ? '/' : '');
  const doSearch = (e) => { e.preventDefault(); nav(`/search?q=${encodeURIComponent(q)}`); };
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-background lg:flex">
        <Link to="/" className="flex items-center gap-3 px-5 pb-6 pt-6">
          <Logo className="size-9" />
          <span className="leading-tight"><span className="block text-[17px] font-semibold tracking-tight">{APP_NAME}</span><span className="block text-xs text-muted-foreground">by {MAKER}</span></span>
        </Link>
        <nav className="flex flex-1 flex-col gap-0.5 px-3" aria-label="Main">
          {NAV.map(([to, label, Icon]) => { const isActive = current === to; return (
            <Link key={to} to={to} aria-current={isActive ? 'page' : undefined}
              className={cn('relative flex h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60',
                isActive ? 'bg-muted font-medium text-foreground before:absolute before:-left-3 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r before:bg-brand' : 'text-muted-foreground hover:bg-accent hover:text-foreground')}>
              <Icon className="size-[18px]" />{label}
            </Link>
          ); })}
        </nav>
        <div className="border-t p-3"><SyncStatus /></div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-6 lg:px-10">
          <Link to="/" className="flex items-center gap-2 lg:hidden" aria-label={`${APP_NAME} – home`}>
            <Logo />
            <span className="font-semibold tracking-tight">{APP_NAME}</span>
          </Link>
          <form onSubmit={doSearch} role="search" className="ml-auto hidden w-full max-w-md sm:block">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients, bills, documents"
                aria-label="Search" className="h-9 w-full rounded-md border border-input bg-muted/50 pl-9 pr-3 text-sm outline-none focus-visible:border-ring focus-visible:bg-background focus-visible:ring-[3px] focus-visible:ring-ring/30" />
            </div>
          </form>
          <Link to="/search" aria-label="Search" className="ml-auto flex size-10 items-center justify-center rounded-md hover:bg-accent sm:hidden"><SearchIcon className="size-5" /></Link>
          <div className="lg:hidden"><SyncStatus compact /></div>
          <ThemeToggle theme={theme} onChange={setTheme} className="sm:ml-1" />
        </header>

        <div className="flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/bills" element={<Bills />} />
            <Route path="/bills/new" element={<BillEdit key={'new' + pathname} />} />
            <Route path="/invoices/:id" element={<BillView />} />
            <Route path="/invoices/:id/edit" element={<BillEdit />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/clients/:id" element={<ClientView />} />
            <Route path="/projects/:id" element={<ProjectView />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/import" element={<Import />} />
            <Route path="/records" element={<Records />} />
            <Route path="/records/:id" element={<RecordView />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/search" element={<Search />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </div>
      </div>

      {/* Phone tab bar – fixed to the very bottom edge, nothing below it */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden">
        {MOBILE_NAV.map(([to, label, Icon]) => { const isActive = current === to; return (
          <Link key={to} to={to} aria-current={isActive ? 'page' : undefined}
            className={cn('flex h-16 flex-col items-center justify-center gap-1 text-[11px] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60',
              isActive ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
            <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors', isActive && 'bg-brand-soft text-brand-ink')}><Icon className="size-5" /></span>
            {label}
          </Link>
        ); })}
      </nav>
    </div>
  );
}

/** First sign-in on a business with no details yet → a short setup, then the app. */
function Gate() {
  const { data, sync } = useStore();
  const [theme, setTheme] = useTheme();
  let body;
  if (data.business.onboarded) body = <HashRouter><Shell theme={theme} setTheme={setTheme} /></HashRouter>;
  else if (!sync.checked) body = <div className="boot">Getting your data from Google Drive…</div>;
  else body = <Onboarding />;
  return <>{body}<Toaster position="top-center" richColors closeButton theme={theme} toastOptions={{ className: 'font-sans' }} /></>;
}

export default function App() {
  const [unlocked, setUnlocked] = useState(isUnlocked());
  if (!unlocked) return <LockScreen onUnlock={() => setUnlocked(true)} />;
  return (
    <StoreProvider>
      <Gate />
    </StoreProvider>
  );
}
