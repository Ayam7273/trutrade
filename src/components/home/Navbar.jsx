import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { navContent } from '../../data/homeContent';
import { homeForRole } from '../../lib/profile';
import { signOut } from '../../lib/supabaseAuth';
import styles from './Navbar.module.css';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { session, profile, loading } = useAuth();
  const signedIn = !loading && !!session;

  const accountLink = profile?.role
    ? { to: homeForRole(profile.role), label: profile.role === 'seller' ? navContent.dashboard : navContent.marketplace }
    : { to: '/welcome', label: navContent.finishSetup };

  async function handleSignOut() {
    setOpen(false);
    try {
      const { error } = await signOut();
      if (error) throw error;
      navigate('/login');
    } catch {
      window.alert(navContent.signOutError);
    }
  }

  function hrefFor(link) {
    if (pathname !== '/' && link.href.startsWith('#')) return `/${link.href}`;
    return link.href;
  }

  function classFor(link, base) {
    const href = hrefFor(link);
    const active = href === pathname;
    return active ? `${base} ${styles.active}` : base;
  }

  return (
    <>
    <div className={styles.spacer} aria-hidden="true" />
    <header className={styles.header}>
      <div className={styles.inner}>
        <a href="/" className={styles.logo}>
          <img src={navContent.logoSrc} alt={navContent.logoAlt} />
        </a>

        <nav className={styles.desktopNav} aria-label="Primary">
          {navContent.links.map((link) => {
            const href = hrefFor(link);
            const className = classFor(link, styles.navLink);
            if (href.startsWith('/') && !href.includes('#')) {
              return (
                <Link key={link.label} to={href} className={className}>
                  {link.label}
                </Link>
              );
            }
            return (
              <a key={link.label} href={href} className={className}>
                {link.label}
              </a>
            );
          })}
        </nav>

        <div className={styles.desktopActions}>
          {signedIn ? (
            <>
              <button type="button" className={`${styles.login} ${styles.textButton}`} onClick={handleSignOut}>
                {navContent.signOut}
              </button>
              <Link to={accountLink.to} className={styles.signup}>
                {accountLink.label}
              </Link>
            </>
          ) : (
            <>
              <Link to="/login" className={styles.login}>
                {navContent.login}
              </Link>
              <Link to="/signup" className={styles.signup}>
                {navContent.signup}
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className={styles.menuBtn}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {open ? (
        <nav id="mobile-nav" className={styles.mobileNav} aria-label="Mobile">
          {navContent.links.map((link) => {
            const href = hrefFor(link);
            const className = classFor(link, styles.mobileLink);
            if (href.startsWith('/') && !href.includes('#')) {
              return (
                <Link
                  key={link.label}
                  to={href}
                  className={className}
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </Link>
              );
            }
            return (
              <a
                key={link.label}
                href={href}
                className={className}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </a>
            );
          })}
          {signedIn ? (
            <>
              <button type="button" className={`${styles.mobileLink} ${styles.textButton}`} onClick={handleSignOut}>
                {navContent.signOut}
              </button>
              <Link to={accountLink.to} className={styles.mobileSignup} onClick={() => setOpen(false)}>
                {accountLink.label}
              </Link>
            </>
          ) : (
            <>
              <Link to="/login" className={styles.mobileLink} onClick={() => setOpen(false)}>
                {navContent.login}
              </Link>
              <Link to="/signup" className={styles.mobileSignup} onClick={() => setOpen(false)}>
                {navContent.signup}
              </Link>
            </>
          )}
        </nav>
      ) : null}
    </header>
    </>
  );
}
