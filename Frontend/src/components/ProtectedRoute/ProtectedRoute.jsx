import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import ForumLoader from '../ForumLoader/ForumLoader.jsx';

/**
 * Wraps protected pages and redirects unauthenticated users to the login page,
 * preserving the original URL for post-login redirection.
 */
export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  // Session restore: show the theme-adaptive loader without covering shared shell.
  if (loading) {
    return (
      <ForumLoader
        variant='content'
        label='Checking your session...'
      />
    );
  }

  // Redirect to /auth if not authenticated, preserving the original URL
  if (!isAuthenticated) {
    return <Navigate to='/auth' state={{ from: location }} replace />;
  }

  // Render children if authenticated
  return children;
}
