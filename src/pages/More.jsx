import { Page, List, Row } from '../components/ui.jsx';

export default function More({ nav }) {
  return (
    <Page title="More">
      <List>
        {nav.filter(([to]) => to !== '/').map(([to, label, Icon]) => <Row key={to} to={to} title={label} icon={Icon} chevron />)}
      </List>
    </Page>
  );
}
