import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShoppingCart } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { cartTotals, groupCartByStore } from '../lib/marketplace';
import { CHECKOUT_ENABLED, startCheckout } from '../lib/checkoutApi';
import { fill, formatMoney } from '../lib/format';
import { checkoutContent as content } from '../data/checkoutContent';
import DeliveryForm from '../components/marketplace/DeliveryForm.jsx';
import CheckoutSummary from '../components/marketplace/CheckoutSummary.jsx';
import EmptyState from '../components/marketplace/EmptyState.jsx';
import Alert from '../components/ui/Alert.jsx';
import styles from './Checkout.module.css';

const UK_POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
const PHONE = /^\+?\d{7,15}$/;

function validate(values) {
  const errors = {};
  if (values.fullName.trim().length < 2) errors.fullName = content.errors.fullName;
  if (!PHONE.test(values.phone.replace(/[\s()-]/g, ''))) errors.phone = content.errors.phone;
  if (!values.line1.trim()) errors.line1 = content.errors.line1;
  if (!values.city.trim()) errors.city = content.errors.city;
  if (values.country === 'NG' && !values.region.trim()) errors.region = content.errors.region;
  if (values.country === 'GB' && !UK_POSTCODE.test(values.postcode.trim())) errors.postcode = content.errors.postcode;
  return errors;
}

function initialValues(user, profile) {
  const meta = user?.user_metadata ?? {};
  const name = [meta.first_name, meta.last_name].filter(Boolean).join(' ');
  return {
    fullName: name,
    phone: meta.phone ?? '',
    country: profile?.country === 'NG' ? 'NG' : 'GB',
    line1: '',
    line2: '',
    city: '',
    region: '',
    postcode: '',
    notes: '',
  };
}

function Page({ children }) {
  return (
    <main className={styles.page}>
      <div className={styles.container}>{children}</div>
    </main>
  );
}

function Blocked({ title, body, action, href }) {
  return (
    <Page>
      <h1 className={styles.title}>{content.title}</h1>
      <EmptyState
        icon={ShoppingCart}
        title={title}
        body={body}
        action={<Link to={href} className={styles.blockedLink}>{action}</Link>}
      />
    </Page>
  );
}

function CheckoutView({ storeId, items, user, profile }) {
  const [values, setValues] = useState(() => initialValues(user, profile));
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const storeName = items[0]?.products?.stores?.name ?? null;
  const hasUnavailable = items.some((item) => !item.products || item.products.status !== 'active');
  const { total } = cartTotals(items);

  function handleChange(name, value) {
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || hasUnavailable) return;
    setNotice(null);

    const nextErrors = validate(values);
    setErrors(nextErrors);
    const firstInvalid = Object.keys(nextErrors)[0];
    if (firstInvalid) {
      setNotice({ variant: 'error', text: content.errors.form });
      document.getElementById(`delivery-${firstInvalid}`)?.focus();
      return;
    }

    if (!CHECKOUT_ENABLED) {
      setNotice({ variant: 'info', text: content.notOpen });
      return;
    }

    setSubmitting(true);
    try {
      const delivery = Object.fromEntries(
        Object.entries(values).map(([key, value]) => [key, value.trim()]),
      );
      const { authorizationUrl } = await startCheckout({ storeId, delivery });
      window.location.assign(authorizationUrl);
    } catch (error) {
      setNotice({ variant: 'error', text: content.errors.codes[error?.code] ?? content.errors.payment });
      setSubmitting(false);
    }
  }

  return (
    <Page>
      <div className={styles.header}>
        <Link to={content.backToCartHref} className={styles.back}>
          <ArrowLeft size={16} aria-hidden="true" />
          {content.backToCart}
        </Link>
        <h1 className={styles.title}>{content.title}</h1>
      </div>

      {notice ? (
        <Alert variant={notice.variant} className={styles.notice} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      ) : null}

      <form className={styles.layout} onSubmit={handleSubmit} noValidate>
        <DeliveryForm values={values} errors={errors} onChange={handleChange} disabled={submitting} />

        <div className={styles.sidebar}>
          <CheckoutSummary storeName={storeName} items={items}>
            {hasUnavailable ? <Alert variant="error">{content.summary.unavailable}</Alert> : null}
            <button
              type="submit"
              className={styles.pay}
              disabled={submitting || hasUnavailable}
              aria-busy={submitting || undefined}
            >
              {submitting ? content.paying : fill(content.pay, { amount: formatMoney(total, 'GBP') })}
            </button>
            <p className={styles.payNote}>
              {content.payNote}{' '}
              <Link to={content.refundsHref} target="_blank" className={styles.payLink}>{content.refundsLink}</Link>
            </p>
            <p className={styles.payNote}>{content.currencyNote}</p>
          </CheckoutSummary>
        </div>
      </form>
    </Page>
  );
}

export default function Checkout() {
  const [searchParams] = useSearchParams();
  const { session, profile, loading: authLoading } = useAuth();
  const { items, loading: cartLoading, isBuyer } = useCart();

  if (authLoading) {
    return (
      <Page>
        <p className={styles.loading} role="status">{content.loading}</p>
      </Page>
    );
  }

  if (!session) return <Blocked {...content.signedOut} />;
  if (profile?.role === 'seller') return <Blocked {...content.seller} />;

  if (isBuyer && cartLoading && items.length === 0) {
    return (
      <Page>
        <p className={styles.loading} role="status">{content.loading}</p>
      </Page>
    );
  }

  // One escrow order per seller, so checkout covers a single store's items.
  const groups = groupCartByStore(items);
  const storeId = searchParams.get('store')
    ?? (groups.length === 1 ? groups[0].items[0].products.store_id : null);
  const storeItems = items.filter((item) => item.products?.store_id === storeId);

  if (!storeId || storeItems.length === 0) return <Blocked {...content.empty} />;

  return <CheckoutView storeId={storeId} items={storeItems} user={session.user} profile={profile} />;
}
