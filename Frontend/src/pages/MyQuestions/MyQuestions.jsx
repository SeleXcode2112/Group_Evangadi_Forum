/**
 * My Questions page showing topics created by the authenticated user.
 * Fetches data with `mine=true` query parameter so the backend filters results
 * strictly by the authenticated user's token.
 * Uses an `isMounted` guard to prevent setting state if the component unmounts mid-request.
 *
 * Future improvement: Add quick edit and delete actions directly from the list.
 */

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, MessageSquare, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { questionService } from '../../services/questions/question.service';
import { timeAgo } from '../../lib/utils';
import pageStates from '../../styles/pageStates.module.css';
import './MyQuestions.modul.css';
import Pagination from "../../components/Pagination/Pagination";
import RichTextContent from "../../components/RichTextContent/RichTextContent.jsx";

/**
 * Extracts author initials for the circular avatar badge.
 * Falls back to "U" (User) if name details are missing.
 *
 * @param {Object} author - Author object or current user object
 * @returns {string} 1-2 uppercase characters representing user initials
 */

/**
 * Converts Tiptap HTML into plain text for question previews.
 */
function htmlToPlainText(html = "") {
  if (typeof html !== "string") return "";

  const doc = new DOMParser().parseFromString(html, "text/html");

  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}


function getInitials(author) {
  if (!author) return 'U';
  const first = author.firstName?.trim()?.[0] || '';
  const last = author.lastName?.trim()?.[0] || '';
  if (first || last) return `${first}${last}`.toUpperCase();
  return (author.fullName?.trim()?.[0] || 'U').toUpperCase();
}

export default function MyQuestions() {
  // Current authenticated user context
  const { user } = useAuth();

  // --------------------------------------------------------------------------
  // TASK: T-21 - 1. State Management
  // --------------------------------------------------------------------------
  // - myQuestions: Array of question objects authored by the authenticated user
  // - isLoading: Boolean flag indicating active network request
  // - error: String error message or null if fetch succeeded
  // --------------------------------------------------------------------------
  const [myQuestions, setMyQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const questionsPerPage = 5;

  // Pagination calculations
  const totalQuestions = myQuestions.length;

  const totalPages = Math.ceil(totalQuestions / questionsPerPage);

  const startIndex = (currentPage - 1) * questionsPerPage;

  const paginatedQuestions = myQuestions.slice(
    startIndex,
    startIndex + questionsPerPage,
  );
  // --------------------------------------------------------------------------
  // TASK: T-21 - 2. Data Fetching
  // --------------------------------------------------------------------------
  // On component mount, query the API using questionService.getQuestions({ mine: true })
  // which issues GET /api/questions?mine=true.
  // --------------------------------------------------------------------------

  useEffect(() => {
    let isMounted = true;

    async function fetchMyQuestions() {
      setIsLoading(true);
      setError(null);

      try {
        // Query backend for only the current authenticated user's questions
        const data = await questionService.getQuestions({ mine: true });

        // if (isMounted) {
        //   setMyQuestions(Array.isArray(data) ? data : []);         
        // }
        if (isMounted) {
          setMyQuestions(Array.isArray(data) ? data : []);
          setCurrentPage(1);
        }
      } catch (err) {
        console.error("Failed to fetch user questions:", err);
        if (isMounted) {
          setError("Failed to fetch questions.");
          setMyQuestions([]);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    fetchMyQuestions();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleDeleteQuestion = async (questionHash, e) => {
    e.preventDefault();
    e.stopPropagation();
    const confirmed = window.confirm(
      "Are you sure you want to delete this question? All answers and associated data will be permanently removed."
    );
    if (!confirmed) return;

    try {
      await questionService.deleteQuestion(questionHash);
      setMyQuestions((prev) =>
        prev.filter((q) => (q.questionHash || q.question_hash || q.id) !== questionHash)
      );
    } catch (err) {
      alert(err?.response?.data?.message || err?.response?.data?.msg || "Failed to delete question.");
    }
  };

  // --------------------------------------------------------------------------
  // TASK: T-21 - 3. UI/UX Rendering
  // --------------------------------------------------------------------------
  return (
    <div className="myQuestions">
      {/* ==================================================================== */}
      {/* SECTION 1: Page Header ("Your topics" Hero Card)                     */}
      {/* Displays workspace context and a prominent "+ New question" CTA.     */}
      {/* ==================================================================== */}
      <section className="myQuestions__heroCard">
        <span className="myQuestions__heroEyebrow">YOUR WORKSPACE</span>

        <div className="myQuestions__heroTop">
          <div>
            <h1 className="myQuestions__heroTitle">Your topics</h1>
            <p className="myQuestions__heroSubtitle">
              Only questions you created. Open one to read answers or add
              follow-ups. Rows use the same left accent as your threads on Home.
            </p>
          </div>

          {/* Quick Action: New Question Button */}
          <Link to="/questions/ask" className="myQuestions__newButton">
            <Plus size={16} />
            <span>New question</span>
          </Link>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* SECTION 2: Questions Container Card                                  */}
      {/* Handles Loading Skeleton, Error Banner, Empty State, and List.       */}
      {/* ==================================================================== */}
      <section className="myQuestions__card">
        {/* State A: Loading Skeleton / Spinner */}
        {isLoading ? (
          <div
            className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--loading"]}`}
          >
            Loading your questions...
          </div>
        ) : error ? (
          /* State B: Error Banner */
          <div
            className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--error"]}`}
          >
            {error}
          </div>
        ) : myQuestions.length === 0 ? (
          /* State C: Empty State Message (encouraging user to ask their first question) */
          <div
            className={`${pageStates.pageStates__message} ${pageStates["pageStates__message--empty"]}`}
          >
            You have not asked any questions yet. Use{" "}
            <Link
              to="/questions/ask"
              style={{
                color: "var(--primary, #f97316)",
                fontWeight: 600,
                textDecoration: "underline",
              }}
            >
              Ask a Question
            </Link>{" "}
            in the sidebar to start.
          </div>
        ) : (
          /* State D: Question List displaying reusable Question Cards */
          <div className="myQuestions__list">
            {/* {myQuestions.map((question) => { */}
            {paginatedQuestions.map((question) => {
              const targetHash = question.questionHash || question.id;
              const authorDetails = question.author || user;

              return (
                <Link
                  key={targetHash}
                  to={`/questions/${targetHash}`}
                  className="myQuestions__item"
                >
                  {/* Author Initials Avatar Badge */}
                  <div className="myQuestions__avatar" aria-hidden="true">
                    {getInitials(authorDetails)}
                  </div>

                  {/* Question Content & Meta Details */}
                  <div className="myQuestions__content">
                    <div className="myQuestions__headerRow">
                      <h3 className="myQuestions__title">{question.title}</h3>
                      {/* Ownership Badge & Delete Action */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="myQuestions__badge">YOURS</span>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteQuestion(targetHash, e)}
                          title="Delete this question"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#ef4444',
                            cursor: 'pointer',
                            padding: '4px',
                            borderRadius: '4px',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Excerpt of Question Content */}
                    {/* <p className="myQuestions__excerpt">{question.content}</p> */}
                    <p className="myQuestions__excerpt">
                      {htmlToPlainText(question.content)}
                    </p>

                    {/* Metadata Footer: Replies count, Time ago, and Author */}
                    <div className="myQuestions__meta">
                      <span className="myQuestions__metaReplies">
                        <MessageSquare size={13} />
                        {question.answerCount} replies
                      </span>
                      <span className="myQuestions__metaDot">•</span>
                      <span>{timeAgo(question.createdAt)} by You</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
        {/* Pagination controls */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={myQuestions.length}
          itemsPerPage={questionsPerPage}
          onPageChange={setCurrentPage}
        />
      </section>
    </div>
  );
}
