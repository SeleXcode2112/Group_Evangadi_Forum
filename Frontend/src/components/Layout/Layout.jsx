import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import Navbar from '../Navbar/Navbar.jsx';
import Sidebar from '../Sidebar/Sidebar.jsx';
import { setAppMainTarget } from './appMainSlot.js';
import styles from './Layout.module.css';

/**
 * Authenticated shell: collapsible sidebar + scrollable main column + footer.
 * Add new `pathname` branches below when you introduce more protected routes.
 */
export default function Layout() {
  const location = useLocation();
  const { user, logout, updateUser } = useAuth();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [mobileSidebarPath, setMobileSidebarPath] = useState(null);
  const isMobileSidebarOpen = mobileSidebarPath === location.pathname;

  // Toggle between full sidebar and icon-only rail
  const toggleSidebar = () => setIsSidebarCollapsed((prev) => !prev);

  /** Navbar title: keep in sync with routes in `App.jsx`. */
  const getTitle = () => {
    const path = location.pathname;
    if (path === '/dashboard') return 'Home';
    if (path === '/my-questions') return 'Your topics';
    if (path === '/saved-questions') return 'Saved threads';
    if (path === '/questions/ask') return 'Ask a question';
    if (path === '/questions/published') return 'Forum';
    if (path.startsWith('/question')) return 'Discussion';
    if (path.startsWith('/members/')) return 'Member profile';
    if (path === '/rag-documents') return 'Knowledge base';
    if (path === '/admin') return 'Admin';
    return 'Forum';
  };

  /** One-line context under the title (helps students orient on each screen). */
  const getSubtitle = () => {
    const path = location.pathname;
    if (path === '/dashboard')
      return 'Browse the feed, search by keyword, or run AI similarity search.';
    if (path === '/my-questions')
      return 'Questions you have posted. Open any thread to read replies or edit context.';
    if (path === '/saved-questions')
      return 'Bookmarked Q&As saved for quick exam and interview review.';
    if (path === '/questions/ask')
      return 'A clear title and reproducible steps get faster, more accurate answers.';
    if (path === '/questions/published') return '';
    if (path.startsWith('/question'))
      return 'Read the thread, review related topics, and reply with markdown if you can help.';
    if (path.startsWith('/members/'))
      return 'Cohort contributions, accepted solutions, active topics, and recent discussions.';
    if (path === '/rag-documents')
      return 'Private PDF library: reader, semantic search, and AI answers with citations per document.';
    if (path === '/admin')
      return 'Community health, member management and content moderation.';
    return '';
  };

  return (
    <div className={styles.layout}>
      <Sidebar
        isSidebarCollapsed={isSidebarCollapsed}
        onToggleSidebar={toggleSidebar}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarPath(null)}
      />
      <div
        className={`${styles.layout__content} ${
          isSidebarCollapsed ? styles['layout__content--collapsed'] : ''
        }`}
      >
        <Navbar
          title={getTitle()}
          subtitle={getSubtitle()}
          user={user}
          onLogout={logout}
          onUserUpdate={updateUser}
          onOpenMobileMenu={() => setMobileSidebarPath(location.pathname)}
        />
        <main
          id="app-main-content"
          ref={setAppMainTarget}
          className={styles.layout__main}
        >
          <div className={styles.layout__mainInner}>
            <Outlet />
          </div>
        </main>

        <footer className={styles.layout__footer}>
          <div className={styles['layout__footer-content']}>
            <div className={styles['layout__footer-branding']}>
              <h4 className={styles['layout__footer-title']}>Evangadi Forum</h4>
              <p className={styles['layout__footer-tagline']}>
                A practice space for technical Q&A, peer feedback, and
                AI-assisted search, built for Evangadi learners and mentors.
              </p>
              <p className={styles['layout__footer-copyright']}>
                © 2026 Evangadi Forum. For educational use.
              </p>
            </div>
            <nav className={styles['layout__footer-nav']}>
              <a href='#' className={styles['layout__footer-link']}>
                About
              </a>
              <a href='#' className={styles['layout__footer-link']}>
                Privacy
              </a>
              <a href='#' className={styles['layout__footer-link']}>
                Terms
              </a>
              <a href='#' className={styles['layout__footer-link']}>
                Contact
              </a>
            </nav>
          </div>
        </footer>
      </div>
    </div>
  );
}
