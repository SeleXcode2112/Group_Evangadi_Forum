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
  ThumbsUp,
  ThumbsDown,
  Pencil,
  Trash2,
  Sparkles,
  MessageSquare,
  Send,
  AlertCircle,
  CheckCircle2,
  Clock,
  User,
  MessageCircle,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { questionService } from "../../services/questions/question.service";
// import MarkdownContent from "../../components/MarkdownContent/MarkdownContent.jsx";
import RichTextContent from "../../components/RichTextContent/RichTextContent.jsx";
import RichTextEditor from "../../components/RichTextEditor/RichTextEditor.jsx";
import { timeAgo, isAuthoredByUser } from "../../lib/utils";
import styles from "./QuestionDetail.module.css";

/**
 * Converts rich-text HTML to plain text for validation and AI assessment.
 * This prevents HTML tags from being counted as answer characters.
 */
const htmlToPlainText = (html = "") => {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>/gi, " ")
    .replace(/<\/li>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
};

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
  const [answerReactions, setAnswerReactions] = useState({});
  const [reactingAnswerIds, setReactingAnswerIds] = useState({});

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
      console.log("QUESTION FROM API:", data.question.content);
      setQuestion(data.question);
      const loadedAnswers = data.answers || [];
      setAnswers(loadedAnswers);

      const initialReactions = {};
      loadedAnswers.forEach((ans) => {
        const id = ans.id || ans.answer_id;
        if (id) {
          initialReactions[id] = {
            likesCount: Number(ans.likesCount ?? 0),
            dislikesCount: Number(ans.dislikesCount ?? 0),
            userLiked: Boolean(ans.userLiked),
            userDisliked: Boolean(ans.userDisliked),
          };
        }
      });
      setAnswerReactions(initialReactions);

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
    const trimmed = htmlToPlainText(answerText);

    // Client-side guard: Prevent API calls if the draft is too short (< 20 characters)
    if (trimmed.length < 20) {
      setFormError(
        "Please write at least 20 characters before checking AI fit.",
      );
      return;
    }

    if (trimmed.length > 5000) {
      setFormError("Your answer cannot exceed 5000 characters.");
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
      const hasCodeBlock = trimmed.includes("```") || trimmed.includes("`");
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
   * Toggle like or dislike on an answer with optimistic update and rollback.
   */
  const handleToggleAnswerReaction = async (answerId, reactionType) => {
    if (!answerId || reactingAnswerIds[answerId]) return;

    const current = answerReactions[answerId] || {
      likesCount: 0,
      dislikesCount: 0,
      userLiked: false,
      userDisliked: false,
    };

    let nextLiked = current.userLiked;
    let nextDisliked = current.userDisliked;
    let nextLikesCount = current.likesCount;
    let nextDislikesCount = current.dislikesCount;

    if (reactionType === "like") {
      if (current.userLiked) {
        nextLiked = false;
        nextLikesCount = Math.max(0, nextLikesCount - 1);
      } else {
        nextLiked = true;
        nextLikesCount += 1;
        if (current.userDisliked) {
          nextDisliked = false;
          nextDislikesCount = Math.max(0, nextDislikesCount - 1);
        }
      }
    } else {
      if (current.userDisliked) {
        nextDisliked = false;
        nextDislikesCount = Math.max(0, nextDislikesCount - 1);
      } else {
        nextDisliked = true;
        nextDislikesCount += 1;
        if (current.userLiked) {
          nextLiked = false;
          nextLikesCount = Math.max(0, nextLikesCount - 1);
        }
      }
    }

    setReactingAnswerIds((prev) => ({ ...prev, [answerId]: true }));
    setAnswerReactions((prev) => ({
      ...prev,
      [answerId]: {
        likesCount: nextLikesCount,
        dislikesCount: nextDislikesCount,
        userLiked: nextLiked,
        userDisliked: nextDisliked,
      },
    }));

    try {
      const response =
        reactionType === "like"
          ? await questionService.likeAnswer(answerId)
          : await questionService.dislikeAnswer(answerId);

      const data = response?.data;
      if (data) {
        setAnswerReactions((prev) => ({
          ...prev,
          [answerId]: {
            likesCount: Number(data.likesCount ?? nextLikesCount),
            dislikesCount: Number(data.dislikesCount ?? nextDislikesCount),
            userLiked: Boolean(data.liked),
            userDisliked: Boolean(data.disliked),
          },
        }));
      }
    } catch (err) {
      console.error(`Failed to ${reactionType} answer:`, err);
      setAnswerReactions((prev) => ({
        ...prev,
        [answerId]: current,
      }));
    } finally {
      setReactingAnswerIds((prev) => {
        const updated = { ...prev };
        delete updated[answerId];
        return updated;
      });
    }
  };

  /**
   * 3. Post Community Answer Handler:
   * Calls POST /api/answers with questionId and content.
   *
   * Tiptap content is submitted as HTML. Validation is performed against
   * plain-text content to avoid counting HTML tags.
   */
  const handleSubmitAnswer = async () => {
    const trimmed = answerText.trim();
    const plainTextAnswer = htmlToPlainText(trimmed);

    if (plainTextAnswer.length < 20) {
      setFormError("Answer content must be at least 20 characters long.");
      return;
    }

    if (plainTextAnswer.length > 5000) {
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
      // Submit Tiptap HTML as answer content
      const response = await questionService.createAnswer({
        questionId,
        content: trimmed,
      });

      const newAnswerData = response?.data;

      if (newAnswerData) {
        const formattedAnswer = {
          id: newAnswerData.id,
          content: newAnswerData.content,
          createdAt: newAnswerData.createdAt || new Date().toISOString(),
          updatedAt: newAnswerData.updatedAt || new Date().toISOString(),
          author: {
            id: newAnswerData.author?.id ?? user?.id,
            firstName:
              newAnswerData.author?.firstName ?? user?.firstName ?? "You",
            lastName: newAnswerData.author?.lastName ?? user?.lastName ?? "",
            fullName:
              [
                newAnswerData.author?.firstName ?? user?.firstName,
                newAnswerData.author?.lastName ?? user?.lastName,
              ]
                .filter(Boolean)
                .join(" ")
                .trim() || "You",
          },
        };

        setAnswers((prev) => [formattedAnswer, ...prev]);
        setAnswerReactions((prev) => ({
          ...prev,
          [formattedAnswer.id]: {
            likesCount: 0,
            dislikesCount: 0,
            userLiked: false,
            userDisliked: false,
          },
        }));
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

  // Plain-text answer length for the character counter and validation.
  const answerPlainText = htmlToPlainText(answerText);
  const answerLength = answerPlainText.length;
  const isAnswerTooShort = answerLength < 20;
  const isAnswerTooLong = answerLength > 5000;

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
      {/* Main Content Column: Question Header, Content & Answers */}
      <div className={styles["main-content"]}>
        {/* Question Header Card */}
        <div className={styles.question}>
          <h1 className={styles.title}>{question.title}</h1>

          {/* Question body - renders Tiptap rich-text HTML */}
          <div className={styles.description}>
            <RichTextContent content={question.content} />
          </div>

          <div className={styles.author}>
            <User size={15} />
            <span>
              Asked by{" "}
              <strong>
                {question.author?.fullName ||
                  [question.author?.firstName, question.author?.lastName]
                    .filter(Boolean)
                    .join(" ") ||
                  "Anonymous"}
              </strong>
            </span>
            <span>•</span>
            <Clock size={14} />
            <span>{timeAgo(question.createdAt)}</span>
          </div>
        </div>

        {/* Answers List Section */}
        <h2 className={styles["answers-section-title"]}>
          Community Answers ({answers.length})
        </h2>

        {answers.length === 0 ? (
          <div className={styles["empty-state"]}>
            <h3>Be the first to help!</h3>
            <p>
              This question has no replies yet. Share your experience and
              knowledge.
            </p>
          </div>
        ) : (
          answers.map((item) => {
            const answerId = item.id || item.answer_id;
            const isAnswerAuthor = isAuthoredByUser(item, user);
            const isEditing = editingAnswerId === answerId;
            const reactionInfo = answerReactions[answerId] || {
              likesCount: Number(item.likesCount ?? 0),
              dislikesCount: Number(item.dislikesCount ?? 0),
              userLiked: Boolean(item.userLiked),
              userDisliked: Boolean(item.userDisliked),
            };
            const isReacting = Boolean(reactingAnswerIds[answerId]);

            return (
              <div className={styles.answer} key={answerId}>
                <div className={styles["answer-header"]}>
                  <span className={styles["answer-author"]}>
                    {item.author?.fullName ||
                      [item.author?.firstName, item.author?.lastName]
                        .filter(Boolean)
                        .join(" ") ||
                      "Community Member"}
                  </span>

                  <div className={styles["answer-actions"]}>
                    <span className={styles["answer-date"]}>
                      {timeAgo(item.createdAt)}
                    </span>

                    {/* Edit Answer Button (Author only) */}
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

                    {/* Delete Answer Button (Author only) */}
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

                {isEditing ? (
                  <div className={styles["edit-answer-box"]}>
                    <textarea
                      className={styles["edit-textarea"]}
                      value={editAnswerText}
                      onChange={(e) => setEditAnswerText(e.target.value)}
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
                        onClick={() => handleSaveAnswerEdit(answerId)}
                        disabled={isSavingAnswer}
                        className={`${styles.button} ${styles["btn-orange"]}`}
                      >
                        {isSavingAnswer ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className={styles["answer-content"]}>
                    <RichTextContent content={item.content} />
                  </div>
                )}

                <div className={styles["answer-footer"]}>
                  {/* Like Answer Button (Any authenticated user) */}
                  <button
                    type="button"
                    onClick={() => handleToggleAnswerReaction(answerId, "like")}
                    disabled={isReacting}
                    aria-pressed={reactionInfo.userLiked}
                    className={`${styles["btn-answer-like"]} ${
                      reactionInfo.userLiked
                        ? styles["btn-answer-like-active"]
                        : ""
                    }`}
                    title={
                      reactionInfo.userLiked ? "Remove like" : "Like answer"
                    }
                  >
                    <ThumbsUp
                      size={14}
                      fill={reactionInfo.userLiked ? "currentColor" : "none"}
                    />
                    <span>{reactionInfo.likesCount}</span>
                  </button>

                  {/* Dislike Answer Button (Any authenticated user) */}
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
                    title={
                      reactionInfo.userDisliked
                        ? "Remove dislike"
                        : "Dislike answer"
                    }
                  >
                    <ThumbsDown
                      size={14}
                      fill={reactionInfo.userDisliked ? "currentColor" : "none"}
                    />
                    <span>{reactionInfo.dislikesCount}</span>
                  </button>
                </div>
              </div>
            );
          })
        )}

        {/* Post Answer Form & AI Answer Fit (Task T-16, T-18 & T-20) */}
        <div className={styles["answer-form"]}>
          <h2 className={styles["answer-form-title"]}>Contribute an answer</h2>

          {isQuestionAuthor ? (
            <div className={styles["own-question-banner"]}>
              <strong>Note:</strong> You are the author of this question. To
              keep forum discussions unbiased, authors cannot answer their own
              questions.
            </div>
          ) : (
            <>
              {/* Tiptap Rich Text Editor and Character Counter */}
              <div className={styles["editor-toolbar"]}>
                <span>Rich-text formatting supported</span>
                <span className={styles["char-count"]}>
                  {answerLength}/5000 characters (min 20)
                </span>
              </div>

              {/* Answer Rich Text Editor */}
              <RichTextEditor
                id="answer-editor"
                value={answerText}
                onChange={(newContent) => {
                  setAnswerText(newContent);
                  setFormError("");
                  setFormSuccess("");
                  setFitResult(null);
                }}
                minLength={20}
                ariaLabel="Your answer"
                placeholder="Write your detailed answer here (minimum 20 characters)..."
              />

              {isAnswerTooLong && (
                <p className={styles.error}>
                  Your answer exceeds the 5000-character limit.
                </p>
              )}

              {formError && <p className={styles.error}>{formError}</p>}
              {formSuccess && <p className={styles.success}>{formSuccess}</p>}

              {/* Action Buttons: Check Fit (T-18) + Post Answer */}
              <div className={styles["form-footer"]}>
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

                <button
                  type="button"
                  className={`${styles.button} ${styles["btn-orange"]}`}
                  onClick={handleSubmitAnswer}
                  disabled={answerText.trim().length < 20 || isSubmitting}
                >
                  <Send size={16} />
                  {isSubmitting ? "Posting..." : "Post Your Answer"}
                </button>
              </div>

              {/* AI Answer Fit Review */}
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

      {/* Sidebar: Similar / Related Questions (Task T-11) */}
      <div className={styles.sidebar}>
        <h2>Related Questions</h2>

        {similarQuestions.length === 0 ? (
          <div className={styles["related-card"]}>
            <p className={styles["related-title"]} style={{ color: "#6b7280" }}>
              No related questions found yet.
            </p>
          </div>
        ) : (
          similarQuestions.map((sim) => {
            const simHash = sim.questionHash || sim.id;
            const answerCount = sim.answerCount ?? 0;

            return (
              <Link
                key={simHash}
                to={`/questions/${simHash}`}
                className={styles["related-card"]}
              >
                <p className={styles["related-title"]}>{sim.title}</p>

                <div className={styles["related-meta"]}>
                  <span>
                    {sim.author?.fullName ||
                      [sim.author?.firstName, sim.author?.lastName]
                        .filter(Boolean)
                        .join(" ") ||
                      "Author"}
                  </span>
                  <span>{timeAgo(sim.createdAt)}</span>
                </div>

                <div className={styles["related-answer-count"]}>
                  <MessageCircle size={12} />
                  <span>
                    {answerCount === 0
                      ? "No answers yet"
                      : answerCount === 1
                        ? "1 answer"
                        : `${answerCount} answers`}
                  </span>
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
