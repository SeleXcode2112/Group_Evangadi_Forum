import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Dashboard from './Dashboard';
import { questionService } from '../../services/questions/question.service';
import { useAuth } from '../../contexts/AuthContext';

vi.mock('../../services/questions/question.service', () => ({
  questionService: {
    getAllQuestions: vi.fn(),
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


});
