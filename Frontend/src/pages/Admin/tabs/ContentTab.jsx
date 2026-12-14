/**
 * Content tab: browse every question / answer and remove what breaks the
 * community rules. Each removal asks for an optional reason that is stored
 * in the audit log.
 */
import { useCallback, useState } from "react";
import { CheckCircle2, Search, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import {
  adminService,
  getAdminErrorMessage,
} from "../../../services/admin/admin.service.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Pager,
} from "../AdminUI.jsx";
import { cx, formatDate, fullName } from "../adminUtils.js";
import { useAdminData, useDebouncedValue } from "../useAdminData.js";
import { getMemberProfileLinkProps } from "../../../lib/utils.js";
import styles from "../Admin.module.css";

const VIEWS = [
  { value: "questions", label: "Questions" },
  { value: "answers", label: "Answers" },
];

export default function ContentTab({ notify, confirm }) {
  const [view, setView] = useState("questions");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebouncedValue(search);

  const fetchContent = useCallback(async () => {
    const params = { search: debouncedSearch || undefined, page, limit: 10 };
    const data =
      view === "questions"
        ? await adminService.listQuestions(params)
        : await adminService.listAnswers(params);
    // Tag the result so rows from the other view are never rendered.
    return { view, ...data };
  }, [debouncedSearch, page, view]);
  const {
    data: result,
    error,
    loading,
    reload: load,
  } = useAdminData(fetchContent, "Could not load content.");

  const changeView = (value) => {
    setView(value);
    setPage(1);
  };
  const changeSearch = (value) => {
    setSearch(value);
    setPage(1);
  };

  /** After a delete, reload (stepping back a page if this one is now empty). */
  const afterDelete = () => {
    if (result?.data?.length === 1 && page > 1) {
      setPage(page - 1);
    } else {
      load();
    }
  };

  const askDeleteQuestion = (question) =>
    confirm({
      title: "Remove this question?",
      message: `“${question.title}” and all of its ${question.answerCount} answer(s) will be permanently deleted.`,
      confirmLabel: "Remove question",
      askReason: true,
      onConfirm: async (reason) => {
        try {
          await adminService.deleteQuestion(question.id, reason);
          notify("Question removed.");
          afterDelete();
        } catch (err) {
          notify(getAdminErrorMessage(err, "Could not remove question."), "error");
          throw err;
        }
      },
    });

  const askDeleteAnswer = (answer) =>
    confirm({
      title: "Remove this answer?",
      message: `The answer by ${fullName(answer.author)} on “${answer.question.title}” will be permanently deleted.`,
      confirmLabel: "Remove answer",
      askReason: true,
      onConfirm: async (reason) => {
        try {
          await adminService.deleteAnswer(answer.id, reason);
          notify("Answer removed.");
          afterDelete();
        } catch (err) {
          notify(getAdminErrorMessage(err, "Could not remove answer."), "error");
          throw err;
        }
      },
    });

  // Ignore rows from the other view while its request is still loading.
  const rows = result?.view === view ? result.data : [];
  const showLoading = loading && result?.view !== view;

  return (
    <section className={styles.card}>
      <div className={styles.cardHeader}>
        <div>
          <h2 className={styles.cardTitle}>Content moderation</h2>
          <p className={styles.cardSubtitle}>
            Review recent posts and remove spam or rule-breaking content.
          </p>
        </div>
        <div className={styles.toolbar}>
          <div className={styles.segmented} role="group" aria-label="Content type">
            {VIEWS.map((v) => (
              <button
                key={v.value}
                type="button"
                className={cx(styles.segment, view === v.value && styles.segmentActive)}
                onClick={() => changeView(v.value)}
                aria-pressed={view === v.value}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className={styles.search}>
            <Search size={16} className={styles.searchIcon} aria-hidden />
            <input
              type="search"
              className={styles.input}
              placeholder={view === "questions" ? "Search title, content or author" : "Search answer, question or author"}
              value={search}
              onChange={(e) => changeSearch(e.target.value)}
              aria-label={`Search ${view}`}
              maxLength={100}
            />
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : showLoading || (loading && !result) ? (
        <LoadingState label={`Loading ${view}…`} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={`No ${view} found`}
          message={debouncedSearch ? "Try a different search." : "Nothing has been posted yet."}
        />
      ) : view === "questions" ? (
        <div className={styles.tableWrap} aria-busy={loading}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Question</th>
                <th className={styles.hideSm}>Author</th>
                <th className={cx(styles.numeric, styles.hideSm)}>Answers</th>
                <th className={styles.hideSm}>Posted</th>
                <th className={styles.numeric}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((q) => (
                <tr key={q.id}>
                  <td>
                    <Link to={`/question/${q.questionHash}`} className={styles.cellTitle}>
                      {q.title}
                    </Link>
                  </td>
                  <td className={styles.hideSm}>
                    <Link {...getMemberProfileLinkProps(q.author.id)} className={styles.cellTitle}>
                      {fullName(q.author)}
                    </Link>
                  </td>
                  <td className={cx(styles.numeric, styles.hideSm)}>{q.answerCount}</td>
                  <td className={cx(styles.cellMuted, styles.hideSm)}>{formatDate(q.createdAt)}</td>
                  <td>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={cx(styles.button, styles.buttonDanger)}
                        onClick={() => askDeleteQuestion(q)}
                        aria-label={`Remove question ${q.title}`}
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={styles.tableWrap} aria-busy={loading}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Answer</th>
                <th className={styles.hideSm}>On question</th>
                <th className={styles.hideSm}>Author</th>
                <th className={styles.hideSm}>Posted</th>
                <th className={styles.numeric}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>
                    <p className={styles.cellExcerpt}>
                      {a.isAccepted && (
                        <CheckCircle2
                          size={14}
                          color="#059669"
                          aria-label="Accepted answer"
                          style={{ verticalAlign: "-2px", marginRight: 6 }}
                        />
                      )}
                      {a.excerpt}
                    </p>
                  </td>
                  <td className={styles.hideSm}>
                    <Link to={`/question/${a.question.questionHash}`} className={styles.cellTitle}>
                      {a.question.title}
                    </Link>
                  </td>
                  <td className={styles.hideSm}>
                    <Link {...getMemberProfileLinkProps(a.author.id)} className={styles.cellTitle}>
                      {fullName(a.author)}
                    </Link>
                  </td>
                  <td className={cx(styles.cellMuted, styles.hideSm)}>{formatDate(a.createdAt)}</td>
                  <td>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={cx(styles.button, styles.buttonDanger)}
                        onClick={() => askDeleteAnswer(a)}
                        aria-label="Remove answer"
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pager
        meta={result?.view === view ? result.meta : null}
        onPageChange={setPage}
        disabled={loading}
      />
    </section>
  );
}
