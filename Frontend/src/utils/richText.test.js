import { describe, expect, it } from "vitest";
import {
  ensureEditableHtml,
  formatContentToHtml,
  isRichHtml,
  parseQuestionSections,
  sanitizeRichHtml,
} from "./richText.js";

describe("richText utilities", () => {
  it("detects structural HTML vs plain text and Markdown", () => {
    expect(isRichHtml("<p>Hello <strong>world</strong></p>")).toBe(true);
    expect(isRichHtml("<h2>Expected</h2><pre><code>x = 1</code></pre>")).toBe(
      true,
    );
    expect(isRichHtml("Plain text with <Button /> in React")).toBe(false);
    expect(isRichHtml("```html\n<p>inside code</p>\n```")).toBe(false);
  });

  it("converts plain text with single line breaks and multiple paragraphs into HTML", () => {
    const html = formatContentToHtml("First line\nSecond line\n\nSecond paragraph");
    expect(html).toContain("<p>First line<br>Second line</p>");
    expect(html).toContain("<p>Second paragraph</p>");
  });

  it("converts Markdown headings, bold, italic, underline, lists, inline code, and code blocks", () => {
    const md = [
      "## Setup Guide",
      "",
      "Use **bold**, *italic*, <u>underline</u>, and `npm run dev`.",
      "",
      "- First bullet",
      "- Second bullet",
      "",
      "1. Step one",
      "2. Step two",
      "",
      "```js",
      "const res = await fetch('/api');",
      "```",
    ].join("\n");

    const html = formatContentToHtml(md);
    expect(html).toContain("<h2>Setup Guide</h2>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain("<u>underline</u>");
    expect(html).toContain("<code>npm run dev</code>");
    expect(html).toContain("<ul><li>First bullet</li><li>Second bullet</li></ul>");
    expect(html).toContain("<ol><li>Step one</li><li>Step two</li></ol>");
    expect(html).toContain("<pre><code");
    expect(html).toContain("const res = await fetch('/api');");
  });

  it("does not turn snake_case identifiers into italics", () => {
    const html = formatContentToHtml("Check user_id and question_hash fields.");
    expect(html).not.toContain("<em>");
    expect(html).toContain("user_id");
    expect(html).toContain("question_hash");
  });

  it("sanitizes XSS vectors from HTML and links", () => {
    const dirty =
      '<p>Hi</p><script>alert(1)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">bad</a><a href="https://react.dev">docs</a>';
    const clean = sanitizeRichHtml(dirty);

    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain('href="https://react.dev"');
    expect(clean).toContain('rel="noopener noreferrer"');
  });

  it("parses structured question sections from rich HTML", () => {
    const html = [
      "<h2>What I'm Trying to Do</h2>",
      "<p>Connect Vite React to Express.</p>",
      "<h2>Expected</h2>",
      "<p>API returns <code>200 OK</code>.</p>",
      "<h2>Actual</h2>",
      "<p>CORS error appears.</p>",
      "<h2>Code</h2>",
      "<pre><code>app.use(cors());</code></pre>",
      "<h2>Environment</h2>",
      "<p>Node 20, Express 4</p>",
    ].join("");

    const parsed = parseQuestionSections(html);
    expect(parsed).not.toBeNull();
    expect(parsed.sections.map((s) => s.title)).toEqual([
      "What I'm Trying to Do",
      "Expected",
      "Actual",
      "Code",
      "Environment",
    ]);
    expect(parsed.sections[1].bodyHtml).toContain("<code>200 OK</code>");
    expect(parsed.sections[3].bodyHtml).toContain("<pre><code>app.use(cors());</code></pre>");
  });

  it("parses inline bold section labels and plain-text sections", () => {
    const plain = [
      "What I'm Trying to Do",
      "Save formatted answers",
      "",
      "Expected: Formatting stays intact after reload",
      "",
      "Environment: Chrome 120, Windows 11",
    ].join("\n");

    const html = formatContentToHtml(plain, { detectSections: true });
    const parsed = parseQuestionSections(html);

    expect(parsed).not.toBeNull();
    expect(parsed.sections.map((s) => s.title)).toEqual([
      "What I'm Trying to Do",
      "Expected",
      "Environment",
    ]);
    expect(parsed.sections[1].bodyHtml).toContain(
      "Formatting stays intact after reload",
    );
  });

  it("prepares legacy plain text and HTML safely for editing", () => {
    expect(ensureEditableHtml("<p>Saved <strong>HTML</strong></p>")).toBe(
      "<p>Saved <strong>HTML</strong></p>",
    );
    expect(ensureEditableHtml("Line 1\n\nLine 2")).toBe(
      "<p>Line 1</p><p>Line 2</p>",
    );
  });
});
