/**
 * Dashboard: default home after login; question list, quick actions, URL-driven search.
 * Data: `questionService` (keyword `q`, semantic `semantic`, or full list).
 */

import { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  SquarePen,
  BarChart2,
  BookOpen,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { questionService } from '../../services/questions/question.service';
import { timeAgo, isAuthoredByUser } from '../../lib/utils';
import pageStates from '../../styles/pageStates.module.css';
import styles from './Dashboard.module.css';

function getInitials(author) {
  if (!author) return 'U';
  const first = author.firstName?.trim()?.[0] || '';
  const last = author.lastName?.trim()?.[0] || '';
  if (first || last) return `${first}${last}`.toUpperCase();
  return (author.fullName?.trim()?.[0] || 'U').toUpperCase();
}

export default function Dashboard() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const keywordQuery = searchParams.get('q')?.trim() || '';
  const semanticQuery = searchParams.get('semantic')?.trim() || '';

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const firstName = user?.firstName?.trim();
  const welcomeLine = firstName
    ? `Good to see you, ${firstName}.`
    : 'Welcome to the forum.';

  useEffect(() => {
    let isMounted = true;

    async function loadQuestions() {
      setLoading(true);
      setError(null);

      try {
        let data = [];
        if (semanticQuery) {
          data = await questionService.searchSemantic(semanticQuery);
        } else if (keywordQuery) {
          data = await questionService.searchByKeyword(keywordQuery);
        } else {
          data = await questionService.getAllQuestions(100);
        }

        if (isMounted) {
          setQuestions(data);
        }
      } catch (err) {
        if (isMounted) {
          setError('Failed to load questions.');
          setQuestions([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadQuestions();

    return () => {
      isMounted = false;
    };
  }, [keywordQuery, semanticQuery]);

  // Compute snapshot figures from the loaded feed
  const stats = useMemo(() => {
    const totalQuestions = questions.length;
    const totalReplies = questions.reduce(
      (sum, q) => sum + (Number(q.answerCount) || 0),
      0,
    );
    const unanswered = questions.filter(
      q => (Number(q.answerCount) || 0) === 0,
    ).length;
    const yours = questions.filter(q => isAuthoredByUser(q, user)).length;

    return { totalQuestions, totalReplies, unanswered, yours };
  }, [questions, user]);

  // Badge label & empty-state copy based on active search mode
  const feedModeBadge = semanticQuery
    ? 'AI SEMANTIC SEARCH'
    : keywordQuery
      ? 'KEYWORD SEARCH'
      : 'NEWEST THREADS';

  const emptyMessage = semanticQuery
    ? `No semantic matches found for "${semanticQuery}".`
    : keywordQuery
      ? `No questions matched "${keywordQuery}".`
      : 'No questions found. Be the first to ask!';

  return (
    <div className={styles.dashboard}>
      {/* Top Hero Card */}
      <section className={styles.heroCard}>
        <span className={styles.heroEyebrow}>FORUM HOME</span>
        <h1 className={styles.heroTitle}>{welcomeLine}</h1>
        <p className={styles.heroSubtitle}>
          Start a topic, revisit your own threads, or skim the live feed.
          Search above works from any page once you are back on Home.
        </p>

        {/* Quick Action Cards */}
        <div className={styles.quickActions}>
          <Link to='/questions/ask' className={styles.actionCard}>
            <div className={styles.actionIcon}>
              <SquarePen size={18} />
            </div>
            <div className={styles.actionBody}>
              <h3 className={styles.actionTitle}>New question</h3>
              <p className={styles.actionDesc}>
                Share context, errors, and what you already tried
              </p>
            </div>
          </Link>

          <Link to='/my-questions' className={styles.actionCard}>
            <div className={styles.actionIcon}>
              <BarChart2 size={18} />
            </div>
            <div className={styles.actionBody}>
              <h3 className={styles.actionTitle}>Your topics</h3>
              <p className={styles.actionDesc}>
                Filtered list of threads you authored
              </p>
            </div>
          </Link>

          <Link to='/rag-documents' className={styles.actionCard}>
            <div className={styles.actionIcon}>
              <BookOpen size={18} />
            </div>
            <div className={styles.actionBody}>
              <h3 className={styles.actionTitle}>Knowledge base</h3>
              <p className={styles.actionDesc}>
                Course library, uploads, and retrieval-backed context for threads
              </p>
            </div>
          </Link>
        </div>

        {/* Snapshot Stats Row (hidden on error, matches ui-designs/dashboard/) */}
        {loading ? (
          <p className={styles.statsCaption}>
            Loading snapshot for the list below...
          </p>
        ) : !error ? (
          <div className={styles.statsSection}>
            <p className={styles.statsCaption}>
              Figures below describe the newest threads in this feed (up to 100
              from the API).
            </p>
            <div className={styles.statsGrid}>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Questions</span>
                <span className={styles.statValue}>{stats.totalQuestions}</span>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Replies</span>
                <span className={styles.statValue}>{stats.totalReplies}</span>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Unanswered</span>
                <span className={styles.statValue}>{stats.unanswered}</span>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Yours</span>
                <span className={styles.statValue}>{stats.yours}</span>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* Discussion Feed Card */}
      <section className={styles.feedCard}>
        <div className={styles.feedHeader}>
          <div>
            <h2 className={styles.feedTitle}>Discussion feed</h2>
            <p className={styles.feedSubtitle}>
              Your threads use a slim left accent in this list.
            </p>
          </div>
          <span className={styles.feedBadge}>{feedModeBadge}</span>
        </div>

        {loading ? (
          <div
            className={`${pageStates.pageStates__message} ${pageStates['pageStates__message--loading']}`}
          >
            Loading recent questions...
          </div>
        ) : error ? (
          <div
            className={`${pageStates.pageStates__message} ${pageStates['pageStates__message--error']}`}
          >
            {error}
          </div>
        ) : questions.length === 0 ? (
          <div
            className={`${pageStates.pageStates__message} ${pageStates['pageStates__message--empty']}`}
          >
            {emptyMessage}
          </div>
        ) : (
          <div className={styles.questionList}>
            {questions.map(question => {
              const mine = isAuthoredByUser(question, user);
              return (
                <Link
                  key={question.id}
                  to={`/question/${question.id}`}
                  className={`${styles.questionRow} ${
                    mine ? styles.questionRowMine : ''
                  }`}
                >
                  <div
                    className={`${styles.avatar} ${
                      mine ? styles.avatarMine : ''
                    }`}
                    aria-hidden='true'
                  >
                    {getInitials(question.author)}
                  </div>

                  <div className={styles.questionContent}>
                    <div className={styles.questionTop}>
                      <h3 className={styles.questionTitle}>{question.title}</h3>
                      {mine && <span className={styles.yoursBadge}>YOURS</span>}
                    </div>
                    <p className={styles.questionExcerpt}>{question.content}</p>
                    <div className={styles.questionMeta}>
                      <span className={styles.metaReplies}>
                        <MessageSquare size={13} />
                        {question.answerCount}
                      </span>
                      <span className={styles.metaDot}>•</span>
                      <span>{timeAgo(question.createdAt)}</span>
                      <span>by {question.author?.fullName || 'Anonymous'}</span>
                      {/* <span>by {question.author.fullName}</span> */}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

