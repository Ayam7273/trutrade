import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { chooseRoleContent as content } from '../../data/authContent';
import { homeForRole, setMyRole } from '../../lib/profile';
import { accountTypeFromUser } from '../../lib/supabaseAuth';
import Alert from '../ui/Alert.jsx';
import styles from './ChooseRoleForm.module.css';

/**
 * Asks a signed-in user with no account type (for example a first-time
 * Google sign-in) whether they are a buyer or a seller. The database locks
 * the choice once it is saved.
 */
export default function ChooseRoleForm() {
  const { session, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(() => accountTypeFromUser(session?.user));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    if (!selected) {
      setError(content.pickError);
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const { error: roleError } = await setMyRole(selected);
      if (roleError) {
        setError((roleError.message || '').toLowerCase().includes('cannot be changed') ? content.lockedError : content.saveError);
        return;
      }
      const profile = await refreshProfile();
      navigate(homeForRole(profile?.role ?? selected), { replace: true });
    } catch {
      setError(content.saveError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <p className={styles.eyebrow}>{content.eyebrow}</p>
      <h1 id="choose-role-heading">{content.title}</h1>
      <p className={styles.lede}>{content.lede}</p>

      <div className={styles.cards} role="radiogroup" aria-labelledby="choose-role-heading">
        {content.options.map((option) => {
          const isSelected = selected === option.value;
          return (
            <label key={option.value} className={isSelected ? `${styles.card} ${styles.selected}` : styles.card}>
              <input
                className={styles.radio}
                type="radio"
                name="role"
                value={option.value}
                checked={isSelected}
                onChange={() => {
                  setSelected(option.value);
                  setError('');
                }}
              />
              <span className={styles.cardTitle}>{option.title}</span>
              <span className={styles.cardBody}>{option.description}</span>
            </label>
          );
        })}
      </div>

      {error ? <Alert variant="error" className={styles.alert}>{error}</Alert> : null}

      <button type="submit" className={styles.submit} disabled={submitting}>
        {submitting ? content.submitting : content.submit}
      </button>
    </form>
  );
}
