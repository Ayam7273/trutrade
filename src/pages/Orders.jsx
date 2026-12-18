import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Package } from 'lucide-react';
import EmptyState from '../components/marketplace/EmptyState.jsx';
import StatusBadge from '../components/dashboard/StatusBadge.jsx';
import Button from '../components/ui/Button.jsx';
import Alert from '../components/ui/Alert.jsx';
import { buyerOrdersContent as content } from '../data/buyerOrdersContent';
import { fill, formatLongDate, formatMoney } from '../lib/format';
import { confirmDelivery, useBuyerOrders, useBuyerOrdersStatus } from '../lib/buyerOrdersApi';
import styles from './Orders.module.css';

function statusKey(order) {
  if (order.payment === 'unpaid') return 'unpaid';
  return order.status;
}

function ConfirmDelivery({ order, onDone }) {
  const [step, setStep] = useState('idle');
  const [error, setError] = useState('');
  const { confirm } = content;

  async function handleConfirm() {
    setStep('busy');
    setError('');
    const { error: rpcError } = await confirmDelivery(order);
    if (rpcError) {
      setError(confirm.error);
      setStep('asking');
      return;
    }
    onDone();
  }

  if (step === 'idle') {
    return <Button onClick={() => setStep('asking')}>{confirm.button}</Button>;
  }

  return (
    <div className={styles.confirm}>
      <p className={styles.confirmQuestion}>{confirm.question}</p>
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div className={styles.confirmActions}>
        <Button onClick={handleConfirm} disabled={step === 'busy'}>
          {step === 'busy' ? confirm.busy : confirm.yes}
        </Button>
        <Button variant="outline" onClick={() => setStep('idle')} disabled={step === 'busy'}>
          {confirm.no}
        </Button>
      </div>
    </div>
  );
}

function OrderCard({ order, confirmed, onConfirmed }) {
  const key = statusKey(order);
  const meta = content.statuses[key] ?? content.statuses.pending;
  const headingId = `order-${order.uuid}`;

  return (
    <article className={styles.card} aria-labelledby={headingId}>
      <header className={styles.cardHeader}>
        <div>
          <h2 id={headingId} className={styles.orderId}>{order.id}</h2>
          <p className={styles.meta}>
            {order.store?.slug ? (
              <Link to={`/store/${order.store.slug}`} className={styles.storeLink}>{order.store.name}</Link>
            ) : (order.store?.name ?? content.unknownStore)}
            {' · '}
            {fill(content.placedOn, { date: formatLongDate(order.createdAt) })}
          </p>
        </div>
        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
      </header>

      <ul className={styles.items}>
        {order.items.map((item, index) => (
          <li key={`${item.name}-${index}`} className={styles.item}>
            <span>{item.name} <span className={styles.qty}>{fill(content.quantity, { n: item.quantity })}</span></span>
            <span>{formatMoney(item.total, order.currency)}</span>
          </li>
        ))}
        <li className={`${styles.item} ${styles.totalRow}`}>
          <span>{content.total}</span>
          <span>{formatMoney(order.total, order.currency)}</span>
        </li>
      </ul>

      <p className={styles.statusBody}>{meta.body}</p>
      {key === 'cancelled' && order.cancelReason ? (
        <p className={styles.statusBody}>{fill(content.cancelReason, { reason: order.cancelReason })}</p>
      ) : null}

      {order.shipping && (order.shipping.carrier || order.shipping.tracking) ? (
        <dl className={styles.shipping}>
          {order.shipping.carrier ? (
            <div><dt>{content.shipping.carrier}</dt><dd>{order.shipping.carrier}</dd></div>
          ) : null}
          {order.shipping.tracking ? (
            <div><dt>{content.shipping.tracking}</dt><dd>{order.shipping.tracking}</dd></div>
          ) : null}
        </dl>
      ) : null}

      {confirmed ? <Alert variant="success">{content.confirm.done}</Alert> : null}

      {key === 'shipped' ? (
        <>
          <p className={styles.escrow}>{content.escrowNote}</p>
          <ConfirmDelivery order={order} onDone={onConfirmed} />
        </>
      ) : null}

      <p className={styles.problem}>
        {content.problem.label}{' '}
        <Link to={content.problem.href} className={styles.storeLink}>{content.problem.link}</Link>
      </p>
    </article>
  );
}

export default function Orders() {
  const orders = useBuyerOrders();
  const status = useBuyerOrdersStatus();
  const [confirmedId, setConfirmedId] = useState(null);

  let body;
  if (status === 'loading' && orders.length === 0) {
    body = <p className={styles.subtitle} role="status">{content.loading}</p>;
  } else if (status === 'error') {
    body = <Alert variant="error">{content.loadError}</Alert>;
  } else if (orders.length === 0) {
    body = (
      <EmptyState
        icon={Package}
        title={content.empty.title}
        body={content.empty.body}
        action={<Button to={content.empty.href}>{content.empty.action}</Button>}
      />
    );
  } else {
    body = (
      <div className={styles.list}>
        {orders.map((order) => (
          <OrderCard
            key={order.uuid}
            order={order}
            confirmed={confirmedId === order.uuid}
            onConfirmed={() => setConfirmedId(order.uuid)}
          />
        ))}
      </div>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <div className={styles.header}>
          <h1 className={styles.title}>{content.title}</h1>
          <p className={styles.subtitle}>{content.subtitle}</p>
        </div>
        {body}
      </div>
    </main>
  );
}
