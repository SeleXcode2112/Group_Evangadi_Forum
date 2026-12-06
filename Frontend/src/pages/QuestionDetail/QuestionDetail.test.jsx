import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
    createAnswer: vi.fn(),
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
    content:
      "<p>Use <strong>app.use()</strong> to register middleware functions.</p>",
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

describe("QuestionDetail formatting and rich-text editing", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useAuth.mockReturnValue({ user: questionAuthorUser });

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

  it("renders structured question sections, rich text, lists, code blocks, and formatted answers", async () => {
    questionService.getSingleQuestion.mockResolvedValueOnce({
      question: {
        id: "abcdef1234567890",
        numericId: 10,
        questionHash: "abcdef1234567890",
        title: "Express CORS error with Vite frontend",
        content: [
          "<h2>What I'm Trying to Do</h2>",
          "<p>Send a <strong>POST</strong> request with <code>fetch</code>.</p>",
          "<h2>Expected</h2>",
          "<p>Response returns <em>200 OK</em>.</p>",
          "<h2>Actual</h2>",
          "<p>Browser blocks with <u>CORS policy</u> error.</p>",
          "<h2>Code</h2>",
          "<pre><code>app.use(cors({ origin: 'http://localhost:5173' }));</code></pre>",
          "<h2>Environment</h2>",
          "<ul><li>Node 20</li><li>Express 4</li></ul>",
        ].join(""),
        createdAt: new Date().toISOString(),
        author: questionAuthorUser,
      },
      answers: [
        {
          id: 99,
          content: [
            "<h3>Check Middleware Order</h3>",
            "<p>Place <code>app.use(cors())</code> before your routes:</p>",
            "<ol><li>Configure origin</li><li>Enable credentials if needed</li></ol>",
            "<pre><code>app.use(cors({ origin: true, credentials: true }));</code></pre>",
          ].join(""),
          createdAt: new Date().toISOString(),
          author: answerAuthorUser,
          comments: [],
        },
      ],
    });

    const { container } = renderQuestionDetail();

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: "Express CORS error with Vite frontend",
        }),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole("heading", { name: "What I'm Trying to Do" }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Expected" }),
    ).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Actual" })).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Code" })).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Environment" }),
    ).toBeInTheDocument();

    expect(
      screen.getByText("app.use(cors({ origin: 'http://localhost:5173' }));"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Check Middleware Order" }),
    ).toBeInTheDocument();

    expect(screen.getByText("Configure origin")).toBeInTheDocument();

    expect(container.textContent).not.toContain("<h2>");
    expect(container.textContent).not.toContain("<pre>");
  });

  it("supports legacy plain-text question paragraphs and formatted answers", async () => {
    questionService.getSingleQuestion.mockResolvedValueOnce({
      question: {
        ...mockQuestion,
        title: "Legacy plain text question",
        content: "First plain paragraph.\n\nSecond plain paragraph.",
      },
      answers: [
        {
          ...mockAnswers[0],
          id: 55,
          content:
            "<p>Use <strong>strict mode</strong> and <code>useMemo</code>.</p>",
        },
      ],
    });

    renderQuestionDetail();

    expect(
      await screen.findByText("First plain paragraph."),
    ).toBeInTheDocument();

    expect(screen.getByText("Second plain paragraph.")).toBeInTheDocument();

    expect(screen.getByText(/Use/)).toBeInTheDocument();
  });

  it("opens the rich-text editor instead of a raw HTML textarea when editing a question and saves changes", async () => {
    useAuth.mockReturnValue({ user: questionAuthorUser });

    questionService.updateQuestion.mockResolvedValueOnce({
      success: true,
    });

    renderQuestionDetail();

    await screen.findByText("How does Express middleware work?");

    fireEvent.click(screen.getByTitle("Edit this question"));

    const editorEl = await screen.findByRole("textbox", {
      name: "Edit question description",
    });

    // The editor should show formatted content rather than raw HTML text.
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

  it("opens the rich-text editor instead of a raw HTML textarea when editing an answer and saves changes", async () => {
    useAuth.mockReturnValue({ user: answerAuthorUser });

    questionService.updateAnswer.mockResolvedValueOnce({
      success: true,
    });

    renderQuestionDetail();

    await screen.findByText(/to register middleware functions\./i);

    fireEvent.click(screen.getByTitle("Edit your answer"));

    const editorEl = await screen.findByRole("textbox", {
      name: "Edit answer",
    });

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
    const twoDaysAgo = new Date(
      Date.now() - 2 * 24 * 60 * 60 * 1000,
    ).toISOString();

    questionService.getSimilarQuestions.mockResolvedValueOnce([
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

    await screen.findByText("What is next() in Express?");

    const firstCard = screen
      .getByText("What is next() in Express?")
      .closest("a");

    const firstMetaSpans = Array.from(
      firstCard.querySelectorAll('[class*="related-meta"] span'),
    ).map((el) => el.textContent);

    expect(firstMetaSpans).toEqual(["Dawit Bekele", "3 answers", "2 days ago"]);

    const secondCard = screen
      .getByText("Express router error handling")
      .closest("a");

    const secondMetaSpans = Array.from(
      secondCard.querySelectorAll('[class*="related-meta"] span'),
    ).map((el) => el.textContent);

    expect(secondMetaSpans).toEqual([
      "Mekdes Alemu",
      "0 answers",
      "2 days ago",
    ]);
  });
});
