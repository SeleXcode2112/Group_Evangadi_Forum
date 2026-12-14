import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import SavedQuestions from "./SavedQuestions";
import { questionService } from "../../services/questions/question.service";

vi.mock("../../services/questions/question.service", () => ({
  questionService: {
    getSavedQuestions: vi.fn(),
    toggleBookmark: vi.fn(),
  },
}));

function makeSavedQuestions(count) {
  return Array.from({ length: count }, (_, idx) => {
    const num = idx + 1;
    return {
      id: `savedhash${String(num).padStart(7, "0")}`,
      questionHash: `savedhash${String(num).padStart(7, "0")}`,
      title: `Saved Question ${num}`,
      content: `<p>Body for saved question ${num}</p>`,
      answerCount: num % 4,
      hasAcceptedAnswer: num % 2 === 0,
      savedAt: new Date().toISOString(),
      author: {
        id: num,
        fullName: `Author ${num}`,
      },
    };
  });
}

function renderSavedQuestions() {
  return render(
    <MemoryRouter>
      <SavedQuestions />
    </MemoryRouter>,
  );
}

describe("SavedQuestions pagination", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("paginates saved threads and supports changing items per page", async () => {
    questionService.getSavedQuestions.mockResolvedValueOnce(
      makeSavedQuestions(15),
    );

    renderSavedQuestions();

    await waitFor(() => {
      expect(screen.getByText("Saved Question 1")).toBeInTheDocument();
    });

    expect(screen.getByText("Saved Question 10")).toBeInTheDocument();
    expect(screen.queryByText("Saved Question 11")).not.toBeInTheDocument();
    expect(screen.getByText("1-10 of 15")).toBeInTheDocument();

    // Navigate to page 2
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    expect(screen.getByText("Saved Question 11")).toBeInTheDocument();
    expect(screen.getByText("Saved Question 15")).toBeInTheDocument();
    expect(screen.queryByText("Saved Question 1")).not.toBeInTheDocument();
    expect(screen.getByText("11-15 of 15")).toBeInTheDocument();

    // Change items per page to 25 -> resets to page 1 and shows all 15
    fireEvent.click(screen.getByRole("button", { name: /Items per page/i }));
    fireEvent.click(screen.getByRole("option", { name: "25" }));

    expect(screen.getByText("1-15 of 15")).toBeInTheDocument();
    expect(screen.getByText("Saved Question 1")).toBeInTheDocument();
    expect(screen.getByText("Saved Question 15")).toBeInTheDocument();

    // Change items per page to 5
    fireEvent.click(screen.getByRole("button", { name: /Items per page/i }));
    fireEvent.click(screen.getByRole("option", { name: "5" }));

    expect(screen.getByText("1-5 of 15")).toBeInTheDocument();
    expect(screen.getByText("Saved Question 5")).toBeInTheDocument();
    expect(screen.queryByText("Saved Question 6")).not.toBeInTheDocument();
  });

  it("resets to page 1 when filtering saved threads", async () => {
    questionService.getSavedQuestions.mockResolvedValueOnce(
      makeSavedQuestions(12),
    );

    renderSavedQuestions();

    await waitFor(() => {
      expect(screen.getByText("Saved Question 1")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("11-12 of 12")).toBeInTheDocument();

    fireEvent.change(
      screen.getByPlaceholderText("Filter saved threads by title or tag..."),
      { target: { value: "Saved Question 1" } },
    );

    expect(screen.getByText("1-4 of 4")).toBeInTheDocument();
    expect(screen.getByText("Saved Question 1")).toBeInTheDocument();
    expect(screen.getByText("Saved Question 10")).toBeInTheDocument();
  });
});
