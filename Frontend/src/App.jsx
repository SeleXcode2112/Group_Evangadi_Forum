/**
 * Route map: public pages live outside `Layout`; forum tools use `Layout` + `ProtectedRoute`.
 * Add new `<Route>` entries here, then wire navigation in `Sidebar.jsx` and
 * `Layout.jsx` (`getTitle` / `getSubtitle`) so the shell stays in sync.
 */
import React from "react";
import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import Layout from "./components/Layout/Layout";
import ProtectedRoute from "./components/ProtectedRoute/ProtectedRoute";
import Auth from "./pages/Auth/Auth";
import ResetPassword from "./pages/ResetPassword/ResetPassword";
import Dashboard from "./pages/Dashboard/Dashboard";
import Landing from "./pages/Landing/Landing";
import PostQuestion from "./pages/PostQuestion/PostQuestion.jsx";
import QuestionPublished from "./pages/QuestionPublished/QuestionPublished.jsx";
import QuestionDetail from "./pages/QuestionDetail/QuestionDetail";
import MyQuestions from "./pages/MyQuestions/MyQuestions";
import SavedQuestions from "./pages/SavedQuestions/SavedQuestions";
import MemberProfile from "./pages/MemberProfile/MemberProfile";
// import RagDocuments from "./pages/RagDocuments/RagDocuments";
import AdminRoute from "./components/AdminRoute/AdminRoute";
import Admin from "./pages/Admin/Admin";
import RagDocuments from "./pages/RagDocuments/RagDocuments";
import InfoPage from "./pages/InfoPage/InfoPage";
import AppStatusOverlay from "./components/AppStatusOverlay/AppStatusOverlay";

function OptionalLayout() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Layout /> : <Outlet />;
}

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AppStatusOverlay />
        <AuthProvider>
          <Routes>
          {/* Public routes */}
          <Route path="/" element={<Landing />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Public informational pages (use Layout shell when signed in) */}
          <Route element={<OptionalLayout />}>
            <Route path="/about" element={<InfoPage page="about" />} />
            <Route path="/privacy" element={<InfoPage page="privacy" />} />
            <Route path="/terms" element={<InfoPage page="terms" />} />
            <Route path="/contact" element={<InfoPage page="contact" />} />
          </Route>

          {/* Protected routes with Layout */}
          <Route element={<Layout />}>
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/questions/ask"
              element={
                <ProtectedRoute>
                  <PostQuestion />
                </ProtectedRoute>
              }
            />
            <Route
              path="/questions/published"
              element={
                <ProtectedRoute>
                  <QuestionPublished />
                </ProtectedRoute>
              }
            />
            {/* TASK: T-21 - My Questions Page (Authenticated User's Topics) */}
            <Route
              path="/my-questions"
              element={
                <ProtectedRoute>
                  <MyQuestions />
                </ProtectedRoute>
              }
            />
            {/* Saved / Bookmarked Questions Library */}
            <Route
              path="/saved-questions"
              element={
                <ProtectedRoute>
                  <SavedQuestions />
                </ProtectedRoute>
              }
            />
            {/* Public Member Activity & Contribution Profile */}
            <Route
              path="/members/:userId"
              element={
                <ProtectedRoute>
                  <MemberProfile />
                </ProtectedRoute>
              }
            />
            {/* Question Detail Route */}
            <Route
              path="/questions/:questionHash"
              element={
                <ProtectedRoute>
                  <QuestionDetail />
                </ProtectedRoute>
              }
            />
            <Route
              path="/question/:questionHash"
              element={
                <ProtectedRoute>
                  <QuestionDetail />
                </ProtectedRoute>
              }
            />

            {/* TASK: T-22 - Upload & Process RAG Document */}
            <Route
              path="/rag-documents"
              element={
                <ProtectedRoute>
                  <RagDocuments />
                </ProtectedRoute>
              }
            />

            {/* Admin Console: moderators and super admins only */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <AdminRoute>
                    <Admin />
                  </AdminRoute>
                </ProtectedRoute>
              }
            />
          </Route>

          {/* Catch-all redirect */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
