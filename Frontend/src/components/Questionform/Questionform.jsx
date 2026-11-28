import { useState } from "react";
import { Send, Sparkles } from "lucide-react";
//import MarkdownEditor from "../MarkdownEditor/MarkdownEditor.jsx";
import btn from "../../styles/button.module.css";
import styles from "./Questionform.module.css";
import RichTextEditor from "../RichTextEditor/RichTextEditor.jsx";
//import RichTextContent from "../../components/RichTextContent/RichTextContent.jsx";

// export default function QuestionForm({
//   onSubmit,
//   onDraftCoach,
//   submitting = false,
//   coaching = false,
//   onCancel,
// }) {
//   const [title, setTitle] = useState("");
//   const [content, setContent] = useState("");
//   const [error, setError] = useState("");

//   // Validate question
//   function validate() {
//     if (title.trim().length < 5 || title.trim().length > 255) {
//       return "Title must be between 5 and 255 characters.";
//     }

//     if (content.trim().length < 10) {
//       return "Question details must contain at least 10 characters.";
//     }

//     return "";
//   }

//   // Submit question
//   async function submit(event) {
//     event.preventDefault();

//     const validationError = validate();
//     setError(validationError);

//     if (validationError) return;

//     await onSubmit?.({
//       title: title.trim(),
//       content: content.trim(),
//     });
//   }

//   // AI Draft Coach
//   async function coach() {
//     const validationError = validate();
//     setError(validationError);

//     if (validationError) return;

//     await onDraftCoach?.({
//       title: title.trim(),
//       content: content.trim(),
//     });
//   }

//   return (
//     <form className={styles.questionForm} onSubmit={submit}>
//       {/* Question Title */}
//       <div className={styles.formField}>
//         <label htmlFor="question-title">Title</label>

//         <small>
//           Be specific and imagine you're asking a question to another person.
//         </small>

//         <input
//           id="question-title"
//           type="text"
//           value={title}
//           onChange={(event) => setTitle(event.target.value)}
//           placeholder="e.g. How do I handle state management using Context API in React?"
//           minLength={5}
//           maxLength={255}
//           required
//         />
//       </div>

//       {/* Question Content */}
//       <div className={styles.formField}>
//         <label htmlFor="question-editor">
//           What are the details of your problem?
//         </label>

//         <small>
//           Introduce the problem and expand on what you put in the title. Minimum
//           10 characters.
//         </small>

//         <MarkdownEditor
//           id="question-editor"
//           value={content}
//           onChange={setContent}
//           rows={12}
//           minLength={10}
//           ariaLabel="Question details"
//           placeholder="Include all the information someone would need to answer your question..."
//         />
//       </div>

//       {/* Validation Error */}
//       {error && (
//         <p className={styles.formError} role="alert">
//           {error}
//         </p>
//       )}

//       {/* AI Feedback */}
//       <div className={styles.aiSuggestionRow}>
//         <button
//           type="button"
//           className={btn.aiButton}
//           onClick={coach}
//           disabled={coaching || submitting}
//         >
//           <Sparkles size={16} />

//           {coaching ? "Checking..." : "AI suggestions"}
//         </button>

//         <span>Suggestions only. You still choose what to post.</span>
//       </div>

//       {/* Form Actions */}
//       <div className={styles.formBottomActions}>
//         <button type="button" className={btn.textButton} onClick={onCancel}>
//           Cancel
//         </button>
//         <button
//           type="submit"
//           className={btn.primaryButton}
//           disabled={submitting || coaching}
//         >
//           {submitting ? (
//             "Posting..."
//           ) : (
//             <>
//               Post Question <Send size={16} />
//             </>
//           )}
//         </button>

//       </div>

//     </form>
//   );
// }

export default function QuestionForm({
  onSubmit,
  onDraftCoach,
  submitting = false,
  coaching = false,
  onCancel,
}) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState("");

  // Validate question
  function validate() {
    if (title.trim().length < 5 || title.trim().length > 255) {
      return "Title must be between 5 and 255 characters.";
    }

    // Tiptap stores HTML, so remove tags when validating the actual text.
    // This prevents empty formatting tags from passing validation.
    const plainTextContent = content
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .trim();

    if (plainTextContent.length < 10) {
      return "Question details must contain at least 10 characters.";
    }

    return "";
  }

  // Submit question
  async function submit(event) {
    event.preventDefault();

    const validationError = validate();
    setError(validationError);

    if (validationError) return;

    await onSubmit?.({
      title: title.trim(),
      content: content.trim(),
    });
  }

  // AI Draft Coach
  async function coach() {
    const validationError = validate();
    setError(validationError);

    if (validationError) return;

    await onDraftCoach?.({
      title: title.trim(),
      content: content.trim(),
    });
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
          minLength={5}
          maxLength={255}
          required
        />
      </div>

      {/* Question Content */}
      <div className={styles.formField}>
        <label htmlFor="question-editor">
          What are the details of your problem?
        </label>

        <small>
          Introduce the problem and expand on what you put in the title. Minimum
          10 characters.
        </small>

        {/* Tiptap Rich Text Editor */}
        <RichTextEditor
          id="question-editor"
          value={content}
          onChange={setContent}
          minLength={10}
          ariaLabel="Question details"
          placeholder="Include all the information someone would need to answer your question..."
        />
      </div>

      {/* Validation Error */}
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}

      {/* AI Feedback */}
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