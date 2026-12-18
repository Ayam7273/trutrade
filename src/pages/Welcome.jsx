import { Navigate } from 'react-router-dom';
import AuthLayout from '../components/auth/AuthLayout.jsx';
import ChooseRoleForm from '../components/auth/ChooseRoleForm.jsx';
import { useAuth } from '../contexts/AuthContext';
import { homeForRole } from '../lib/profile';

export default function Welcome() {
  const { profile } = useAuth();
  if (profile?.role) return <Navigate to={homeForRole(profile.role)} replace />;

  return (
    <AuthLayout>
      <ChooseRoleForm />
    </AuthLayout>
  );
}
