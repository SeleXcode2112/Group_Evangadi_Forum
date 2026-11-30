/**
 * My Questions page showing topics created by the authenticated user.
 * Fetches data with `mine=true` query parameter so the backend filters results
 * strictly by the authenticated user's token.
 * Uses an `isMounted` guard to prevent setting state if the component unmounts mid-request.
 *
 * Future improvement: Add quick edit and delete actions directly from the list.
 */

import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Plus, MessageSquare, Trash2, Heart } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { questionService } from "../../services/questions/question.service";
import { timeAgo } from "../../lib/utils";
import pageStates from "../../styles/pageStates.module.css";
import "./MyQuestions.modul.css";

/**
 * Extracts author initials for the circular avatar badge.
 * Falls back to "U" (User) if name details are missing.
 *
 * @param {Object} author - Author object or current user object
 * @returns {string} 1-2 uppercase characters representing user initials
 */
function getInitials(author) {
    if (!author) return "U";
    const first = author.firstName?.trim()?.[0] || "";
    const last = author.lastName?.trim()?.[0] || "";
    if (first || last) return `${first}${last}`.toUpperCase();
    return (author.fullName?.trim()?.[0] || "U").toUpperCase();
}

export default function MyQuestions() {
    // Current authenticated user context
    const { user } = useAuth();

    // --------------------------------------------------------------------------
    // TASK: T-21 - 1. State Management
    // --------------------------------------------------------------------------
    // - myQuestions: Array of question objects authored by the authenticated user
    // - isLoading: Boolean flag indicating active network request
    // - error: String error message or null if fetch succeeded
    // --------------------------------------------------------------------------
    const [myQuestions, setMyQuestions] = useState([]);
    const [likes, setLikes] = useState({});
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    // --------------------------------------------------------------------------
    // TASK: T-21 - 2. Data Fetching
    // --------------------------------------------------------------------------
    // On component mount, query the API using questionService.getQuestions({ mine: true })
    // which issues GET /api/questions?mine=true.
    // --------------------------------------------------------------------------
    useEffect(() => {
        let isMounted = true;

        async function fetchMyQuestions() {
            setIsLoading(true);
            setError(null);

            try {
                // Query backend for only the current authenticated user's questions
                const data = await questionService.getQuestions({ mine: true });
                const list = Array.isArray(data)
                    ? data
                    : data?.questions || data?.data || [];

                if (isMounted) {
                    setMyQuestions(list);

                    // Fetch like status & counts for user's questions
                    const likesObj = {};
                    await Promise.all(
                        list.map(async (q) => {
                            const qHash =
                                q.questionHash || q.question_hash || q.id;
                            try {
                                const res =
                                    await questionService.getQuestionLikes(
                                        qHash,
                                    );
                                const qData = res?.data || res || {};
                                likesObj[qHash] = {
                                    count:
                                        typeof qData.likesCount === "number"
                                            ? qData.likesCount
                                            : 0,
                                    userLiked: Boolean(
                                        qData.liked ?? qData.userLiked,
                                    ),
                                };
                            } catch {
                                likesObj[qHash] = {
                                    count: 0,
                                    userLiked: false,
                                };
                            }
                        }),
                    );
                    if (isMounted) {
                        setLikes(likesObj);
                    }
                }
            } catch (err) {
                console.error("Failed to fetch user questions:", err);
                if (isMounted) {
                    setError("Failed to fetch questions.");
                    setMyQuestions([]);
                }
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        }

        fetchMyQuestions();

        return () => {
            isMounted = false;
        };
    }, []);

    const handleToggleLike = async (questionHash, e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!user) return alert("Please log in to like this question.");

        try {
            const res = await questionService.likeQuestion(questionHash);
            const data = res.data || res;
            setLikes((prev) => {
                const current = prev[questionHash] || {
                    count: 0,
                    userLiked: false,
                };
                const newLiked =
                    typeof data.liked === "boolean"
                        ? data.liked
                        : !current.userLiked;
                const newCount =
                    typeof data.likesCount === "number"
                        ? data.likesCount
                        : newLiked
                          ? current.count + 1
                          : Math.max(0, current.count - 1);
                return {
                    ...prev,
                    [questionHash]: {
                        count: newCount,
                        userLiked: newLiked,
                    },
                };
            });
        } catch (err) {
            console.error("Failed to toggle question like:", err);
        }
    };

    const handleDeleteQuestion = async (questionHash, e) => {
        e.preventDefault();
        e.stopPropagation();
        const confirmed = window.confirm(
            "Are you sure you want to delete this question? All answers and associated data will be permanently removed.",
        );
        if (!confirmed) return;

        try {
            await questionService.deleteQuestion(questionHash);
            setMyQuestions((prev) =>
                prev.filter(
                    (q) =>
                        (q.questionHash || q.question_hash || q.id) !==
                        questionHash,
                ),
            );
        } catch (err) {
            alert(
                err?.response?.data?.message ||
                    err?.response?.data?.msg ||
                    "Failed to delete question.",
            );
        }
    };

    // --------------------------------------------------------------------------
    // TASK: T-21 - 3. UI/UX Rendering
    // --------------------------------------------------------------------------
    return (
        <div className="myQuestions">
            {/* ==================================================================== */}
            {/* SECTION 1: Page Header ("Your topics" Hero Card)                     */}
            {/* Displays workspace context and a prominent "+ New question" CTA.     */}
            {/* ==================================================================== */}
            <section className="myQuestions__heroCard">
                <span className="myQuestions__heroEyebrow">YOUR WORKSPACE</span>

                <div className="myQuestions__heroTop">
                    <div>
                        <h1 className="myQuestions__heroTitle">Your topics</h1>
                        <p className="myQuestions__heroSubtitle">
                            Only questions you created. Open one to read answers
                            or add follow-ups. Rows use the same left accent as
                            your threads on Home.
                        </p>
                    </div>

                    {/* Quick Action: New Question Button */}
                    <Link
                        to="/questions/ask"
                        className="myQuestions__newButton"
                    >
                        <Plus size={16} />
                        <span>New question</span>
                    </Link>
                </div>
            </section>

            {/* ==================================================================== */}
            {/* SECTION 2: Questions Container Card                                  */}
            {/* Handles Loading Skeleton, Error Banner, Empty State, and List.       */}
            {/* ==================================================================== */}
            <section className="myQuestions__card">
                {/* State A: Loading Skeleton / Spinner */}
                {isLoading ? (
                    <div
                        className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--loading"]}`}
                    >
                        Loading your questions...
                    </div>
                ) : error ? (
                    /* State B: Error Banner */
                    <div
                        className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--error"]}`}
                    >
                        {error}
                    </div>
                ) : myQuestions.length === 0 ? (
                    /* State C: Empty State Message (encouraging user to ask their first question) */
                    <div
                        className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--empty"]}`}
                    >
                        You have not asked any questions yet. Use{" "}
                        <Link
                            to="/questions/ask"
                            style={{
                                color: "var(--primary, #f97316)",
                                fontWeight: 600,
                                textDecoration: "underline",
                            }}
                        >
                            Ask a Question
                        </Link>{" "}
                        in the sidebar to start.
                    </div>
                ) : (
                    /* State D: Question List displaying reusable Question Cards */
                    <div className="myQuestions__list">
                        {myQuestions.map((question) => {
                            const targetHash =
                                question.questionHash || question.id;
                            const authorDetails = question.author || user;

                            return (
                                <Link
                                    key={targetHash}
                                    to={`/questions/${targetHash}`}
                                    className="myQuestions__item"
                                >
                                    {/* Author Initials Avatar Badge */}
                                    {/* Author Profile Avatar */}
                                    <div className="myQuestions__avatar">
                                        {authorDetails?.avatar ? (
                                            <img
                                                src={authorDetails.avatar}
                                                alt={`${authorDetails.firstName || "User"} profile`}
                                                onError={(e) => {
                                                    e.currentTarget.style.display =
                                                        "none";
                                                    e.currentTarget.nextElementSibling.style.display =
                                                        "flex";
                                                }}
                                            />
                                        ) : null}

                                        <span
                                            className="myQuestions__avatarFallback"
                                            style={{
                                                display: authorDetails?.avatar
                                                    ? "none"
                                                    : "flex",
                                            }}
                                        >
                                            {getInitials(authorDetails)}
                                        </span>
                                    </div>

                                    {/* Question Content & Meta Details */}
                                    <div className="myQuestions__content">
                                        <div className="myQuestions__headerRow">
                                            <h3 className="myQuestions__title">
                                                {question.title}
                                            </h3>
                                            {/* Ownership Badge & Delete Action */}
                                            <div
                                                style={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: "8px",
                                                }}
                                            >
                                                <span className="myQuestions__badge">
                                                    YOURS
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={(e) =>
                                                        handleDeleteQuestion(
                                                            targetHash,
                                                            e,
                                                        )
                                                    }
                                                    title="Delete this question"
                                                    style={{
                                                        background:
                                                            "transparent",
                                                        border: "none",
                                                        color: "#ef4444",
                                                        cursor: "pointer",
                                                        padding: "4px",
                                                        borderRadius: "4px",
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                    }}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Excerpt of Question Content */}
                                        <p className="myQuestions__excerpt">
                                            {question.content}
                                        </p>

                                        {/* Metadata Footer: Replies count, Like button, Time ago, and Author */}
                                        <div className="myQuestions__meta">
                                            <span className="myQuestions__metaReplies">
                                                <MessageSquare size={13} />
                                                {question.answerCount} replies
                                            </span>
                                            <button
                                                type="button"
                                                onClick={(e) =>
                                                    handleToggleLike(
                                                        targetHash,
                                                        e,
                                                    )
                                                }
                                                title={
                                                    likes[targetHash]?.userLiked
                                                        ? "Unlike question"
                                                        : "Like question"
                                                }
                                                style={{
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    gap: "4px",
                                                    background: "transparent",
                                                    border: "none",
                                                    color: likes[targetHash]
                                                        ?.userLiked
                                                        ? "#ef4444"
                                                        : "#6b7280",
                                                    cursor: "pointer",
                                                    padding: "2px 6px",
                                                    borderRadius: "4px",
                                                    fontSize: "13px",
                                                    fontWeight: 500,
                                                    transition:
                                                        "all 0.15s ease-in-out",
                                                }}
                                            >
                                                <Heart
                                                    size={13}
                                                    fill={
                                                        likes[targetHash]
                                                            ?.userLiked
                                                            ? "#ef4444"
                                                            : "none"
                                                    }
                                                    color={
                                                        likes[targetHash]
                                                            ?.userLiked
                                                            ? "#ef4444"
                                                            : "currentColor"
                                                    }
                                                />
                                                <span>
                                                    {likes[targetHash]?.count ||
                                                        0}{" "}
                                                    likes
                                                </span>
                                            </button>
                                            <span className="myQuestions__metaDot">
                                                •
                                            </span>
                                            <span>
                                                {timeAgo(question.createdAt)} by
                                                You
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
