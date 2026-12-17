import { ShieldCheck } from 'lucide-react';
import { formatMoney } from '../../lib/format';
import { ESCROW_FEE_RATE, cartTotals } from '../../lib/marketplace';
import { checkoutContent } from '../../data/checkoutContent';
import styles from './CheckoutSummary.module.css';

const content = checkoutContent.summary;

function firstImage(images) {
  if (!images?.length) return null;
  return [...images].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0]?.url ?? null;
}

/**
 * Read-only order summary for one store. Totals here are for display only;
 * the server recomputes them from the database before charging.
 */
export default function CheckoutSummary({ storeName, items, children }) {
  const { subtotal, escrowFee, total } = cartTotals(items);

  return (
    <section className={styles.card} aria-labelledby="summary-heading">
      <h2 id="summary-heading" className={styles.heading}>{content.heading}</h2>
      {storeName ? <p className={styles.store}>{content.soldBy} {storeName}</p> : null}

      <ul className={styles.items}>
        {items.map((item) => {
          const product = item.products;
          const imgUrl = firstImage(product?.product_images);
          const variations = item.selected_variations
            ? Object.entries(item.selected_variations).map(([k, v]) => `${k}: ${v}`).join(', ')
            : null;
          return (
            <li key={item.id} className={styles.item}>
              {imgUrl
                ? <img src={imgUrl} alt="" className={styles.thumb} />
                : <span className={styles.thumb} aria-hidden="true" />}
              <div className={styles.itemInfo}>
                <p className={styles.itemName}>{product?.name}</p>
                {variations ? <p className={styles.itemMeta}>{variations}</p> : null}
                <p className={styles.itemMeta}>{content.quantity} {item.quantity}</p>
              </div>
              <p className={styles.itemTotal}>{formatMoney((product?.price ?? 0) * item.quantity, 'GBP')}</p>
            </li>
          );
        })}
      </ul>

      <dl className={styles.rows}>
        <div className={styles.row}>
          <dt>{content.subtotal}</dt>
          <dd>{formatMoney(subtotal, 'GBP')}</dd>
        </div>
        <div className={styles.row}>
          <dt>{content.escrowFee} ({Math.round(ESCROW_FEE_RATE * 100)}%)</dt>
          <dd>{formatMoney(escrowFee, 'GBP')}</dd>
        </div>
        <div className={styles.row}>
          <dt>{content.delivery}</dt>
          <dd>{content.deliveryValue}</dd>
        </div>
        <div className={`${styles.row} ${styles.totalRow}`}>
          <dt>{content.total}</dt>
          <dd>{formatMoney(total, 'GBP')}</dd>
        </div>
      </dl>

      {children}

      <p className={styles.secured}>
        <ShieldCheck size={16} aria-hidden="true" />
        {checkoutContent.securedBy}
      </p>
    </section>
  );
}
