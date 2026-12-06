import { Navigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { isStaff } from "../../services/admin/admin.service.js";

/**
 * Lets only moderators and super admins see admin pages.
 * Use inside <ProtectedRoute> (which handles "not logged in" + loading).
 * This only hides the UI — the backend checks the role on every request.
 */
export default function AdminRoute({ children }) {
  const { user } = useAuth();

  if (!isStaff(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
