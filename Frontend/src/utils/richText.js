import DOMPurify from "dompurify";

const SECTION_PATTERNS = [
  {
    key: "trying",
    title: "What I'm Trying to Do",
    regex: /^(?:what\s+i(?:'|’|\s+a)?m\s+trying\s+to\s+do|goal|problem\s+statement)$/i,
  },
  {
    key: "expected",
    title: "Expected",
    regex: /^expected(?:\s+(?:behaviou?r|result|output))?$/i,
  },
  {
    key: "actual",
    title: "Actual",
    regex: /^(?:actual|current)(?:\s+(?:behaviou?r|result|output))?$/i,
  },
  {
    key: "code",
    title: "Code",
    regex: /^(?:code(?:\s+snippet)?|relevant\s+code|my\s+code)$/i,
  },
  {
    key: "environment",
    title: "Environment",
    regex: /^(?:environment|env|tech\s+stack|system\s+environment)$/i,
  },
  {
    key: "steps",
    title: "Steps to Reproduce",
    regex: /^(?:steps\s+to\s+reproduce|reproduction\s+steps)$/i,
  },
  {
    key: "error",
    title: "Error",
    regex: /^error(?:\s+(?:message|output))?$/i,
  },
];

const INLINE_SECTION_REGEX =
  /^(what\s+i(?:'|’|\s+a)?m\s+trying\s+to\s+do|expected(?:\s+(?:behaviou?r|result|output))?|actual(?:\s+(?:behaviou?r|result|output))?|current(?:\s+(?:behaviou?r|result|output))?|code(?:\s+snippet)?|relevant\s+code|my\s+code|environment|env|tech\s+stack|system\s+environment|steps\s+to\s+reproduce|reproduction\s+steps|error(?:\s+(?:message|output))?)\s*:\s*(.*)$/i;

const HTML_BLOCK_OR_BREAK_REGEX =
  // /<\/(?:p|h[1-6]|ul|ol|li|pre|blockquote|div|table)\s*>|<(?:p|h[1-6]|ul|ol|pre|blockquote|div|hr|table)(?:\s[^>]*)?>|<br\s*\/?>/i;
   /<\/?(?:p|h[1-6]|ul|ol|li|pre|blockquote|div|table|br|strong|b|em|i|u|s|del|code|a|hr)(?:\s[^>]*)?\s*\/?>/i;

const ENCODED_HTML_DOC_REGEX =
  /^\s*&lt;(?:p|h[1-6]|ul|ol|pre|blockquote|div)\b[\s\S]*&lt;\/(?:p|h[1-6]|ul|ol|pre|blockquote|div)&gt;\s*$/i;

let purifyHookRegistered = false;

function ensurePurifyHook() {
  if (purifyHookRegistered) return;
  purifyHookRegistered = true;

  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A") {
      const href = (node.getAttribute("href") || "").trim();

      if (/^https?:\/\//i.test(href)) {
        node.setAttribute("href", href);
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      } else if (/^mailto:/i.test(href)) {
        node.setAttribute("href", href);
        node.removeAttribute("target");
        node.removeAttribute("rel");
      } else {
        node.removeAttribute("href");
        node.removeAttribute("target");
        node.removeAttribute("rel");
      }
    }
  });
}

/**
 * Sanitizes rich HTML using DOMPurify to prevent XSS while preserving
 * safe formatting elements produced by the rich-text editor or Markdown parser.
 */
export function sanitizeRichHtml(html = "") {
  if (typeof html !== "string" || !html.trim()) return "";

  ensurePurifyHook();

  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["target", "rel"],
    FORBID_TAGS: [
      "script",
      "style",
      "iframe",
      "object",
      "embed",
      "form",
      "input",
      "button",
      "textarea",
      "select",
      "svg",
      "math",
    ],
    FORBID_ATTR: ["style", "onerror", "onload", "onclick", "onmouseover"],
  });
}

function escapeHtml(text = "") {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripFencedAndInlineCode(text = "") {
  return String(text)
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`\n]*`/g, "");
}

/**
 * Detects whether a string contains structural rich HTML (such as Tiptap output)
 * rather than plain text or Markdown.
 */
export function isRichHtml(content = "") {
  if (typeof content !== "string" || !content.trim()) return false;
  const withoutCode = stripFencedAndInlineCode(content);
  return HTML_BLOCK_OR_BREAK_REGEX.test(withoutCode);
}

function decodeEncodedHtmlDocument(content = "") {
  if (!ENCODED_HTML_DOC_REGEX.test(content)) return null;

  const doc = new DOMParser().parseFromString(content, "text/html");
  const decoded = doc.body.textContent || "";
  return isRichHtml(decoded) ? decoded : null;
}

/**
 * Matches a known question section heading (e.g. "What I'm Trying to Do",
 * "Expected", "Actual", "Code", "Environment") with optional colon and inline remainder.
 */
export function matchQuestionSectionHeading(rawText = "") {
  const normalized = String(rawText)
    .replace(/\u00a0/g, " ")
    .trim();

  if (!normalized) return null;

  const inlineMatch = normalized.match(INLINE_SECTION_REGEX);
  if (inlineMatch) {
    const labelPart = inlineMatch[1].trim();
    const remainder = (inlineMatch[2] || "").trim();
    const matched = SECTION_PATTERNS.find((rule) => rule.regex.test(labelPart));
    if (matched) {
      return {
        key: matched.key,
        title: matched.title,
        remainder,
      };
    }
  }

  const strippedColon = normalized.replace(/:$/, "").trim();
  const matched = SECTION_PATTERNS.find((rule) =>
    rule.regex.test(strippedColon),
  );
  if (matched) {
    return {
      key: matched.key,
      title: matched.title,
      remainder: "",
    };
  }

  return null;
}

function formatInlineMarkdown(rawText = "") {
  const tokens = [];
  const stash = (html) => {
    const token = `\u0000TOKEN${tokens.length}\u0000`;
    tokens.push(html);
    return token;
  };

  // Preserve inline code spans first so inner symbols are not parsed as formatting.
  let working = String(rawText).replace(/`([^`\n]+)`/g, (_, codeText) =>
    stash(`<code>${escapeHtml(codeText)}</code>`),
  );

  // Preserve safe <u>...</u> tags from legacy Markdown editor output.
  working = working.replace(/<u>([\s\S]*?)<\/u>/gi, (_, inner) =>
    stash(`<u>${formatInlineMarkdown(inner)}</u>`),
  );

  working = escapeHtml(working);

  // Links: [label](https://...) or mailto:
  working = working.replace(
    /\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/gi,
    (_, label, url) =>
      stash(
        `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`,
      ),
  );

  // Bold: **text**
  working = working.replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>");

  // Italic: *text* (require non-space boundaries so math expressions like 2 * 3 stay plain)
  working = working.replace(
    /(^|[^*])\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)/g,
    "$1<em>$2</em>",
  );

  // Strikethrough: ~~text~~
  working = working.replace(/~~([^~\n]+?)~~/g, "<s>$1</s>");

  // eslint-disable-next-line no-control-regex
  return working.replace(/\u0000TOKEN(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] || "");
}

function isMarkdownBlockStarter(line, detectSections) {
  if (!line.trim()) return true;
  if (line.trim().startsWith("```")) return true;
  if (/^\s*#{1,6}\s+/.test(line)) return true;
  if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) return true;
  if (/^\s*[-*•]\s+/.test(line)) return true;
  if (/^\s*\d+[.)]\s+/.test(line)) return true;
  if (/^\s*>\s?/.test(line)) return true;
  if (detectSections && matchQuestionSectionHeading(line)) return true;
  return false;
}

/**
 * Converts plain text or Markdown into sanitized HTML while preserving
 * line breaks, paragraph spacing, lists, headings, inline formatting, and code blocks.
 */
export function markdownOrPlainTextToHtml(
  rawText = "",
  { detectSections = false } = {},
) {
  if (typeof rawText !== "string" || !rawText.trim()) return "";

  const lines = rawText.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    // Fenced code blocks
    if (line.trim().startsWith("```")) {
      const langMatch = line.trim().slice(3).trim().match(/^[a-z0-9_-]+/i);
      const langAttr = langMatch
        ? ` class="language-${escapeHtml(langMatch[0].toLowerCase())}"`
        : "";
      const codeLines = [];
      index += 1;

      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;

      blocks.push(`<pre><code${langAttr}>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) {
      blocks.push("<hr />");
      index += 1;
      continue;
    }

    // Markdown headings
    const headingMatch = line.match(/^\s*(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(headingMatch[1].length, 6);
      blocks.push(
        `<h${level}>${formatInlineMarkdown(headingMatch[2].trim())}</h${level}>`,
      );
      index += 1;
      continue;
    }

    // Standalone question section headings in plain text (e.g. "Expected", "Code:")
    if (detectSections) {
      const sectionMatch = matchQuestionSectionHeading(
        line.replace(/\*\*([^*]+)\*\*/g, "$1"),
      );
      if (sectionMatch) {
        blocks.push(`<h3>${escapeHtml(sectionMatch.title)}</h3>`);
        if (sectionMatch.remainder) {
          blocks.push(`<p>${formatInlineMarkdown(sectionMatch.remainder)}</p>`);
        }
        index += 1;
        continue;
      }
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items = [];
      while (index < lines.length && /^\s*[-*•]\s+/.test(lines[index])) {
        items.push(
          `<li>${formatInlineMarkdown(lines[index].replace(/^\s*[-*•]\s+/, ""))}</li>`,
        );
        index += 1;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items = [];
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index])) {
        items.push(
          `<li>${formatInlineMarkdown(lines[index].replace(/^\s*\d+[.)]\s+/, ""))}</li>`,
        );
        index += 1;
      }
      blocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const quoteLines = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^\s*>\s?/, ""));
        index += 1;
      }
      blocks.push(
        `<blockquote><p>${quoteLines.map((q) => formatInlineMarkdown(q)).join("<br />")}</p></blockquote>`,
      );
      continue;
    }

    // Paragraph (preserve single line breaks as <br />)
    const paragraphLines = [line];
    index += 1;
    while (
      index < lines.length &&
      !isMarkdownBlockStarter(lines[index], detectSections)
    ) {
      paragraphLines.push(lines[index]);
      index += 1;
    }

    blocks.push(
      `<p>${paragraphLines.map((pLine) => formatInlineMarkdown(pLine)).join("<br />")}</p>`,
    );
  }

  return sanitizeRichHtml(blocks.join(""));
}

/**
 * Formats any stored question or answer string (HTML, entity-encoded HTML,
 * Markdown, or plain text) into safe, clean HTML ready for rendering.
 */
export function formatContentToHtml(
  content = "",
  { detectSections = false } = {},
) {
  if (typeof content !== "string" || !content.trim()) return "";

  if (isRichHtml(content)) {
    return sanitizeRichHtml(content);
  }

  const decodedHtml = decodeEncodedHtmlDocument(content);
  if (decodedHtml) {
    return sanitizeRichHtml(decodedHtml);
  }

  return markdownOrPlainTextToHtml(content, { detectSections });
}

/**
 * Prepares stored question or answer content for loading into RichTextEditor
 * so existing HTML, Markdown, and plain text all edit cleanly without raw tags.
 */
export function ensureEditableHtml(content = "") {
  if (typeof content !== "string" || !content.trim()) return "";
  return formatContentToHtml(content, { detectSections: false });
}

function splitParagraphOnSectionBreaks(paragraphNode, doc) {
  const hasBr = paragraphNode.querySelector("br");
  if (!hasBr) return [paragraphNode];

  const segments = [[]];
  for (const child of Array.from(paragraphNode.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE && child.tagName === "BR") {
      segments.push([]);
    } else {
      segments[segments.length - 1].push(child);
    }
  }

  const hasSectionSegment = segments.some((nodes) => {
    const text = nodes.map((n) => n.textContent || "").join("").trim();
    return Boolean(matchQuestionSectionHeading(text));
  });

  if (!hasSectionSegment) return [paragraphNode];

  const result = [];
  for (const nodes of segments) {
    const text = nodes.map((n) => n.textContent || "").join("").trim();
    if (!text) continue;
    const p = doc.createElement("p");
    nodes.forEach((n) => p.appendChild(n.cloneNode(true)));
    result.push(p);
  }
  return result.length > 0 ? result : [paragraphNode];
}

function stripLeadingSectionLabel(paragraphNode, doc) {
  const clone = paragraphNode.cloneNode(true);
  const fullText = (clone.textContent || "").replace(/\u00a0/g, " ");
  const colonIdx = fullText.indexOf(":");
  if (colonIdx === -1) return null;

  let remainingToStrip = colonIdx + 1;

  const walkAndStrip = (node) => {
    if (remainingToStrip <= 0) return;

    if (node.nodeType === Node.TEXT_NODE) {
      const len = node.textContent.length;
      if (len <= remainingToStrip) {
        remainingToStrip -= len;
        node.textContent = "";
      } else {
        node.textContent = node.textContent.slice(remainingToStrip).replace(/^\s+/, "");
        remainingToStrip = 0;
      }
      return;
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
      for (const child of Array.from(node.childNodes)) {
        walkAndStrip(child);
        if (remainingToStrip <= 0) break;
      }
    }
  };

  walkAndStrip(clone);

  // Clean up empty wrapper tags left behind (e.g. <strong></strong>)
  for (const el of Array.from(clone.querySelectorAll("strong, b, em, u, span"))) {
    if (!el.textContent.trim() && el.children.length === 0) {
      el.remove();
    }
  }

  if (clone.firstChild?.nodeType === Node.TEXT_NODE) {
    clone.firstChild.textContent = clone.firstChild.textContent.replace(/^\s+/, "");
  }

  const wrapper = doc.createElement("div");
  if (clone.textContent.trim() || clone.querySelector("*")) {
    wrapper.appendChild(clone);
    return wrapper.innerHTML;
  }

  return null;
}

function serializeNodes(nodes, doc) {
  if (!nodes || nodes.length === 0) return "";
  const container = doc.createElement("div");
  nodes.forEach((node) => container.appendChild(node.cloneNode(true)));
  return sanitizeRichHtml(container.innerHTML);
}

/**
 * Parses sanitized question HTML into structured sections when recognizable
 * section headings (e.g. What I'm Trying to Do, Expected, Actual, Code, Environment)
 * are present. Returns null if no recognized sections are found.
 */
export function parseQuestionSections(safeHtml = "") {
  if (typeof safeHtml !== "string" || !safeHtml.trim()) return null;

  const doc = new DOMParser().parseFromString(safeHtml, "text/html");
  const rawNodes = Array.from(doc.body.childNodes);
  const normalizedNodes = [];

  for (const node of rawNodes) {
    if (node.nodeType === Node.ELEMENT_NODE && node.tagName === "P") {
      normalizedNodes.push(...splitParagraphOnSectionBreaks(node, doc));
    } else if (
      node.nodeType === Node.ELEMENT_NODE ||
      (node.nodeType === Node.TEXT_NODE && node.textContent.trim())
    ) {
      normalizedNodes.push(node);
    }
  }

  const introNodes = [];
  const sections = [];
  let currentSection = null;

  for (const node of normalizedNodes) {
    const isElement = node.nodeType === Node.ELEMENT_NODE;
    const tag = isElement ? node.tagName : "";

    if (isElement && (/^H[1-6]$/.test(tag) || tag === "P")) {
      const match = matchQuestionSectionHeading(node.textContent || "");

      if (match) {
        const allowInlineSplit = tag === "P";
        if (!match.remainder || allowInlineSplit) {
          currentSection = {
            key: match.key,
            title: match.title,
            nodes: [],
          };
          sections.push(currentSection);

          if (match.remainder && allowInlineSplit) {
            const strippedHtml = stripLeadingSectionLabel(node, doc);
            if (strippedHtml) {
              const temp = doc.createElement("div");
              temp.innerHTML = strippedHtml;
              Array.from(temp.childNodes).forEach((n) =>
                currentSection.nodes.push(n),
              );
            }
          }
          continue;
        }
      }
    }

    if (currentSection) {
      currentSection.nodes.push(node);
    } else {
      introNodes.push(node);
    }
  }

  if (sections.length === 0) return null;

  const formattedSections = sections
    .map((sec, idx) => ({
      id: `${sec.key}-${idx}`,
      key: sec.key,
      title: sec.title,
      bodyHtml: serializeNodes(sec.nodes, doc),
    }))
    .filter((sec) => sec.bodyHtml.trim().length > 0);

  if (formattedSections.length === 0) return null;

  return {
    introHtml: serializeNodes(introNodes, doc),
    sections: formattedSections,
  };
}
