import { checkoutContent } from '../../data/checkoutContent';
import styles from './DeliveryForm.module.css';

const content = checkoutContent.delivery;

function Field({ id, label, error, hint, children }) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {children({ 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': describedBy || undefined })}
      {hint ? <p id={`${id}-hint`} className={styles.hint}>{hint}</p> : null}
      {error ? <p id={`${id}-error`} className={styles.error}>{error}</p> : null}
    </div>
  );
}

/**
 * Controlled delivery-address fields. `values` and `errors` are keyed by
 * field name; `onChange(name, value)` updates one field.
 */
export default function DeliveryForm({ values, errors, onChange, disabled }) {
  const input = (name, props = {}) => (aria) => (
    <input
      id={`delivery-${name}`}
      name={name}
      className={styles.input}
      value={values[name]}
      onChange={(event) => onChange(name, event.target.value)}
      disabled={disabled}
      {...aria}
      {...props}
    />
  );

  return (
    <section className={styles.card} aria-labelledby="delivery-heading">
      <h2 id="delivery-heading" className={styles.heading}>{content.heading}</h2>

      <div className={styles.grid}>
        <Field id="delivery-fullName" label={content.fullName} error={errors.fullName}>
          {input('fullName', { autoComplete: 'name' })}
        </Field>
        <Field id="delivery-phone" label={content.phone} error={errors.phone} hint={content.phoneHint}>
          {input('phone', { type: 'tel', autoComplete: 'tel', inputMode: 'tel' })}
        </Field>
      </div>

      <Field id="delivery-country" label={content.country}>
        {(aria) => (
          <select
            id="delivery-country"
            name="country"
            className={`${styles.input} ${styles.select}`}
            value={values.country}
            onChange={(event) => onChange('country', event.target.value)}
            disabled={disabled}
            autoComplete="country"
            {...aria}
          >
            {content.countries.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        )}
      </Field>

      <Field id="delivery-line1" label={content.line1} error={errors.line1}>
        {input('line1', { autoComplete: 'address-line1' })}
      </Field>
      <Field id="delivery-line2" label={content.line2}>
        {input('line2', { autoComplete: 'address-line2' })}
      </Field>

      <div className={styles.grid3}>
        <Field id="delivery-city" label={content.city} error={errors.city}>
          {input('city', { autoComplete: 'address-level2' })}
        </Field>
        <Field id="delivery-region" label={content.region[values.country]} error={errors.region}>
          {input('region', { autoComplete: 'address-level1' })}
        </Field>
        <Field id="delivery-postcode" label={content.postcode[values.country]} error={errors.postcode}>
          {input('postcode', { autoComplete: 'postal-code' })}
        </Field>
      </div>

      <Field id="delivery-notes" label={content.notes}>
        {(aria) => (
          <textarea
            id="delivery-notes"
            name="notes"
            className={`${styles.input} ${styles.textarea}`}
            rows={3}
            maxLength={500}
            placeholder={content.notesPlaceholder}
            value={values.notes}
            onChange={(event) => onChange('notes', event.target.value)}
            disabled={disabled}
            {...aria}
          />
        )}
      </Field>
    </section>
  );
}
