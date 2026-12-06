import {
  formatContentToHtml,
  parseQuestionSections,
} from "../../utils/richText.js";
import styles from "./RichTextContent.module.css";

export default function RichTextContent({
  content = "",
  variant = "default",
}) {
  // Return nothing when there is no valid content.
  if (typeof content !== "string" || !content.trim()) return null;

  const isQuestion = variant === "question";
  const safeHTML = formatContentToHtml(content, {
    detectSections: isQuestion,
  });

  if (!safeHTML.trim()) return null;

  if (isQuestion) {
    const structured = parseQuestionSections(safeHTML);

    if (structured) {
      return (
        <div className={styles.richTextRoot}>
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
      className={`richTextContent ${styles.richTextContent}`}
      dangerouslySetInnerHTML={{ __html: safeHTML }}
    />
  );
}
