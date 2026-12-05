import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Dashboard from './Dashboard';
import { questionService } from '../../services/questions/question.service';
import { useAuth } from '../../contexts/AuthContext';

vi.mock('../../services/questions/question.service', () => ({
  questionService: {
    getAllQuestions: vi.fn(),
    getQuestions: vi.fn(),
    searchByKeyword: vi.fn(),
    searchSemantic: vi.fn(),
  },
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: vi.fn(),
}));

const mockUser = {
  id: 1,
  firstName: 'Abebe',
  lastName: 'Kebede',
};

const mockQuestions = [
  {
    id: 'hash1234567890ab',
    numericId: 101,
    title: 'How do I fix CORS errors in Express?',
    content: 'I configured cors() middleware but Vite still blocks requests.',
    createdAt: new Date().toISOString(),
    answerCount: 3,
    author: {
      id: 1,
      firstName: 'Abebe',
      lastName: 'Kebede',
      fullName: 'Abebe Kebede',
    },
  },
  {
    id: 'hash9876543210zy',
    numericId: 102,
    title: 'Best way to structure JWT refresh tokens?',
    content: 'Looking for secure patterns using HTTP-only cookies.',
    createdAt: new Date().toISOString(),
    answerCount: 0,
    author: {
      id: 2,
      firstName: 'Sara',
      lastName: 'Tadesse',
      fullName: 'Sara Tadesse',
    },
  },
];

function renderDashboard(initialEntry = '/dashboard') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Dashboard />
    </MemoryRouter>,
  );
}

describe('Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ user: mockUser });
  });

  it('renders loading state initially and then displays questions and stats', async () => {
    questionService.getAllQuestions.mockResolvedValueOnce(mockQuestions);

    renderDashboard();

    expect(screen.getByText(/Good to see you, Abebe\./i)).toBeInTheDocument();
    expect(screen.getByText(/Loading recent questions/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByText('How do I fix CORS errors in Express?'),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText('Best way to structure JWT refresh tokens?'),
    ).toBeInTheDocument();
    expect(screen.getByText('YOURS')).toBeInTheDocument();
    expect(screen.getByText('NEWEST THREADS')).toBeInTheDocument();
    expect(questionService.getAllQuestions).toHaveBeenCalledWith(100);
  });

  it('renders empty state when no questions are returned', async () => {
    questionService.getAllQuestions.mockResolvedValueOnce([]);

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByText('No questions found. Be the first to ask!'),
      ).toBeInTheDocument();
    });
  });

  it('renders error state when fetching fails', async () => {
    questionService.getAllQuestions.mockRejectedValueOnce(
      new Error('Network Error'),
    );

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByText('Failed to load questions.'),
      ).toBeInTheDocument();
    });
  });

//   it('triggers keyword search when ?q= param is present in the URL', async () => {
//     questionService.searchByKeyword.mockResolvedValueOnce([mockQuestions]);

//     renderDashboard('/dashboard?q=CORS');

//     await waitFor(() => {
//       expect(questionService.searchByKeyword).toHaveBeenCalledWith('CORS');
//     });

//     expect(screen.getByText('KEYWORD SEARCH')).toBeInTheDocument();
//   });

//   it('triggers AI semantic search when ?semantic= param is present in the URL', async () => {
//     questionService.searchSemantic.mockResolvedValueOnce([mockQuestions]);

//     renderDashboard('/dashboard?semantic=authentication');

//     await waitFor(() => {
//       expect(questionService.searchSemantic).toHaveBeenCalledWith(
//         'authentication',
//       );
//     });

//     expect(screen.getByText('AI SEMANTIC SEARCH')).toBeInTheDocument();
//   });

//   it('triggers keyword search when ?q= param is present in the URL', async () => {
//     questionService.searchByKeyword.mockResolvedValueOnce([mockQuestions[0]]);

//     renderDashboard('/dashboard?q=CORS');

//     await waitFor(() => {
//       expect(questionService.searchByKeyword).toHaveBeenCalledWith('CORS');
//     });

//     expect(screen.getByText('KEYWORD SEARCH')).toBeInTheDocument();
//   });

//   it('triggers AI semantic search when ?semantic= param is present in the URL', async () => {
//     questionService.searchSemantic.mockResolvedValueOnce([mockQuestions[1]]);

//     renderDashboard('/dashboard?semantic=authentication');

//     await waitFor(() => {
//       expect(questionService.searchSemantic).toHaveBeenCalledWith(
//         'authentication',
//       );
//     });

//     expect(screen.getByText('AI SEMANTIC SEARCH')).toBeInTheDocument();
//   });

  it('triggers keyword search when ?q= param is present in the URL', async () => {
    questionService.searchByKeyword.mockResolvedValueOnce([mockQuestions[0]]);

    renderDashboard('/dashboard?q=CORS');

    await waitFor(() => {
      expect(questionService.searchByKeyword).toHaveBeenCalledWith('CORS');
    });

    expect(screen.getByText('KEYWORD SEARCH')).toBeInTheDocument();
  });

  it('triggers AI semantic search when ?semantic= param is present in the URL', async () => {
    questionService.searchSemantic.mockResolvedValueOnce([mockQuestions[1]]);

    renderDashboard('/dashboard?semantic=authentication');

    await waitFor(() => {
      expect(questionService.searchSemantic).toHaveBeenCalledWith(
        'authentication',
      );
    });

    expect(screen.getByText('AI SEMANTIC SEARCH')).toBeInTheDocument();
  });

  it('displays view count, answer count, and likes count statistics on question cards', async () => {
    questionService.getAllQuestions.mockResolvedValueOnce([
      {
        ...mockQuestions[0],
        questionHash: 'hash1234567890ab',
        viewCount: 12,
        answerCount: 3,
        likesCount: 7,
      },
    ]);

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByLabelText('12 views')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('3 answers')).toBeInTheDocument();
    expect(screen.getByLabelText('7 likes')).toBeInTheDocument();
  });

  it('toggles Filter panel to display date inputs, filters inclusively, and resets', async () => {
    questionService.getAllQuestions.mockResolvedValue([
      { ...mockQuestions[0], questionHash: 'hash1234567890ab', viewCount: 4, likesCount: 2 },
      { ...mockQuestions[1], questionHash: 'hash9876543210zy', viewCount: 1, likesCount: 0 },
    ]);
    questionService.getQuestions.mockResolvedValueOnce([
      { ...mockQuestions[0], questionHash: 'hash1234567890ab', viewCount: 4, likesCount: 2 },
    ]);

    renderDashboard();

    await waitFor(() => {
      expect(questionService.getAllQuestions).toHaveBeenCalledWith(100);
    });

    // Date inputs are hidden until Filter button is clicked
    expect(screen.queryByLabelText('Start date')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Filter/i }));

    const startInput = screen.getByLabelText('Start date');
    const endInput = screen.getByLabelText('End date');
    fireEvent.change(startInput, { target: { value: '2026-12-01' } });
    fireEvent.change(endInput, { target: { value: '2026-12-02' } });

    fireEvent.click(screen.getByRole('button', { name: /Apply date range filter/i }));

    await waitFor(() => {
      expect(questionService.getQuestions).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 100,
          startDate: expect.any(String),
          endDate: expect.any(String),
        }),
      );
    });
    expect(screen.getByText('DATE FILTER')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reset date range filter/i }));

    await waitFor(() => {
      expect(questionService.getAllQuestions).toHaveBeenCalledTimes(2);
    });
    expect(startInput).toHaveValue('');
    expect(endInput).toHaveValue('');
  });

  it('filters the feed when clicking Questions, Replies, Unanswered, and Yours cards', async () => {
    const feedItems = [
      {
        ...mockQuestions[0],
        questionHash: 'hash1234567890ab',
        answerCount: 3, // authored by user (id: 1) AND has replies
      },
      {
        ...mockQuestions[1],
        questionHash: 'hash9876543210zy',
        answerCount: 0, // authored by Sara (id: 2) AND unanswered
      },
      {
        id: 'hash5555555555cc',
        questionHash: 'hash5555555555cc',
        numericId: 103,
        title: 'Understanding React useMemo dependencies',
        content: 'When should useMemo be avoided?',
        createdAt: new Date().toISOString(),
        answerCount: 2, // authored by Sara (id: 2) AND has replies
        author: {
          id: 2,
          firstName: 'Sara',
          lastName: 'Tadesse',
          fullName: 'Sara Tadesse',
        },
      },
    ];

    questionService.getAllQuestions.mockResolvedValueOnce(feedItems);

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByText('How do I fix CORS errors in Express?'),
      ).toBeInTheDocument();
    });

    // Initially "Questions" is active and all 3 threads are displayed
    const questionsBtn = screen.getByRole('button', { name: /Questions/i });
    const repliesBtn = screen.getByRole('button', { name: /Replies/i });
    const unansweredBtn = screen.getByRole('button', { name: /Unanswered/i });
    const yoursBtn = screen.getByRole('button', { name: /Yours/i });

    expect(questionsBtn).toHaveAttribute('aria-pressed', 'true');
    // Replies card shows count of replied questions (2) matching the filtered list, plus total answers hint (3 + 2 = 5)
    expect(repliesBtn).toHaveTextContent('2');
    expect(repliesBtn).toHaveTextContent('5 total answers');
    expect(
      screen.getByText('Best way to structure JWT refresh tokens?'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Understanding React useMemo dependencies'),
    ).toBeInTheDocument();

    // Click Replies -> shows only answered questions (answerCount > 0)
    fireEvent.click(repliesBtn);
    expect(repliesBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('REPLIED QUESTIONS')).toBeInTheDocument();
    expect(
      screen.getByText('How do I fix CORS errors in Express?'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Understanding React useMemo dependencies'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Best way to structure JWT refresh tokens?'),
    ).not.toBeInTheDocument();

    // Click Unanswered -> shows only unanswered questions (answerCount === 0)
    fireEvent.click(unansweredBtn);
    expect(unansweredBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('UNANSWERED QUESTIONS')).toBeInTheDocument();
    expect(
      screen.getByText('Best way to structure JWT refresh tokens?'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('How do I fix CORS errors in Express?'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Understanding React useMemo dependencies'),
    ).not.toBeInTheDocument();

    // Click Yours -> shows only questions authored by current user
    fireEvent.click(yoursBtn);
    expect(yoursBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('YOUR QUESTIONS')).toBeInTheDocument();
    expect(
      screen.getByText('How do I fix CORS errors in Express?'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Best way to structure JWT refresh tokens?'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Understanding React useMemo dependencies'),
    ).not.toBeInTheDocument();

    // Click Questions -> restores all questions
    fireEvent.click(questionsBtn);
    expect(questionsBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('NEWEST THREADS')).toBeInTheDocument();
    expect(
      screen.getByText('How do I fix CORS errors in Express?'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Best way to structure JWT refresh tokens?'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Understanding React useMemo dependencies'),
    ).toBeInTheDocument();
  });

  it('supports ?type=unanswered URL filter and shows contextual empty state when none match', async () => {
    questionService.getAllQuestions.mockResolvedValueOnce([
      {
        ...mockQuestions[0],
        questionHash: 'hash1234567890ab',
        answerCount: 3,
      },
    ]);

    renderDashboard('/dashboard?type=unanswered');

    await waitFor(() => {
      expect(
        screen.getByText('No unanswered questions found.'),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole('button', { name: /Unanswered/i }),
    ).toHaveAttribute('aria-pressed', 'true');
  });
});
