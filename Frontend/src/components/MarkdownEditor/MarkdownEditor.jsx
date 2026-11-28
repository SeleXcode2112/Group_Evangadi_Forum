import { useRef, useState } from "react";
import {
  Bold,
  Code2,
  Eye,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Underline as UnderlineIcon,
  Strikethrough,
  Eraser,
} from "lucide-react";

import MarkdownContent from "../MarkdownContent/MarkdownContent";
import styles from "./MarkdownEditor.module.css";
import ui from "../../styles/pageStates.module.css";

/* --------------------------------------------------
   HELPER: Wrap selected text with formatting markers.

   Example:
   hello -> **hello**
-------------------------------------------------- */
function wrapText(
  value,
  start,
  end,
  before,
  after = before,
  placeholder = "text",
) {
  // Use selected text or a placeholder when nothing is selected.
  const selected = value.slice(start, end) || placeholder;

  return {
    next: value.slice(0, start) + before + selected + after + value.slice(end),

    // Save the selection positions so we can restore them later.
    selectionStart: start + before.length,
    selectionEnd: start + before.length + selected.length,
  };
}

/* --------------------------------------------------
   HELPER: Add a prefix to every selected line.

   Example:
   hello       -> - hello
   world       -> - world

   Used for headings, lists, and blockquotes.
-------------------------------------------------- */
function prefixLines(value, start, end, prefix) {
  // Find the beginning and end of the selected lines.
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const nextNewline = value.indexOf("\n", end);
  const lineEnd = nextNewline === -1 ? value.length : nextNewline;

  // Add the requested prefix to each line.
  const lines = value
    .slice(lineStart, lineEnd)
    .split("\n")
    .map((line, index) => `${prefix(index)}${line}`)
    .join("\n");

  return {
    next: value.slice(0, lineStart) + lines + value.slice(lineEnd),
    selectionStart: lineStart,
    selectionEnd: lineStart + lines.length,
  };
}

/* --------------------------------------------------
   HELPER: Validate URLs before creating links.

   Only HTTP, HTTPS, and mailto are accepted.
   This prevents unsafe links such as javascript:.
-------------------------------------------------- */
function isSafeUrl(value) {
  try {
    return ["http:", "https:", "mailto:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/* ==================================================
   MAIN COMPONENT: MarkdownEditor

   Props:
   id          - Textarea ID.
   value       - Current Markdown content.
   onChange    - Updates the parent component.
   placeholder - Text shown when the editor is empty.
   rows        - Textarea height.
   minLength   - Minimum allowed content length.
   ariaLabel   - Accessible textarea label.
================================================== */
export default function MarkdownEditor({
  id,
  value = "",
  onChange,
  placeholder,
  rows = 12,
  minLength = 0,
  ariaLabel = "Rich text editor",
}) {
  // Reference to the textarea for reading and restoring selections.
  const textareaRef = useRef(null);

  // Switch between writing mode and Markdown preview mode.
  const [preview, setPreview] = useState(false);

  /* --------------------------------------------------
     APPLY RESULT

     Updates the content and restores the selection.
     This keeps the editor focused after toolbar actions.
  -------------------------------------------------- */
  function applyResult(result) {
    onChange(result.next);

    // Wait for React to update the textarea first.
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      textarea.focus();
      textarea.setSelectionRange(result.selectionStart, result.selectionEnd);
    });
  }

  /* --------------------------------------------------
     INLINE FORMATTING

     Used for bold, italic, underline, strike, and code.
  -------------------------------------------------- */
  function applyWrap(before, after = before, placeholderText = "text") {
    const textarea = textareaRef.current;
    if (!textarea) return;

    applyResult(
      wrapText(
        value,
        textarea.selectionStart,
        textarea.selectionEnd,
        before,
        after,
        placeholderText,
      ),
    );
  }

  /* --------------------------------------------------
     BLOCK FORMATTING

     Adds formatting at the beginning of selected lines.
     Used for headings, bullet lists, numbered lists,
     and blockquotes.
  -------------------------------------------------- */
  function applyPrefix(prefix) {
    const textarea = textareaRef.current;
    if (!textarea) return;

    applyResult(
      prefixLines(
        value,
        textarea.selectionStart,
        textarea.selectionEnd,
        prefix,
      ),
    );
  }

  /* --------------------------------------------------
     CODE FORMATTING

     One line selected  -> inline code: `code`
     Multiple lines     -> fenced code block: ```code```
  -------------------------------------------------- */
  function applyCode() {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const selected = value.slice(
      textarea.selectionStart,
      textarea.selectionEnd,
    );

    if (selected.includes("\n")) {
      applyWrap("```\n", "\n```", "your code here");
    } else {
      applyWrap("`", "`", "code");
    }
  }

  /* --------------------------------------------------
     LINK FORMATTING

     Asks the user for a URL and creates a Markdown link.

     Example:
     [React](https://react.dev)

     Unsafe URLs are rejected before insertion.
  -------------------------------------------------- */
  function applyLink() {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    // Use selected text as the link label.
    const label = value.slice(start, end) || "link text";

    const url = window.prompt("Paste the URL:", "https://");
    if (!url) return;

    const safeUrl = url.trim();

    if (!isSafeUrl(safeUrl)) {
      window.alert("Please enter a valid HTTP, HTTPS, or mailto URL.");
      return;
    }

    // Build Markdown link syntax.
    const inserted = `[${label}](${safeUrl})`;

    onChange(value.slice(0, start) + inserted + value.slice(end));

    // Move the cursor to the end of the inserted link.
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const caret = start + inserted.length;
      textarea.focus();
      textarea.setSelectionRange(caret, caret);
    });
  }

  /* --------------------------------------------------
     CLEAR FORMATTING

     Removes supported inline formatting from selected
     text, such as bold, italic, code, underline, and strike.

     Does nothing when no text is selected.
  -------------------------------------------------- */
  function clearFormatting() {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    if (start === end) return;

    // Remove the supported inline Markdown markers.
    const cleaned = value
      .slice(start, end)
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "$1")
      .replace(/~~(.*?)~~/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/<\/?u>/g, "");

    onChange(value.slice(0, start) + cleaned + value.slice(end));

    // Select the cleaned text after updating.
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      textarea.focus();
      textarea.setSelectionRange(start, start + cleaned.length);
    });
  }

  /* --------------------------------------------------
     KEYBOARD SHORTCUTS

     Ctrl+B / Cmd+B = Bold
     Ctrl+I / Cmd+I = Italic
     Ctrl+K / Cmd+K = Insert link
  -------------------------------------------------- */
  function handleKeyDown(event) {
    if (!(event.ctrlKey || event.metaKey)) return;

    const shortcuts = {
      b: () => applyWrap("**", "**", "bold text"),
      i: () => applyWrap("*", "*", "italic text"),
      k: applyLink,
    };

    const action = shortcuts[event.key.toLowerCase()];

    if (action) {
      event.preventDefault();
      action();
    }
  }

  /* --------------------------------------------------
     TOOLBAR BUTTON

     Reusable button for all formatting actions.
     Each button receives its label, icon, and function.
  -------------------------------------------------- */
  function tool(label, Icon, action, active = false) {
    return (
      <button
        key={label}
        type="button"
        className={`${styles.editorTool} ${active ? styles.active : ""}`}
        aria-label={label}
        title={label}
        onMouseDown={(event) => event.preventDefault()}
        onClick={action}
      >
        <Icon size={16} />
      </button>
    );
  }

  /* --------------------------------------------------
     TOOLBAR CONFIGURATION

     Keeping the buttons in one array avoids repeating
     the same button JSX for every formatting option.
  -------------------------------------------------- */
  const tools = [
    ["Bold", Bold, () => applyWrap("**", "**", "bold text")],
    ["Italic", Italic, () => applyWrap("*", "*", "italic text")],
    [
      "Underline",
      UnderlineIcon,
      () => applyWrap("<u>", "</u>", "underlined text"),
    ],
    [
      "Strikethrough",
      Strikethrough,
      () => applyWrap("~~", "~~", "strikethrough text"),
    ],
    ["Code", Code2, applyCode],
    ["Link", LinkIcon, applyLink],
    ["Heading", Heading2, () => applyPrefix(() => "## ")],
    ["Bulleted list", List, () => applyPrefix(() => "- ")],
    ["Numbered list", ListOrdered, () => applyPrefix((i) => `${i + 1}. `)],
    ["Quote", Quote, () => applyPrefix(() => "> ")],
    ["Clear formatting", Eraser, clearFormatting],
  ];

  /* ==================================================
     COMPONENT UI

     Displays the toolbar, character count, and either
     the Markdown editor or its formatted preview.
  ================================================== */
  return (
    <div className={ui.editorShell}>
      {/* Formatting toolbar and character counter */}
      <div
        className={styles.editorToolbar}
        role="toolbar"
        aria-label="Text formatting"
      >
        <div className={styles.editorToolsLeft}>
          {/* Render all formatting buttons */}
          {tools.map(([label, Icon, action]) => tool(label, Icon, action))}

          {/* Switch between editor and preview */}
          {tool(
            preview ? "Edit" : "Preview",
            Eye,
            () => setPreview((current) => !current),
            preview,
          )}
        </div>

        {/* Display the current character count */}
        <span className={styles.editorCharacterCount}>
          {value.length} character{value.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Preview mode: display formatted Markdown */}
      {preview ? (
        <div className={`${styles.markdownPreview} ${ui.proseContent}`}>
          {value.trim() ? (
            <MarkdownContent>{value}</MarkdownContent>
          ) : (
            <p className={ui.muted}>Nothing to preview yet.</p>
          )}
        </div>
      ) : (
        /* Editing mode: display the Markdown textarea */
        <textarea
          id={id}
          ref={textareaRef}
          className={styles.editorTextarea}
          rows={rows}
          value={value}
          minLength={minLength}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={ariaLabel}
        />
      )}
    </div>
  );
}
