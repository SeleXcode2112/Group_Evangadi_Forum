import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";

import PostQuestion from "../PostQuestion/PostQuestion";
import QuestionPublished from "./QuestionPublished";
import { createQuestion } from "../../services/questions/question.service";

vi.mock("../../services/questions/question.service", () => ({
  createQuestion: vi.fn(),
  generateQuestionDraftCoach: vi.fn(),
}));

vi.mock("../../components/RichTextEditor/RichTextEditor.jsx", () => ({
  default: ({ id, value, onChange, placeholder, ariaLabel }) => (
    <textarea
      id={id}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

function renderPublishingFlow(initialEntries = ["/questions/ask"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/questions/ask" element={<PostQuestion />} />
        <Route path="/questions/published" element={<QuestionPublished />} />
        <Route path="/dashboard" element={<div>Dashboard Page</div>} />
        <Route
          path="/questions/:questionHash"
          element={<div>Question Detail: abc123hash</div>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Question Publishing Flow & QuestionPublished Page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("navigates to QuestionPublished after successful submission and supports all actions", async () => {
    const user = userEvent.setup();
    createQuestion.mockResolvedValueOnce({
      data: {
        data: {
          questionHash: "abc123hash",
        },
      },
    });

    renderPublishingFlow();

    await user.type(
      screen.getByLabelText(/Title/i),
      "How do I debug Express CORS?",
    );
    await user.type(
      screen.getByLabelText(/Question details/i),
      "My Vite frontend receives a CORS error when calling Express.",
    );

    await user.click(screen.getByRole("button", { name: /Post Question/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Thread published" }),
      ).toBeInTheDocument();
    });

    expect(createQuestion).toHaveBeenCalledWith({
      title: "How do I debug Express CORS?",
      content: "My Vite frontend receives a CORS error when calling Express.",
    });

    expect(
      screen.getByText(/Your post is indexed for keyword search/i),
    ).toBeInTheDocument();

    const backLink = screen.getByRole("link", { name: /Back to Dashboard/i });
    expect(backLink).toHaveAttribute("href", "/dashboard");

    const viewLink = screen.getByRole("link", { name: /View Question/i });
    expect(viewLink).toHaveAttribute("href", "/questions/abc123hash");

    const askAnotherLink = screen.getByRole("link", { name: /Ask Another/i });
    expect(askAnotherLink).toHaveAttribute("href", "/questions/ask");

    // Clicking Ask Another opens a fresh, empty question form
    await user.click(askAnotherLink);

    await waitFor(() => {
      expect(screen.getByLabelText(/Title/i)).toHaveValue("");
    });
    expect(screen.getByLabelText(/Question details/i)).toHaveValue("");
  });

  it("navigates to dashboard when Back to Dashboard is clicked", async () => {
    const user = userEvent.setup();
    renderPublishingFlow([
      { pathname: "/questions/published", state: { questionHash: "abc123hash" } },
    ]);

    await user.click(screen.getByRole("link", { name: /Back to Dashboard/i }));
    expect(screen.getByText("Dashboard Page")).toBeInTheDocument();
  });

  it("navigates to question detail when View Question is clicked", async () => {
    const user = userEvent.setup();
    renderPublishingFlow([
      { pathname: "/questions/published", state: { questionHash: "abc123hash" } },
    ]);

    await user.click(screen.getByRole("link", { name: /View Question/i }));
    expect(screen.getByText("Question Detail: abc123hash")).toBeInTheDocument();
  });

  it("shows an error and stays on PostQuestion if publishing fails", async () => {
    const user = userEvent.setup();
    createQuestion.mockRejectedValueOnce({
      response: { data: { message: "Server failed to save question" } },
    });

    renderPublishingFlow();

    await user.type(
      screen.getByLabelText(/Title/i),
      "How do I debug Express CORS?",
    );
    await user.type(
      screen.getByLabelText(/Question details/i),
      "My Vite frontend receives a CORS error when calling Express.",
    );

    await user.click(screen.getByRole("button", { name: /Post Question/i }));

    await waitFor(() => {
      expect(
        screen.getByText("Server failed to save question"),
      ).toBeInTheDocument();
    });

    expect(
      screen.queryByRole("heading", { name: "Thread published" }),
    ).not.toBeInTheDocument();
  });

  it("redirects to /questions/ask when /questions/published is visited without a questionHash", () => {
    renderPublishingFlow(["/questions/published"]);

    expect(
      screen.getByRole("button", { name: /Post Question/i }),
    ).toBeInTheDocument();
  });
});
