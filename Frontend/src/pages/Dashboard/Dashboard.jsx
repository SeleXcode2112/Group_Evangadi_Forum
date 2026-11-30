/**
 * Dashboard page displaying the question feed, forum metrics, and search tools.
 * Supports keyword and AI semantic search.
 */

import { useState, useEffect, useMemo, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
    SquarePen,
    BarChart2,
    BookOpen,
    MessageSquare,
    Search,
    Sparkles,
} from "lucide-react";

import { useAuth } from "../../contexts/AuthContext";
import { questionService } from "../../services/questions/question.service";
import { timeAgo, isAuthoredByUser } from "../../lib/utils";
import pageStates from "../../styles/pageStates.module.css";
import styles from "./Dashboard.module.css";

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

    // Welcome greeting
    const firstName = user?.firstName?.trim();
    const welcomeLine = firstName
        ? `Good to see you, ${firstName}.`
        : "Welcome to the forum.";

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
    const fetchQuestions = useCallback(async (query, mode) => {
        setIsLoading(true);
        setError(null);

        try {
            let data = [];
            const trimmedQuery = query?.trim() || "";

            if (trimmedQuery) {
                if (mode === "semantic") {
                    if (typeof questionService.searchSemantic === "function") {
                        data =
                            await questionService.searchSemantic(trimmedQuery);
                    } else {
                        data =
                            await questionService.searchQuestionsSemantic(
                                trimmedQuery,
                            );
                    }
                } else {
                    if (typeof questionService.searchByKeyword === "function") {
                        data =
                            await questionService.searchByKeyword(trimmedQuery);
                    } else {
                        data = await questionService.getQuestions({
                            search: trimmedQuery,
                        });
                    }
                }
            } else {
                data = await questionService.getAllQuestions(100);
            }

            setQuestions(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error("Failed to load questions:", err);
            setError("Failed to load questions.");
            setQuestions([]);
        } finally {
            setIsLoading(false);
        }
    }, []);

    // Fetch when URL search parameters change
    useEffect(() => {
        if (urlSemantic) {
            fetchQuestions(urlSemantic, "semantic");
        } else if (urlKeyword) {
            fetchQuestions(urlKeyword, "keyword");
        } else {
            fetchQuestions("", "keyword");
        }
    }, [urlKeyword, urlSemantic, fetchQuestions]);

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

    // Feed statistics
    const stats = useMemo(() => {
        const totalQuestions = questions.length;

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

    const feedModeBadge = isSemanticActive
        ? "AI SEMANTIC SEARCH"
        : isKeywordActive
          ? "KEYWORD SEARCH"
          : "NEWEST THREADS";

    const emptyMessage = isSemanticActive
        ? `No semantic matches found for "${urlSemantic || searchQuery}".`
        : isKeywordActive
          ? `No questions matched "${urlKeyword || searchQuery}".`
          : "No questions found. Be the first to ask!";

    return (
        <div className={styles.dashboard}>
            {/* Header Area */}
            <section className={styles.heroCard}>
                <span className={styles.heroEyebrow}>FORUM HOME</span>

                <h1 className={styles.heroTitle}>{welcomeLine}</h1>

                <p className={styles.heroSubtitle}>
                    Start a topic, revisit your own threads, or skim the live
                    feed. Search questions by keywords or use our AI Semantic
                    Search to discover concepts.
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
                                Share context, errors, and what you already
                                tried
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
                            <h3 className={styles.actionTitle}>
                                Knowledge base
                            </h3>
                            <p className={styles.actionDesc}>
                                Course library, uploads, and retrieval-backed
                                context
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
                            Figures below describe the newest threads in this
                            feed (up to 100 from the API).
                        </p>

                        <div className={styles.statsGrid}>
                            <div className={styles.statBox}>
                                <span className={styles.statLabel}>
                                    Questions
                                </span>
                                <span className={styles.statValue}>
                                    {stats.totalQuestions}
                                </span>
                            </div>

                            <div className={styles.statBox}>
                                <span className={styles.statLabel}>
                                    Replies
                                </span>
                                <span className={styles.statValue}>
                                    {stats.totalReplies}
                                </span>
                            </div>

                            <div className={styles.statBox}>
                                <span className={styles.statLabel}>
                                    Unanswered
                                </span>
                                <span className={styles.statValue}>
                                    {stats.unanswered}
                                </span>
                            </div>

                            <div className={styles.statBox}>
                                <span className={styles.statLabel}>Yours</span>
                                <span className={styles.statValue}>
                                    {stats.yours}
                                </span>
                            </div>
                        </div>
                    </div>
                ) : null}
            </section>

            {/* Discussion Feed */}
            <section className={styles.feedCard}>
                <div className={styles.feedHeader}>
                    <div>
                        <h2 className={styles.feedTitle}>Discussion feed</h2>
                        <p className={styles.feedSubtitle}>
                            Your threads use a slim left accent in this list.
                        </p>
                    </div>

                    <span className={styles.feedBadge}>{feedModeBadge}</span>
                </div>

                {/* Search Bar */}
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
                                background:
                                    searchMode === "keyword"
                                        ? "#1769aa"
                                        : "#ffffff",
                                color:
                                    searchMode === "keyword"
                                        ? "#ffffff"
                                        : "#374151",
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
                                background:
                                    searchMode === "semantic"
                                        ? "#f97316"
                                        : "#ffffff",
                                color:
                                    searchMode === "semantic"
                                        ? "#ffffff"
                                        : "#374151",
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

                {/* Loading State */}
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
                        {questions.map((question) => {
                            const mine = isAuthoredByUser(question, user);
                            const targetHash =
                                question.questionHash || question.id;

                            return (
                                <Link
                                    key={targetHash}
                                    to={`/questions/${targetHash}`}
                                    className={`${styles.questionRow} ${
                                        mine ? styles.questionRowMine : ""
                                    }`}
                                >
                                    {/* Author Avatar */}
                                    <AuthorAvatar
                                        author={question.author}
                                        mine={mine}
                                    />

                                    {/* Question Content */}
                                    <div className={styles.questionContent}>
                                        <div className={styles.questionTop}>
                                            <h3
                                                className={styles.questionTitle}
                                            >
                                                {question.title}
                                            </h3>

                                            {mine && (
                                                <span
                                                    className={
                                                        styles.yoursBadge
                                                    }
                                                >
                                                    YOURS
                                                </span>
                                            )}
                                        </div>

                                        <p className={styles.questionExcerpt}>
                                            {question.content}
                                        </p>

                                        <div className={styles.questionMeta}>
                                            <span
                                                className={styles.metaReplies}
                                            >
                                                <MessageSquare size={13} />
                                                {question.answerCount}
                                            </span>

                                            <span className={styles.metaDot}>
                                                •
                                            </span>

                                            <span>
                                                {timeAgo(question.createdAt)}
                                            </span>

                                            <span>
                                                by{" "}
                                                {question.author?.fullName ||
                                                    "Anonymous"}
                                            </span>
                                        </div>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )}
            </section>
        </div>
    );
}
