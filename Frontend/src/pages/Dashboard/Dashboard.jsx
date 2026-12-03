/**
 * Dashboard page displaying the question feed, forum metrics, and search tools.
 * Supports keyword and AI semantic search.
 */

import { useState, useEffect, useMemo, useCallback } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  SquarePen,
  BarChart2,
  BookOpen,
  Eye,
  Heart,
  MessageSquare,
  Search,
  Sparkles,
  Bookmark,
  Calendar,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";

import { useAuth } from "../../contexts/AuthContext";
import { questionService } from "../../services/questions/question.service";
import { timeAgo, isAuthoredByUser } from "../../lib/utils";
import pageStates from "../../styles/pageStates.module.css";
import styles from "./Dashboard.module.css";

import Pagination from "../../components/Pagination/Pagination";
import RichTextContent from "../../components/RichTextContent/RichTextContent.jsx";

/**
 * Extracts author initials for the avatar fallback.
 */
function getInitials(author) {
  if (!author) return "U";

  const first = author.firstName?.trim()?.[0] || "";
  const last = author.lastName?.trim()?.[0] || "";

  if (first || last) {
    return `${first}${last}`.toUpperCase();
  }

  return (author.fullName?.trim()?.[0] || "U").toUpperCase();
}

/**
 * Reusable circular author avatar.
 * Displays initials when the image is missing or fails to load.
 */
function AuthorAvatar({ author, mine }) {
  const avatarUrl = author?.avatar?.trim() || "";
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [avatarUrl]);

  return (
    <div
      className={`${styles.avatar} ${mine ? styles.avatarMine : ""}`}
      aria-label={`${author?.firstName || "User"} profile picture`}
    >
      {avatarUrl && !imageFailed ? (
        <img
          src={avatarUrl}
          alt=""
          className={styles.avatarImage}
          onError={() => setImageFailed(true)}
        />
      ) : (
        getInitials(author)
      )}
    </div>
  );
}

/**
 * Converts a YYYY-MM-DD date string into an inclusive local-timezone ISO boundary
 * ("start" = 00:00:00.000, "end" = 23:59:59.999) so server queries never drop
 * boundary posts due to UTC vs local timezone offsets.
 */
function toLocalDayBoundaryIso(dateStr, boundary = "start") {
  if (!dateStr || typeof dateStr !== "string") return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return undefined;
  const [, year, month, day] = match.map(Number);
  const dt =
    boundary === "end"
      ? new Date(year, month - 1, day, 23, 59, 59, 999)
      : new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return undefined;
  }
  return dt.toISOString();
}

const FEED_FILTERS = [
  { key: "all", label: "Questions", paramValue: null },
  { key: "replied", label: "Replies", paramValue: "replied" },
  { key: "unanswered", label: "Unanswered", paramValue: "unanswered" },
  { key: "yours", label: "Yours", paramValue: "yours" },
];

const VALID_FEED_FILTERS = new Set(["replied", "unanswered", "yours"]);

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL search query parameters
  const urlKeyword = searchParams.get("q")?.trim() || "";
  const urlSemantic = searchParams.get("semantic")?.trim() || "";
  const urlStartDate = searchParams.get("start")?.trim() || "";
  const urlEndDate = searchParams.get("end")?.trim() || "";
  const rawType = searchParams.get("type")?.trim().toLowerCase() || "";
  const activeFilter = VALID_FEED_FILTERS.has(rawType) ? rawType : "all";

  // State management
  const [questions, setQuestions] = useState([]);
  const [searchQuery, setSearchQuery] = useState(
    urlSemantic || urlKeyword || "",
  );
  const [searchMode, setSearchMode] = useState(
    urlSemantic ? "semantic" : "keyword",
  );
  const [startDateInput, setStartDateInput] = useState(urlStartDate);
  const [endDateInput, setEndDateInput] = useState(urlEndDate);
  const [isDateFilterOpen, setIsDateFilterOpen] = useState(
    Boolean(urlStartDate || urlEndDate),
  );
  const [dateError, setDateError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  // Track bookmarked question hashes for the current user
  const [savedHashes, setSavedHashes] = useState(() => new Set());
  const questionsPerPage = 5;

  // Filter questions by the selected stat card category
  const filteredQuestions = useMemo(() => {
    if (activeFilter === "replied") {
      return questions.filter((q) => (Number(q.answerCount) || 0) > 0);
    }
    if (activeFilter === "unanswered") {
      return questions.filter((q) => (Number(q.answerCount) || 0) === 0);
    }
    if (activeFilter === "yours") {
      return questions.filter((q) => isAuthoredByUser(q, user));
    }
    return questions;
  }, [questions, activeFilter, user]);

  const totalQuestions = filteredQuestions.length;
  const totalPages = Math.ceil(totalQuestions / questionsPerPage);
  const effectivePage = totalPages > 0 ? Math.min(currentPage, totalPages) : 1;
  const startIndex = (effectivePage - 1) * questionsPerPage;

  const paginatedQuestions = filteredQuestions.slice(
    startIndex,
    startIndex + questionsPerPage,
  );

  // Welcome greeting
  const firstName = user?.firstName?.trim();
  const welcomeLine = firstName
    ? `Good to see you, ${firstName}.`
    : "Welcome to the forum.";

  // Synchronize search and date state with URL parameters
  useEffect(() => {
    if (urlSemantic) {
      setSearchQuery(urlSemantic);
      setSearchMode("semantic");
    } else if (urlKeyword) {
      setSearchQuery(urlKeyword);
      setSearchMode("keyword");
    } else {
      setSearchQuery("");
    }
  }, [urlKeyword, urlSemantic]);

  useEffect(() => {
    setStartDateInput(urlStartDate);
    setEndDateInput(urlEndDate);
    setDateError("");
  }, [urlStartDate, urlEndDate]);

  // Fetch questions
  const fetchQuestions = useCallback(
    async (query, mode, startStr = "", endStr = "") => {
      setIsLoading(true);
      setError(null);

      try {
        let data = [];
        const trimmedQuery = query?.trim() || "";
        const startIso = toLocalDayBoundaryIso(startStr, "start");
        const endIso = toLocalDayBoundaryIso(endStr, "end");
        const hasDates = Boolean(startIso || endIso);

        if (trimmedQuery) {
          if (mode === "semantic") {
            if (typeof questionService.searchSemantic === "function") {
              data = await questionService.searchSemantic(trimmedQuery);
            } else {
              data = await questionService.searchQuestionsSemantic(trimmedQuery);
            }

            if (hasDates && Array.isArray(data)) {
              const startMs = startIso ? Date.parse(startIso) : null;
              const endMs = endIso ? Date.parse(endIso) : null;
              data = data.filter((q) => {
                const createdMs = Date.parse(q.createdAt);
                if (Number.isNaN(createdMs)) return false;
                if (startMs !== null && createdMs < startMs) return false;
                if (endMs !== null && createdMs > endMs) return false;
                return true;
              });
            }
          } else if (!hasDates && typeof questionService.searchByKeyword === "function") {
            data = await questionService.searchByKeyword(trimmedQuery);
          } else {
            data = await questionService.getQuestions({
              search: trimmedQuery,
              ...(startIso ? { startDate: startIso } : {}),
              ...(endIso ? { endDate: endIso } : {}),
            });
          }
        } else if (hasDates) {
          data = await questionService.getQuestions({
            limit: 100,
            ...(startIso ? { startDate: startIso } : {}),
            ...(endIso ? { endDate: endIso } : {}),
          });
        } else {
          // Default feed: fetch newest questions
          data = await questionService.getAllQuestions(100);
        }

        setQuestions(Array.isArray(data) ? data : []);
        setCurrentPage(1);
      } catch (err) {
        console.error("Failed to load questions:", err);
        setError("Failed to load questions.");
        setQuestions([]);
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  // Fetch questions when URL search or date parameters change
  useEffect(() => {
    if (urlSemantic) {
      fetchQuestions(urlSemantic, "semantic", urlStartDate, urlEndDate);
    } else if (urlKeyword) {
      fetchQuestions(urlKeyword, "keyword", urlStartDate, urlEndDate);
    } else {
      fetchQuestions("", "keyword", urlStartDate, urlEndDate);
    }
  }, [urlKeyword, urlSemantic, urlStartDate, urlEndDate, fetchQuestions]);

  // Load saved question hashes so bookmark icons reflect current state
  useEffect(() => {
    if (!user || typeof questionService.getSavedQuestions !== "function") {
      return undefined;
    }
    let isMounted = true;

    questionService
      .getSavedQuestions()
      .then((list) => {
        if (!isMounted || !Array.isArray(list)) return;
        setSavedHashes(
          new Set(list.map((item) => item.questionHash || item.id)),
        );
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [user]);

  // Toggle bookmark state for a question card from the feed
  const handleToggleBookmark = async (questionHash, event) => {
    event.preventDefault();
    event.stopPropagation();

    const wasSaved = savedHashes.has(questionHash);
    setSavedHashes((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(questionHash);
      else next.add(questionHash);
      return next;
    });

    try {
      await questionService.toggleBookmark(questionHash);
    } catch {
      // Revert optimistic toggle if API fails
      setSavedHashes((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(questionHash);
        else next.delete(questionHash);
        return next;
      });
    }
  };

  // Select a feed category filter from the snapshot stat cards
  const handleFeedFilterSelect = (nextFilter) => {
    const next = new URLSearchParams(searchParams);
    if (nextFilter === "all") {
      next.delete("type");
    } else {
      next.set("type", nextFilter);
    }
    setSearchParams(next);
    setCurrentPage(1);
  };

  // Search submission (preserves active date and feed type filters if any)
  const handleSearchSubmit = (e) => {
    e?.preventDefault();

    const trimmed = searchQuery.trim();
    const next = new URLSearchParams();

    if (trimmed) {
      if (searchMode === "semantic") {
        next.set("semantic", trimmed);
      } else {
        next.set("q", trimmed);
      }
    }

    if (urlStartDate) next.set("start", urlStartDate);
    if (urlEndDate) next.set("end", urlEndDate);
    if (activeFilter !== "all") next.set("type", activeFilter);

    setSearchParams(next);
  };

  // Search mode switcher
  const handleModeToggle = (mode) => {
    setSearchMode(mode);

    const trimmed = searchQuery.trim();

    if (trimmed) {
      const next = new URLSearchParams();
      if (mode === "semantic") {
        next.set("semantic", trimmed);
      } else {
        next.set("q", trimmed);
      }
      if (urlStartDate) next.set("start", urlStartDate);
      if (urlEndDate) next.set("end", urlEndDate);
      if (activeFilter !== "all") next.set("type", activeFilter);
      setSearchParams(next);
    }
  };

  // Apply inclusive date range filter
  const handleDateFilterApply = () => {
    if (startDateInput && endDateInput && startDateInput > endDateInput) {
      setDateError("Start date cannot be after end date.");
      return;
    }

    setDateError("");
    const next = new URLSearchParams(searchParams);

    if (startDateInput) next.set("start", startDateInput);
    else next.delete("start");

    if (endDateInput) next.set("end", endDateInput);
    else next.delete("end");

    setSearchParams(next);
  };

  // Clear date range filter and restore default feed
  const handleDateFilterReset = () => {
    setStartDateInput("");
    setEndDateInput("");
    setDateError("");

    const next = new URLSearchParams(searchParams);
    next.delete("start");
    next.delete("end");
    setSearchParams(next);
  };

  // Feed statistics
  const stats = useMemo(() => {
    const totalQuestions = questions.length;

    const repliedQuestions = questions.filter(
      (q) => (Number(q.answerCount) || 0) > 0,
    ).length;

    const totalReplies = questions.reduce(
      (sum, q) => sum + (Number(q.answerCount) || 0),
      0,
    );

    const unanswered = questions.filter(
      (q) => (Number(q.answerCount) || 0) === 0,
    ).length;

    const yours = questions.filter((q) => isAuthoredByUser(q, user)).length;

    return {
      totalQuestions,
      repliedQuestions,
      totalReplies,
      unanswered,
      yours,
    };
  }, [questions, user]);

  // Feed badge and empty-state messages
  const isSemanticActive = Boolean(
    urlSemantic || (searchQuery && searchMode === "semantic"),
  );

  const isKeywordActive = Boolean(
    urlKeyword || (searchQuery && searchMode === "keyword"),
  );

  const hasAppliedDateFilter = Boolean(urlStartDate || urlEndDate);
  const hasDateFilterInput = Boolean(startDateInput || endDateInput);

  const filterBadgeMap = {
    replied: "REPLIED QUESTIONS",
    unanswered: "UNANSWERED QUESTIONS",
    yours: "YOUR QUESTIONS",
  };

  const feedModeBadge = isSemanticActive
    ? "AI SEMANTIC SEARCH"
    : isKeywordActive
      ? "KEYWORD SEARCH"
      : hasAppliedDateFilter
        ? "DATE FILTER"
        : filterBadgeMap[activeFilter] || "NEWEST THREADS";

  const feedMetaByFilter = {
    all: {
      title: "Discussion feed",
      subtitle: "Your threads use a slim left accent in this list.",
    },
    replied: {
      title: "Replied questions",
      subtitle: "Showing threads that have at least one reply.",
    },
    unanswered: {
      title: "Unanswered questions",
      subtitle: "Showing threads that have not received any replies yet.",
    },
    yours: {
      title: "Your questions",
      subtitle: "Showing only questions you asked in this feed.",
    },
  };

  const { title: feedTitle, subtitle: feedSubtitle } =
    feedMetaByFilter[activeFilter] || feedMetaByFilter.all;

  const emptyMessageByFilter = {
    replied: "No replied questions found.",
    unanswered: "No unanswered questions found.",
    yours: "You haven't asked any questions in this feed yet.",
  };

  const emptyMessage =
    activeFilter !== "all" && questions.length > 0
      ? emptyMessageByFilter[activeFilter]
      : isSemanticActive
        ? `No semantic matches found for "${urlSemantic || searchQuery}".`
        : isKeywordActive
          ? `No questions matched "${urlKeyword || searchQuery}".`
          : hasAppliedDateFilter
            ? "No questions found within the selected date range."
            : emptyMessageByFilter[activeFilter] ||
              "No questions found. Be the first to ask!";

  const statValues = {
    all: stats.totalQuestions,
    replied: stats.repliedQuestions,
    unanswered: stats.unanswered,
    yours: stats.yours,
  };

  return (
    <div className={styles.dashboard}>
      {/* Header Area */}
      <section className={styles.heroCard}>
        <span className={styles.heroEyebrow}>FORUM HOME</span>

        <h1 className={styles.heroTitle}>{welcomeLine}</h1>

        <p className={styles.heroSubtitle}>
          Start a topic, revisit your own threads, or skim the live feed. Search
          questions by keywords or use our AI Semantic Search to discover
          concepts.
        </p>

        {/* Quick Navigation Cards */}
        <div className={styles.quickActions}>
          <Link to="/questions/ask" className={styles.actionCard}>
            <div className={styles.actionIcon}>
              <SquarePen size={18} />
            </div>

            <div className={styles.actionBody}>
              <h3 className={styles.actionTitle}>New question</h3>
              <p className={styles.actionDesc}>
                Share context, errors, and what you already tried
              </p>
            </div>
          </Link>

          <Link to="/my-questions" className={styles.actionCard}>
            <div className={styles.actionIcon}>
              <BarChart2 size={18} />
            </div>

            <div className={styles.actionBody}>
              <h3 className={styles.actionTitle}>Your topics</h3>
              <p className={styles.actionDesc}>
                Filtered list of threads you authored
              </p>
            </div>
          </Link>

          <Link to="/rag-documents" className={styles.actionCard}>
            <div className={styles.actionIcon}>
              <BookOpen size={18} />
            </div>

            <div className={styles.actionBody}>
              <h3 className={styles.actionTitle}>Knowledge base</h3>
              <p className={styles.actionDesc}>
                Course library, uploads, and retrieval-backed context
              </p>
            </div>
          </Link>

          <Link to="/saved-questions" className={styles.actionCard}>
            <div className={styles.actionIcon}>
              <Bookmark size={18} />
            </div>

            <div className={styles.actionBody}>
              <h3 className={styles.actionTitle}>Saved threads</h3>
              <p className={styles.actionDesc}>
                Bookmarked questions saved for quick study review
              </p>
            </div>
          </Link>
        </div>

        {/* Snapshot Statistics */}
        {isLoading ? (
          <p className={styles.statsCaption}>
            Loading snapshot for the list below...
          </p>
        ) : !error ? (
          <div className={styles.statsSection}>
            <p className={styles.statsCaption}>
              Figures below describe the newest threads in this feed (up to 100
              from the API). Click a card to filter the list below.
            </p>

            <div
              className={styles.statsGrid}
              role="group"
              aria-label="Filter discussion feed by question type"
            >
              {FEED_FILTERS.map((filterItem) => {
                const isSelected = activeFilter === filterItem.key;
                return (
                  <button
                    key={filterItem.key}
                    type="button"
                    onClick={() => handleFeedFilterSelect(filterItem.key)}
                    aria-pressed={isSelected}
                    className={`${styles.statBox} ${
                      isSelected ? styles.statBoxActive : ""
                    }`}
                  >
                    <span className={styles.statLabel}>{filterItem.label}</span>
                    <span className={styles.statValue}>
                      {statValues[filterItem.key]}
                    </span>
                    {filterItem.key === "replied" &&
                      stats.totalReplies > stats.repliedQuestions && (
                        <span className={styles.statHint}>
                          {stats.totalReplies} total answers
                        </span>
                      )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      {/* Discussion Feed */}
      <section className={styles.feedCard}>
        <div className={styles.feedHeader}>
          <div>
            <h2 className={styles.feedTitle}>{feedTitle}</h2>
            <p className={styles.feedSubtitle}>{feedSubtitle}</p>
          </div>

          <span className={styles.feedBadge}>{feedModeBadge}</span>
        </div>

        {/* Interactive Search Bar */}
        <form
          className={styles.searchBarContainer}
          onSubmit={handleSearchSubmit}
          style={{
            display: "flex",
            gap: "10px",
            marginBottom: "20px",
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              position: "relative",
              flex: "1",
              minWidth: "220px",
            }}
          >
            <input
              type="text"
              className={styles.searchInput}
              placeholder={
                searchMode === "semantic"
                  ? "Ask or search conceptually (AI Semantic Search)..."
                  : "Search questions by keyword..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                padding: "10px 14px 10px 36px",
                borderRadius: "8px",
                border: "1px solid #d1d5db",
                fontSize: "14px",
              }}
            />

            <Search
              size={16}
              style={{
                position: "absolute",
                left: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "#9ca3af",
              }}
            />
          </div>

          <div style={{ display: "flex", gap: "6px" }}>
            <button
              type="button"
              onClick={() => handleModeToggle("keyword")}
              style={{
                padding: "8px 14px",
                borderRadius: "6px",
                fontSize: "13px",
                fontWeight: "500",
                cursor: "pointer",
                border: "1px solid #d1d5db",
                background: searchMode === "keyword" ? "#1769aa" : "#ffffff",
                color: searchMode === "keyword" ? "#ffffff" : "#374151",
              }}
            >
              Keyword
            </button>

            <button
              type="button"
              onClick={() => handleModeToggle("semantic")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                padding: "8px 14px",
                borderRadius: "6px",
                fontSize: "13px",
                fontWeight: "500",
                cursor: "pointer",
                border: "1px solid #d1d5db",
                background: searchMode === "semantic" ? "#f97316" : "#ffffff",
                color: searchMode === "semantic" ? "#ffffff" : "#374151",
              }}
            >
              <Sparkles size={14} />
              AI Semantic
            </button>

            <button
              type="submit"
              style={{
                padding: "8px 18px",
                borderRadius: "6px",
                fontSize: "13px",
                fontWeight: "600",
                cursor: "pointer",
                border: "none",
                background: "#1f2937",
                color: "#ffffff",
              }}
            >
              Search
            </button>

            <button
              type="button"
              className={`${styles.filterToggleButton} ${
                isDateFilterOpen || hasAppliedDateFilter
                  ? styles.filterToggleButtonActive
                  : ""
              }`}
              onClick={() => setIsDateFilterOpen((prev) => !prev)}
              aria-expanded={isDateFilterOpen}
              aria-controls="home-date-filter-panel"
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>Filter</span>
            </button>
          </div>
        </form>

        {/* Collapsible Date Range Filter Panel */}
        {isDateFilterOpen && (
          <div
            id="home-date-filter-panel"
            className={styles.dateFilterSection}
            role="group"
            aria-label="Filter questions by creation date"
          >
            <div className={styles.dateFilterRow}>
              <div className={styles.dateInputsGroup}>
                <label
                  className={styles.dateInputWrap}
                  htmlFor="filter-start-date"
                >
                  <Calendar
                    size={15}
                    className={styles.dateIcon}
                    aria-hidden="true"
                  />
                  <input
                    id="filter-start-date"
                    type="date"
                    aria-label="Start date"
                    className={styles.dateInput}
                    value={startDateInput}
                    max={endDateInput || undefined}
                    onChange={(e) => {
                      setStartDateInput(e.target.value);
                      if (dateError) setDateError("");
                    }}
                  />
                </label>

                <span className={styles.dateSeparator} aria-hidden="true">
                  —
                </span>

                <label
                  className={styles.dateInputWrap}
                  htmlFor="filter-end-date"
                >
                  <Calendar
                    size={15}
                    className={styles.dateIcon}
                    aria-hidden="true"
                  />
                  <input
                    id="filter-end-date"
                    type="date"
                    aria-label="End date"
                    className={styles.dateInput}
                    value={endDateInput}
                    min={startDateInput || undefined}
                    onChange={(e) => {
                      setEndDateInput(e.target.value);
                      if (dateError) setDateError("");
                    }}
                  />
                </label>
              </div>

              <div className={styles.dateActionsGroup}>
                <button
                  type="button"
                  className={styles.dateSearchButton}
                  onClick={handleDateFilterApply}
                  aria-label="Apply date range filter"
                  title="Search by date range"
                >
                  <Search size={15} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className={styles.dateResetButton}
                  onClick={handleDateFilterReset}
                  disabled={!hasDateFilterInput && !hasAppliedDateFilter}
                  aria-label="Reset date range filter"
                  title="Reset date filter"
                >
                  <RotateCcw size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            {dateError && (
              <p className={styles.dateError} role="alert">
                {dateError}
              </p>
            )}
          </div>
        )}

        {/* Loading, Error, Empty and Question List States */}
        {isLoading ? (
          <div
            className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--loading"]}`}
          >
            Loading recent questions...
          </div>
        ) : error ? (
          <div
            className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--error"]}`}
          >
            {error}
          </div>
        ) : filteredQuestions.length === 0 ? (
          <div
            className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--empty"]}`}
          >
            {emptyMessage}
          </div>
        ) : (
          <div className={styles.questionList}>
            {paginatedQuestions.map((question) => {
              const mine = isAuthoredByUser(question, user);
              // questionHash must be the 16-char hex string; never fall back to
              // a numeric id — the backend validation would reject it with a 422.
              const targetHash = question.questionHash;

              // Skip rendering questions whose hash is missing to avoid broken links.
              if (!targetHash) return null;

              return (
                <Link
                  key={targetHash}
                  to={`/questions/${targetHash}`}
                  className={`${styles.questionRow} ${
                    mine ? styles.questionRowMine : ""
                  }`}
                >
                  {/* Author Avatar */}
                  {question.author?.id ? (
                    <button
                      type="button"
                      className={styles.authorAvatarBtn}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        navigate(`/members/${question.author.id}`);
                      }}
                      title={`View ${question.author?.fullName || "member"}'s profile`}
                      aria-label={`View ${question.author?.fullName || "member"}'s profile`}
                    >
                      <AuthorAvatar author={question.author} mine={mine} />
                    </button>
                  ) : (
                    <AuthorAvatar author={question.author} mine={mine} />
                  )}

                  {/* Question Content */}
                  <div className={styles.questionContent}>
                    <div className={styles.questionTop}>
                      <h3 className={styles.questionTitle}>{question.title}</h3>

                      <div className={styles.titleActions}>
                        {mine && <span className={styles.yoursBadge}>YOURS</span>}
                        <button
                          type="button"
                          onClick={(e) => handleToggleBookmark(targetHash, e)}
                          className={`${styles.bookmarkBtn} ${
                            savedHashes.has(targetHash)
                              ? styles.bookmarkBtnActive
                              : ""
                          }`}
                          title={
                            savedHashes.has(targetHash)
                              ? "Remove from Saved Threads"
                              : "Save thread for study review"
                          }
                          aria-label="Toggle bookmark"
                        >
                          <Bookmark
                            size={15}
                            fill={
                              savedHashes.has(targetHash)
                                ? "currentColor"
                                : "none"
                            }
                          />
                        </button>
                      </div>
                    </div>

                    <div className={styles.questionExcerpt}>
                      <RichTextContent content={question.content} />
                    </div>

                    <div className={styles.questionMeta}>
                      <span
                        className={styles.metaStat}
                        title="Unique views"
                        aria-label={`${question.viewCount ?? 0} views`}
                      >
                        <Eye size={13} aria-hidden="true" />
                        <span>{question.viewCount ?? 0}</span>
                      </span>

                      <span className={styles.metaDot} aria-hidden="true">
                        •
                      </span>

                      <span
                        className={styles.metaReplies}
                        title="Answers"
                        aria-label={`${question.answerCount ?? 0} answers`}
                      >
                        <MessageSquare size={13} aria-hidden="true" />
                        <span>{question.answerCount ?? 0}</span>
                      </span>

                      <span className={styles.metaDot} aria-hidden="true">
                        •
                      </span>

                      <span
                        className={styles.metaLikes}
                        title="Likes"
                        aria-label={`${question.likesCount ?? 0} likes`}
                      >
                        <Heart size={13} aria-hidden="true" />
                        <span>{question.likesCount ?? 0}</span>
                      </span>

                      <span className={styles.metaDot} aria-hidden="true">
                        •
                      </span>

                      <span>{timeAgo(question.createdAt)}</span>

                      {question.author?.id ? (
                        <button
                          type="button"
                          className={styles.authorMetaBtn}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            navigate(`/members/${question.author.id}`);
                          }}
                          title={`View ${question.author?.fullName || "member"}'s profile`}
                        >
                          by {question.author?.fullName || "Anonymous"}
                        </button>
                      ) : (
                        <span>by {question.author?.fullName || "Anonymous"}</span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!isLoading && !error && filteredQuestions.length > 0 && (
          <Pagination
            currentPage={effectivePage}
            totalPages={totalPages}
            totalItems={filteredQuestions.length}
            itemsPerPage={questionsPerPage}
            onPageChange={setCurrentPage}
          />
        )}
      </section>
    </div>
  );
}
