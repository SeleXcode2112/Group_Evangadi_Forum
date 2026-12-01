/**
 * Dashboard page displaying the question feed, forum metrics, and search tools.
 * Supports keyword and AI semantic search, StackOverflow-style filters, and sorting.
 */

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  SquarePen,
  BarChart2,
  BookOpen,
  Search,
  Sparkles,
  ChevronDown,
  SlidersHorizontal,
  Bookmark,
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

export default function Dashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL search query parameters
  const urlKeyword = searchParams.get("q")?.trim() || "";
  const urlSemantic = searchParams.get("semantic")?.trim() || "";
  const urlTab = searchParams.get("tab")?.trim() || "newest";
  const urlSortBy = searchParams.get("sortBy")?.trim() || "";
  const urlTag = searchParams.get("tag")?.trim() || "";
  const urlNoAnswers = searchParams.get("noAnswers") === "true";
  const urlNoAccepted = searchParams.get("noAcceptedAnswers") === "true";
  const urlHasBounty = searchParams.get("hasBounty") === "true";
  const urlDaysOld = searchParams.get("daysOld")?.trim() || "";

  // State management
  const [questions, setQuestions] = useState([]);
  const [searchQuery, setSearchQuery] = useState(
    urlSemantic || urlKeyword || "",
  );
  const [searchMode, setSearchMode] = useState(
    urlSemantic ? "semantic" : "keyword",
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // StackOverflow UI state
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isMoreDropdownOpen, setIsMoreDropdownOpen] = useState(false);
  const moreMenuRef = useRef(null);

  // Filter panel state
  const [filterNoAnswers, setFilterNoAnswers] = useState(urlNoAnswers);
  const [filterNoAccepted, setFilterNoAccepted] = useState(urlNoAccepted);
  const [filterNoStaging, setFilterNoStaging] = useState(false);
  const [filterHasBounty, setFilterHasBounty] = useState(
    urlHasBounty || urlTab === "bountied",
  );
  const [filterDaysOld, setFilterDaysOld] = useState(urlDaysOld);
  const [filterSortBy, setFilterSortBy] = useState(
    urlSortBy || (urlTab === "active" ? "active" : "newest"),
  );
  const [filterTagMode, setFilterTagMode] = useState("specified");
  const [filterTagInput, setFilterTagInput] = useState(urlTag);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);

  // Track bookmarked question hashes for the current user
  const [savedHashes, setSavedHashes] = useState(() => new Set());
  const questionsPerPage = 5;

  const totalQuestions = questions.length;
  const totalPages = Math.ceil(totalQuestions / questionsPerPage);
  const startIndex = (currentPage - 1) * questionsPerPage;

  const paginatedQuestions = questions.slice(
    startIndex,
    startIndex + questionsPerPage,
  );

  // Welcome greeting
  const firstName = user?.firstName?.trim();
  const welcomeLine = firstName
    ? `Good to see you, ${firstName}.`
    : "Welcome to the forum.";

  // Close "More" dropdown when clicking outside or pressing Escape
  useEffect(() => {
    if (!isMoreDropdownOpen) return;

    const handleClickOutside = (event) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target)) {
        setIsMoreDropdownOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsMoreDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isMoreDropdownOpen]);

  // Synchronize filter state with URL parameters
  useEffect(() => {
    setFilterNoAnswers(urlNoAnswers);
    setFilterNoAccepted(urlNoAccepted);
    setFilterHasBounty(urlHasBounty || urlTab === "bountied");
    setFilterDaysOld(urlDaysOld);
    setFilterSortBy(urlSortBy || urlTab || "newest");
    setFilterTagInput(urlTag);
  }, [
    urlNoAnswers,
    urlNoAccepted,
    urlHasBounty,
    urlTab,
    urlDaysOld,
    urlSortBy,
    urlTag,
  ]);

  // Synchronize search state with URL parameters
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

  // Fetch questions
  const fetchQuestions = useCallback(
    async (query, mode) => {
      setIsLoading(true);
      setError(null);

      try {
        let data = [];
        const trimmedQuery = query?.trim() || "";

        if (trimmedQuery) {
          if (mode === "semantic") {
            if (typeof questionService.searchSemantic === "function") {
              data = await questionService.searchSemantic(trimmedQuery);
            } else {
              data = await questionService.searchQuestionsSemantic(trimmedQuery);
            }
          } else {
            if (typeof questionService.searchByKeyword === "function") {
              data = await questionService.searchByKeyword(trimmedQuery);
            } else {
              data = await questionService.getQuestions({
                search: trimmedQuery,
              });
            }
          }
        } else {
          // If no custom sort/filter flags are in the URL, use getAllQuestions for default compatibility
          const hasFilters = Boolean(
            urlSortBy ||
              urlTab !== "newest" ||
              urlTag ||
              urlNoAnswers ||
              urlNoAccepted ||
              urlHasBounty ||
              urlDaysOld,
          );

          if (!hasFilters) {
            data = await questionService.getAllQuestions(100);
          } else {
            data = await questionService.getQuestions({
              limit: 100,
              sortBy: urlSortBy || urlTab || "newest",
              tab: urlTab,
              tag: urlTag,
              noAnswers: urlNoAnswers,
              noAcceptedAnswers: urlNoAccepted,
              hasBounty: urlHasBounty,
              daysOld: urlDaysOld,
            });
          }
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
    [
      urlSortBy,
      urlTab,
      urlTag,
      urlNoAnswers,
      urlNoAccepted,
      urlHasBounty,
      urlDaysOld,
    ],
  );

  // Fetch questions when URL search parameters change
  useEffect(() => {
    if (urlSemantic) {
      fetchQuestions(urlSemantic, "semantic");
    } else if (urlKeyword) {
      fetchQuestions(urlKeyword, "keyword");
    } else {
      fetchQuestions("", "keyword");
    }
  }, [urlKeyword, urlSemantic, fetchQuestions]);

  // Load saved question hashes so bookmark icons reflect current state
  useEffect(() => {
    if (!user) return undefined;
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

  // Search submission
  const handleSearchSubmit = (e) => {
    e?.preventDefault();

    const trimmed = searchQuery.trim();

    if (trimmed) {
      if (searchMode === "semantic") {
        setSearchParams({ semantic: trimmed });
      } else {
        setSearchParams({ q: trimmed });
      }
    } else {
      setSearchParams({});
    }
  };

  // Search mode switcher
  const handleModeToggle = (mode) => {
    setSearchMode(mode);

    const trimmed = searchQuery.trim();

    if (trimmed) {
      if (mode === "semantic") {
        setSearchParams({ semantic: trimmed });
      } else {
        setSearchParams({ q: trimmed });
      }
    }
  };

  // Tab switching
  const handleTabChange = (tabKey) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", tabKey);
    next.delete("q");
    next.delete("semantic");
    next.delete("noAnswers");
    next.delete("noAcceptedAnswers");
    next.delete("hasBounty");
    next.delete("daysOld");

    if (tabKey === "active") {
      next.set("sortBy", "active");
    } else if (tabKey === "newest") {
      next.set("sortBy", "newest");
    } else {
      next.set("sortBy", tabKey);
      if (tabKey === "bountied") {
        next.set("hasBounty", "true");
      }
    }
    setSearchParams(next);
  };

  // Apply custom filter panel settings
  const applyCustomFilter = () => {
    const next = new URLSearchParams(searchParams);
    if (filterNoAnswers) next.set("noAnswers", "true");
    else next.delete("noAnswers");

    if (filterNoAccepted) next.set("noAcceptedAnswers", "true");
    else next.delete("noAcceptedAnswers");

    if (filterHasBounty) next.set("hasBounty", "true");
    else next.delete("hasBounty");

    if (filterDaysOld) next.set("daysOld", filterDaysOld);
    else next.delete("daysOld");

    if (filterSortBy) {
      next.set("sortBy", filterSortBy);
      next.set("tab", filterSortBy);
    } else {
      next.delete("sortBy");
    }

    if (filterTagMode === "specified" && filterTagInput.trim()) {
      next.set("tag", filterTagInput.trim());
    } else {
      next.delete("tag");
    }

    setSearchParams(next);
    setIsFilterOpen(false);
  };

  // Clear all active filters and tabs
  const clearAllFilters = () => {
    setSearchParams({});
    setIsFilterOpen(false);
    setIsMoreDropdownOpen(false);
  };

  // Tag click helper
  const handleTagClick = (tag) => {
    const next = new URLSearchParams(searchParams);
    next.set("tag", tag);
    setSearchParams(next);
  };

  // Feed statistics
  const stats = useMemo(() => {
    const totalCount = questions.length;

    const totalReplies = questions.reduce(
      (sum, q) => sum + (Number(q.answerCount) || 0),
      0,
    );

    const unanswered = questions.filter(
      (q) => (Number(q.answerCount) || 0) === 0,
    ).length;

    const yours = questions.filter((q) => isAuthoredByUser(q, user)).length;

    return {
      totalQuestions: totalCount,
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

  const hasAnyActiveFilter = Boolean(
    urlTag ||
      urlNoAnswers ||
      urlNoAccepted ||
      urlHasBounty ||
      urlDaysOld ||
      (urlTab && urlTab !== "newest") ||
      (urlSortBy && urlSortBy !== "newest"),
  );

  const feedModeBadge = isSemanticActive
    ? "AI SEMANTIC SEARCH"
    : isKeywordActive
      ? "KEYWORD SEARCH"
      : urlTab !== "newest"
        ? urlTab.toUpperCase()
        : urlTag
          ? `TAG: ${urlTag.toUpperCase()}`
          : "NEWEST THREADS";

  const emptyMessage = isSemanticActive
    ? `No semantic matches found for "${urlSemantic || searchQuery}".`
    : isKeywordActive
      ? `No questions matched "${urlKeyword || searchQuery}".`
      : urlTab === "bountied" || urlHasBounty
        ? "No bountied questions found right now."
        : urlTag
          ? `No questions found with tag "${urlTag}".`
          : hasAnyActiveFilter
            ? "No questions found matching these filters."
            : "No questions found. Be the first to ask!";

  // Dynamic header title matching StackOverflow tabs
  const getHeaderTitle = () => {
    if (urlTag) return `[${urlTag}] Questions`;
    if (urlTab === "active" || urlSortBy === "active" || urlSortBy === "recent activity") {
      return "Recently Active Questions";
    }
    if (urlTab === "unanswered" || urlNoAnswers) {
      return "Unanswered Questions";
    }
    if (urlTab === "score" || urlSortBy === "score" || urlSortBy === "highest score") {
      return "Highest Scored Questions";
    }
    if (urlTab === "frequent" || urlSortBy === "frequent" || urlSortBy === "most frequent") {
      return "Most Frequent Questions";
    }
    if (urlTab === "trending" || urlSortBy === "trending") {
      return "Trending Questions";
    }
    if (urlTab === "bountied" || urlSortBy === "bountied") {
      return "Bountied Questions";
    }
    if (urlTab === "week") {
      return "Top Questions This Week";
    }
    if (urlTab === "month") {
      return "Top Questions This Month";
    }
    return "Newest Questions";
  };

  const moreOptions = [
    { key: "bountied", label: "Bountied" },
    { key: "unanswered", label: "Unanswered" },
    { key: "frequent", label: "Frequent" },
    { key: "score", label: "Score" },
    { key: "trending", label: "Trending" },
    { key: "week", label: "Week" },
    { key: "month", label: "Month" },
  ];

  const activeMoreOption = moreOptions.find((opt) => opt.key === urlTab);
  const isMoreTabActive = Boolean(activeMoreOption);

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
              from the API).
            </p>

            <div className={styles.statsGrid}>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Questions</span>
                <span className={styles.statValue}>{stats.totalQuestions}</span>
              </div>

              <div className={styles.statBox}>
                <span className={styles.statLabel}>Replies</span>
                <span className={styles.statValue}>{stats.totalReplies}</span>
              </div>

              <div className={styles.statBox}>
                <span className={styles.statLabel}>Unanswered</span>
                <span className={styles.statValue}>{stats.unanswered}</span>
              </div>

              <div className={styles.statBox}>
                <span className={styles.statLabel}>Yours</span>
                <span className={styles.statValue}>{stats.yours}</span>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* Discussion Feed */}
      <section className={styles.feedCard}>
        {/* StackOverflow Style Main Header */}
        <div className={styles.soHeader}>
          <h1 className={styles.soTitle}>{getHeaderTitle()}</h1>

          <Link to="/questions/ask" className={styles.askButton}>
            Ask Question
          </Link>
        </div>

        {/* Sub-header Bar: Question Count + Tabs + Filter Button */}
        <div className={styles.soSubHeader}>
          <div className={styles.soQuestionCount}>
            {totalQuestions.toLocaleString()} questions
          </div>

          <div className={styles.soControls}>
            <div className={styles.soTabGroup}>
              <button
                type="button"
                className={`${styles.soTab} ${urlTab === "newest" && !isMoreTabActive ? styles.soTabActive : ""}`}
                onClick={() => handleTabChange("newest")}
              >
                Newest
              </button>

              <button
                type="button"
                className={`${styles.soTab} ${urlTab === "active" ? styles.soTabActive : ""}`}
                onClick={() => handleTabChange("active")}
              >
                Active
              </button>

              <div className={styles.moreDropdownContainer} ref={moreMenuRef}>
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={isMoreDropdownOpen}
                  className={`${styles.soTab} ${styles.moreTabButton} ${isMoreTabActive ? styles.soTabActive : ""}`}
                  onClick={() => setIsMoreDropdownOpen((prev) => !prev)}
                >
                  {activeMoreOption ? activeMoreOption.label : "More"}{" "}
                  <ChevronDown size={14} />
                </button>

                {isMoreDropdownOpen && (
                  <div className={styles.moreDropdownMenu} role="menu">
                    {moreOptions.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        role="menuitem"
                        className={`${styles.moreDropdownItem} ${urlTab === opt.key ? styles.moreDropdownItemActive : ""}`}
                        onClick={() => {
                          handleTabChange(opt.key);
                          setIsMoreDropdownOpen(false);
                        }}
                      >
                        <span>{opt.label}</span>
                        {opt.badge && (
                          <span className={styles.moreBadge}>{opt.badge}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              className={`${styles.filterToggleButton} ${isFilterOpen ? styles.filterToggleButtonActive : ""}`}
              onClick={() => setIsFilterOpen(!isFilterOpen)}
            >
              <SlidersHorizontal size={14} />
              Filter
            </button>
          </div>
        </div>

        {/* Collapsible Filter Panel (Matching Image 1) */}
        {isFilterOpen && (
          <div className={styles.filterPanel}>
            <div className={styles.filterGrid}>
              {/* Column 1: Filter by */}
              <div className={styles.filterColumn}>
                <h4 className={styles.filterHeading}>Filter by</h4>

                <label className={styles.filterCheckbox}>
                  <input
                    type="checkbox"
                    checked={filterNoAnswers}
                    onChange={(e) => setFilterNoAnswers(e.target.checked)}
                  />
                  <span>No answers</span>
                </label>

                <label className={styles.filterCheckbox}>
                  <input
                    type="checkbox"
                    checked={filterNoAccepted}
                    onChange={(e) => setFilterNoAccepted(e.target.checked)}
                  />
                  <span>No upvoted or accepted answers</span>
                </label>

                <label className={styles.filterCheckbox}>
                  <input
                    type="checkbox"
                    checked={filterNoStaging}
                    onChange={(e) => setFilterNoStaging(e.target.checked)}
                  />
                  <span>No Staging Ground</span>
                </label>

                <label className={styles.filterCheckbox}>
                  <input
                    type="checkbox"
                    checked={filterHasBounty}
                    onChange={(e) => setFilterHasBounty(e.target.checked)}
                  />
                  <span>Has bounty</span>
                </label>

                <div className={styles.filterDaysOldRow}>
                  <input
                    type="number"
                    className={styles.daysOldInput}
                    value={filterDaysOld}
                    onChange={(e) => setFilterDaysOld(e.target.value)}
                    placeholder=""
                    min="1"
                  />
                  <span>Days old</span>
                </div>
              </div>

              {/* Column 2: Sorted by */}
              <div className={styles.filterColumn}>
                <h4 className={styles.filterHeading}>Sorted by</h4>

                {[
                  { key: "newest", label: "Newest" },
                  { key: "active", label: "Recent activity" },
                  { key: "score", label: "Highest score" },
                  { key: "frequent", label: "Most frequent" },
                  { key: "bounty_ending", label: "Bounty ending soon" },
                  { key: "trending", label: "Trending" },
                  { key: "most_activity", label: "Most activity" },
                ].map((item) => (
                  <label key={item.key} className={styles.filterRadio}>
                    <input
                      type="radio"
                      name="filterSortBy"
                      value={item.key}
                      checked={filterSortBy === item.key}
                      onChange={() => setFilterSortBy(item.key)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>

              {/* Column 3: Tagged with */}
              <div className={styles.filterColumn}>
                <h4 className={styles.filterHeading}>Tagged with</h4>

                <label className={styles.filterRadio}>
                  <input
                    type="radio"
                    name="filterTagMode"
                    value="watched"
                    checked={filterTagMode === "watched"}
                    onChange={() => setFilterTagMode("watched")}
                  />
                  <span>My watched tags</span>
                </label>

                <label className={styles.filterRadio}>
                  <input
                    type="radio"
                    name="filterTagMode"
                    value="specified"
                    checked={filterTagMode === "specified"}
                    onChange={() => setFilterTagMode("specified")}
                  />
                  <span>The following tags:</span>
                </label>

                <input
                  type="text"
                  className={styles.filterTagInput}
                  placeholder="e.g. javascript or python"
                  value={filterTagInput}
                  onChange={(e) => setFilterTagInput(e.target.value)}
                />
              </div>
            </div>

            <div className={styles.filterActions}>
              <button
                type="button"
                className={styles.applyFilterButton}
                onClick={applyCustomFilter}
              >
                Apply filter
              </button>

              <button
                type="button"
                className={styles.cancelFilterButton}
                onClick={() => setIsFilterOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Existing Mode Badge & Active Filter Clear */}
        <div className={styles.feedNoticeRow}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "13px", color: "#6a737c" }}>
              Discussion feed: your threads use a blue indicator.
            </span>
            {hasAnyActiveFilter && (
              <button
                type="button"
                className={styles.clearFiltersButton}
                onClick={clearAllFilters}
              >
                Clear filters
              </button>
            )}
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
          </div>
        </form>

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
        ) : questions.length === 0 ? (
          <div
            className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--empty"]}`}
          >
            {emptyMessage}
          </div>
        ) : (
          <div className={styles.questionList}>
            {paginatedQuestions.map((question) => {
              const mine = isAuthoredByUser(question, user);
              const targetHash =
                question.questionHash ||
                (typeof question.id === "string" ? question.id : "");

              // Skip rendering questions whose hash is missing
              if (!targetHash) return null;

              return (
                <div
                  key={targetHash}
                  className={`${styles.soQuestionItem} ${
                    mine ? styles.soQuestionItemMine : ""
                  }`}
                >
                  {/* Left Stats Column (Votes, Answers, Views) */}
                  <div className={styles.soStatsCol}>
                    <div className={styles.soStatVotes}>
                      <strong>{question.votes ?? question.likesCount ?? 0}</strong> votes
                    </div>

                    <div
                      className={`${styles.soStatAnswers} ${
                        question.hasAcceptedAnswer
                          ? styles.soStatAnswersAccepted
                          : question.answerCount > 0
                            ? styles.soStatAnswersHas
                            : ""
                      }`}
                    >
                      <strong>{question.answerCount ?? 0}</strong> answers
                    </div>

                    <div className={styles.soStatViews}>
                      <strong>{question.views ?? 0}</strong> views
                    </div>
                  </div>

                  {/* Right Content Column */}
                  <div className={styles.soContentCol}>
                    <div className={styles.soTitleRow}>
                      <Link
                        to={`/questions/${targetHash}`}
                        className={styles.soQuestionLink}
                      >
                        {question.title}
                      </Link>

                      <div className={styles.soTitleActions}>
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

                    <div className={styles.soSnippet}>
                      <RichTextContent content={question.content} />
                    </div>

                    <div className={styles.soBottomRow}>
                      {/* Tag Pills */}
                      <div className={styles.soTagList}>
                        {Array.isArray(question.tags) && question.tags.length > 0 ? (
                          question.tags.map((tag, idx) => (
                            <button
                              key={idx}
                              type="button"
                              className={styles.soTagPill}
                              onClick={(e) => {
                                e.preventDefault();
                                handleTagClick(tag);
                              }}
                            >
                              {tag}
                            </button>
                          ))
                        ) : (
                          <span className={styles.soTagPill}>discussion</span>
                        )}
                      </div>

                      {/* Author Signature Block */}
                      <div className={styles.soAuthorSignature}>
                        <AuthorAvatar author={question.author} mine={mine} />

                        <span className={styles.soAuthorName}>
                          {question.author?.username ||
                            question.author?.fullName ||
                            "Anonymous"}
                        </span>

                        <span className={styles.soAuthorReputation}>
                          {(
                            question.author?.reputation || 1
                          ).toLocaleString()}
                        </span>

                        <span className={styles.soAskedTime}>
                          asked {timeAgo(question.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!isLoading && !error && questions.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={questions.length}
            itemsPerPage={questionsPerPage}
            onPageChange={setCurrentPage}
          />
        )}
      </section>
    </div>
  );
}
