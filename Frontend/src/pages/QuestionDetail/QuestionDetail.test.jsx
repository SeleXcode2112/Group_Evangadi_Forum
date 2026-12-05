import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";

import QuestionDetail from "./QuestionDetail";
import { questionService } from "../../services/questions/question.service";
import { useAuth } from "../../contexts/AuthContext";

vi.mock("../../services/questions/question.service", () => ({
  questionService: {
    getSingleQuestion: vi.fn(),
    getQuestionLikes: vi.fn(),
    getAnswerLikes: vi.fn(),
    getSimilarQuestions: vi.fn(),
    updateQuestion: vi.fn(),
    updateAnswer: vi.fn(),
  },
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: vi.fn(),
}));

const questionAuthorUser = {
  id: 1,
  firstName: "Abebe",
  lastName: "Kebede",
};

const answerAuthorUser = {
  id: 2,
  firstName: "Sara",
  lastName: "Tadesse",
};

const mockQuestion = {
  id: 101,
  numericId: 101,
  questionHash: "abcdef1234567890",
  title: "How does Express middleware work?",
  content: "<p>explain <strong>express</strong>?</p>",
  createdAt: new Date().toISOString(),
  isBookmarked: false,
  author: {
    id: 1,
    firstName: "Abebe",
    lastName: "Kebede",
    fullName: "Abebe Kebede",
  },
};

const mockAnswers = [
  {
    id: 501,
    content: "<p>Use <strong>app.use()</strong> to register middleware functions.</p>",
    createdAt: new Date().toISOString(),
    likesCount: 0,
    dislikesCount: 0,
    userLiked: false,
    userDisliked: false,
    comments: [],
    author: {
      id: 2,
      firstName: "Sara",
      lastName: "Tadesse",
      fullName: "Sara Tadesse",
    },
  },
];

function renderQuestionDetail() {
  return render(
    <MemoryRouter initialEntries={["/questions/abcdef1234567890"]}>
      <Routes>
        <Route path="/questions/:questionHash" element={<QuestionDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("QuestionDetail rich text editing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    questionService.getSingleQuestion.mockResolvedValue({
      question: mockQuestion,
      answers: mockAnswers,
    });
    questionService.getQuestionLikes.mockResolvedValue({
      likesCount: 0,
      liked: false,
    });
    questionService.getAnswerLikes.mockResolvedValue({
      likesCount: 0,
      dislikesCount: 0,
      liked: false,
      disliked: false,
    });
    questionService.getSimilarQuestions.mockResolvedValue([]);
  });

  it("opens RichTextEditor instead of raw HTML textarea when editing a question and saves changes", async () => {
    useAuth.mockReturnValue({ user: questionAuthorUser });
    questionService.updateQuestion.mockResolvedValueOnce({ success: true });

    renderQuestionDetail();

    await waitFor(() => {
      expect(
        screen.getByText("How does Express middleware work?"),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle("Edit this question"));

    await waitFor(() => {
      expect(
        screen.getByRole("textbox", { name: "Edit question description" }),
      ).toBeInTheDocument();
    });

    // No raw HTML string shown in a textarea
    expect(document.querySelector("textarea")).not.toBeInTheDocument();

    const editorEl = screen.getByRole("textbox", {
      name: "Edit question description",
    });
    expect(editorEl.textContent).toContain("explain express?");
    expect(editorEl.querySelector("strong")).toHaveTextContent("express");

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(questionService.updateQuestion).toHaveBeenCalledWith(
        "abcdef1234567890",
        {
          title: "How does Express middleware work?",
          content: "<p>explain <strong>express</strong>?</p>",
        },
      );
    });
  });

  it("opens RichTextEditor instead of raw HTML textarea when editing an answer and saves changes", async () => {
    useAuth.mockReturnValue({ user: answerAuthorUser });
    questionService.updateAnswer.mockResolvedValueOnce({ success: true });

    renderQuestionDetail();

    await waitFor(() => {
      expect(
        screen.getByText(/to register middleware functions\./i),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle("Edit your answer"));

    await waitFor(() => {
      expect(
        screen.getByRole("textbox", { name: "Edit answer" }),
      ).toBeInTheDocument();
    });

    // No raw HTML string shown in a textarea
    expect(document.querySelector("textarea")).not.toBeInTheDocument();

    const editorEl = screen.getByRole("textbox", { name: "Edit answer" });
    expect(editorEl.textContent).toContain(
      "Use app.use() to register middleware functions.",
    );
    expect(editorEl.querySelector("strong")).toHaveTextContent("app.use()");

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(questionService.updateAnswer).toHaveBeenCalledWith(501, {
        content:
          "<p>Use <strong>app.use()</strong> to register middleware functions.</p>",
      });
    });
  });

  it("displays similar question answer count between author name and post date", async () => {
    useAuth.mockReturnValue({ user: questionAuthorUser });
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    questionService.getSimilarQuestions.mockResolvedValue([
      {
        id: "1111222233334444",
        questionHash: "1111222233334444",
        title: "What is next() in Express?",
        answerCount: 3,
        createdAt: twoDaysAgo,
        author: {
          id: 3,
          firstName: "Dawit",
          lastName: "Bekele",
          fullName: "Dawit Bekele",
        },
      },
      {
        id: "5555666677778888",
        questionHash: "5555666677778888",
        title: "Express router error handling",
        answerCount: 0,
        createdAt: twoDaysAgo,
        author: {
          id: 4,
          firstName: "Mekdes",
          lastName: "Alemu",
          fullName: "Mekdes Alemu",
        },
      },
    ]);

    renderQuestionDetail();

    await waitFor(() => {
      expect(screen.getByText("What is next() in Express?")).toBeInTheDocument();
    });

    const firstCard = screen.getByText("What is next() in Express?").closest("a");
    const firstMetaSpans = Array.from(
      firstCard.querySelectorAll('[class*="related-meta"] span'),
    ).map((el) => el.textContent);
    expect(firstMetaSpans).toEqual(["Dawit Bekele", "3 answers", "2 days ago"]);

    const secondCard = screen.getByText("Express router error handling").closest("a");
    const secondMetaSpans = Array.from(
      secondCard.querySelectorAll('[class*="related-meta"] span'),
    ).map((el) => el.textContent);
    expect(secondMetaSpans).toEqual(["Mekdes Alemu", "0 answers", "2 days ago"]);
  });
});
