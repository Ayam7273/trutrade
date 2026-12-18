import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { ROLE_EXEMPT_PATHS } from '../../lib/profile';

/**
 * Sends a signed-in user whose account has no type yet (buyer or seller) to
 * /welcome to choose one, from any page except sign-in and policy pages.
 * Without a type they cannot reach the dashboard or keep a cart.
 */
export default function RoleGate() {
  const { session, profile, loading } = useAuth();
  const { pathname } = useLocation();

  const needsRole = !loading && session && profile && !profile.role;
  if (needsRole && !ROLE_EXEMPT_PATHS.includes(pathname)) {
    return <Navigate to="/welcome" replace />;
  }
  return <Outlet />;
}
