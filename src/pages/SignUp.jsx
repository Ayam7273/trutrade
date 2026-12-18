import { Navigate } from 'react-router-dom';
import AuthLayout from '../components/auth/AuthLayout.jsx';
import SignUpForm from '../components/auth/SignUpForm.jsx';
import { useAuth } from '../contexts/AuthContext';
import { homeForRole } from '../lib/profile';

export default function SignUp() {
  const { session, profile, loading } = useAuth();
  if (!loading && session) {
    return <Navigate to={profile?.role ? homeForRole(profile.role) : '/welcome'} replace />;
  }

  return (
    <AuthLayout>
      <SignUpForm />
    </AuthLayout>
  );
}
