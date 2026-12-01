import { useState } from "react";
import { Send, Sparkles } from "lucide-react";
import btn from "../../styles/button.module.css";
import styles from "./Questionform.module.css";
import RichTextEditor from "../RichTextEditor/RichTextEditor.jsx";

const MIN_TITLE_LENGTH = 5;
const MAX_TITLE_LENGTH = 255;
const MIN_CONTENT_LENGTH = 10;

// Remove HTML tags and decode common HTML whitespace.
function stripHtml(html) {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .trim();
}

export default function QuestionForm({
  onSubmit,
  onDraftCoach,
  submitting = false,
  coaching = false,
  onCancel,
  coachTips = null,
  coachNotice = "",
}) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState("");

  // Validate question title and content.
  function validate() {
    const trimmedTitle = title.trim();

    if (
      trimmedTitle.length < MIN_TITLE_LENGTH ||
      trimmedTitle.length > MAX_TITLE_LENGTH
    ) {
      return `Title must be between ${MIN_TITLE_LENGTH} and ${MAX_TITLE_LENGTH} characters.`;
    }

    // Tiptap stores HTML, so strip tags before checking content length.
    if (stripHtml(content).length < MIN_CONTENT_LENGTH) {
      return `Question details must contain at least ${MIN_CONTENT_LENGTH} characters.`;
    }

    return "";
  }

  // Validate and prepare question payload.
  function getValidatedPayload() {
    const validationError = validate();
    setError(validationError);

    if (validationError) return null;

    return {
      title: title.trim(),
      content: content.trim(),
      ...(tags.trim() ? { tags: tags.trim() } : {}),
    };
  }

  // Submit question.
  async function submit(event) {
    event.preventDefault();

    const payload = getValidatedPayload();

    if (!payload) return;

    await onSubmit?.(payload);
  }

  // AI Draft Coach.
  async function coach() {
    const payload = getValidatedPayload();

    if (!payload) return;

    await onDraftCoach?.(payload);
  }

  return (
    <form className={styles.questionForm} onSubmit={submit}>
      {/* Question Title */}
      <div className={styles.formField}>
        <label htmlFor="question-title">Title</label>

        <small>
          Be specific and imagine you're asking a question to another person.
        </small>

        <input
          id="question-title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. How do I handle state management using Context API in React?"
          minLength={MIN_TITLE_LENGTH}
          maxLength={MAX_TITLE_LENGTH}
          required
        />
      </div>

      {/* Question Content - Tiptap Rich Text Editor */}
      <div className={styles.formField}>
        <label htmlFor="question-editor">
          What are the details of your problem?
        </label>

        <small>
          Introduce the problem and expand on what you put in the title. Minimum
          10 characters.
        </small>

        <RichTextEditor
          id="question-editor"
          value={content}
          onChange={setContent}
          minLength={MIN_CONTENT_LENGTH}
          ariaLabel="Question details"
          placeholder="Include all the information someone would need to answer your question..."
        />
      </div>

      {/* Question Tags */}
      <div className={styles.formField}>
        <label htmlFor="question-tags">Tags</label>

        <small>
          Add tags to describe what your question is about (e.g. javascript, react, express, css).
        </small>

        <input
          id="question-tags"
          type="text"
          value={tags}
          onChange={(event) => setTags(event.target.value)}
          placeholder="e.g. javascript, react, webpack-5"
        />
      </div>

      {/* Validation Error */}
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}

      {/* AI Draft Coach */}
      <div className={styles.aiSuggestionRow}>
        <button
          type="button"
          className={btn.aiButton}
          onClick={coach}
          disabled={coaching || submitting}
        >
          <Sparkles size={16} />
          {coaching ? "Checking..." : "AI suggestions"}
        </button>

        <span>Suggestions only. You still choose what to post.</span>
      </div>

      {/* AI Suggestions Display */}
      {coachTips !== null && (
        <div className={styles.aiTipsBox} aria-live="polite">
          <h3>AI suggestions</h3>

          {coachNotice && (
            <p className={styles.aiNotice} role="status">
              {coachNotice}
            </p>
          )}

          {coachTips.length === 0 ? (
            <p className={styles.aiEmpty}>
              No tips this time. Your draft already looks clear.
            </p>
          ) : (
            <ul className={styles.aiTipList}>
              {coachTips.map((tip, index) => (
                <li key={index}>
                  <Sparkles size={15} />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Form Actions */}
      <div className={styles.formBottomActions}>
        <button type="button" className={btn.textButton} onClick={onCancel}>
          Cancel
        </button>

        <button
          type="submit"
          className={btn.primaryButton}
          disabled={submitting || coaching}
        >
          {submitting ? (
            "Posting..."
          ) : (
            <>
              Post Question <Send size={16} />
            </>
          )}
        </button>
      </div>
    </form>
  );
}
