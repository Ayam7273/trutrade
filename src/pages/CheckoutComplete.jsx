import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Receipt, XCircle } from 'lucide-react';
import EmptyState from '../components/marketplace/EmptyState.jsx';
import Button from '../components/ui/Button.jsx';
import { useCart } from '../contexts/CartContext';
import { verifyPayment } from '../lib/checkoutApi';
import { refreshBuyerOrders } from '../lib/buyerOrdersApi';
import { fill } from '../lib/format';
import { checkoutContent } from '../data/checkoutContent';
import styles from './CheckoutComplete.module.css';

const content = checkoutContent.complete;

// Server status -> copy key, icon and which buttons to show.
const VIEWS = {
  paid: { key: 'paid', icon: CheckCircle2, orders: true },
  pending: { key: 'pending', icon: Clock, orders: true, retry: true },
  not_paid: { key: 'notPaid', icon: XCircle, cart: true },
  review: { key: 'review', icon: AlertTriangle, orders: true },
  refunded: { key: 'refunded', icon: Receipt, orders: true },
  error: { key: 'error', icon: AlertTriangle, orders: true, retry: true },
  missing: { key: 'missing', icon: Receipt, cart: true },
};

// While Paystack is still confirming, check again a few times on our own.
const AUTO_RETRIES = 3;
const RETRY_DELAY_MS = 5000;

export default function CheckoutComplete() {
  const [searchParams] = useSearchParams();
  // Paystack appends both ?trxref= and ?reference= with the same value.
  const reference = searchParams.get('reference') ?? searchParams.get('trxref');
  const { refresh: refreshCart } = useCart();
  const [result, setResult] = useState({ status: reference ? 'checking' : 'missing', orderNumber: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!reference) return undefined;
    let cancelled = false;
    verifyPayment(reference)
      .then(({ status, orderNumber }) => {
        if (cancelled) return;
        setResult({ status: VIEWS[status] ? status : 'error', orderNumber });
        if (status === 'paid') {
          refreshCart();
          refreshBuyerOrders();
        }
      })
      .catch(() => {
        if (!cancelled) setResult((prev) => ({ ...prev, status: 'error' }));
      });
    return () => {
      cancelled = true;
    };
  }, [reference, attempt, refreshCart]);

  useEffect(() => {
    if (result.status !== 'pending' || attempt >= AUTO_RETRIES) return undefined;
    const timer = setTimeout(() => setAttempt((n) => n + 1), RETRY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [result.status, attempt]);

  function checkAgain() {
    setResult((prev) => ({ ...prev, status: 'checking' }));
    setAttempt((n) => n + 1);
  }

  let body;
  if (result.status === 'checking') {
    body = <p className={styles.checking} role="status">{content.checking}</p>;
  } else {
    const view = VIEWS[result.status];
    const copy = content[view.key];
    body = (
      <EmptyState
        icon={view.icon}
        title={copy.title}
        body={fill(copy.body, { order: result.orderNumber ?? '' })}
        action={(
          <div className={styles.actions}>
            {view.orders ? <Button to={content.ordersHref}>{content.ordersAction}</Button> : null}
            {view.cart ? <Button to={content.cartHref}>{content.cartAction}</Button> : null}
            {view.retry ? <Button variant="outline" onClick={checkAgain}>{content.retry}</Button> : null}
          </div>
        )}
      />
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <h1 className={styles.title}>{content.title}</h1>
        <div aria-live="polite">{body}</div>
      </div>
    </main>
  );
}
