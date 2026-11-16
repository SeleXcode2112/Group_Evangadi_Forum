import { useState } from "react";
import styles from "./QuestionDetail.module.css";

function QuestionDetail() {
  const question = {
    title: "How can I learn React as a beginner?",
    content:
      "I am learning JavaScript and want to start React. What topics should I learn first, and how can I practice?",
    author: "Iman",
    answers: [
      {
        id: 1,
        author: "Abebe",
        content:
          "Start with components, JSX, props, state, and event handling. Practice by building small projects.",
      },
      {
        id: 2,
        author: "Sara",
        content:
          "Learn JavaScript fundamentals first, then create simple React applications.",
      },
    ],
  };

  const [answer, setAnswer] = useState("");
  const [answers, setAnswers] = useState(question.answers);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  function handleAnswerFit() {
    if (!answer.trim()) {
      setError("Please write an answer first.");
      return;
    }
    setError("");
    setFeedback(
      "Demo AI Feedback: Your answer is ready for review. Real AI evaluation will work after backend integration.",
    );
  }

  function handleSubmitAnswer() {
    if (!answer.trim()) {
      setError("Please write your answer.");
      return;
    }
    const newAnswer = {
      id: Date.now(),
      author: "You",
      content: answer,
    };
    setAnswers([...answers, newAnswer]);
    setAnswer("");
    setFeedback("");
    setError("");
  }

  return (
    // Replace className="..." with className={styles...}
    <div className={styles.container}>
      <div className={styles["main-content"]}>
        <div className={styles.question}>
          <h1 className={styles.title}>{question.title}</h1>
          <p className={styles.description}>{question.content}</p>
          <p className={styles.author}>Asked by: {question.author}</p>
        </div>

        <h2>Community Answers ({answers.length})</h2>

        {answers.length === 0 ? (
          <div className={styles["empty-state"]}>
            <h3>Be the first to help!</h3>
            <p>This question is waiting for an expert like you.</p>
          </div>
        ) : (
          answers.map((item) => (
            <div className={styles.answer} key={item.id}>
              <strong>{item.author}</strong>
              <p>{item.content}</p>
            </div>
          ))
        )}

        <div className={styles["answer-form"]}>
          <h2>Contribute an answer</h2>

          <div className={styles["editor-toolbar"]}>
            <span>B</span> <span>I</span> <span>&lt;/&gt;</span> <span>🔗</span>
            <span className={styles["char-count"]}>
              {answer.length}/5000 characters
            </span>
          </div>

          <textarea
            className={styles.textarea}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Write your answer here..."
            maxLength={5000}
          />

          {error && <p className={styles.error}>{error}</p>}

          <div className={styles["form-footer"]}>
            <button
              className={`${styles.button} ${styles["btn-outline"]}`}
              onClick={handleAnswerFit}
            >
              Check draft fit
            </button>
            <button
              className={`${styles.button} ${styles["btn-orange"]}`}
              onClick={handleSubmitAnswer}
              disabled={!answer.trim()}
            >
              Post Your Answer
            </button>
          </div>

          {feedback && (
            <div className={styles.feedback}>
              <h3>AI Feedback</h3>
              <p>{feedback}</p>
            </div>
          )}
        </div>
      </div>

      <div className={styles.sidebar}>
        <h2>Related Questions</h2>

        <div className={styles["related-card"]}>
          <p className={styles["related-title"]}>
            Persisting form state between route changes...
          </p>
          <p className={styles["related-meta"]}>String String · 4/18/2026</p>
        </div>

        <div className={styles["related-card"]}>
          <p className={styles["related-title"]}>
            How to fix CORS error in Node.js Express backend?
          </p>
          <p className={styles["related-meta"]}>String String · 4/18/2026</p>
        </div>
      </div>
    </div>
  );
}

export default QuestionDetail;
