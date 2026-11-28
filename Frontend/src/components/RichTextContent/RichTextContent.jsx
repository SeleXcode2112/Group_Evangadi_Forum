import DOMPurify from "dompurify";

export default function RichTextContent({ content = "" }) {
  // Return nothing when there is no valid content.
  if (typeof content !== "string" || !content.trim()) return null;

  // Debug: check the original question content.
  console.log("QUESTION CONTENT:", content);

  // Sanitize saved HTML before displaying it.
  const safeHTML = DOMPurify.sanitize(content, {
    USE_PROFILES: { html: true },
  });

  return (
    <div
      className="richTextContent"
      dangerouslySetInnerHTML={{ __html: safeHTML }}
    />
  );
}
