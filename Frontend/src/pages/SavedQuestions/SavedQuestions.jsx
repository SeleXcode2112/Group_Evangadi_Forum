import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bookmark, CheckCircle2, MessageSquare, Search, Trash2 } from "lucide-react";
import { questionService } from "../../services/questions/question.service";
import { timeAgo, navigateToMemberProfile } from "../../lib/utils";
import ForumLoader from "../../components/ForumLoader/ForumLoader.jsx";
import Pagination from "../../components/Pagination/Pagination";
import styles from "./SavedQuestions.module.css";

// Convert rich-text HTML into a plain text snippet for previewing
function getPlainSnippet(html = "") {
  if (typeof html !== "string") return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

export default function SavedQuestions() {
  const navigate = useNavigate();
  const [savedQuestions, setSavedQuestions] = useState([]);
  const [filterText, setFilterText] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  // Load bookmarked questions when the page opens
  useEffect(() => {
    let isMounted = true;

    async function loadSaved() {
      try {
        setIsLoading(true);
        setError("");
        const list = await questionService.getSavedQuestions();
        if (isMounted) setSavedQuestions(Array.isArray(list) ? list : []);
      } catch (err) {
        console.error("Failed to fetch saved questions:", err);
        if (isMounted) setError("Could not load your saved threads.");
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadSaved();
    return () => {
      isMounted = false;
    };
  }, []);

  // Remove a question from the saved study library
  const handleRemoveBookmark = async (questionHash, event) => {
    event.preventDefault();
    event.stopPropagation();

    try {
      await questionService.toggleBookmark(questionHash);
      setSavedQuestions((prev) =>
        prev.filter((q) => (q.questionHash || q.id) !== questionHash),
      );
    } catch (err) {
      alert(
        err?.response?.data?.message ||
          err?.response?.data?.msg ||
          "Failed to remove bookmark.",
      );
    }
  };

  // Filter saved threads locally by title, snippet, or tag
  const normalizedFilter = filterText.trim().toLowerCase();
  const visibleQuestions = normalizedFilter
    ? savedQuestions.filter((q) => {
        const titleMatch = q.title?.toLowerCase().includes(normalizedFilter);
        const tagMatch =
          Array.isArray(q.tags) &&
          q.tags.some((t) => t.toLowerCase().includes(normalizedFilter));
        return titleMatch || tagMatch;
      })
    : savedQuestions;

  const totalQuestions = visibleQuestions.length;
  const totalPages = Math.ceil(totalQuestions / itemsPerPage);
  const effectivePage =
    totalPages > 0 ? Math.min(currentPage, totalPages) : 1;
  const startIndex = (effectivePage - 1) * itemsPerPage;
  const paginatedQuestions = visibleQuestions.slice(
    startIndex,
    startIndex + itemsPerPage,
  );

  const handleItemsPerPageChange = (nextSize) => {
    setItemsPerPage(nextSize);
    setCurrentPage(1);
  };

  return (
    <div className={styles.page}>
      {/* Study Library Hero Header */}
      <section className={styles.heroCard}>
        <span className={styles.eyebrow}>STUDY LIBRARY</span>
        <div className={styles.heroTop}>
          <div>
            <h1 className={styles.heroTitle}>Saved Threads</h1>
            <p className={styles.heroSubtitle}>
              Your personal collection of helpful Q&As for quick exam and
              interview review.
            </p>
          </div>
          <Link to="/dashboard" className={styles.browseBtn}>
            <Bookmark size={16} />
            <span>Browse Forum</span>
          </Link>
        </div>

        {/* Quick local search bar inside saved threads */}
        {savedQuestions.length > 0 && (
          <div className={styles.searchWrap}>
            <Search size={15} className={styles.searchIcon} />
            <input
              type="text"
              value={filterText}
              onChange={(e) => {
                setFilterText(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Filter saved threads by title or tag..."
              className={styles.searchInput}
            />
          </div>
        )}
      </section>

      {/* Main Content Card */}
      <section className={styles.listCard}>
        {isLoading ? (
          <ForumLoader
            variant="content"
            label="Loading your saved threads..."
          />
        ) : error ? (
          <p className={styles.errorText}>{error}</p>
        ) : savedQuestions.length === 0 ? (
          <div className={styles.emptyState}>
            <Bookmark size={32} className={styles.emptyIcon} />
            <h3>No saved threads yet</h3>
            <p>
              Bookmark useful questions from the Home feed or any thread page to
              build your personal study list.
            </p>
            <Link to="/dashboard" className={styles.emptyAction}>
              Explore Questions
            </Link>
          </div>
        ) : visibleQuestions.length === 0 ? (
          <p className={styles.statusText}>
            No saved threads match "{filterText}".
          </p>
        ) : (
          <>
            <div className={styles.list}>
              {paginatedQuestions.map((question) => {
                const hash = question.questionHash || question.id;
                const snippet = getPlainSnippet(question.content);

                return (
                  <Link
                    key={hash}
                    to={`/questions/${hash}`}
                    className={styles.itemCard}
                  >
                    <div className={styles.itemMain}>
                      <div className={styles.itemHeader}>
                        <h3 className={styles.itemTitle}>{question.title}</h3>
                        {question.hasAcceptedAnswer && (
                          <span className={styles.solvedBadge}>
                            <CheckCircle2 size={12} />
                            Solved
                          </span>
                        )}
                      </div>

                      {snippet && (
                        <p className={styles.itemSnippet}>
                          {snippet.length > 160
                            ? `${snippet.slice(0, 160)}...`
                            : snippet}
                        </p>
                      )}

                      <div className={styles.itemMeta}>
                        <span>
                          By{" "}
                          {question.author?.id ? (
                            <button
                              type="button"
                              className={styles.authorBtn}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                navigateToMemberProfile(navigate, question.author.id);
                              }}
                              title={`View ${question.author?.fullName || "member"}'s profile`}
                            >
                              {question.author?.fullName || "Learner"}
                            </button>
                          ) : (
                            <strong>{question.author?.fullName || "Learner"}</strong>
                          )}
                        </span>
                        <span className={styles.metaStat}>
                          <MessageSquare size={13} />
                          {question.answerCount || 0} answers
                        </span>
                        {question.savedAt && (
                          <span>Saved {timeAgo(question.savedAt)}</span>
                        )}
                      </div>
                    </div>

                    {/* Unsave button */}
                    <button
                      type="button"
                      onClick={(e) => handleRemoveBookmark(hash, e)}
                      className={styles.removeBtn}
                      title="Remove from Saved Threads"
                    >
                      <Trash2 size={14} />
                      <span>Remove</span>
                    </button>
                  </Link>
                );
              })}
            </div>

            <Pagination
              currentPage={effectivePage}
              totalPages={totalPages}
              totalItems={totalQuestions}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={handleItemsPerPageChange}
              ariaLabel="Saved threads pagination"
            />
          </>
        )}
      </section>
    </div>
  );
}
