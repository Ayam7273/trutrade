import { useState } from 'react';
import { Link } from 'react-router-dom';
import { signUpContent } from '../../data/authContent';
import { authErrorMessage, signUpWithEmail } from '../../lib/supabaseAuth';
import Alert from '../ui/Alert.jsx';
import PasswordField from './PasswordField.jsx';
import styles from './SignUpForm.module.css';

export default function SignUpForm() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  function clearError(field) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedFirst) nextErrors.firstName = signUpContent.firstNameError;
    if (!trimmedLast) nextErrors.lastName = signUpContent.lastNameError;
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      nextErrors.email = signUpContent.emailError;
    }
    if (!trimmedPhone) nextErrors.phone = signUpContent.phoneError;
    if (!role) nextErrors.role = signUpContent.roleError;
    if (password.length < 8) nextErrors.password = signUpContent.passwordError;
    if (!confirmPassword) {
      nextErrors.confirmPassword = signUpContent.confirmRequiredError;
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = signUpContent.confirmMatchError;
    }

    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const { error } = await signUpWithEmail({
        email: trimmedEmail,
        password,
        firstName: trimmedFirst,
        lastName: trimmedLast,
        phone: trimmedPhone,
        role,
      });
      if (error) {
        setFormError(authErrorMessage(error).message);
        return;
      }
      setConfirmed(true);
    } catch (err) {
      setFormError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.form}>
      <p className={styles.eyebrow}>{signUpContent.eyebrow}</p>
      <h1>{signUpContent.title}</h1>

      {confirmed ? (
        <Alert variant="success">{signUpContent.confirmMessage}</Alert>
      ) : (
      <form onSubmit={handleSubmit} noValidate>
        <div className={styles.nameRow}>
          <div className={styles.field}>
            <label htmlFor="signup-first-name">{signUpContent.firstNameLabel}</label>
            <input
              id="signup-first-name"
              name="firstName"
              type="text"
              autoComplete="given-name"
              placeholder={signUpContent.firstNamePlaceholder}
              value={firstName}
              aria-invalid={errors.firstName ? 'true' : 'false'}
              aria-describedby={errors.firstName ? 'signup-first-name-error' : undefined}
              onChange={(event) => {
                setFirstName(event.target.value);
                clearError('firstName');
              }}
              required
            />
            {errors.firstName ? (
              <p id="signup-first-name-error" className={styles.error} role="alert">
                {errors.firstName}
              </p>
            ) : null}
          </div>

          <div className={styles.field}>
            <label htmlFor="signup-last-name">{signUpContent.lastNameLabel}</label>
            <input
              id="signup-last-name"
              name="lastName"
              type="text"
              autoComplete="family-name"
              placeholder={signUpContent.lastNamePlaceholder}
              value={lastName}
              aria-invalid={errors.lastName ? 'true' : 'false'}
              aria-describedby={errors.lastName ? 'signup-last-name-error' : undefined}
              onChange={(event) => {
                setLastName(event.target.value);
                clearError('lastName');
              }}
              required
            />
            {errors.lastName ? (
              <p id="signup-last-name-error" className={styles.error} role="alert">
                {errors.lastName}
              </p>
            ) : null}
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="signup-email">{signUpContent.emailLabel}</label>
          <input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder={signUpContent.emailPlaceholder}
            value={email}
            aria-invalid={errors.email ? 'true' : 'false'}
            aria-describedby={errors.email ? 'signup-email-error' : undefined}
            onChange={(event) => {
              setEmail(event.target.value);
              clearError('email');
            }}
            required
          />
          {errors.email ? (
            <p id="signup-email-error" className={styles.error} role="alert">
              {errors.email}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="signup-phone">{signUpContent.phoneLabel}</label>
          <input
            id="signup-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder={signUpContent.phonePlaceholder}
            value={phone}
            aria-invalid={errors.phone ? 'true' : 'false'}
            aria-describedby={errors.phone ? 'signup-phone-error' : undefined}
            onChange={(event) => {
              setPhone(event.target.value);
              clearError('phone');
            }}
            required
          />
          {errors.phone ? (
            <p id="signup-phone-error" className={styles.error} role="alert">
              {errors.phone}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="signup-role">{signUpContent.roleLabel}</label>
          <select
            id="signup-role"
            name="role"
            value={role}
            aria-invalid={errors.role ? 'true' : 'false'}
            aria-describedby={errors.role ? 'signup-role-error' : undefined}
            onChange={(event) => {
              setRole(event.target.value);
              clearError('role');
            }}
            className={styles.select}
            required
          >
            <option value="" disabled>{signUpContent.rolePlaceholder}</option>
            {signUpContent.roleOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          {errors.role ? (
            <p id="signup-role-error" className={styles.error} role="alert">
              {errors.role}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="signup-password">{signUpContent.passwordLabel}</label>
          <PasswordField
            id="signup-password"
            name="password"
            autoComplete="new-password"
            placeholder={signUpContent.passwordPlaceholder}
            value={password}
            invalid={Boolean(errors.password)}
            describedBy={errors.password ? 'signup-password-error' : undefined}
            onChange={(event) => {
              setPassword(event.target.value);
              clearError('password');
            }}
            required
          />
          {errors.password ? (
            <p id="signup-password-error" className={styles.error} role="alert">
              {errors.password}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="signup-confirm">{signUpContent.confirmLabel}</label>
          <PasswordField
            id="signup-confirm"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder={signUpContent.confirmPlaceholder}
            value={confirmPassword}
            invalid={Boolean(errors.confirmPassword)}
            describedBy={errors.confirmPassword ? 'signup-confirm-error' : undefined}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              clearError('confirmPassword');
            }}
            required
          />
          {errors.confirmPassword ? (
            <p id="signup-confirm-error" className={styles.error} role="alert">
              {errors.confirmPassword}
            </p>
          ) : null}
        </div>

        {formError ? <Alert variant="error">{formError}</Alert> : null}

        <button type="submit" className={styles.submit} disabled={submitting}>
          {signUpContent.submit}
        </button>

        <p className={styles.legal}>
          {signUpContent.legal.before}{' '}
          <Link to={signUpContent.legal.termsHref} target="_blank">{signUpContent.legal.terms}</Link>{' '}
          {signUpContent.legal.and}{' '}
          <Link to={signUpContent.legal.privacyHref} target="_blank">{signUpContent.legal.privacy}</Link>.
        </p>
      </form>
      )}

      <p className={styles.switch}>
        {signUpContent.footerPrompt}{' '}
        <Link to={signUpContent.footerHref}>{signUpContent.footerLink}</Link>
      </p>
    </div>
  );
}
