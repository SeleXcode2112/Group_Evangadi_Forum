import { createElement, useMemo } from "react";
import {
  formatContentToHtml,
  parseQuestionSections,
} from "../../utils/richText.js";
import CodeBlock from "../CodeBlock/CodeBlock.jsx";
import styles from "./RichTextContent.module.css";

const VOID_HTML_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const HTML_TO_REACT_ATTR = {
  class: "className",
  for: "htmlFor",
  tabindex: "tabIndex",
  colspan: "colSpan",
  rowspan: "rowSpan",
  readonly: "readOnly",
  maxlength: "maxLength",
  minlength: "minLength",
  autocomplete: "autoComplete",
};

function extractPreText(node) {
  if (!node) return "";
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const tag = node.tagName.toLowerCase();
  if (tag === "br") return "\n";
  return Array.from(node.childNodes).map(extractPreText).join("");
}

function extractLanguage(preNode) {
  const codeNode = preNode.querySelector("code");
  const classStr =
    codeNode?.getAttribute("class") || preNode.getAttribute("class") || "";
  const match = classStr.match(/language-([\w+#.-]+)/i);
  return match ? match[1] : undefined;
}

function mapElementProps(element, key) {
  const props = { key };
  for (const attr of Array.from(element.attributes)) {
    const name = attr.name.toLowerCase();
    if (name === "style" || name.startsWith("on")) continue;
    const reactName = HTML_TO_REACT_ATTR[name] || name;
    props[reactName] = attr.value;
  }
  return props;
}

function domNodeToReact(node, key) {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const tag = node.tagName.toLowerCase();
  if (tag === "pre") {
    const codeText = extractPreText(node);
    const language = extractLanguage(node);
    const children =
      node.childNodes.length > 0
        ? Array.from(node.childNodes).map((child, idx) =>
            domNodeToReact(child, `${key}-${idx}`),
          )
        : codeText;

    return (
      <CodeBlock key={key} language={language} codeText={codeText}>
        {children}
      </CodeBlock>
    );
  }

  const props = mapElementProps(node, key);
  if (VOID_HTML_TAGS.has(tag)) {
    return createElement(tag, props);
  }

  const children = Array.from(node.childNodes).map((child, idx) =>
    domNodeToReact(child, `${key}-${idx}`),
  );
  return createElement(tag, props, ...children);
}

function HtmlBlock({ html, className, enableCodeCopy }) {
  const hasCodeBlock = enableCodeCopy && /<pre[\s>]/i.test(html);

  const renderedNodes = useMemo(() => {
    if (!hasCodeBlock || typeof DOMParser === "undefined") return null;
    const doc = new DOMParser().parseFromString(html, "text/html");
    return Array.from(doc.body.childNodes).map((node, idx) =>
      domNodeToReact(node, `node-${idx}`),
    );
  }, [hasCodeBlock, html]);

  if (renderedNodes) {
    return <div className={className}>{renderedNodes}</div>;
  }

  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export default function RichTextContent({
  content = "",
  variant = "default",
  enableCodeCopy = variant === "answer" || variant === "question",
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
            <HtmlBlock
              html={structured.introHtml}
              className={`richTextContent ${styles.richTextContent} ${styles.questionIntro}`}
              enableCodeCopy={enableCodeCopy}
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
                  <HtmlBlock
                    html={section.bodyHtml}
                    className={`richTextContent ${styles.richTextContent}`}
                    enableCodeCopy={enableCodeCopy}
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
    <HtmlBlock
      html={safeHTML}
      className={`richTextContent ${styles.richTextContent}`}
      enableCodeCopy={enableCodeCopy}
    />
  );
}
