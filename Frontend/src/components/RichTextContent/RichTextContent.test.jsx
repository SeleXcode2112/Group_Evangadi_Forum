import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RichTextContent from "./RichTextContent.jsx";

describe("RichTextContent", () => {
  it("renders rich HTML as formatted elements instead of raw HTML tags", () => {
    const html =
      "<p>Use <strong>bold</strong>, <em>italic</em>, <u>underline</u>, and <code>npm test</code>.</p><ul><li>One</li><li>Two</li></ul>";

    const { container } = render(<RichTextContent content={html} />);

    expect(container.textContent).not.toContain("<p>");
    expect(container.querySelector("strong")).toHaveTextContent("bold");
    expect(container.querySelector("em")).toHaveTextContent("italic");
    expect(container.querySelector("u")).toHaveTextContent("underline");
    expect(container.querySelector("code")).toHaveTextContent("npm test");
    expect(container.querySelectorAll("ul li")).toHaveLength(2);
  });

  it("separates structured question sections when variant is question", () => {
    const questionHtml = [
      "<p><strong>What I'm Trying to Do</strong></p>",
      "<p>Authenticate users with JWT.</p>",
      "<p><strong>Expected:</strong> Token verifies cleanly.</p>",
      "<p><strong>Actual:</strong> 401 Unauthorized.</p>",
      "<p><strong>Code</strong></p>",
      "<pre><code>jwt.verify(token, secret);</code></pre>",
      "<p><strong>Environment</strong></p>",
      "<p>Node 20</p>",
    ].join("");

    render(<RichTextContent content={questionHtml} variant="question" />);

    expect(
      screen.getByRole("heading", { name: "What I'm Trying to Do" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Expected" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Actual" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Code" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Environment" }),
    ).toBeInTheDocument();
    expect(screen.getByText("jwt.verify(token, secret);")).toBeInTheDocument();
  });

  it("renders plain text and preserves paragraphs safely without XSS", () => {
    const content =
      "First paragraph\n\nSecond paragraph<script>alert('xss')</script>";
    const { container } = render(<RichTextContent content={content} />);

    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText("First paragraph")).toBeInTheDocument();
    expect(screen.getByText(/Second paragraph/)).toBeInTheDocument();
  });

  it("renders a copy button on code blocks for answers and copies code", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const answerHtml = "<pre><code>const x = 42;\nconsole.log(x);</code></pre>";
    render(<RichTextContent content={answerHtml} variant="answer" />);

    const copyButton = screen.getByRole("button", {
      name: "Copy code to clipboard",
    });
    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("const x = 42;\nconsole.log(x);");
    });
    expect(
      screen.getByRole("button", { name: "Copied to clipboard" }),
    ).toBeInTheDocument();
  });
});
