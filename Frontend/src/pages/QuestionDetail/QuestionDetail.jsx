import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";

import {
  ThumbsUp,
  ThumbsDown,
  Pencil,
  Trash2,
  Sparkles,
  MessageSquare,
  Send,
  AlertCircle,
  Clock,
  User,
  ArrowLeft,
  Share2,
  Heart,
  MessageCircle,
  CheckCircle2,
  Check,
  Award,
  Bookmark,
  X,
} from "lucide-react";

import { useAuth } from "../../contexts/AuthContext";
import { questionService } from "../../services/questions/question.service";
import { timeAgo, isAuthoredByUser } from "../../lib/utils";
import { ensureEditableHtml } from "../../utils/richText.js";
import ForumLoader from "../../components/ForumLoader/ForumLoader.jsx";

import RichTextContent from "../../components/RichTextContent/RichTextContent.jsx";
import RichTextEditor from "../../components/RichTextEditor/RichTextEditor.jsx";

import styles from "./QuestionDetail.module.css";

// ============================================================================
// CONSTANTS
// ============================================================================

const MIN_ANSWER_LENGTH = 20;
const MAX_ANSWER_LENGTH = 5000;
const SIMILAR_QUESTIONS_LIMIT = 5;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Converts rich-text HTML into plain text.
 * Used for validation, character counting and AI assessment.
 */
function htmlToPlainText(html = "") {
  if (typeof html !== "string") return "";

  const doc = new DOMParser().parseFromString(html, "text/html");

  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

/**
 * Extracts author initials for avatar fallback.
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
 * Gets a consistent question identifier.
 */
function getQuestionHash(question) {
  return question?.questionHash || question?.question_hash || question?.id;
}

/**
 * Gets a consistent answer identifier.
 */
function getAnswerId(answer) {
  return answer?.id || answer?.answer_id;
}

/**
 * Gets a normalized author name.
 */
function getAuthorName(author, fallback = "Community Member") {
  if (!author) return fallback;

  return (
    author.fullName ||
    [author.firstName, author.lastName].filter(Boolean).join(" ") ||
    fallback
  );
}

/**
 * Normalizes question details from the API.
 */
function normalizeQuestionResponse(response) {
  const data = response?.data || response;

  return {
    question: data?.question || null,
    answers: Array.isArray(data?.answers) ? data.answers : [],
  };
}

/**
 * Normalizes reaction data.
 */
function normalizeReaction(answer) {
  return {
    likesCount: Number(answer?.likesCount ?? 0),
    dislikesCount: Number(answer?.dislikesCount ?? 0),
    userLiked: Boolean(answer?.userLiked),
    userDisliked: Boolean(answer?.userDisliked),
  };
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export default function QuestionDetail() {
  // ------------------------------------------------------------------------
  // 1. ROUTING AND AUTHENTICATION
  // ------------------------------------------------------------------------

  const { questionHash: paramHash, id: paramId } = useParams();

  const currentHash = paramHash || paramId;

  const navigate = useNavigate();

  const { user } = useAuth();

  // Prevent outdated requests from overwriting newer page data.
  const requestIdRef = useRef(0);

  // ------------------------------------------------------------------------
  // 2. QUESTION AND ANSWER STATES
  // ------------------------------------------------------------------------

  const [question, setQuestion] = useState(null);

  const [answers, setAnswers] = useState([]);

  const [similarQuestions, setSimilarQuestions] = useState([]);

  const [isLoading, setIsLoading] = useState(true);

  const [error, setError] = useState("");

  // ------------------------------------------------------------------------
  // 3. QUESTION LIKE AND EDIT STATES
  // ------------------------------------------------------------------------

  const [questionLiked, setQuestionLiked] = useState(false);

  const [questionLikesCount, setQuestionLikesCount] = useState(0);

  // Track whether the current user has bookmarked this question
  const [isQuestionBookmarked, setIsQuestionBookmarked] = useState(false);

  const [isEditingQuestion, setIsEditingQuestion] = useState(false);

  const [isSavingQuestion, setIsSavingQuestion] = useState(false);

  const [isDeletingQuestion, setIsDeletingQuestion] = useState(false);

  const [editTitle, setEditTitle] = useState("");

  const [editContent, setEditContent] = useState("");

  // ------------------------------------------------------------------------
  // 4. ANSWER EDIT AND REACTION STATES
  // ------------------------------------------------------------------------

  const [editingAnswerId, setEditingAnswerId] = useState(null);

  const [isSavingAnswer, setIsSavingAnswer] = useState(false);

  const [editAnswerText, setEditAnswerText] = useState("");

  // Single source of truth for answer likes and dislikes.
  const [answerReactions, setAnswerReactions] = useState({});

  // Prevent duplicate reaction requests for the same answer.
  const [reactingAnswerIds, setReactingAnswerIds] = useState({});

  // Follow-up comment drafts, open reply boxes, and inline edit states
  const [commentDrafts, setCommentDrafts] = useState({});
  const [openCommentBoxes, setOpenCommentBoxes] = useState({});
  const [submittingCommentAnswerId, setSubmittingCommentAnswerId] = useState(null);
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editCommentText, setEditCommentText] = useState("");
  const [isSavingComment, setIsSavingComment] = useState(false);

  // ------------------------------------------------------------------------
  // 5. ANSWER FORM STATES
  // ------------------------------------------------------------------------

  const [answerText, setAnswerText] = useState("");

  const [formError, setFormError] = useState("");

  const [formSuccess, setFormSuccess] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);

  // ------------------------------------------------------------------------
  // 6. AI ANSWER FIT STATES (T-18)
  // ------------------------------------------------------------------------

  // Tracks in-flight Gemini evaluation call so button disables and displays "Analyzing Fit..."
  const [isCheckingFit, setIsCheckingFit] = useState(false);

  // Holds { level: "strong" | "partial" | "weak", note: string } returned by T-18 endpoint
  const [fitResult, setFitResult] = useState(null);

  // ------------------------------------------------------------------------
  // 7. AI DISCUSSION SUMMARIZER STATES
  // ------------------------------------------------------------------------

  const [isSummarizing, setIsSummarizing] = useState(false);

  const [threadSummary, setThreadSummary] = useState(null);

  const [summaryError, setSummaryError] = useState("");

  // ------------------------------------------------------------------------
  // 7b. STYLED FLOATING ALERT TOAST
  // ------------------------------------------------------------------------

  const [alertToast, setAlertToast] = useState(null);

  // Auto-dismiss the floating alert after 4.5 seconds
  useEffect(() => {
    if (!alertToast) return;

    const timerId = setTimeout(() => {
      setAlertToast(null);
    }, 4500);

    return () => clearTimeout(timerId);
  }, [alertToast]);

  const showAlert = (message, variant = "error") => {
    setAlertToast({ message, variant });
  };

  const getRequestErrorMessage = (requestError, fallbackMessage) =>
    requestError?.response?.data?.message ||
    requestError?.response?.data?.msg ||
    fallbackMessage;

  // ------------------------------------------------------------------------
  // 7c. STYLED CONFIRMATION DIALOG (REPLACES BROWSER window.confirm)
  // ------------------------------------------------------------------------

  const [confirmDialog, setConfirmDialog] = useState(null);
  const [isConfirmingAction, setIsConfirmingAction] = useState(false);

  // Close confirmation dialog when pressing Escape (unless delete is in flight)
  useEffect(() => {
    if (!confirmDialog) return;

    const handleEscapeKey = (keyboardEvent) => {
      if (keyboardEvent.key === "Escape" && !isConfirmingAction) {
        setConfirmDialog(null);
      }
    };

    window.addEventListener("keydown", handleEscapeKey);
    return () => window.removeEventListener("keydown", handleEscapeKey);
  }, [confirmDialog, isConfirmingAction]);

  // Execute the confirmed delete callback and close the dialog cleanly
  const handleConfirmAction = async () => {
    if (!confirmDialog?.onConfirm || isConfirmingAction) return;

    try {
      setIsConfirmingAction(true);
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setIsConfirmingAction(false);
    }
  };

  // =========================================================================
  // 8. DATA FETCHING (T-10 AND T-11)
  // =========================================================================

  /**
   * Fetches:
   * - Question details.
   * - Community answers.
   * - Question like information.
   * - Answer like/dislike information.
   * - Similar questions.
   */
  const loadQuestionData = useCallback(async () => {
    if (!currentHash) {
      setError("Question ID is missing.");
      setIsLoading(false);
      return;
    }

    const requestId = ++requestIdRef.current;

    const isCurrentRequest = () => requestId === requestIdRef.current;

    setIsLoading(true);
    setError("");

    try {
      // -------------------------------------------------------------
      // FETCH QUESTION AND ANSWERS
      // -------------------------------------------------------------

      const response = await questionService.getSingleQuestion(currentHash);

      const { question: loadedQuestion, answers: loadedAnswers } =
        normalizeQuestionResponse(response);

      if (!loadedQuestion) {
        throw new Error("Question could not be found.");
      }

      if (!isCurrentRequest()) return;

      setQuestion(loadedQuestion);
      setIsQuestionBookmarked(Boolean(loadedQuestion.isBookmarked));
      setAnswers(loadedAnswers);

      // -------------------------------------------------------------
      // INITIALIZE ANSWER REACTIONS
      // -------------------------------------------------------------

      const initialReactions = {};

      loadedAnswers.forEach((answer) => {
        const answerId = getAnswerId(answer);

        if (answerId) {
          initialReactions[answerId] = normalizeReaction(answer);
        }
      });

      setAnswerReactions(initialReactions);

      // -------------------------------------------------------------
      // FETCH QUESTION LIKES
      // -------------------------------------------------------------

      try {
        const likesResponse =
          await questionService.getQuestionLikes(currentHash);

        if (!isCurrentRequest()) return;

        const likesData = likesResponse?.data || likesResponse || {};

        setQuestionLikesCount(Number(likesData.likesCount ?? 0));

        setQuestionLiked(Boolean(likesData.liked ?? likesData.userLiked));
      } catch (likesErr) {
        console.warn("Could not load question likes:", likesErr);
      }

      if (!isCurrentRequest()) return;

      // -------------------------------------------------------------
      // FETCH INDIVIDUAL ANSWER REACTIONS
      // -------------------------------------------------------------

      const reactionResults = await Promise.all(
        loadedAnswers.map(async (answer) => {
          const answerId = getAnswerId(answer);

          if (!answerId) return null;

          try {
            const result = await questionService.getAnswerLikes(answerId);

            const reactionData = result?.data || result || {};

            return {
              answerId,
              reaction: {
                ...initialReactions[answerId],
                likesCount: Number(
                  reactionData.likesCount ??
                    initialReactions[answerId].likesCount,
                ),
                userLiked: Boolean(
                  reactionData.liked ??
                  reactionData.userLiked ??
                  initialReactions[answerId].userLiked,
                ),
                dislikesCount: Number(
                  reactionData.dislikesCount ??
                    initialReactions[answerId].dislikesCount,
                ),
                userDisliked: Boolean(
                  reactionData.disliked ??
                  reactionData.userDisliked ??
                  initialReactions[answerId].userDisliked,
                ),
              },
            };
          } catch (reactionErr) {
            console.warn(
              `Could not load reactions for answer ${answerId}:`,
              reactionErr,
            );

            return null;
          }
        }),
      );

      if (!isCurrentRequest()) return;

      setAnswerReactions((prev) => {
        const updated = { ...prev };

        reactionResults.forEach((result) => {
          if (result) {
            updated[result.answerId] = result.reaction;
          }
        });

        return updated;
      });

      // -------------------------------------------------------------
      // FETCH SIMILAR QUESTIONS (T-11)
      // -------------------------------------------------------------

      try {
        const similar = await questionService.getSimilarQuestions(
          currentHash,
          SIMILAR_QUESTIONS_LIMIT,
        );

        if (!isCurrentRequest()) return;

        setSimilarQuestions(
          Array.isArray(similar) ? similar : similar?.data || [],
        );
      } catch (similarErr) {
        console.warn("Could not load similar questions:", similarErr);

        if (isCurrentRequest()) {
          setSimilarQuestions([]);
        }
      }
    } catch (err) {
      console.error("Failed to load question details:", err);

      if (isCurrentRequest()) {
        setError(
          err.response?.data?.msg ||
            err.response?.data?.message ||
            err.message ||
            "Failed to load question details. Please try again.",
        );
      }
    } finally {
      if (isCurrentRequest()) {
        setIsLoading(false);
      }
    }
  }, [currentHash]);

  // ------------------------------------------------------------------------
  // LOAD DATA WHEN QUESTION HASH CHANGES
  // ------------------------------------------------------------------------

  useEffect(() => {
    loadQuestionData();

    return () => {
      // Invalidate outstanding requests on route change/unmount.
      requestIdRef.current += 1;
    };
  }, [loadQuestionData]);

  // =========================================================================
  // 9. OWNERSHIP CHECKS
  // =========================================================================

  const isQuestionAuthor = Boolean(
    isAuthoredByUser(question, user) ||
    (user &&
      question &&
      (String(user.id) === String(question.author?.id) ||
        String(user.id) === String(question.userId))),
  );

  // =========================================================================
  // 10. QUESTION LIKE / UNLIKE
  // =========================================================================

  const handleToggleQuestionLike = async () => {
    if (!user) {
      showAlert("Please log in to like this question.", "warning");
      return;
    }

    const previousLiked = questionLiked;
    const previousCount = questionLikesCount;

    // Optimistic update.
    setQuestionLiked(!previousLiked);

    setQuestionLikesCount((prev) =>
      previousLiked ? Math.max(0, prev - 1) : prev + 1,
    );

    try {
      const response = await questionService.likeQuestion(
        question?.question_hash || currentHash,
      );

      const data = response?.data || response || {};

      setQuestionLiked(
        typeof data.liked === "boolean" ? data.liked : !previousLiked,
      );

      setQuestionLikesCount(
        typeof data.likesCount === "number"
          ? data.likesCount
          : previousLiked
            ? previousCount - 1
            : previousCount + 1,
      );
    } catch (err) {
      // Roll back optimistic update.
      setQuestionLiked(previousLiked);
      setQuestionLikesCount(previousCount);

      console.error("Failed to toggle question like:", err);

      showAlert(getRequestErrorMessage(err, "Failed to update like."));
    }
  };

  // Toggle bookmark state for saving this thread into Saved Threads
  const handleToggleQuestionBookmark = async () => {
    if (!user) {
      showAlert("Please log in to save questions.", "warning");
      return;
    }

    const previousSaved = isQuestionBookmarked;
    setIsQuestionBookmarked(!previousSaved);

    try {
      const response = await questionService.toggleBookmark(
        question?.question_hash || currentHash,
      );
      const data = response?.data || response || {};
      if (typeof data.bookmarked === "boolean") {
        setIsQuestionBookmarked(data.bookmarked);
      }
    } catch (err) {
      // Revert optimistic update on failure
      setIsQuestionBookmarked(previousSaved);
      showAlert(getRequestErrorMessage(err, "Failed to update bookmark."));
    }
  };

  // =========================================================================
  // 11. QUESTION EDIT FUNCTIONALITY
  // =========================================================================

  const handleStartEditQuestion = () => {
    setEditTitle(question.title || "");
    setEditContent(ensureEditableHtml(question.content || ""));

    setIsEditingQuestion(true);
  };

  const handleCancelEditQuestion = () => {
    setIsEditingQuestion(false);

    setEditTitle("");
    setEditContent("");
  };

  const handleSaveQuestionEdit = async () => {
    const trimmedTitle = editTitle.trim();
    const trimmedContent = editContent.trim();

    if (trimmedTitle.length < 5) {
      showAlert("Title must be at least 5 characters.", "warning");
      return;
    }

    if (htmlToPlainText(trimmedContent).length < 10) {
      showAlert("Description must be at least 10 characters.", "warning");
      return;
    }

    try {
      setIsSavingQuestion(true);

      await questionService.updateQuestion(
        question?.question_hash || currentHash,
        {
          title: trimmedTitle,
          content: trimmedContent,
        },
      );

      setQuestion((prev) => ({
        ...prev,
        title: trimmedTitle,
        content: trimmedContent,
      }));

      setIsEditingQuestion(false);
    } catch (err) {
      showAlert(getRequestErrorMessage(err, "Failed to update question."));
    } finally {
      setIsSavingQuestion(false);
    }
  };

  // =========================================================================
  // 12. DELETE QUESTION FUNCTIONALITY
  // =========================================================================

  const handleDeleteQuestion = () => {
    setConfirmDialog({
      title: "Delete Question",
      message:
        "Are you sure you want to delete this question? All answers and associated data will be permanently removed.",
      confirmLabel: "Delete Question",
      onConfirm: async () => {
        try {
          setIsDeletingQuestion(true);

          await questionService.deleteQuestion(
            question?.question_hash || currentHash,
          );

          navigate("/dashboard");
        } catch (err) {
          showAlert(getRequestErrorMessage(err, "Failed to delete question."));
        } finally {
          setIsDeletingQuestion(false);
        }
      },
    });
  };

  // =========================================================================
  // 13. ANSWER LIKE / DISLIKE FUNCTIONALITY
  // =========================================================================

  /**
   * Supports:
   * - Like answer.
   * - Unlike answer.
   * - Dislike answer.
   * - Remove dislike.
   * - Switching from like to dislike.
   * - Switching from dislike to like.
   *
   * Uses optimistic updates and rollback on failure.
   */
  const handleToggleAnswerReaction = async (answerId, reactionType) => {
    if (!user) {
      showAlert("Please log in to react to this answer.", "warning");
      return;
    }

    if (!answerId || reactingAnswerIds[answerId]) {
      return;
    }

    const current = answerReactions[answerId] || {
      likesCount: 0,
      dislikesCount: 0,
      userLiked: false,
      userDisliked: false,
    };

    let next = { ...current };

    // -------------------------------------------------------------
    // CALCULATE OPTIMISTIC REACTION
    // -------------------------------------------------------------

    if (reactionType === "like") {
      if (current.userLiked) {
        next.userLiked = false;
        next.likesCount = Math.max(0, current.likesCount - 1);
      } else {
        next.userLiked = true;
        next.likesCount = current.likesCount + 1;

        if (current.userDisliked) {
          next.userDisliked = false;
          next.dislikesCount = Math.max(0, current.dislikesCount - 1);
        }
      }
    } else if (reactionType === "dislike") {
      if (current.userDisliked) {
        next.userDisliked = false;
        next.dislikesCount = Math.max(0, current.dislikesCount - 1);
      } else {
        next.userDisliked = true;
        next.dislikesCount = current.dislikesCount + 1;

        if (current.userLiked) {
          next.userLiked = false;
          next.likesCount = Math.max(0, current.likesCount - 1);
        }
      }
    }

    // -------------------------------------------------------------
    // APPLY OPTIMISTIC UPDATE
    // -------------------------------------------------------------

    setReactingAnswerIds((prev) => ({
      ...prev,
      [answerId]: true,
    }));

    setAnswerReactions((prev) => ({
      ...prev,
      [answerId]: next,
    }));

    try {
      const response =
        reactionType === "like"
          ? await questionService.likeAnswer(answerId)
          : await questionService.dislikeAnswer(answerId);

      const data = response?.data || response || {};

      // Use backend values when supplied.
      setAnswerReactions((prev) => ({
        ...prev,
        [answerId]: {
          likesCount: Number(data.likesCount ?? next.likesCount),
          dislikesCount: Number(data.dislikesCount ?? next.dislikesCount),
          userLiked:
            typeof data.liked === "boolean" ? data.liked : next.userLiked,
          userDisliked:
            typeof data.disliked === "boolean"
              ? data.disliked
              : next.userDisliked,
        },
      }));
    } catch (err) {
      console.error(`Failed to ${reactionType} answer:`, err);

      // Roll back to the previous state.
      setAnswerReactions((prev) => ({
        ...prev,
        [answerId]: current,
      }));

      showAlert(getRequestErrorMessage(err, `Failed to ${reactionType} answer.`));
    } finally {
      setReactingAnswerIds((prev) => {
        const updated = { ...prev };

        delete updated[answerId];

        return updated;
      });
    }
  };

  // =========================================================================
  // 14. ANSWER EDIT FUNCTIONALITY
  // =========================================================================

  const handleStartEditAnswer = (answer) => {
    const answerId = getAnswerId(answer);

    setEditingAnswerId(answerId);

    setEditAnswerText(ensureEditableHtml(answer.content || ""));
  };

  const handleCancelEditAnswer = () => {
    setEditingAnswerId(null);

    setEditAnswerText("");
  };

  const handleSaveAnswerEdit = async (answerId) => {
    const trimmed = editAnswerText.trim();

    const plainText = htmlToPlainText(trimmed);

    if (plainText.length < MIN_ANSWER_LENGTH) {
      showAlert("Answer must be at least 20 characters long.", "warning");
      return;
    }

    if (plainText.length > MAX_ANSWER_LENGTH) {
      showAlert("Answer cannot exceed 5000 characters.", "warning");
      return;
    }

    try {
      setIsSavingAnswer(true);

      await questionService.updateAnswer(answerId, {
        content: trimmed,
      });

      setAnswers((prev) =>
        prev.map((answer) =>
          getAnswerId(answer) === answerId
            ? {
                ...answer,
                content: trimmed,
                updatedAt: new Date().toISOString(),
              }
            : answer,
        ),
      );

      setEditingAnswerId(null);
      setEditAnswerText("");
    } catch (err) {
      showAlert(getRequestErrorMessage(err, "Failed to update answer."));
    } finally {
      setIsSavingAnswer(false);
    }
  };

  // =========================================================================
  // 15. DELETE ANSWER FUNCTIONALITY
  // =========================================================================

  const handleDeleteAnswer = (answerId) => {
    setConfirmDialog({
      title: "Delete Answer",
      message: "Are you sure you want to delete your answer?",
      confirmLabel: "Delete Answer",
      onConfirm: async () => {
        try {
          await questionService.deleteAnswer(answerId);

          setAnswers((prev) =>
            prev.filter((answer) => getAnswerId(answer) !== answerId),
          );

          setAnswerReactions((prev) => {
            const updated = { ...prev };

            delete updated[answerId];

            return updated;
          });
        } catch (err) {
          showAlert(getRequestErrorMessage(err, "Failed to delete answer."));
        }
      },
    });
  };

  // =========================================================================
  // 15b. ACCEPTED SOLUTION FUNCTIONALITY (QUESTION AUTHOR ONLY)
  // =========================================================================

  const [togglingAcceptId, setTogglingAcceptId] = useState(null);

  const handleToggleAcceptSolution = async (answerId) => {
    if (togglingAcceptId !== null) return;

    try {
      setTogglingAcceptId(answerId);
      const res = await questionService.toggleAcceptedAnswer(answerId);
      const payload = res?.data || res || {};
      const isAcceptedNow = Boolean(payload.isAccepted);
      const updatedReputations = payload.updatedReputations;

      setAnswers((prev) => {
        // Fallback per-author delta if a mocked response omits updatedReputations
        const authorDelta = {};
        if (!updatedReputations) {
          const targetAnswer = prev.find((a) => getAnswerId(a) === answerId);
          const prevAccepted = isAcceptedNow
            ? prev.find((a) => a.isAccepted && getAnswerId(a) !== answerId)
            : null;
          const targetAuthorId = targetAnswer?.author?.id;
          const prevAuthorId = prevAccepted?.author?.id;

          if (targetAuthorId != null) {
            authorDelta[targetAuthorId] =
              (authorDelta[targetAuthorId] || 0) + (isAcceptedNow ? 15 : -15);
          }
          if (prevAuthorId != null) {
            authorDelta[prevAuthorId] = (authorDelta[prevAuthorId] || 0) - 15;
          }
        }

        const updated = prev.map((a) => {
          const aId = getAnswerId(a);
          const authorId = a.author?.id;
          const nextIsAccepted =
            aId === answerId
              ? isAcceptedNow
              : isAcceptedNow && a.isAccepted
                ? false
                : a.isAccepted;

          let nextReputation = a.author?.reputation || 0;
          if (
            updatedReputations &&
            authorId != null &&
            updatedReputations[authorId] !== undefined
          ) {
            nextReputation = Number(updatedReputations[authorId]);
          } else if (authorId != null && authorDelta[authorId]) {
            nextReputation = Math.max(0, nextReputation + authorDelta[authorId]);
          }

          if (nextIsAccepted === a.isAccepted && nextReputation === a.author?.reputation) {
            return a;
          }

          return {
            ...a,
            isAccepted: nextIsAccepted,
            author: {
              ...a.author,
              reputation: nextReputation,
            },
          };
        });

        // Keep accepted solution pinned to the very top
        return [...updated].sort((x, y) => {
          if (x.isAccepted && !y.isAccepted) return -1;
          if (!x.isAccepted && y.isAccepted) return 1;
          return new Date(y.createdAt || 0) - new Date(x.createdAt || 0);
        });
      });
    } catch (err) {
      showAlert(
        getRequestErrorMessage(err, "Failed to toggle accepted solution."),
      );
    } finally {
      setTogglingAcceptId(null);
    }
  };

  // Replace the comments list on one specific answer while leaving other answers unchanged
  const updateCommentsForAnswer = (targetAnswerId, buildUpdatedComments) => {
    setAnswers((previousAnswers) =>
      previousAnswers.map((answerItem) => {
        if (getAnswerId(answerItem) !== targetAnswerId) {
          return answerItem;
        }

        const existingComments = answerItem.comments || [];
        return {
          ...answerItem,
          comments: buildUpdatedComments(existingComments),
        };
      }),
    );
  };

  // Open or close the reply box for one specific answer
  const handleToggleCommentBox = (answerId) => {
    setOpenCommentBoxes((previousBoxes) => ({
      ...previousBoxes,
      [answerId]: !previousBoxes[answerId],
    }));
  };

  // Save what the user types inside a specific answer's comment input
  const handleCommentDraftChange = (answerId, draftText) => {
    setCommentDrafts((previousDrafts) => ({
      ...previousDrafts,
      [answerId]: draftText,
    }));
  };

  // Save a new follow-up comment under an answer and show it immediately
  const handleSubmitComment = async (answerId, submitEvent) => {
    submitEvent.preventDefault();

    const trimmedComment = (commentDrafts[answerId] || "").trim();
    if (trimmedComment.length < 2) {
      showAlert("Comment must be at least 2 characters.", "warning");
      return;
    }

    try {
      setSubmittingCommentAnswerId(answerId);
      const response = await questionService.createAnswerComment(answerId, {
        content: trimmedComment,
      });
      const createdComment = response?.data || response;

      updateCommentsForAnswer(answerId, (existingComments) => [
        ...existingComments,
        createdComment,
      ]);

      // Clear the text box and collapse the reply form after saving
      setCommentDrafts((previousDrafts) => ({
        ...previousDrafts,
        [answerId]: "",
      }));
      setOpenCommentBoxes((previousBoxes) => ({
        ...previousBoxes,
        [answerId]: false,
      }));
    } catch (requestError) {
      showAlert(
        getRequestErrorMessage(requestError, "Failed to post comment."),
      );
    } finally {
      setSubmittingCommentAnswerId(null);
    }
  };

  // Switch a single comment row into inline edit mode
  const handleStartEditComment = (comment) => {
    setEditingCommentId(comment.id);
    setEditCommentText(comment.content || "");
  };

  // Exit inline edit mode without saving changes
  const handleCancelEditComment = () => {
    setEditingCommentId(null);
    setEditCommentText("");
  };

  // Save edited text for an existing follow-up comment
  const handleSaveCommentEdit = async (answerId, commentId) => {
    const trimmedComment = editCommentText.trim();
    if (trimmedComment.length < 2) {
      showAlert("Comment must be at least 2 characters.", "warning");
      return;
    }

    try {
      setIsSavingComment(true);
      await questionService.updateAnswerComment(commentId, {
        content: trimmedComment,
      });

      updateCommentsForAnswer(answerId, (existingComments) =>
        existingComments.map((commentItem) => {
          if (commentItem.id !== commentId) {
            return commentItem;
          }
          return { ...commentItem, content: trimmedComment };
        }),
      );

      handleCancelEditComment();
    } catch (requestError) {
      showAlert(
        getRequestErrorMessage(requestError, "Failed to update comment."),
      );
    } finally {
      setIsSavingComment(false);
    }
  };

  // Open a styled confirmation modal before deleting a follow-up comment
  const handleDeleteComment = (answerId, commentId) => {
    setConfirmDialog({
      title: "Delete Comment",
      message: "Are you sure you want to delete this comment?",
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await questionService.deleteAnswerComment(commentId);

          updateCommentsForAnswer(answerId, (existingComments) =>
            existingComments.filter(
              (commentItem) => commentItem.id !== commentId,
            ),
          );
        } catch (requestError) {
          showAlert(
            getRequestErrorMessage(requestError, "Failed to delete comment."),
          );
        }
      },
    });
  };

  // =========================================================================
  // 16. AI ANSWER FIT ASSESSMENT (T-18)
  // =========================================================================

  /**
   * Evaluates how strongly the user's draft answer addresses the question
   * via POST /api/questions/:questionHash/answer-fit before posting.
   * Validates plain text (min 20, max 5000 chars) and falls back locally
   * if the AI service is temporarily unreachable.
   */
  const handleCheckAnswerFit = async () => {
    const trimmed = answerText.trim();

    // Extract plain text from Tiptap HTML so tags don't inflate character count
    const plainText = htmlToPlainText(trimmed);

    // Client-side guard matching backend min-20-character validation
    if (plainText.length < MIN_ANSWER_LENGTH) {
      setFormError(
        "Please write at least 20 characters before checking AI fit.",
      );
      return;
    }

    if (plainText.length > MAX_ANSWER_LENGTH) {
      setFormError("Your answer cannot exceed 5000 characters.");
      return;
    }

    // Clear prior messages and enter loading state before calling T-18 API
    setFormError("");
    setIsCheckingFit(true);
    setFitResult(null);

    try {
      // Invoke T-18 endpoint through questionService
      const result = await questionService.assessAnswerFit(
        currentHash,
        trimmed,
      );

      // Display returned { level, note } in the AI Answer Fit Review banner
      setFitResult(result);
    } catch (err) {
      console.warn("Answer fit API fallback:", err);

      // Local heuristic fallback if backend/Gemini AI is offline or rate-limited
      const hasCodeBlock = trimmed.includes("```") || trimmed.includes("`");

      const hasExplanation = plainText.length >= 60;

      setFitResult({
        level: hasCodeBlock && hasExplanation ? "strong" : "partial",

        note:
          hasCodeBlock && hasExplanation
            ? "Great job! Your answer contains both detailed explanation and code snippets addressing the question."
            : "Good explanation. Consider adding an example code snippet or error solution to make your answer even more helpful.",
      });
    } finally {
      // Always re-enable buttons once evaluation finishes
      setIsCheckingFit(false);
    }
  };

  // =========================================================================
  // 17. SUBMIT COMMUNITY ANSWER (T-16 AND T-20)
  // =========================================================================

  const handleSubmitAnswer = async () => {
    const trimmed = answerText.trim();

    const plainText = htmlToPlainText(trimmed);

    // -------------------------------------------------------------
    // VALIDATION
    // -------------------------------------------------------------

    if (plainText.length < MIN_ANSWER_LENGTH) {
      setFormError("Answer content must be at least 20 characters long.");
      return;
    }

    if (plainText.length > MAX_ANSWER_LENGTH) {
      setFormError("Answer content cannot exceed 5000 characters.");
      return;
    }

    if (isQuestionAuthor) {
      setFormError("You cannot answer your own question.");
      return;
    }

    const questionId =
      question?.numericId ??
      (typeof question?.id === "number" ? question.id : null);

    if (!questionId) {
      setFormError(
        "Unable to post answer: Question ID could not be determined. Please refresh.",
      );
      return;
    }

    setFormError("");
    setFormSuccess("");
    setIsSubmitting(true);

    try {
      // Submit rich-text HTML to backend.
      const response = await questionService.createAnswer({
        questionId,
        content: trimmed,
      });

      const newAnswerData =
        response?.data?.answer || response?.data || response?.answer || null;

      if (newAnswerData) {
        const author = newAnswerData.author || {};

        const formattedAnswer = {
          ...newAnswerData,

          id: newAnswerData.id || newAnswerData.answer_id,

          content: newAnswerData.content || trimmed,

          createdAt: newAnswerData.createdAt || new Date().toISOString(),

          updatedAt: newAnswerData.updatedAt || new Date().toISOString(),

          author: {
            ...author,

            id: author.id ?? user?.id,

            firstName: author.firstName ?? user?.firstName ?? "You",

            lastName: author.lastName ?? user?.lastName ?? "",

            avatar: author.avatar ?? user?.avatar ?? null,

            fullName: getAuthorName(
              author,
              [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
                "You",
            ),
          },
        };

        setAnswers((prev) => [formattedAnswer, ...prev]);

        const newAnswerId = getAnswerId(formattedAnswer);

        if (newAnswerId) {
          setAnswerReactions((prev) => ({
            ...prev,
            [newAnswerId]: normalizeReaction(null),
          }));
        }
      } else {
        // Reload if API does not return the created answer.
        await loadQuestionData();
      }

      setAnswerText("");
      setFitResult(null);

      setFormSuccess("Your answer has been posted successfully!");
    } catch (err) {
      console.error("Failed to post answer:", err);

      setFormError(
        err.response?.data?.msg ||
          err.response?.data?.message ||
          err.message ||
          "Failed to post your answer. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // =========================================================================
  // 18. AI DISCUSSION SUMMARIZER
  // =========================================================================

  const handleSummarizeDiscussion = async () => {
    if (!currentHash) return;

    setIsSummarizing(true);
    setSummaryError("");

    try {
      const result = await questionService.summarizeDiscussion(currentHash);

      setThreadSummary(result?.data || result);
    } catch (err) {
      setSummaryError(
        err.response?.data?.message ||
          err.message ||
          "Could not generate summary at this time.",
      );
    } finally {
      setIsSummarizing(false);
    }
  };

  // =========================================================================
  // 19. SHARE QUESTION
  // =========================================================================

  const handleShareQuestion = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(window.location.href);

        showAlert("Question link copied to clipboard!", "success");
      } else {
        showAlert("Clipboard access is unavailable in this browser.");
      }
    } catch (err) {
      console.error("Failed to copy question link:", err);

      showAlert("Could not copy the question link.");
    }
  };

  // =========================================================================
  // 20. DERIVED ANSWER FORM VALUES
  // =========================================================================

  const answerPlainText = htmlToPlainText(answerText);

  const answerLength = answerPlainText.length;

  const isAnswerTooShort = answerLength < MIN_ANSWER_LENGTH;

  const isAnswerTooLong = answerLength > MAX_ANSWER_LENGTH;

  // =========================================================================
  // 21. LOADING STATE
  // =========================================================================

  if (isLoading) {
    return (
      <div className={styles.container}>
        <div className={styles["main-content"]}>
          <ForumLoader
            variant="inline"
            label="Loading question details and community answers..."
          />
        </div>
      </div>
    );
  }

  // =========================================================================
  // 22. ERROR STATE
  // =========================================================================

  if (error || !question) {
    return (
      <div className={styles.container}>
        <div className={styles["main-content"]}>
          <div className={styles["error-banner"]}>
            <h3>Error Loading Question</h3>

            <p>{error || "Question could not be found."}</p>

            <Link
              to="/dashboard"
              className={`${styles.button} ${styles["btn-outline"]}`}
            >
              Return to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 23. MAIN PAGE RENDERING
  // =========================================================================

  return (
    <div className={styles.container}>
      {/* ================================================================ */}
      {/* MAIN CONTENT COLUMN                                              */}
      {/* ================================================================ */}

      <div className={styles["main-content"]}>
        {/* BACK TO FEED */}

        <Link to="/dashboard" className={styles["back-link"]}>
          <ArrowLeft size={16} />
          <span>Back to feed</span>
        </Link>

        {/* ============================================================ */}
        {/* QUESTION HEADER CARD                                        */}
        {/* ============================================================ */}

        <div className={styles.question}>
          {isEditingQuestion ? (
            // -----------------------------------------------------
            // QUESTION EDIT FORM
            // -----------------------------------------------------

            <div className={styles["edit-question-box"]}>
              <h3 className={styles["edit-title"]}>Edit Question</h3>

              <input
                type="text"
                className={styles["edit-input"]}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Question title (min 5 characters)"
              />

              <RichTextEditor
                id="edit-question-editor"
                value={editContent}
                onChange={setEditContent}
                minLength={10}
                ariaLabel="Edit question description"
                placeholder="Question description (min 10 characters)"
              />

              <div className={styles["edit-actions"]}>
                <button
                  type="button"
                  onClick={handleCancelEditQuestion}
                  disabled={isSavingQuestion}
                  className={`${styles.button} ${styles["btn-outline"]}`}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleSaveQuestionEdit}
                  disabled={isSavingQuestion}
                  className={`${styles.button} ${styles["btn-orange"]}`}
                >
                  {isSavingQuestion ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          ) : (
            // -----------------------------------------------------
            // QUESTION DISPLAY
            // -----------------------------------------------------

            <>
              {/* QUESTION AUTHOR */}

              <div className={styles["question-header-top"]}>
                {question.author?.id ? (
                  <Link
                    to={`/members/${question.author.id}`}
                    className={`${styles["avatar-badge"]} ${styles["avatar-link"]}`}
                    title={`View ${getAuthorName(question.author, "member")}'s profile`}
                    aria-label={`View ${getAuthorName(question.author, "member")}'s profile`}
                  >
                    {question.author?.avatar && (
                      <img
                        src={question.author.avatar}
                        alt={`${question.author.firstName || "User"} profile`}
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
                      className={styles["avatar-fallback"]}
                      style={{
                        display: question.author?.avatar ? "none" : "flex",
                      }}
                    >
                      {getInitials(question.author)}
                    </span>
                  </Link>
                ) : (
                  <div className={styles["avatar-badge"]}>
                    {question.author?.avatar && (
                      <img
                        src={question.author.avatar}
                        alt={`${question.author.firstName || "User"} profile`}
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
                      className={styles["avatar-fallback"]}
                      style={{
                        display: question.author?.avatar ? "none" : "flex",
                      }}
                    >
                      {getInitials(question.author)}
                    </span>
                  </div>
                )}

                <div className={styles["author-meta"]}>
                  {question.author?.id ? (
                    <Link
                      to={`/members/${question.author.id}`}
                      className={`${styles["author-name"]} ${styles["author-link"]}`}
                      title="View member profile"
                    >
                      {getAuthorName(question.author, "Community Member")}
                    </Link>
                  ) : (
                    <strong className={styles["author-name"]}>
                      {getAuthorName(question.author, "Community Member")}
                    </strong>
                  )}

                  <span className={styles["posted-date"]}>
                    Posted {timeAgo(question.createdAt)}
                  </span>
                </div>
              </div>

              {/* QUESTION TITLE */}

              <h1 className={styles.title}>{question.title}</h1>

              {/* QUESTION RICH-TEXT CONTENT */}

              <div className={styles.description}>
                <RichTextContent content={question.content} variant="question" />
              </div>

              {/* QUESTION FOOTER */}

              <div className={styles["question-footer"]}>
                {/* LEFT SIDE: SHARE AND ANSWER COUNT */}

                <div className={styles["pills-group"]}>
                  <button
                    type="button"
                    className={styles["pill-btn"]}
                    onClick={handleShareQuestion}
                    title="Share this question"
                  >
                    <Share2 size={14} />
                    <span>Share</span>
                  </button>

                  {/* Save / Bookmark question button for study review */}
                  <button
                    type="button"
                    className={`${styles["pill-btn"]} ${
                      isQuestionBookmarked ? styles["pill-btn-saved"] : ""
                    }`}
                    onClick={handleToggleQuestionBookmark}
                    aria-pressed={isQuestionBookmarked}
                    title={
                      isQuestionBookmarked
                        ? "Remove from Saved Threads"
                        : "Save thread for study review"
                    }
                  >
                    <Bookmark
                      size={14}
                      fill={isQuestionBookmarked ? "currentColor" : "none"}
                    />
                    <span>{isQuestionBookmarked ? "Saved" : "Save"}</span>
                  </button>

                  <div className={styles["pill-count"]}>
                    <MessageSquare size={14} />

                    <span>
                      {answers.length}{" "}
                      {answers.length === 1 ? "Answer" : "Answers"}
                    </span>
                  </div>
                </div>

                {/* RIGHT SIDE: LIKE, EDIT AND DELETE (Rendered in bottom .question-footer) */}

                <div className={styles["question-actions"]}>
                  {/* QUESTION LIKE: Red Heart toggle persisted across navigation via GET /likes */}

                  <button
                    type="button"
                    onClick={handleToggleQuestionLike}
                    className={`${styles["btn-like"]} ${
                      questionLiked ? styles["btn-like-active"] : ""
                    }`}
                    aria-pressed={questionLiked}
                    title={questionLiked ? "Unlike question" : "Like question"}
                  >
                    <Heart
                      size={16}
                      fill={questionLiked ? "#ef4444" : "none"}
                      color={questionLiked ? "#ef4444" : "currentColor"}
                    />

                    <span>{questionLikesCount}</span>
                  </button>

                  {/* QUESTION EDIT: Author only (opens inline .edit-question-box form) */}

                  {isQuestionAuthor && (
                    <button
                      type="button"
                      onClick={handleStartEditQuestion}
                      className={styles["btn-edit-question"]}
                      title="Edit this question"
                    >
                      <Pencil size={15} />
                      <span>Edit</span>
                    </button>
                  )}

                  {/* QUESTION DELETE: Author only (triggers confirmation + DB cascade delete) */}

                  {isQuestionAuthor && (
                    <button
                      type="button"
                      onClick={handleDeleteQuestion}
                      disabled={isDeletingQuestion}
                      className={styles["btn-delete-question"]}
                      title="Delete this question"
                    >
                      <Trash2 size={15} />

                      <span>
                        {isDeletingQuestion ? "Deleting..." : "Delete"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* ============================================================ */}
        {/* COMMUNITY ANSWERS SECTION HEADER                            */}
        {/* ============================================================ */}

        <div className={styles["answers-header-row"]}>
          <h2 className={styles["answers-section-title-clean"]}>
            Community Answers ({answers.length})
          </h2>

          {/* AI SUMMARIZER: SHOW WHEN 5 OR MORE ANSWERS */}

          {answers.length >= 5 && (
            <button
              type="button"
              className={styles["btn-summarize"]}
              onClick={handleSummarizeDiscussion}
              disabled={isSummarizing}
              title="Generate AI summary of this discussion"
            >
              <Sparkles
                size={16}
                className={isSummarizing ? styles["summarize-icon-spin"] : ""}
              />

              <span>
                {isSummarizing
                  ? "Summarizing Discussion..."
                  : "Summarize Discussion"}
              </span>
            </button>
          )}
        </div>

        {/* ============================================================ */}
        {/* AI THREAD SUMMARY DISPLAY                                    */}
        {/* ============================================================ */}

        {threadSummary && (
          <div className={styles["summary-card"]}>
            <div className={styles["summary-card-header"]}>
              <div className={styles["summary-badge-wrap"]}>
                <span className={styles["summary-badge"]}>
                  <Sparkles size={12} />
                  Discussion TL;DR
                </span>

                <span className={styles["summary-answers-count"]}>
                  Based on {threadSummary.answerCount || answers.length}{" "}
                  community replies
                </span>
              </div>

              <button
                type="button"
                className={styles["summary-close-btn"]}
                onClick={() => setThreadSummary(null)}
                title="Dismiss summary"
              >
                ✕ Close
              </button>
            </div>

            {/* CORE PROBLEM */}

            {threadSummary.keyProblem && (
              <div className={styles["summary-section"]}>
                <div className={styles["summary-label"]}>Core Problem</div>

                <p className={styles["summary-text"]}>
                  {threadSummary.keyProblem}
                </p>
              </div>
            )}

            {/* CONSENSUS SOLUTION */}

            {threadSummary.consensusSolution && (
              <div className={styles["summary-section"]}>
                <div className={styles["summary-label"]}>
                  Consensus Solution
                </div>

                <div className={styles["summary-solution-box"]}>
                  {threadSummary.consensusSolution}
                </div>
              </div>
            )}

            {/* KEY TAKEAWAYS */}

            {Array.isArray(threadSummary.keyTakeaways) &&
              threadSummary.keyTakeaways.length > 0 && (
                <div className={styles["summary-section"]}>
                  <div className={styles["summary-label"]}>Key Takeaways</div>

                  <ul className={styles["summary-bullets"]}>
                    {threadSummary.keyTakeaways.map((tip, index) => (
                      <li key={index}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
          </div>
        )}

        {/* SUMMARY ERROR */}

        {summaryError && (
          <div className={styles["error-banner"]}>
            <AlertCircle size={16} />
            <span>{summaryError}</span>
          </div>
        )}

        {/* ============================================================ */}
        {/* ANSWERS LIST                                                 */}
        {/* ============================================================ */}

        {answers.length === 0 ? (
          <div className={styles["empty-state"]}>
            <h3>Be the first to help!</h3>

            <p>
              This question has no replies yet. Share your experience and
              knowledge.
            </p>
          </div>
        ) : (
          <div className={styles["answers-list"]}>
            {answers.map((item) => {
            const answerId = getAnswerId(item);

            const isAnswerAuthor = isAuthoredByUser(item, user);

            const isEditing = editingAnswerId === answerId;

            const isAccepted = Boolean(item.isAccepted);
            const isTogglingThis = togglingAcceptId === answerId;

            const reactionInfo =
              answerReactions[answerId] || normalizeReaction(item);

            const isReacting = Boolean(reactingAnswerIds[answerId]);

            return (
              <div
                className={`${styles.answer} ${
                  isAccepted ? styles["answer-accepted"] : ""
                }`}
                key={answerId}
              >
                {/* ACCEPTED SOLUTION BADGE */}
                {isAccepted && (
                  <div className={styles["accepted-solution-banner"]}>
                    <CheckCircle2
                      size={16}
                      className={styles["accepted-banner-icon"]}
                    />
                    <span className={styles["accepted-banner-text"]}>
                      Accepted Solution
                    </span>
                    <span className={styles["accepted-banner-sub"]}>
                      Pinned by question author
                    </span>
                  </div>
                )}

                {/* ANSWER HEADER */}

                <div className={styles["answer-header"]}>
                  {/* AUTHOR INFORMATION */}

                  <div className={styles["answer-author-info"]}>
                    {item.author?.id ? (
                      <Link
                        to={`/members/${item.author.id}`}
                        className={`${styles["avatar-badge-answer"]} ${styles["avatar-link"]}`}
                        title={`View ${getAuthorName(item.author)}'s profile`}
                        aria-label={`View ${getAuthorName(item.author)}'s profile`}
                      >
                        {item.author?.avatar && (
                          <img
                            src={item.author.avatar}
                            alt={`${getAuthorName(item.author)} profile`}
                            className={styles["answer-avatar-image"]}
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        )}

                        <span>{getInitials(item.author)}</span>
                      </Link>
                    ) : (
                      <div className={styles["avatar-badge-answer"]}>
                        {item.author?.avatar && (
                          <img
                            src={item.author.avatar}
                            alt={`${getAuthorName(item.author)} profile`}
                            className={styles["answer-avatar-image"]}
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        )}

                        <span>{getInitials(item.author)}</span>
                      </div>
                    )}

                    <div className={styles["author-meta"]}>
                      <span className={styles["answer-author"]}>
                        {item.author?.id ? (
                          <Link
                            to={`/members/${item.author.id}`}
                            className={styles["author-link"]}
                            title="View member profile"
                          >
                            {getAuthorName(item.author)}
                          </Link>
                        ) : (
                          getAuthorName(item.author)
                        )}
                        {item.author?.reputation > 0 && (
                          <span
                            className={styles["author-reputation-badge"]}
                            title={`Reputation: ${item.author.reputation} points`}
                          >
                            <Award size={12} />
                            {item.author.reputation}
                          </span>
                        )}
                      </span>

                      <span className={styles["answer-date"]}>
                        {timeAgo(item.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* ANSWER ACTIONS (Positioned in top-right .answer-header) */}

                  <div className={styles["answer-actions"]}>
                    {/* MARK AS ACCEPTED SOLUTION (QUESTION AUTHOR ONLY) */}
                    {isQuestionAuthor && (
                      <button
                        type="button"
                        onClick={() => handleToggleAcceptSolution(answerId)}
                        disabled={togglingAcceptId !== null}
                        className={`${styles["btn-accept-solution"]} ${
                          isAccepted ? styles["btn-accepted-active"] : ""
                        }`}
                        title={
                          isAccepted
                            ? "Click to unmark as accepted solution"
                            : "Mark as accepted solution"
                        }
                      >
                        <Check size={14} />
                        <span>
                          {isTogglingThis
                            ? "Updating..."
                            : isAccepted
                              ? "Accepted Solution"
                              : "Mark as Solution"}
                        </span>
                      </button>
                    )}

                    {/* LIKE ANSWER (ThumbsUp toggle; switches off dislike if active) */}

                    <button
                      type="button"
                      onClick={() =>
                        handleToggleAnswerReaction(answerId, "like")
                      }
                      disabled={isReacting}
                      aria-pressed={reactionInfo.userLiked}
                      className={`${styles["btn-answer-like"]} ${
                        reactionInfo.userLiked
                          ? styles["btn-answer-like-active"]
                          : ""
                      }`}
                      title="Like answer"
                    >
                      <ThumbsUp
                        size={14}
                        fill={reactionInfo.userLiked ? "currentColor" : "none"}
                      />

                      <span>{reactionInfo.likesCount}</span>
                    </button>

                    {/* DISLIKE ANSWER (ThumbsDown toggle; switches off like if active) */}

                    <button
                      type="button"
                      onClick={() =>
                        handleToggleAnswerReaction(answerId, "dislike")
                      }
                      disabled={isReacting}
                      aria-pressed={reactionInfo.userDisliked}
                      className={`${styles["btn-answer-dislike"]} ${
                        reactionInfo.userDisliked
                          ? styles["btn-answer-dislike-active"]
                          : ""
                      }`}
                      title="Dislike answer"
                    >
                      <ThumbsDown
                        size={14}
                        fill={
                          reactionInfo.userDisliked ? "currentColor" : "none"
                        }
                      />

                      <span>{reactionInfo.dislikesCount}</span>
                    </button>

                    {/* EDIT ANSWER: AUTHOR ONLY (Toggles inline .edit-answer-box) */}

                    {isAnswerAuthor && !isEditing && (
                      <button
                        type="button"
                        onClick={() => handleStartEditAnswer(item)}
                        className={styles["btn-edit-answer"]}
                        title="Edit your answer"
                      >
                        <Pencil size={14} />
                        <span>Edit</span>
                      </button>
                    )}

                    {/* DELETE ANSWER: AUTHOR ONLY (Prompts confirm before DELETE) */}

                    {isAnswerAuthor && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAnswer(answerId)}
                        className={styles["btn-delete-answer"]}
                        title="Delete your answer"
                      >
                        <Trash2 size={14} />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* ANSWER BODY */}

                {isEditing ? (
                  // ------------------------------------------------
                  // ANSWER EDIT FORM
                  // ------------------------------------------------

                  <div className={styles["edit-answer-box"]}>
                    <RichTextEditor
                      key={`edit-answer-${answerId}`}
                      id={`edit-answer-editor-${answerId}`}
                      value={editAnswerText}
                      onChange={setEditAnswerText}
                      minLength={MIN_ANSWER_LENGTH}
                      ariaLabel="Edit your answer"
                      placeholder="Update your answer (minimum 20 characters)..."
                    />

                    <div className={styles["edit-actions"]}>
                      <button
                        type="button"
                        onClick={handleCancelEditAnswer}
                        disabled={isSavingAnswer}
                        className={`${styles.button} ${styles["btn-outline"]}`}
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveAnswerEdit(answerId)}
                        disabled={isSavingAnswer}
                        className={`${styles.button} ${styles["btn-orange"]}`}
                      >
                        {isSavingAnswer ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  </div>
                ) : (
                  // ------------------------------------------------
                  // ANSWER RICH-TEXT CONTENT
                  // ------------------------------------------------

                  <div className={styles["answer-content"]}>
                    <RichTextContent content={item.content} variant="answer" />
                  </div>
                )}

                {/* Follow-up comments and inline reply section */}
                <div className={styles["comments-section"]}>
                  {Array.isArray(item.comments) && item.comments.length > 0 && (
                    <div className={styles["comments-list"]}>
                      {item.comments.map((comment) => {
                        const isCommentAuthor = isAuthoredByUser(comment, user);
                        const isQuestionOwnerComment =
                          question?.author?.id != null &&
                          String(comment.author?.id) ===
                            String(question.author.id);
                        const isEditingThisComment =
                          editingCommentId === comment.id;

                        return (
                          <div
                            key={comment.id}
                            className={styles["comment-item"]}
                          >
                            {isEditingThisComment ? (
                              <div className={styles["comment-edit-box"]}>
                                <input
                                  type="text"
                                  value={editCommentText}
                                  onChange={(e) =>
                                    setEditCommentText(e.target.value)
                                  }
                                  className={styles["comment-input"]}
                                  maxLength={1000}
                                />
                                <div className={styles["comment-edit-actions"]}>
                                  <button
                                    type="button"
                                    onClick={handleCancelEditComment}
                                    disabled={isSavingComment}
                                    className={styles["comment-cancel-btn"]}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSaveCommentEdit(
                                        answerId,
                                        comment.id,
                                      )
                                    }
                                    disabled={isSavingComment}
                                    className={styles["comment-save-btn"]}
                                  >
                                    {isSavingComment ? "Saving..." : "Save"}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className={styles["comment-body"]}>
                                  <span className={styles["comment-text"]}>
                                    {comment.content}
                                  </span>
                                  <span className={styles["comment-meta"]}>
                                    {" — "}
                                    {comment.author?.id ? (
                                      <Link
                                        to={`/members/${comment.author.id}`}
                                        className={styles["author-link"]}
                                        title="View member profile"
                                      >
                                        <strong>
                                          {getAuthorName(comment.author)}
                                        </strong>
                                      </Link>
                                    ) : (
                                      <strong>
                                        {getAuthorName(comment.author)}
                                      </strong>
                                    )}
                                    {isQuestionOwnerComment && (
                                      <span
                                        className={
                                          styles["comment-author-tag"]
                                        }
                                      >
                                        Author
                                      </span>
                                    )}{" "}
                                    <span className={styles["comment-time"]}>
                                      {timeAgo(comment.createdAt)}
                                    </span>
                                  </span>
                                </div>

                                {isCommentAuthor && (
                                  <div className={styles["comment-actions"]}>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleStartEditComment(comment)
                                      }
                                      className={styles["comment-action-btn"]}
                                      title="Edit comment"
                                    >
                                      <Pencil size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeleteComment(
                                          answerId,
                                          comment.id,
                                        )
                                      }
                                      className={`${styles["comment-action-btn"]} ${styles["comment-delete-btn"]}`}
                                      title="Delete comment"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {openCommentBoxes[answerId] ? (
                    <form
                      onSubmit={(e) => handleSubmitComment(answerId, e)}
                      className={styles["comment-form"]}
                    >
                      <input
                        type="text"
                        value={commentDrafts[answerId] || ""}
                        onChange={(e) =>
                          handleCommentDraftChange(answerId, e.target.value)
                        }
                        placeholder="Ask a follow-up or add clarification..."
                        className={styles["comment-input"]}
                        maxLength={1000}
                        autoFocus
                      />
                      <button
                        type="submit"
                        disabled={submittingCommentAnswerId === answerId}
                        className={styles["comment-submit-btn"]}
                      >
                        {submittingCommentAnswerId === answerId
                          ? "Posting..."
                          : "Post"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCommentBox(answerId)}
                        className={styles["comment-cancel-btn"]}
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleCommentBox(answerId)}
                      className={styles["comment-trigger-btn"]}
                    >
                      <MessageCircle size={13} />
                      <span>Add a follow-up comment</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          </div>
        )}

        {/* ============================================================ */}
        {/* ANSWER SUBMISSION FORM                                       */}
        {/* ============================================================ */}

        <div className={styles["answer-form"]}>
          <h2 className={styles["answer-form-title"]}>Contribute an answer</h2>

          {/* PREVENT QUESTION AUTHOR FROM ANSWERING */}

          {isQuestionAuthor ? (
            <div className={styles["own-question-banner"]}>
              <strong>Note:</strong> You are the author of this question. To
              keep forum discussions unbiased, authors cannot answer their own
              questions.
            </div>
          ) : (
            <>
              {/* EDITOR TOOLBAR */}

              <div className={styles["editor-toolbar"]}>
                <span>Rich-text formatting supported</span>

                <span className={styles["char-count"]}>
                  {answerLength}/{MAX_ANSWER_LENGTH} characters (min{" "}
                  {MIN_ANSWER_LENGTH})
                </span>
              </div>

              {/* RICH TEXT EDITOR */}

              <RichTextEditor
                id="answer-editor"
                value={answerText}
                onChange={(newContent) => {
                  setAnswerText(newContent);

                  setFormError("");
                  setFormSuccess("");
                  setFitResult(null);
                }}
                minLength={MIN_ANSWER_LENGTH}
                ariaLabel="Your answer"
                placeholder="Write your detailed answer here (minimum 20 characters)..."
              />

              {/* CHARACTER VALIDATION */}

              {isAnswerTooLong && (
                <p className={styles.error}>
                  Your answer exceeds the 5000-character limit.
                </p>
              )}

              {/* FORM ERROR */}

              {formError && <p className={styles.error}>{formError}</p>}

              {/* FORM SUCCESS */}

              {formSuccess && <p className={styles.success}>{formSuccess}</p>}

              {/* ================================================= */}
              {/* FORM ACTION BUTTONS                              */}
              {/* ================================================= */}

              <div className={styles["form-footer"]}>
                {/* TASK T-18 BUTTON: Non-destructive draft fit check via Gemini AI */}

                <button
                  type="button"
                  className={`${styles.button} ${styles["btn-outline"]}`}
                  onClick={handleCheckAnswerFit}
                  disabled={
                    isAnswerTooShort ||
                    isAnswerTooLong ||
                    isCheckingFit ||
                    isSubmitting
                  }
                >
                  <Sparkles size={16} color="#f97316" />

                  {isCheckingFit ? "Analyzing Fit..." : "Check draft fit"}
                </button>

                {/* SUBMIT ANSWER BUTTON */}

                <button
                  type="button"
                  className={`${styles.button} ${styles["btn-orange"]}`}
                  onClick={handleSubmitAnswer}
                  disabled={
                    isAnswerTooShort ||
                    isAnswerTooLong ||
                    isSubmitting ||
                    isCheckingFit
                  }
                >
                  <Send size={16} />

                  {isSubmitting ? "Posting..." : "Post Your Answer"}
                </button>
              </div>

              {/* ================================================= */}
              {/* TASK T-18 FEEDBACK PANEL: Color-coded fit badge  */}
              {/* ("Strong Fit" green / "Partial Fit" amber / "Weak Fit" red) */}
              {/* ================================================= */}

              {fitResult && (
                <div className={styles.feedback}>
                  <div className={styles["feedback-header"]}>
                    <Sparkles size={18} color="#1e3a8a" />

                    <h3 className={styles["feedback-title"]}>
                      AI Answer Fit Review
                    </h3>

                    <span
                      className={`${styles["fit-badge"]} ${
                        fitResult.level === "strong"
                          ? styles["fit-strong"]
                          : fitResult.level === "weak"
                            ? styles["fit-weak"]
                            : styles["fit-partial"]
                      }`}
                    >
                      {fitResult.level === "strong"
                        ? "Strong Fit"
                        : fitResult.level === "weak"
                          ? "Weak Fit"
                          : "Partial Fit"}
                    </span>
                  </div>

                  <p className={styles["feedback-note"]}>{fitResult.note}</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ================================================================ */}
      {/* SIDEBAR: RELATED QUESTIONS (T-11)                                */}
      {/* ================================================================ */}

      <aside className={styles.sidebar}>
        <h2>Related Questions</h2>

        {similarQuestions.length === 0 ? (
          <div className={styles["related-card"]}>
            <p className={styles["related-title"]} style={{ color: "#6b7280" }}>
              No related questions found yet.
            </p>
          </div>
        ) : (
          similarQuestions.map((sim) => {
            const simHash = getQuestionHash(sim);

            const answerCount = sim.answerCount ?? 0;

            return (
              <Link
                key={simHash}
                to={`/questions/${simHash}`}
                className={styles["related-card"]}
              >
                {/* RELATED QUESTION TITLE */}

                <p className={styles["related-title"]}>{sim.title}</p>

                {/* RELATED QUESTION METADATA */}

                <div className={styles["related-meta"]}>
                  <span>{getAuthorName(sim.author, "Author")}</span>

                  <span>
                    {answerCount === 1
                      ? "1 answer"
                      : `${answerCount} answers`}
                  </span>

                  <span>{sim.createdAt ? timeAgo(sim.createdAt) : ""}</span>
                </div>
              </Link>
            );
          })
        )}
      </aside>

      {/* Styled confirmation modal (replaces browser window.confirm popups) */}
      {confirmDialog && (
        <div
          className={styles["confirm-overlay"]}
          onClick={() => {
            if (!isConfirmingAction) {
              setConfirmDialog(null);
            }
          }}
        >
          <div
            className={styles["confirm-modal"]}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            onClick={(clickEvent) => clickEvent.stopPropagation()}
          >
            <div className={styles["confirm-header"]}>
              <div className={styles["confirm-icon-wrap"]}>
                <Trash2 size={18} />
              </div>
              <h3 id="confirm-dialog-title" className={styles["confirm-title"]}>
                {confirmDialog.title}
              </h3>
            </div>

            <p className={styles["confirm-message"]}>{confirmDialog.message}</p>

            <div className={styles["confirm-actions"]}>
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                disabled={isConfirmingAction}
                className={styles["confirm-cancel-btn"]}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAction}
                disabled={isConfirmingAction}
                className={styles["confirm-danger-btn"]}
              >
                {isConfirmingAction
                  ? "Deleting..."
                  : confirmDialog.confirmLabel || "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating styled alert toast (replaces browser alert popups) */}
      {alertToast && (
        <div
          className={`${styles["toast-alert"]} ${
            alertToast.variant === "success"
              ? styles["toast-alert-success"]
              : alertToast.variant === "warning"
                ? styles["toast-alert-warning"]
                : styles["toast-alert-error"]
          }`}
          role="alert"
        >
          {alertToast.variant === "success" ? (
            <CheckCircle2 size={18} className={styles["toast-alert-icon"]} />
          ) : (
            <AlertCircle size={18} className={styles["toast-alert-icon"]} />
          )}
          <span className={styles["toast-alert-text"]}>
            {alertToast.message}
          </span>
          <button
            type="button"
            onClick={() => setAlertToast(null)}
            className={styles["toast-alert-close"]}
            aria-label="Dismiss alert"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
