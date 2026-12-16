import { Page, Row } from '../components/ui.jsx';

export default function More({ nav }) {
  return (
    <Page title="More">
      <div className="list">
        {nav.filter(([to]) => to !== '/').map(([to, label]) => <Row key={to} to={to} title={label} right={<span className="muted">›</span>} />)}
      </div>
    </Page>
  );
}
