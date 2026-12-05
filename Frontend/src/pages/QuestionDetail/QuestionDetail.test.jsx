import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import QuestionDetail from "./QuestionDetail.jsx";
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

vi.mock("../../components/RichTextEditor/RichTextEditor.jsx", () => ({
  default: ({ id, value, onChange, ariaLabel, placeholder }) => (
    <textarea
      id={id}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

function renderQuestionDetail() {
  return render(
    <MemoryRouter initialEntries={["/questions/abcdef1234567890"]}>
      <Routes>
        <Route path="/questions/:questionHash" element={<QuestionDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("QuestionDetail formatting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({
      user: { id: 1, firstName: "Abebe", lastName: "Kebede" },
    });
    questionService.getQuestionLikes.mockResolvedValue({
      likesCount: 2,
      liked: false,
    });
    questionService.getAnswerLikes.mockResolvedValue({
      likesCount: 1,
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
        author: { id: 1, firstName: "Abebe", lastName: "Kebede" },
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
          author: { id: 2, firstName: "Sara", lastName: "Tadesse" },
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
    expect(screen.getByRole("heading", { name: "Expected" })).toBeInTheDocument();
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

  it("supports legacy plain-text questions and answers and uses RichTextEditor when editing", async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({
      user: { id: 2, firstName: "Sara", lastName: "Tadesse" },
    });

    questionService.getSingleQuestion.mockResolvedValueOnce({
      question: {
        id: "abcdef1234567890",
        numericId: 10,
        questionHash: "abcdef1234567890",
        title: "Legacy plain text question",
        content: "First plain paragraph.\n\nSecond plain paragraph.",
        createdAt: new Date().toISOString(),
        author: { id: 1, firstName: "Abebe", lastName: "Kebede" },
      },
      answers: [
        {
          id: 55,
          content: "<p>Use <strong>strict mode</strong> and <code>useMemo</code>.</p>",
          createdAt: new Date().toISOString(),
          author: { id: 2, firstName: "Sara", lastName: "Tadesse" },
          comments: [],
        },
      ],
    });

    renderQuestionDetail();

    await waitFor(() => {
      expect(screen.getByText("First plain paragraph.")).toBeInTheDocument();
    });
    expect(screen.getByText("Second plain paragraph.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Edit/i }));

    const editEditor = screen.getByLabelText("Edit your answer");
    expect(editEditor).toHaveValue(
      "<p>Use <strong>strict mode</strong> and <code>useMemo</code>.</p>",
    );
  });

  it("preserves rich-text formatting when editing a question and after reload", async () => {
    const user = userEvent.setup();
    const updatedHtml =
      "<h2>What I'm Trying to Do</h2><p>Updated <strong>rich</strong> text with <code>inline()</code>.</p>";

    questionService.getSingleQuestion
      .mockResolvedValueOnce({
        question: {
          id: "abcdef1234567890",
          numericId: 10,
          questionHash: "abcdef1234567890",
          title: "Initial question title",
          content: "<p>Initial <strong>formatted</strong> body.</p>",
          createdAt: new Date().toISOString(),
          author: { id: 1, firstName: "Abebe", lastName: "Kebede" },
        },
        answers: [],
      })
      .mockResolvedValueOnce({
        question: {
          id: "abcdef1234567890",
          numericId: 10,
          questionHash: "abcdef1234567890",
          title: "Initial question title",
          content: updatedHtml,
          createdAt: new Date().toISOString(),
          author: { id: 1, firstName: "Abebe", lastName: "Kebede" },
        },
        answers: [],
      });

    questionService.updateQuestion.mockResolvedValueOnce({ success: true });

    const { unmount } = renderQuestionDetail();

    await waitFor(() => {
      expect(screen.getByText("Initial question title")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Edit/i }));

    const editQuestionEditor = screen.getByLabelText("Edit question details");
    expect(editQuestionEditor).toHaveValue(
      "<p>Initial <strong>formatted</strong> body.</p>",
    );

    await user.clear(editQuestionEditor);
    await user.type(editQuestionEditor, updatedHtml);
    await user.click(screen.getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(questionService.updateQuestion).toHaveBeenCalledWith(
        "abcdef1234567890",
        {
          title: "Initial question title",
          content: updatedHtml,
        },
      );
    });

    expect(
      screen.getByRole("heading", { name: "What I'm Trying to Do" }),
    ).toBeInTheDocument();

    // Simulate page refresh / re-mount fetching persisted HTML from backend
    unmount();
    renderQuestionDetail();

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "What I'm Trying to Do" }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("inline()")).toBeInTheDocument();
  });

  it("displays similar question answer count between username and post date in the same metadata row", async () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

    questionService.getSingleQuestion.mockResolvedValueOnce({
      question: {
        id: "abcdef1234567890",
        numericId: 10,
        questionHash: "abcdef1234567890",
        title: "Main question",
        content: "<p>Main body</p>",
        createdAt: new Date().toISOString(),
        author: { id: 1, firstName: "Abebe", lastName: "Kebede" },
      },
      answers: [],
    });

    questionService.getSimilarQuestions.mockResolvedValueOnce([
      {
        id: "1111222233334444",
        questionHash: "1111222233334444",
        title: "Related React Hook Question",
        answerCount: 3,
        createdAt: twoDaysAgo,
        author: { id: 2, firstName: "Sara", lastName: "Tadesse" },
      },
    ]);

    renderQuestionDetail();

    await waitFor(() => {
      expect(screen.getByText("Related React Hook Question")).toBeInTheDocument();
    });

    const relatedCard = screen.getByRole("link", {
      name: /Related React Hook Question/i,
    });
    const authorSpan = screen.getByText("Sara Tadesse");
    const answerSpan = screen.getByText("3 answers");
    const metaRow = authorSpan.parentElement;

    expect(relatedCard).toContainElement(metaRow);
    expect(metaRow.children).toHaveLength(3);
    expect(metaRow.children[0]).toBe(authorSpan);
    expect(metaRow.children[1]).toBe(answerSpan);
    expect(metaRow.children[2].textContent.trim().length).toBeGreaterThan(0);
    expect(answerSpan.tagName).toBe("SPAN");
  });
});
