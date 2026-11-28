import { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";

import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Code,
  Link as LinkIcon,
  Heading2,
  List,
  ListOrdered,
  Quote,
  Eraser,
  Eye,
} from "lucide-react";

import RichTextContent from "../RichTextContent/RichTextContent";
import styles from "./RichTextEditor.module.css";
import ui from "../../styles/pageStates.module.css";

/* --------------------------------------------------
   MAIN COMPONENT: RichTextEditor

   Props:
   id          - Editor ID.
   value       - Saved HTML content.
   onChange    - Updates parent state with HTML.
   placeholder - Text shown when editor is empty.
   minLength   - Minimum content length.
   ariaLabel   - Accessible editor label.

   Unlike Markdown, formatting is applied directly
   to the selected text in the editor.
-------------------------------------------------- */
export default function RichTextEditor({
  id,
  value = "",
  onChange,
  placeholder = "Write something...",
  minLength = 0,
  ariaLabel = "Rich text editor",
}) {
  const [preview, setPreview] = useState(false);

  /* ------------------------------------------------
     INITIALIZE TIPTAP

     StarterKit provides common formatting features:
     bold, italic, strike, headings, lists, code,
     blockquotes, paragraphs, undo, and redo.

     Underline and Link are added as extensions.
  ------------------------------------------------ */
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: false,
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        HTMLAttributes: {
          target: "_blank",
          rel: "noopener noreferrer",
        },
      }),
    ],

    // Load the saved HTML into the editor.
    content: value,

    // Update the parent whenever the editor changes.
    onUpdate: ({ editor }) => {
      onChange?.(editor.getHTML());
    },

    // Accessibility and placeholder behavior.
    editorProps: {
      attributes: {
        id: id || "",
        "aria-label": ariaLabel,
        class: styles.editorContent,
        spellcheck: "true",
      },
    },
  });

  /* ------------------------------------------------
     SYNC VALUE

     If the parent changes the content externally,
     update the editor without creating an update loop.
  ------------------------------------------------ */
  useEffect(() => {
    if (!editor) return;

    const currentHTML = editor.getHTML();

    if (value !== currentHTML) {
      editor.commands.setContent(value || "");
    }
  }, [editor, value]);

  // Editor may not be ready during initial rendering.
  if (!editor) return null;

  /* ------------------------------------------------
     TOOLBAR BUTTON

     Reusable button for formatting commands.
     Active formatting is highlighted when selected.
  ------------------------------------------------ */
  function tool(label, Icon, action, active = false) {
    return (
      <button
        key={label}
        type="button"
        className={`${styles.editorTool} ${active ? styles.active : ""}`}
        title={label}
        aria-label={label}
        aria-pressed={active}
        onMouseDown={(event) => event.preventDefault()}
        onClick={action}
      >
        <Icon size={16} />
      </button>
    );
  }

  /* ------------------------------------------------
     TOOLBAR

     Formatting is applied using Tiptap commands.
     No Markdown symbols are inserted into the text.
  ------------------------------------------------ */
  const tools = [
    [
      "Bold",
      Bold,
      () => editor.chain().focus().toggleBold().run(),
      editor.isActive("bold"),
    ],
    [
      "Italic",
      Italic,
      () => editor.chain().focus().toggleItalic().run(),
      editor.isActive("italic"),
    ],
    [
      "Underline",
      UnderlineIcon,
      () => editor.chain().focus().toggleUnderline().run(),
      editor.isActive("underline"),
    ],
    [
      "Strikethrough",
      Strikethrough,
      () => editor.chain().focus().toggleStrike().run(),
      editor.isActive("strike"),
    ],
    [
      "Code",
      Code,
      () => editor.chain().focus().toggleCode().run(),
      editor.isActive("code"),
    ],
    [
      "Heading",
      Heading2,
      () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      editor.isActive("heading", { level: 2 }),
    ],
    [
      "Bulleted list",
      List,
      () => editor.chain().focus().toggleBulletList().run(),
      editor.isActive("bulletList"),
    ],
    [
      "Numbered list",
      ListOrdered,
      () => editor.chain().focus().toggleOrderedList().run(),
      editor.isActive("orderedList"),
    ],
    [
      "Quote",
      Quote,
      () => editor.chain().focus().toggleBlockquote().run(),
      editor.isActive("blockquote"),
    ],
    [
      "Code block",
      Code,
      () => editor.chain().focus().toggleCodeBlock().run(),
      editor.isActive("codeBlock"),
    ],
  ];

  /* ------------------------------------------------
     LINK TOOL

     Uses the selected text as the link label.
     If no text is selected, asks for link text.
     Only safe web links and email links are allowed.
  ------------------------------------------------ */
  function applyLink() {
    const previousUrl = editor.getAttributes("link").href || "";
    const url = window.prompt("Enter URL:", previousUrl || "https://");

    if (url === null) return;

    const trimmedUrl = url.trim();

    // Validate the link before applying it.
    let safeUrl = false;

    try {
      const parsed = new URL(trimmedUrl);
      safeUrl = ["http:", "https:", "mailto:"].includes(parsed.protocol);
    } catch {
      safeUrl = false;
    }

    if (!safeUrl) {
      window.alert("Please enter a valid HTTP, HTTPS, or mailto URL.");
      return;
    }

    editor.chain().focus().setLink({ href: trimmedUrl }).run();
  }

  /* ------------------------------------------------
     CLEAR FORMATTING

     Removes inline formatting from selected text.
     If nothing is selected, clears formatting at
     the current cursor position.
  ------------------------------------------------ */
  function clearFormatting() {
    editor.chain().focus().unsetAllMarks().run();
  }

  /* ------------------------------------------------
     KEYBOARD SHORTCUTS

     Ctrl/Cmd + B = Bold
     Ctrl/Cmd + I = Italic
     Ctrl/Cmd + U = Underline

     Tiptap also provides common editor shortcuts.
  ------------------------------------------------ */
  function handleShortcut(event) {
    if (!(event.ctrlKey || event.metaKey)) return;

    const key = event.key.toLowerCase();

    if (key === "u") {
      event.preventDefault();
      editor.chain().focus().toggleUnderline().run();
    }
  }

  /* =================================================
     COMPONENT UI
  ================================================= */
  return (
    <div className={ui.editorShell}>
      {/* Toolbar and character counter */}
      <div
        className={styles.editorToolbar}
        role="toolbar"
        aria-label="Text formatting"
      >
        <div className={styles.editorToolsLeft}>
          {/* Render formatting buttons */}
          {tools.map(([label, Icon, action, active]) =>
            tool(label, Icon, action, active),
          )}

          {/* Insert or edit a link */}
          {tool("Link", LinkIcon, applyLink, editor.isActive("link"))}

          {/* Remove inline formatting */}
          {tool("Clear formatting", Eraser, clearFormatting)}

          {/* Switch between editing and preview */}
          {tool(
            preview ? "Edit" : "Preview",
            Eye,
            () => setPreview((current) => !current),
            preview,
          )}
        </div>

        {/* Count visible characters, excluding HTML tags */}
        <span className={styles.editorCharacterCount}>
          {editor.getText().length} characters
        </span>
      </div>

      {/* Preview mode displays saved HTML */}
      {preview ? (
        <div className={`${styles.markdownPreview} ${ui.proseContent}`}>
          {value.trim() ? (
            <RichTextContent content={value} />
          ) : (
            <p className={ui.muted}>Nothing to preview yet.</p>
          )}
        </div>
      ) : (
        /* Writing mode */
        <div className={styles.editorArea} onKeyDown={handleShortcut}>
          <EditorContent editor={editor} />

          {/* Show placeholder while editor is empty */}
          {!editor.getText().trim() && (
            <span className={styles.editorPlaceholder}>{placeholder}</span>
          )}
        </div>
      )}
    </div>
  );
}
