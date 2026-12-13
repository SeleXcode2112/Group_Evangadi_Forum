import { useEffect, useRef } from "react";
import {
  formatContentToHtml,
  parseQuestionSections,
} from "../../utils/richText.js";
import styles from "./RichTextContent.module.css";

const COPY_ICON_SVG =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';

const CHECK_ICON_SVG =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

async function copyCodeText(text) {
  if (navigator?.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

export default function RichTextContent({
  content = "",
  variant = "default",
}) {
  const rootRef = useRef(null);
  const enableCopy = variant === "question" || variant === "answer";

  const hasContent = typeof content === "string" && Boolean(content.trim());
  const isQuestion = variant === "question";
  const safeHTML = hasContent
    ? formatContentToHtml(content, { detectSections: isQuestion })
    : "";

  useEffect(() => {
    const containerEl = rootRef.current;
    if (!enableCopy || !containerEl || !safeHTML.trim()) return undefined;

    const timers = [];
    const preNodes = Array.from(containerEl.querySelectorAll("pre"));

    preNodes.forEach((preEl) => {
      if (preEl.parentElement?.dataset?.codeBlockWrapper === "true") return;

      const wrapper = document.createElement("div");
      wrapper.className = styles.codeBlockWrapper;
      wrapper.dataset.codeBlockWrapper = "true";

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = styles.codeCopyBtn;
      copyBtn.setAttribute("aria-label", "Copy code");
      copyBtn.title = "Copy code";
      copyBtn.innerHTML = `${COPY_ICON_SVG}<span>Copy</span>`;

      copyBtn.addEventListener("click", async (event) => {
        event.stopPropagation();
        const codeText =
          preEl.querySelector("code")?.textContent ?? preEl.textContent ?? "";

        try {
          await copyCodeText(codeText);
          copyBtn.classList.add(styles.codeCopyBtnCopied);
          copyBtn.setAttribute("aria-label", "Copied");
          copyBtn.innerHTML = `${CHECK_ICON_SVG}<span>Copied</span>`;

          const timer = window.setTimeout(() => {
            copyBtn.classList.remove(styles.codeCopyBtnCopied);
            copyBtn.setAttribute("aria-label", "Copy code");
            copyBtn.innerHTML = `${COPY_ICON_SVG}<span>Copy</span>`;
          }, 1800);
          timers.push(timer);
        } catch {
          // Ignore clipboard permission errors silently
        }
      });

      preEl.parentNode?.insertBefore(wrapper, preEl);
      wrapper.appendChild(preEl);
      wrapper.appendChild(copyBtn);
    });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [enableCopy, safeHTML]);

  // Return nothing when there is no valid content.
  if (!hasContent || !safeHTML.trim()) return null;

  if (isQuestion) {
    const structured = parseQuestionSections(safeHTML);

    if (structured) {
      return (
        <div ref={rootRef} className={styles.richTextRoot}>
          {structured.introHtml && (
            <div
              className={`richTextContent ${styles.richTextContent} ${styles.questionIntro}`}
              dangerouslySetInnerHTML={{ __html: structured.introHtml }}
            />
          )}

          <div className={styles.questionSections}>
            {structured.sections.map((section) => (
              <section
                key={section.id}
                className={`${styles.questionSection} ${
                  styles[`section-${section.key}`] || ""
                }`}
              >
                <h2 className={styles.questionSectionHeader}>
                  {section.title}
                </h2>
                <div className={styles.questionSectionBody}>
                  <div
                    className={`richTextContent ${styles.richTextContent}`}
                    dangerouslySetInnerHTML={{ __html: section.bodyHtml }}
                  />
                </div>
              </section>
            ))}
          </div>
        </div>
      );
    }
  }

  return (
    <div
      ref={rootRef}
      className={`richTextContent ${styles.richTextContent}`}
      dangerouslySetInnerHTML={{ __html: safeHTML }}
    />
  );
}
