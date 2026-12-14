import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, MessageSquare, Trash2, Heart } from "lucide-react";

import { useAuth } from "../../contexts/AuthContext";
import { questionService } from "../../services/questions/question.service";
import { timeAgo, navigateToMemberProfile } from "../../lib/utils";

import pageStates from "../../styles/pageStates.module.css";
import "./MyQuestions.modul.css";

import Pagination from "../../components/Pagination/Pagination";
import ForumLoader from "../../components/ForumLoader/ForumLoader.jsx";

// -----------------------------------------------------------------------------
// CONSTANTS
// -----------------------------------------------------------------------------

const DEFAULT_QUESTIONS_PER_PAGE = 10;

// -----------------------------------------------------------------------------
// HELPER FUNCTIONS
// -----------------------------------------------------------------------------

/**
 * Convert Tiptap HTML content into readable plain text.
 */
function htmlToPlainText(html = "") {
  if (typeof html !== "string") return "";

  const doc = new DOMParser().parseFromString(html, "text/html");

  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

/**
 * Extract author initials for the avatar fallback.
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
 * Get a consistent question identifier.
 */
function getQuestionHash(question) {
  return question.questionHash || question.question_hash || question.id;
}

/**
 * Normalize API response formats.
 */
function normalizeQuestions(data) {
  if (Array.isArray(data)) return data;

  if (Array.isArray(data?.questions)) {
    return data.questions;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  return [];
}

// -----------------------------------------------------------------------------
// MAIN COMPONENT
// -----------------------------------------------------------------------------

export default function MyQuestions() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // -------------------------------------------------------------------------
  // STATE MANAGEMENT
  // -------------------------------------------------------------------------

  const [myQuestions, setMyQuestions] = useState([]);
  const [likes, setLikes] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [questionsPerPage, setQuestionsPerPage] = useState(
    DEFAULT_QUESTIONS_PER_PAGE,
  );

  // -------------------------------------------------------------------------
  // DATA FETCHING
  // -------------------------------------------------------------------------

  useEffect(() => {
    let isMounted = true;

    async function fetchMyQuestions() {
      setIsLoading(true);
      setError(null);

      try {
        // Backend filters questions using the authenticated token.
        const data = await questionService.getQuestions({
          mine: true,
        });

        const questions = normalizeQuestions(data);

        if (isMounted) {
          setMyQuestions(questions);
          setCurrentPage(1);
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

  // -------------------------------------------------------------------------
  // PAGINATION
  // -------------------------------------------------------------------------

  const totalQuestions = myQuestions.length;

  const totalPages = Math.ceil(totalQuestions / questionsPerPage);

  const effectivePage =
    totalPages > 0 ? Math.min(currentPage, totalPages) : 1;

  const startIndex = (effectivePage - 1) * questionsPerPage;

  const paginatedQuestions = myQuestions.slice(
    startIndex,
    startIndex + questionsPerPage,
  );

  const handleItemsPerPageChange = (nextSize) => {
    setQuestionsPerPage(nextSize);
    setCurrentPage(1);
  };

  // -------------------------------------------------------------------------
  // LIKE / UNLIKE QUESTION (Calls POST /api/questions/:questionHash/like)
  // -------------------------------------------------------------------------

  const handleToggleLike = async (questionHash, e) => {
    // Stop event bubbling so clicking Like does not navigate to QuestionDetail
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      alert("Please log in to like this question.");
      return;
    }

    try {
      const res = await questionService.likeQuestion(questionHash);

      const data = res.data || res;

      // Update count and red heart highlight for this specific question hash
      setLikes((prev) => {
        const current = prev[questionHash] || {
          count: 0,
          userLiked: false,
        };

        const newLiked =
          typeof data.liked === "boolean" ? data.liked : !current.userLiked;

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

  // -------------------------------------------------------------------------
  // DELETE QUESTION (Calls DELETE /api/questions/:questionHash with confirm)
  // -------------------------------------------------------------------------

  const handleDeleteQuestion = async (questionHash, e) => {
    // Prevent outer Link card click from opening the question being deleted
    e.preventDefault();
    e.stopPropagation();

    // Confirm before permanent cascade deletion on backend
    const confirmed = window.confirm(
      "Are you sure you want to delete this question? " +
        "All answers and associated data will be permanently removed.",
    );

    if (!confirmed) return;

    try {
      await questionService.deleteQuestion(questionHash);

      // Remove deleted card immediately from local state list
      setMyQuestions((prev) =>
        prev.filter((question) => getQuestionHash(question) !== questionHash),
      );
    } catch (err) {
      alert(
        err?.response?.data?.message ||
          err?.response?.data?.msg ||
          "Failed to delete question.",
      );
    }
  };

  // -------------------------------------------------------------------------
  // RENDER: PAGE HEADER
  // -------------------------------------------------------------------------

  return (
    <div className="myQuestions">
      <section className="myQuestions__heroCard">
        <span className="myQuestions__heroEyebrow">YOUR WORKSPACE</span>

        <div className="myQuestions__heroTop">
          <div>
            <h1 className="myQuestions__heroTitle">Your topics</h1>

            <p className="myQuestions__heroSubtitle">
              Only questions you created. Open one to read answers or add
              follow-ups. Rows use the same left accent as your threads on Home.
            </p>
          </div>

          <Link to="/questions/ask" className="myQuestions__newButton">
            <Plus size={16} />
            <span>New question</span>
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* QUESTIONS CONTAINER                                          */}
      {/* ------------------------------------------------------------- */}

      <section className="myQuestions__card">
        {/* LOADING STATE */}

        {isLoading && (
          <ForumLoader variant="content" label="Loading your questions..." />
        )}

        {/* ERROR STATE */}

        {!isLoading && error && (
          <div
            className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--error"]}`}
          >
            {error}
          </div>
        )}

        {/* EMPTY STATE */}

        {!isLoading && !error && myQuestions.length === 0 && (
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
        )}

        {/* QUESTIONS LIST */}

        {!isLoading && !error && myQuestions.length > 0 && (
          <div className="myQuestions__list">
            {paginatedQuestions.map((question) => {
              const targetHash = getQuestionHash(question);

              const authorDetails = question.author || user;

              const likeData = likes[targetHash] || {
                count: 0,
                userLiked: false,
              };

              return (
                <Link
                  key={targetHash}
                  to={`/questions/${targetHash}`}
                  className="myQuestions__item"
                >
                  {/* AUTHOR AVATAR */}

                  <button
                    type="button"
                    className="myQuestions__avatar myQuestions__avatarBtn"
                    onClick={(e) => {
                      const targetId = authorDetails?.id || user?.id;
                      if (!targetId) return;
                      e.preventDefault();
                      e.stopPropagation();
                      navigateToMemberProfile(navigate, targetId);
                    }}
                    title="View your profile"
                    aria-label="View your profile"
                  >
                    {authorDetails?.avatar && (
                      <img
                        src={authorDetails.avatar}
                        alt={`${authorDetails.firstName || "User"} profile`}
                        onError={(e) => {
                          e.currentTarget.style.display = "none";

                          if (e.currentTarget.nextElementSibling) {
                            e.currentTarget.nextElementSibling.style.display =
                              "flex";
                          }
                        }}
                      />
                    )}

                    <span
                      className="myQuestions__avatarFallback"
                      style={{
                        display: authorDetails?.avatar ? "none" : "flex",
                      }}
                    >
                      {getInitials(authorDetails)}
                    </span>
                  </button>

                  {/* QUESTION CONTENT */}

                  <div className="myQuestions__content">
                    {/* TITLE AND ACTIONS */}

                    <div className="myQuestions__headerRow">
                      <h3 className="myQuestions__title">{question.title}</h3>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                        }}
                      >
                        <span className="myQuestions__badge">YOURS</span>

                        <button
                          type="button"
                          onClick={(e) => handleDeleteQuestion(targetHash, e)}
                          title="Delete this question"
                          aria-label="Delete question"
                          style={{
                            background: "transparent",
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

                    {/* QUESTION EXCERPT */}

                    <p className="myQuestions__excerpt">
                      {htmlToPlainText(question.content)}
                    </p>

                    {/* QUESTION METADATA */}

                    <div className="myQuestions__meta">
                      {/* REPLIES */}

                      <span className="myQuestions__metaReplies">
                        <MessageSquare size={13} />
                        {question.answerCount ?? 0} replies
                      </span>

                      {/* LIKE BUTTON */}

                      <button
                        type="button"
                        onClick={(e) => handleToggleLike(targetHash, e)}
                        title={
                          likeData.userLiked
                            ? "Unlike question"
                            : "Like question"
                        }
                        aria-label={
                          likeData.userLiked
                            ? "Unlike question"
                            : "Like question"
                        }
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          background: "transparent",
                          border: "none",
                          color: likeData.userLiked ? "#ef4444" : "#6b7280",
                          cursor: "pointer",
                          padding: "2px 6px",
                          borderRadius: "4px",
                          fontSize: "13px",
                          fontWeight: 500,
                          transition: "all 0.15s ease-in-out",
                        }}
                      >
                        <Heart
                          size={13}
                          fill={likeData.userLiked ? "#ef4444" : "none"}
                          color={
                            likeData.userLiked ? "#ef4444" : "currentColor"
                          }
                        />

                        <span>{likeData.count} likes</span>
                      </button>

                      {/* SEPARATOR */}

                      <span className="myQuestions__metaDot">•</span>

                      {/* CREATED DATE */}

                      <span>
                        {question.createdAt
                          ? timeAgo(question.createdAt)
                          : "Recently"}{" "}
                        by You
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* PAGINATION */}

        {!isLoading && !error && totalQuestions > 0 && (
          <Pagination
            currentPage={effectivePage}
            totalPages={totalPages}
            totalItems={totalQuestions}
            itemsPerPage={questionsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={handleItemsPerPageChange}
          />
        )}
      </section>
    </div>
  );
}
