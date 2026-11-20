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
import { useParams, Link } from "react-router-dom";
import {
  Sparkles,
  MessageSquare,
  Send,
  AlertCircle,
  CheckCircle2,
  Clock,
  User,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { questionService } from "../../services/questions/question.service";
import MarkdownContent from "../../components/MarkdownContent/MarkdownContent.jsx";
import { timeAgo, isAuthoredByUser } from "../../lib/utils";
import styles from "./QuestionDetail.module.css";

function QuestionDetail() {
  const { questionHash: paramHash, id: paramId } = useParams();
  const currentHash = paramHash || paramId;

  const { user } = useAuth();

  // State Management as per Task Specifications
  const [question, setQuestion] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [similarQuestions, setSimilarQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  // Answer Form State
  const [answerText, setAnswerText] = useState("");
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // AI Answer Fit State (Task T-18)
  const [isCheckingFit, setIsCheckingFit] = useState(false);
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
      setQuestion(data.question);
      setAnswers(data.answers || []);

      // TASK T-11: Fetch similar questions for the sidebar
      try {
        const similar = await questionService.getSimilarQuestions(currentHash, 5);
        setSimilarQuestions(similar || []);
      } catch (similarErr) {
        console.warn("Could not load similar questions:", similarErr);
      }
    } catch (err) {
      console.error("Failed to load question details:", err);
      setError(
        err.response?.data?.msg ||
          err.message ||
          "Failed to load question details. Please try again."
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
          String(user.id) === String(question.userId)))
  );

  /**
   * 2. AI Answer Fit Assessment Handler (Task T-18):
   * Calls POST /api/questions/:questionHash/answer-fit
   */
  const handleCheckAnswerFit = async () => {
    const trimmed = answerText.trim();
    if (trimmed.length < 20) {
      setFormError("Please write at least 20 characters before checking AI fit.");
      return;
    }

    setFormError("");
    setIsCheckingFit(true);
    setFitResult(null);

    try {
      // Calls the T-18 AI Answer Fit endpoint
      const result = await questionService.assessAnswerFit(currentHash, trimmed);
      setFitResult(result);
    } catch (err) {
      console.warn("Answer fit API fallback:", err);
      // Fallback evaluation if offline
      const hasCodeBlock = trimmed.includes("```") || trimmed.includes("`");
      const hasExplanation = trimmed.length >= 60;
      setFitResult({
        level: hasCodeBlock && hasExplanation ? "strong" : "partial",
        note: hasCodeBlock && hasExplanation
          ? "Great job! Your answer contains both detailed explanation and code snippets addressing the question."
          : "Good explanation. Consider adding an example code snippet or error solution to make your answer even more helpful.",
      });
    } finally {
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
        "Unable to post answer: Question ID could not be determined. Please refresh."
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
          createdAt: newAnswerData.createdAt || new Date().toISOString(),
          updatedAt: newAnswerData.updatedAt || new Date().toISOString(),
          author: {
            id: newAnswerData.author?.id ?? user?.id,
            firstName: newAnswerData.author?.firstName ?? user?.firstName ?? "You",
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
            <Link to="/dashboard" className={`${styles.button} ${styles["btn-outline"]}`}>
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
        {/* Question Header Card */}
        <div className={styles.question}>
          <h1 className={styles.title}>{question.title}</h1>
          <div className={styles.description}>
            <MarkdownContent>{question.content}</MarkdownContent>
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
            <p>This question has no replies yet. Share your experience and knowledge.</p>
          </div>
        ) : (
          answers.map((item) => (
            <div className={styles.answer} key={item.id}>
              <div className={styles["answer-header"]}>
                <span className={styles["answer-author"]}>
                  {item.author?.fullName ||
                    [item.author?.firstName, item.author?.lastName]
                      .filter(Boolean)
                      .join(" ") ||
                    "Community Member"}
                </span>
                <span className={styles["answer-date"]}>
                  {timeAgo(item.createdAt)}
                </span>
              </div>
              <div className={styles["answer-content"]}>
                <MarkdownContent>{item.content}</MarkdownContent>
              </div>
            </div>
          ))
        )}

        {/* ================================================================ */}
        {/* Post Answer Form & AI Answer Fit (Task T-16, T-18 & T-20)        */}
        {/* ================================================================ */}
        <div className={styles["answer-form"]}>
          <h2 className={styles["answer-form-title"]}>Contribute an answer</h2>

          {isQuestionAuthor ? (
            <div className={styles["own-question-banner"]}>
              <strong>Note:</strong> You are the author of this question. To keep
              forum discussions unbiased, authors cannot answer their own questions.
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

              {formError && <p className={styles.error}>{formError}</p>}
              {formSuccess && <p className={styles.success}>{formSuccess}</p>}

              {/* Action Buttons: Check Fit (T-18) + Post Answer */}
              <div className={styles["form-footer"]}>
                <button
                  type="button"
                  className={`${styles.button} ${styles["btn-outline"]}`}
                  onClick={handleCheckAnswerFit}
                  disabled={answerText.trim().length < 20 || isCheckingFit || isSubmitting}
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

              {/* AI Answer Fit Feedback Panel (Task T-18) */}
              {fitResult && (
                <div className={styles.feedback}>
                  <div className={styles["feedback-header"]}>
                    <Sparkles size={18} color="#1e3a8a" />
                    <h3 className={styles["feedback-title"]}>AI Answer Fit Review</h3>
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

      {/* ================================================================== */}
      {/* Sidebar: Similar / Related Questions (Task T-11)                  */}
      {/* ================================================================== */}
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
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}

export default QuestionDetail;
