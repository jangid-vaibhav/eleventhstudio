import { useState } from 'react';
import { HashRouter, NavLink, Route, Routes, useNavigate, Link } from 'react-router-dom';
import { StoreProvider, useStore } from './lib/store.jsx';
import { Toaster } from './components/ui.jsx';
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
import More from './pages/More.jsx';

const NAV = [
  ['/', 'Home', '⌂'],
  ['/bills', 'Bills', '▤'],
  ['/clients', 'Clients', '◉'],
  ['/payments', 'Payments', '₹'],
  ['/records', 'Old records', '❑'],
  ['/reports', 'Reports', '◔'],
  ['/import', 'Import old bills', '⇪'],
  ['/settings', 'Settings', '⚙'],
];
const MOBILE_NAV = [['/', 'Home', '⌂'], ['/bills', 'Bills', '▤'], ['/clients', 'Clients', '◉'], ['/records', 'Records', '❑'], ['/more', 'More', '⋯']];

function SyncDot() {
  const { sync } = useStore();
  const nav = useNavigate();
  const label = sync.signedIn ? (sync.message || 'Connected to Google Drive') : 'Not connected to Google Drive – data is only on this device';
  return <button type="button" className={`sync ${sync.signedIn ? sync.state : ''}`} title={label} aria-label={label} onClick={() => nav('/settings#drive')} />;
}

function Shell() {
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const { sync } = useStore();
  return (
    <div className="shell">
      <aside className="side">
        <Link to="/" className="brand">11 Studio <span>Billing</span></Link>
        {NAV.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} className="nav">{label}</NavLink>)}
        <div className="side-foot">{sync.signedIn ? `Drive: ${sync.email || 'connected'}` : 'Drive not connected'}</div>
      </aside>
      <div className="content">
        <div className="topbar">
          <Link to="/" className="brand">11 Studio <span>Billing</span></Link>
          <form className="topsearch" role="search" onSubmit={(e) => { e.preventDefault(); nav(`/search?q=${encodeURIComponent(q)}`); }}>
            <input type="search" placeholder="Search clients, bills, old records…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          </form>
          <SyncDot />
        </div>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/bills" element={<Bills />} />
          <Route path="/bills/new" element={<BillEdit />} />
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
          <Route path="/more" element={<More nav={NAV} />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </div>
      <nav className="bottomnav" aria-label="Main">
        {MOBILE_NAV.map(([to, label, ico]) => (
          <NavLink key={to} to={to} end={to === '/'}><span className="ico" aria-hidden="true">{ico}</span>{label}</NavLink>
        ))}
      </nav>
      <Toaster />
    </div>
  );
}

export default function App() {
  const [unlocked, setUnlocked] = useState(isUnlocked());
  if (!unlocked) return <LockScreen onUnlock={() => setUnlocked(true)} />;
  return (
    <StoreProvider>
      <HashRouter>
        <Shell />
      </HashRouter>
    </StoreProvider>
  );
}
