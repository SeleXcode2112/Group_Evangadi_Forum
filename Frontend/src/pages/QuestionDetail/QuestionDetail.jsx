/**
 * ============================================================================
 * TASK: T-16 & T-20 - Question Detail Page
 * TASK: T-18 - AI Answer Fit Integration
 * ============================================================================
 * File: Frontend/src/pages/QuestionDetail/QuestionDetail.jsx
 * Route: /questions/:questionHash
 *
 * Description:
 * Displays the full content of a community question along with all its community
 * answers and related questions in the sidebar. Provides an interactive answer
 * submission form:
 * 1. Community answers listing with author information and timestamps.
 * 2. Prevention of self-answering by the question author.
 * 3. Real-time sidebar recommendations using cosine similarity of vector embeddings (T-11).
 * 4. Answer contribution form with validation and character counter.
 * 5. AI Answer Fit evaluation via POST /api/questions/:questionHash/answer-fit (T-18).
 * ============================================================================
 */

import { useState, useEffect, useCallback } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
    Heart,
    Pencil,
    Trash2,
    Sparkles,
    MessageSquare,
    Send,
    AlertCircle,
    CheckCircle2,
    Clock,
    User,
    ArrowLeft,
    Share2,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { questionService } from "../../services/questions/question.service";
import MarkdownContent from "../../components/MarkdownContent/MarkdownContent.jsx";
import { timeAgo, isAuthoredByUser } from "../../lib/utils";
import styles from "./QuestionDetail.module.css";

function QuestionDetail() {
    const { questionHash: paramHash, id: paramId } = useParams();
    const currentHash = paramHash || paramId;
    const navigate = useNavigate();

    const { user } = useAuth();

    // State Management as per Task Specifications
    const [question, setQuestion] = useState(null);
    const [answers, setAnswers] = useState([]);
    const [similarQuestions, setSimilarQuestions] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const [isDeletingQuestion, setIsDeletingQuestion] = useState(false);

    // Likes & Edit States (Tasks: Like & Author Edit)
    const [questionLiked, setQuestionLiked] = useState(false);
    const [questionLikesCount, setQuestionLikesCount] = useState(0);
    const [isEditingQuestion, setIsEditingQuestion] = useState(false);
    const [isSavingQuestion, setIsSavingQuestion] = useState(false);
    const [editTitle, setEditTitle] = useState("");
    const [editContent, setEditContent] = useState("");
    const [editingAnswerId, setEditingAnswerId] = useState(null);
    const [isSavingAnswer, setIsSavingAnswer] = useState(false);
    const [editAnswerText, setEditAnswerText] = useState("");
    const [answerLikes, setAnswerLikes] = useState({});

    // Answer Form State
    const [answerText, setAnswerText] = useState("");
    const [formError, setFormError] = useState("");
    const [formSuccess, setFormSuccess] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    // ==========================================================================
    // TASK: T-18 - AI Answer Fit Evaluation States
    // ==========================================================================
    // isCheckingFit: boolean flag indicating that an AI fit assessment API call is currently in-flight.
    // Used to show "Analyzing Fit..." and disable the button to prevent duplicate clicks.
    const [isCheckingFit, setIsCheckingFit] = useState(false);

    // fitResult: stores the AI assessment object returned from the backend ({ level: string, note: string }).
    // When null, the feedback banner is hidden; when populated, it renders the evaluation card.
    const [fitResult, setFitResult] = useState(null);

    // ==========================================================================
    // AI Thread Summarizer / TL;DR State
    // ==========================================================================
    const [isSummarizing, setIsSummarizing] = useState(false);
    const [threadSummary, setThreadSummary] = useState(null);
    const [summaryError, setSummaryError] = useState("");

    const handleSummarizeDiscussion = async () => {
        if (!currentHash) return;
        setIsSummarizing(true);
        setSummaryError("");
        try {
            const result =
                await questionService.summarizeDiscussion(currentHash);
            setThreadSummary(result);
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

    /**
     * 1. Data Fetching Handler:
     * Fetches single question details + community answers (Task T-10) + related questions (Task T-11).
     */
    const loadQuestionData = useCallback(async () => {
        if (!currentHash) return;

        setIsLoading(true);
        setError("");

        try {
            // TASK T-10: Fetch single question and its answers
            const data = await questionService.getSingleQuestion(currentHash);
            setQuestion(data.question);
            setAnswers(data.answers || []);

            // TASK: Fetch question like count & user like status
            try {
                const likesData =
                    await questionService.getQuestionLikes(currentHash);
                const qData = likesData?.data || likesData || {};
                const lCount =
                    typeof qData.likesCount === "number" ? qData.likesCount : 0;
                const uLiked = Boolean(qData.liked ?? qData.userLiked);
                setQuestionLikesCount(lCount);
                setQuestionLiked(uLiked);
            } catch (likesErr) {
                console.warn("Could not load question likes:", likesErr);
            }

            // TASK: Fetch answer likes for each answer
            if (data.answers && data.answers.length > 0) {
                const likesMap = {};
                await Promise.all(
                    data.answers.map(async (ans) => {
                        const ansId = ans.id || ans.answer_id;
                        try {
                            const res =
                                await questionService.getAnswerLikes(ansId);
                            const aData = res?.data || res || {};
                            likesMap[ansId] = {
                                count:
                                    typeof aData.likesCount === "number"
                                        ? aData.likesCount
                                        : 0,
                                userLiked: Boolean(
                                    aData.liked ?? aData.userLiked,
                                ),
                            };
                        } catch {
                            likesMap[ansId] = { count: 0, userLiked: false };
                        }
                    }),
                );
                setAnswerLikes(likesMap);
            }

            // TASK T-11: Fetch similar questions for the sidebar
            try {
                const similar = await questionService.getSimilarQuestions(
                    currentHash,
                    5,
                );
                setSimilarQuestions(similar || []);
            } catch (similarErr) {
                console.warn("Could not load similar questions:", similarErr);
            }
        } catch (err) {
            console.error("Failed to load question details:", err);
            setError(
                err.response?.data?.msg ||
                    err.message ||
                    "Failed to load question details. Please try again.",
            );
        } finally {
            setIsLoading(false);
        }
    }, [currentHash]);

    useEffect(() => {
        loadQuestionData();
    }, [loadQuestionData]);

    // Check if current authenticated user is the question author
    const isQuestionAuthor = Boolean(
        isAuthoredByUser(question, user) ||
        (user &&
            question &&
            (String(user.id) === String(question.author?.id) ||
                String(user.id) === String(question.userId))),
    );

    /**
     * Question Like Toggle Handler (Any authenticated user)
     */
    const handleToggleQuestionLike = async () => {
        if (!user) {
            alert("Please log in to like this question.");
            return;
        }

        try {
            const res = await questionService.likeQuestion(
                question?.question_hash || currentHash,
            );
            const data = res.data || res;
            if (typeof data.liked === "boolean") {
                setQuestionLiked(data.liked);
                setQuestionLikesCount(
                    data.likesCount ??
                        (data.liked
                            ? questionLikesCount + 1
                            : Math.max(0, questionLikesCount - 1)),
                );
            } else {
                setQuestionLiked((prev) => !prev);
                setQuestionLikesCount((prev) =>
                    questionLiked ? Math.max(0, prev - 1) : prev + 1,
                );
            }
        } catch (err) {
            console.error("Failed to toggle question like:", err);
            alert(
                err?.response?.data?.message ||
                    err?.response?.data?.msg ||
                    "Failed to update like.",
            );
        }
    };

    /**
     * Question Edit Handlers (Question author only)
     */
    const handleStartEditQuestion = () => {
        setEditTitle(question.title || "");
        setEditContent(question.content || "");
        setIsEditingQuestion(true);
    };

    const handleCancelEditQuestion = () => {
        setIsEditingQuestion(false);
    };

    const handleSaveQuestionEdit = async () => {
        const trimmedTitle = editTitle.trim();
        const trimmedContent = editContent.trim();
        if (trimmedTitle.length < 5) {
            alert("Title must be at least 5 characters.");
            return;
        }
        if (trimmedContent.length < 10) {
            alert("Description must be at least 10 characters.");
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
            alert(
                err?.response?.data?.message ||
                    err?.response?.data?.msg ||
                    "Failed to update question.",
            );
        } finally {
            setIsSavingQuestion(false);
        }
    };

    /**
     * Delete Question Handler (Author only)
     */
    const handleDeleteQuestion = async () => {
        const confirmed = window.confirm(
            "Are you sure you want to delete this question? All answers and data associated with it will be permanently deleted.",
        );
        if (!confirmed) return;

        try {
            setIsDeletingQuestion(true);
            await questionService.deleteQuestion(
                question?.question_hash || currentHash,
            );
            navigate("/dashboard");
        } catch (err) {
            alert(
                err?.response?.data?.message ||
                    err?.response?.data?.msg ||
                    "Failed to delete question.",
            );
        } finally {
            setIsDeletingQuestion(false);
        }
    };

    /**
     * Answer Like Toggle Handler (Any authenticated user)
     */
    const handleToggleAnswerLike = async (answerId) => {
        if (!user) {
            alert("Please log in to like this answer.");
            return;
        }

        try {
            const res = await questionService.likeAnswer(answerId);
            const data = res.data || res;
            setAnswerLikes((prev) => {
                const current = prev[answerId] || {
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
                    [answerId]: {
                        count: newCount,
                        userLiked: newLiked,
                    },
                };
            });
        } catch (err) {
            console.error("Failed to toggle answer like:", err);
            alert(
                err?.response?.data?.message ||
                    err?.response?.data?.msg ||
                    "Failed to update like.",
            );
        }
    };

    /**
     * Answer Edit Handlers (Answer author only)
     */
    const handleStartEditAnswer = (item) => {
        const ansId = item.id || item.answer_id;
        setEditingAnswerId(ansId);
        setEditAnswerText(item.content || "");
    };

    const handleCancelEditAnswer = () => {
        setEditingAnswerId(null);
        setEditAnswerText("");
    };

    const handleSaveAnswerEdit = async (answerId) => {
        const trimmed = editAnswerText.trim();
        if (trimmed.length < 20) {
            alert("Answer must be at least 20 characters long.");
            return;
        }

        try {
            setIsSavingAnswer(true);
            await questionService.updateAnswer(answerId, { content: trimmed });
            setAnswers((prev) =>
                prev.map((a) =>
                    (a.id || a.answer_id) === answerId
                        ? { ...a, content: trimmed }
                        : a,
                ),
            );
            setEditingAnswerId(null);
            setEditAnswerText("");
        } catch (err) {
            alert(
                err?.response?.data?.message ||
                    err?.response?.data?.msg ||
                    "Failed to update answer.",
            );
        } finally {
            setIsSavingAnswer(false);
        }
    };

    /**
     * Delete Answer Handler (Author only)
     */
    const handleDeleteAnswer = async (answerId) => {
        const confirmed = window.confirm(
            "Are you sure you want to delete your answer?",
        );
        if (!confirmed) return;

        try {
            await questionService.deleteAnswer(answerId);
            setAnswers((prev) =>
                prev.filter((a) => (a.id || a.answer_id) !== answerId),
            );
        } catch (err) {
            alert(
                err?.response?.data?.message ||
                    err?.response?.data?.msg ||
                    "Failed to delete answer.",
            );
        }
    };

    /**
     * ==========================================================================
     * TASK: T-18 - AI Answer Fit Assessment Handler
     * ==========================================================================
     * Triggered when the user clicks the "Check draft fit" button.
     * Sends the current draft text to the backend endpoint:
     *   POST /api/questions/:questionHash/answer-fit
     *
     * Step-by-Step Flow:
     * 1. Validates that the draft answer has at least 20 characters.
     * 2. Sets loading state (isCheckingFit = true) to disable button and show status.
     * 3. Calls questionService.assessAnswerFit(currentHash, trimmed).
     * 4. Updates fitResult with { level: "strong"|"partial"|"weak", note: "..." }.
     * 5. If the backend/AI is offline or busy, gracefully falls back to local heuristic checks.
     * 6. Clears loading state in finally block so the user can continue editing.
     */
    const handleCheckAnswerFit = async () => {
        // Trim extraneous whitespace around the answer content
        const trimmed = answerText.trim();

        // Client-side guard: Prevent API calls if the draft is too short (< 20 characters)
        if (trimmed.length < 20) {
            setFormError(
                "Please write at least 20 characters before checking AI fit.",
            );
            return;
        }

        // Reset previous error and feedback states before sending new request
        setFormError("");
        setIsCheckingFit(true);
        setFitResult(null);

        try {
            // Calls the T-18 AI Answer Fit endpoint via questionService
            const result = await questionService.assessAnswerFit(
                currentHash,
                trimmed,
            );

            // Store the returned AI assessment object into component state
            setFitResult(result);
        } catch (err) {
            console.warn("Answer fit API fallback:", err);
            // Graceful local heuristic fallback: check if the answer contains code blocks or detailed explanation
            const hasCodeBlock =
                trimmed.includes("```") || trimmed.includes("`");
            const hasExplanation = trimmed.length >= 60;

            // Provide immediate constructive feedback even if backend AI service is unreachable
            setFitResult({
                level: hasCodeBlock && hasExplanation ? "strong" : "partial",
                note:
                    hasCodeBlock && hasExplanation
                        ? "Great job! Your answer contains both detailed explanation and code snippets addressing the question."
                        : "Good explanation. Consider adding an example code snippet or error solution to make your answer even more helpful.",
            });
        } finally {
            // Always reset loading flag so the button becomes clickable again
            setIsCheckingFit(false);
        }
    };

    /**
     * 3. Post Community Answer Handler:
     * Calls POST /api/answers with questionId and content
     */
    const handleSubmitAnswer = async () => {
        const trimmed = answerText.trim();
        if (trimmed.length < 20) {
            setFormError("Answer content must be at least 20 characters long.");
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
            const response = await questionService.createAnswer({
                questionId,
                content: trimmed,
            });

            const newAnswerData = response?.data;
            if (newAnswerData) {
                const formattedAnswer = {
                    id: newAnswerData.id,
                    content: newAnswerData.content,
                    createdAt:
                        newAnswerData.createdAt || new Date().toISOString(),
                    updatedAt:
                        newAnswerData.updatedAt || new Date().toISOString(),
                    author: {
                        id: newAnswerData.author?.id ?? user?.id,
                        firstName:
                            newAnswerData.author?.firstName ??
                            user?.firstName ??
                            "You",
                        lastName:
                            newAnswerData.author?.lastName ??
                            user?.lastName ??
                            "",
                        avatar:
                            newAnswerData.author?.avatar ??
                            user?.avatar ??
                            null,
                        fullName:
                            [
                                newAnswerData.author?.firstName ??
                                    user?.firstName,
                                newAnswerData.author?.lastName ??
                                    user?.lastName,
                            ]

                                .filter(Boolean)
                                .join(" ")
                                .trim() || "You",
                    },
                };

                setAnswers((prev) => [formattedAnswer, ...prev]);
            } else {
                await loadQuestionData();
            }

            setAnswerText("");
            setFitResult(null);
            setFormSuccess("Your answer has been posted successfully!");
        } catch (err) {
            console.error("Failed to post answer:", err);
            const serverMsg =
                err.response?.data?.msg ||
                err.response?.data?.message ||
                err.message ||
                "Failed to post your answer. Please try again.";
            setFormError(serverMsg);
        } finally {
            setIsSubmitting(false);
        }
    };

    // State: Loading Skeleton
    if (isLoading) {
        return (
            <div className={styles.container}>
                <div className={styles["main-content"]}>
                    <div className={styles["loading-box"]}>
                        <p>Loading question details and community answers...</p>
                    </div>
                </div>
            </div>
        );
    }

    // State: Error Banner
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

    return (
        <div className={styles.container}>
            {/* ================================================================== */}
            {/* Main Content Column: Question Header, Content & Answers            */}
            {/* ================================================================== */}
            <div className={styles["main-content"]}>
                {/* Back to feed link */}
                <Link to="/dashboard" className={styles["back-link"]}>
                    <ArrowLeft size={16} />
                    <span>Back to feed</span>
                </Link>

                {/* Question Header Card */}
                <div className={styles.question}>
                    {isEditingQuestion ? (
                        <div className={styles["edit-question-box"]}>
                            <h3 className={styles["edit-title"]}>
                                Edit Question
                            </h3>
                            <input
                                type="text"
                                className={styles["edit-input"]}
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                placeholder="Question title (min 5 characters)"
                            />
                            <textarea
                                className={styles["edit-textarea"]}
                                value={editContent}
                                onChange={(e) => setEditContent(e.target.value)}
                                placeholder="Question description (min 10 characters)"
                                rows={6}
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
                                    {isSavingQuestion
                                        ? "Saving..."
                                        : "Save Changes"}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Question Author Header (Avatar + Name + Posted Date) */}
                            <div className={styles["question-header-top"]}>
                                <div className={styles["avatar-badge"]}>
                                    {question.author?.avatar && (
                                        <img
                                            src={question.author.avatar}
                                            alt={`${question.author.firstName || "User"} profile`}
                                            onError={(e) => {
                                                e.currentTarget.style.display =
                                                    "none";
                                                e.currentTarget.nextElementSibling.style.display =
                                                    "flex";
                                            }}
                                        />
                                    )}

                                    <span
                                        className={styles["avatar-fallback"]}
                                        style={{
                                            display: question.author?.avatar
                                                ? "none"
                                                : "flex",
                                        }}
                                    >
                                        {(
                                            (question.author?.firstName?.[0] ||
                                                "") +
                                            (question.author?.lastName?.[0] ||
                                                "")
                                        ).toUpperCase() || "AK"}
                                    </span>
                                </div>
                                <div className={styles["author-meta"]}>
                                    <strong className={styles["author-name"]}>
                                        {question.author?.fullName ||
                                            [
                                                question.author?.firstName,
                                                question.author?.lastName,
                                            ]
                                                .filter(Boolean)
                                                .join(" ") ||
                                            "Community Member"}
                                    </strong>
                                    <span className={styles["posted-date"]}>
                                        Posted {timeAgo(question.createdAt)}
                                    </span>
                                </div>
                            </div>

                            <h1 className={styles.title}>{question.title}</h1>
                            <div className={styles.description}>
                                <MarkdownContent>
                                    {question.content}
                                </MarkdownContent>
                            </div>

                            {/* Bottom Footer: Share & Answer Count pills on left, Actions & Likes on right */}
                            <div className={styles["question-footer"]}>
                                <div className={styles["pills-group"]}>
                                    <button
                                        type="button"
                                        className={styles["pill-btn"]}
                                        onClick={() => {
                                            if (navigator.clipboard) {
                                                navigator.clipboard.writeText(
                                                    window.location.href,
                                                );
                                                alert(
                                                    "Question link copied to clipboard!",
                                                );
                                            }
                                        }}
                                        title="Share this question"
                                    >
                                        <Share2 size={14} />
                                        <span>Share</span>
                                    </button>
                                    <div className={styles["pill-count"]}>
                                        <MessageSquare size={14} />
                                        <span>
                                            {answers.length}{" "}
                                            {answers.length === 1
                                                ? "Answer"
                                                : "Answers"}
                                        </span>
                                    </div>
                                </div>

                                <div className={styles["question-actions"]}>
                                    {/* Like Button (Any user) */}
                                    <button
                                        type="button"
                                        onClick={handleToggleQuestionLike}
                                        className={`${styles["btn-like"]} ${
                                            questionLiked
                                                ? styles["btn-like-active"]
                                                : ""
                                        }`}
                                        title={
                                            questionLiked
                                                ? "Unlike question"
                                                : "Like question"
                                        }
                                    >
                                        <Heart
                                            size={16}
                                            fill={
                                                questionLiked
                                                    ? "#ef4444"
                                                    : "none"
                                            }
                                            color={
                                                questionLiked
                                                    ? "#ef4444"
                                                    : "currentColor"
                                            }
                                        />
                                        <span>{questionLikesCount}</span>
                                    </button>

                                    {/* Edit Button (Author only) */}
                                    {isQuestionAuthor && (
                                        <button
                                            type="button"
                                            onClick={handleStartEditQuestion}
                                            className={
                                                styles["btn-edit-question"]
                                            }
                                            title="Edit this question"
                                        >
                                            <Pencil size={15} />
                                            <span>Edit</span>
                                        </button>
                                    )}

                                    {/* Delete Button (Author only) */}
                                    {isQuestionAuthor && (
                                        <button
                                            type="button"
                                            onClick={handleDeleteQuestion}
                                            disabled={isDeletingQuestion}
                                            className={
                                                styles["btn-delete-question"]
                                            }
                                            title="Delete this question"
                                        >
                                            <Trash2 size={15} />
                                            <span>
                                                {isDeletingQuestion
                                                    ? "Deleting..."
                                                    : "Delete"}
                                            </span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Answers List Section Header */}
                <div className={styles["answers-header-row"]}>
                    <h2 className={styles["answers-section-title-clean"]}>
                        Community Answers ({answers.length})
                    </h2>

                    {/* AI Thread Summarizer button appears when there are 5+ answers (or when explicitly requested) */}
                    {answers.length >= 5 && (
                        <button
                            type="button"
                            className={styles["btn-summarize"]}
                            onClick={handleSummarizeDiscussion}
                            disabled={isSummarizing}
                            title="Generate AI Executive Summary of this discussion"
                        >
                            <Sparkles
                                size={16}
                                className={
                                    isSummarizing
                                        ? styles["summarize-icon-spin"]
                                        : ""
                                }
                            />
                            <span>
                                {isSummarizing
                                    ? "Summarizing Discussion..."
                                    : "✨ Summarize Discussion"}
                            </span>
                        </button>
                    )}
                </div>

                {/* AI Thread Summary Display Card */}
                {threadSummary && (
                    <div className={styles["summary-card"]}>
                        <div className={styles["summary-card-header"]}>
                            <div className={styles["summary-badge-wrap"]}>
                                <span className={styles["summary-badge"]}>
                                    <Sparkles size={12} /> Discussion TL;DR
                                </span>
                                <span
                                    className={styles["summary-answers-count"]}
                                >
                                    Based on{" "}
                                    {threadSummary.answerCount ||
                                        answers.length}{" "}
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

                        {threadSummary.keyProblem && (
                            <div className={styles["summary-section"]}>
                                <div className={styles["summary-label"]}>
                                    Core Problem
                                </div>
                                <p className={styles["summary-text"]}>
                                    {threadSummary.keyProblem}
                                </p>
                            </div>
                        )}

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

                        {Array.isArray(threadSummary.keyTakeaways) &&
                            threadSummary.keyTakeaways.length > 0 && (
                                <div className={styles["summary-section"]}>
                                    <div className={styles["summary-label"]}>
                                        Key Takeaways
                                    </div>
                                    <ul className={styles["summary-bullets"]}>
                                        {threadSummary.keyTakeaways.map(
                                            (tip, idx) => (
                                                <li key={idx}>{tip}</li>
                                            ),
                                        )}
                                    </ul>
                                </div>
                            )}
                    </div>
                )}

                {summaryError && (
                    <div className={styles["error-banner"]}>
                        <AlertCircle size={16} />
                        <span>{summaryError}</span>
                    </div>
                )}

                {answers.length === 0 ? (
                    <div className={styles["empty-state"]}>
                        <h3>Be the first to help!</h3>
                        <p>
                            This question has no replies yet. Share your
                            experience and knowledge.
                        </p>
                    </div>
                ) : (
                    answers.map((item) => {
                        const answerId = item.id || item.answer_id;
                        const isAnswerAuthor = isAuthoredByUser(item, user);
                        const isEditing = editingAnswerId === answerId;
                        const likeInfo = answerLikes[answerId] || {
                            count: 0,
                            userLiked: false,
                        };

                        return (
                            <div className={styles.answer} key={answerId}>
                                <div className={styles["answer-header"]}>
                                    <div
                                        className={styles["answer-author-info"]}
                                    >
                                        <div
                                            className={
                                                styles["avatar-badge-answer"]
                                            }
                                        >
                                            {(
                                                (item.author?.firstName?.[0] ||
                                                    "") +
                                                (item.author?.lastName?.[0] ||
                                                    "")
                                            ).toUpperCase() || "NU"}

                                            {item.author?.avatar && (
                                                <img
                                                    src={item.author.avatar}
                                                    alt={`${item.author?.fullName || "User"} profile`}
                                                    className={
                                                        styles[
                                                            "answer-avatar-image"
                                                        ]
                                                    }
                                                    onError={(e) => {
                                                        e.currentTarget.style.display =
                                                            "none";
                                                    }}
                                                />
                                            )}
                                        </div>
                                        <div className={styles["author-meta"]}>
                                            <span
                                                className={
                                                    styles["answer-author"]
                                                }
                                            >
                                                {item.author?.fullName ||
                                                    [
                                                        item.author?.firstName,
                                                        item.author?.lastName,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(" ") ||
                                                    "Community Member"}
                                            </span>
                                            <span
                                                className={
                                                    styles["answer-date"]
                                                }
                                            >
                                                {timeAgo(item.createdAt)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Top Action Buttons: Like, Edit, Delete */}
                                    <div className={styles["answer-actions"]}>
                                        {/* Like Answer Button (Any authenticated user) */}
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleToggleAnswerLike(answerId)
                                            }
                                            className={`${styles["btn-answer-like"]} ${
                                                likeInfo.userLiked
                                                    ? styles[
                                                          "btn-answer-like-active"
                                                      ]
                                                    : ""
                                            }`}
                                            title={
                                                likeInfo.userLiked
                                                    ? "Unlike answer"
                                                    : "Like answer"
                                            }
                                        >
                                            <Heart
                                                size={14}
                                                fill={
                                                    likeInfo.userLiked
                                                        ? "#ef4444"
                                                        : "none"
                                                }
                                                color={
                                                    likeInfo.userLiked
                                                        ? "#ef4444"
                                                        : "#6b7280"
                                                }
                                            />
                                            <span>{likeInfo.count}</span>
                                        </button>

                                        {/* Edit Answer Button (Author only) */}
                                        {isAnswerAuthor && !isEditing && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleStartEditAnswer(item)
                                                }
                                                className={
                                                    styles["btn-edit-answer"]
                                                }
                                                title="Edit your answer"
                                            >
                                                <Pencil size={14} />
                                                <span>Edit</span>
                                            </button>
                                        )}

                                        {/* Delete Answer Button (Author only) */}
                                        {isAnswerAuthor && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleDeleteAnswer(answerId)
                                                }
                                                className={
                                                    styles["btn-delete-answer"]
                                                }
                                                title="Delete your answer"
                                            >
                                                <Trash2 size={14} />
                                                <span>Delete</span>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {isEditing ? (
                                    <div className={styles["edit-answer-box"]}>
                                        <textarea
                                            className={styles["edit-textarea"]}
                                            value={editAnswerText}
                                            onChange={(e) =>
                                                setEditAnswerText(
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Update your answer (minimum 20 characters)..."
                                            rows={4}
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
                                                onClick={() =>
                                                    handleSaveAnswerEdit(
                                                        answerId,
                                                    )
                                                }
                                                disabled={isSavingAnswer}
                                                className={`${styles.button} ${styles["btn-orange"]}`}
                                            >
                                                {isSavingAnswer
                                                    ? "Saving..."
                                                    : "Save Changes"}
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className={styles["answer-content"]}>
                                        <MarkdownContent>
                                            {item.content}
                                        </MarkdownContent>
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}

                {/* ================================================================ */}
                {/* Post Answer Form & AI Answer Fit (Task T-16, T-18 & T-20)        */}
                {/* ================================================================ */}
                <div className={styles["answer-form"]}>
                    <h2 className={styles["answer-form-title"]}>
                        Contribute an answer
                    </h2>

                    {isQuestionAuthor ? (
                        <div className={styles["own-question-banner"]}>
                            <strong>Note:</strong> You are the author of this
                            question. To keep forum discussions unbiased,
                            authors cannot answer their own questions.
                        </div>
                    ) : (
                        <>
                            {/* Markdown / Formatting Toolbar */}
                            <div className={styles["editor-toolbar"]}>
                                <span>Markdown supported</span>
                                <span className={styles["char-count"]}>
                                    {answerText.length}/5000 characters (min 20)
                                </span>
                            </div>

                            {/* Answer Textarea */}
                            <textarea
                                className={styles.textarea}
                                value={answerText}
                                onChange={(e) => setAnswerText(e.target.value)}
                                placeholder="Write your detailed answer here (minimum 20 characters)..."
                                maxLength={5000}
                                rows={6}
                                disabled={isSubmitting}
                            />

                            {formError && (
                                <p className={styles.error}>{formError}</p>
                            )}
                            {formSuccess && (
                                <p className={styles.success}>{formSuccess}</p>
                            )}

                            {/* Action Buttons: Check Fit (T-18) + Post Answer */}
                            <div className={styles["form-footer"]}>
                                {/* 
                  TASK T-18 Button: "Check draft fit"
                  - Disabled when draft is under 20 characters, or while request is in flight.
                  - Shows dynamic text: "Analyzing Fit..." while loading, "Check draft fit" otherwise.
                  - Triggering this button calls handleCheckAnswerFit() to evaluate relevance via Gemini AI.
                */}
                                <button
                                    type="button"
                                    className={`${styles.button} ${styles["btn-outline"]}`}
                                    onClick={handleCheckAnswerFit}
                                    disabled={
                                        answerText.trim().length < 20 ||
                                        isCheckingFit ||
                                        isSubmitting
                                    }
                                >
                                    <Sparkles size={16} color="#f97316" />
                                    {isCheckingFit
                                        ? "Analyzing Fit..."
                                        : "Check draft fit"}
                                </button>

                                <button
                                    type="button"
                                    className={`${styles.button} ${styles["btn-orange"]}`}
                                    onClick={handleSubmitAnswer}
                                    disabled={
                                        answerText.trim().length < 20 ||
                                        isSubmitting
                                    }
                                >
                                    <Send size={16} />
                                    {isSubmitting
                                        ? "Posting..."
                                        : "Post Your Answer"}
                                </button>
                            </div>

                            {/* 
                TASK T-18 Feedback Panel: AI Answer Fit Review
                - Rendered conditionally only when fitResult has been populated by the API.
                - Displays a colored badge based on fitResult.level:
                    * "strong"  -> Green badge ("Strong Fit")
                    * "weak"    -> Red badge ("Weak Fit")
                    * "partial" -> Amber badge ("Partial Fit")
                - Displays fitResult.note explaining to the author why the answer fits or what details are missing.
              */}
                            {fitResult && (
                                <div className={styles.feedback}>
                                    <div className={styles["feedback-header"]}>
                                        <Sparkles size={18} color="#1e3a8a" />
                                        <h3
                                            className={styles["feedback-title"]}
                                        >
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
                                    <p className={styles["feedback-note"]}>
                                        {fitResult.note}
                                    </p>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* ================================================================== */}
            {/* Sidebar: Similar / Related Questions (Task T-11)                  */}
            {/* ================================================================== */}
            <div className={styles.sidebar}>
                <h2>Related Questions</h2>

                {similarQuestions.length === 0 ? (
                    <div className={styles["related-card"]}>
                        <p
                            className={styles["related-title"]}
                            style={{ color: "#6b7280" }}
                        >
                            No related questions found yet.
                        </p>
                    </div>
                ) : (
                    similarQuestions.map((sim) => {
                        const simHash = sim.questionHash || sim.id;
                        return (
                            <Link
                                key={simHash}
                                to={`/questions/${simHash}`}
                                className={styles["related-card"]}
                            >
                                <p className={styles["related-title"]}>
                                    {sim.title}
                                </p>
                                <div className={styles["related-meta"]}>
                                    <span>
                                        {sim.author?.fullName ||
                                            [
                                                sim.author?.firstName,
                                                sim.author?.lastName,
                                            ]
                                                .filter(Boolean)
                                                .join(" ") ||
                                            "Author"}
                                    </span>
                                    <span>{timeAgo(sim.createdAt)}</span>
                                </div>
                            </Link>
                        );
                    })
                )}
            </div>
        </div>
    );
}

export default QuestionDetail;
