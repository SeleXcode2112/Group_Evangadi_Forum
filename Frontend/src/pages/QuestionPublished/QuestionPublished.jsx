import { Link, Navigate, useLocation } from "react-router-dom";
import { CircleCheck } from "lucide-react";

import styles from "./QuestionPublished.module.css";
import ui from "../../styles/pageStates.module.css";
import btn from "../../styles/button.module.css";

/**
 * Confirmation screen displayed after a question is successfully published.
 * Reproduces the "Thread published" layout with navigation to the dashboard,
 * the newly created question thread, or a fresh question form.
 */
export default function QuestionPublished() {
  const location = useLocation();
  const questionHash = location.state?.questionHash;

  if (!questionHash) {
    return <Navigate to="/questions/ask" replace />;
  }

  return (
    <div className={`${ui.pageStack} ${styles.publishedPage}`}>
      <section className={styles.intro}>
        <span className={ui.eyebrow}>Ask the cohort</span>
        <h1>Publish to the forum</h1>
        <p>
          Public threads help the whole cohort. Write as if a classmate will
          debug your issue tomorrow. They only know what you put on the page.
        </p>
      </section>

      <section
        className={`${ui.panel} ${styles.successCard}`}
        aria-live="polite"
      >
        <div className={styles.iconBadge} aria-hidden="true">
          <CircleCheck size={32} strokeWidth={2} />
        </div>

        <h2 className={styles.heading}>Thread published</h2>

        <p className={styles.description}>
          Your post is indexed for keyword search and embedding-based
          similarity. Share the link in study groups, or stay on the thread to
          answer follow-up questions from peers.
        </p>

        <div className={btn.questionSuccessActions}>
          <Link to="/dashboard" className={btn.textButton}>
            Back to Dashboard
          </Link>
          <Link to={`/questions/${questionHash}`} className={btn.primaryButton}>
            View Question
          </Link>
          <Link to="/questions/ask" className={btn.secondaryButton}>
            Ask Another
          </Link>
        </div>
      </section>
    </div>
  );
}
