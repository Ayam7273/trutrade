import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { homeForRole } from '../../lib/profile';

/** Sends a signed-in user to their home: sellers to the dashboard, buyers to the marketplace. */
export default function HomeRedirect() {
  const { profile } = useAuth();
  return <Navigate to={homeForRole(profile?.role)} replace />;
}
