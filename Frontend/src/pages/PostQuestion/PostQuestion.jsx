/**
 * Post question page integrating form submission and AI draft coaching.
 * Allows users to write a question and request AI feedback to improve clarity
 * and detail before publishing.
 */

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles } from "lucide-react";

import Questionform from "../../components/Questionform/Questionform.jsx";
import ErrorMessage from "../../components/ErrorMessage/ErrorMessage.jsx";

import styles from "./PostQuestion.module.css";
import ui from "../../styles/pageStates.module.css";

import {
  createQuestion,
  generateQuestionDraftCoach,
} from "../../services/questions/question.service.js";

export default function PostQuestion() {
  const nav = useNavigate();

  // Page states
  const [submitting, setSubmitting] = useState(false);
  const [coaching, setCoaching] = useState(false);
  const [error, setError] = useState("");
  const [coachTips, setCoachTips] = useState(null);
  const [coachNotice, setCoachNotice] = useState("");

  // =====================================================
  // CREATE QUESTION
  // =====================================================
  async function post(payload) {
    setSubmitting(true);
    setError("");

    try {
      console.log("Submitting question:", payload);

      const response = await createQuestion(payload);

      console.log("Create question response:", response.data);

      // Extract question from backend response
      const createdQuestion =
        response.data?.data ?? response.data?.question ?? response.data;

      const questionHash =
        createdQuestion?.questionHash ?? createdQuestion?.question_hash;

      if (!questionHash) {
        throw new Error(
          "Question was submitted, but the question hash was not returned.",
        );
      }

      // Navigate to the created question
      nav(`/questions/${questionHash}`);
    } catch (e) {
      console.error("CREATE QUESTION ERROR:", e);
      console.error("Backend response:", e.response?.data);

      setError(
        e.response?.data?.message ||
          e.response?.data?.error ||
          e.message ||
          "Could not post the question.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // =====================================================
  // AI DRAFT COACH
  // =====================================================
  async function coach(payload) {
    setCoaching(true);
    setError("");
    setCoachTips(null);
    setCoachNotice("");

    try {
      console.log("Sending AI coach payload:", payload);

      const response = await generateQuestionDraftCoach(payload);

      console.log("AI Coach response:", response.data);

      // Extract AI result from backend response
      const result = response.data?.data ?? response.data;

      if (!Array.isArray(result?.tips)) {
        throw new Error(
          "The AI response did not contain a valid suggestions list.",
        );
      }

      setCoachTips(result.tips);

      // Show fallback notice if AI service is unavailable
      if (result.source === "fallback") {
        setCoachNotice(
          result.warning ||
            "AI is temporarily unavailable. These are general writing suggestions, not AI-generated feedback.",
        );
      }
    } catch (e) {
      console.error("AI DRAFT COACH ERROR:", e);
      console.error("AI backend response:", e.response?.data);

      setError(
        e.response?.data?.message ||
          e.response?.data?.error ||
          e.message ||
          "AI draft coach is unavailable.",
      );
    } finally {
      setCoaching(false);
    }
  }

  // =====================================================
  // PAGE UI
  // =====================================================
  return (
    <div className={`${ui.pageStack} ${styles.askPage}`}>
      {/* Page introduction */}
      <section className={styles.askIntro}>
        <span className={ui.eyebrow}>Ask the cohort</span>

        <h1>Publish to the forum</h1>

        <p>
          Public threads help the whole cohort. Write as if a classmate will
          debug your issue tomorrow. They only know what you put on the page.
        </p>
      </section>

      {/* Question writing guidelines */}
      <section className={styles.guidanceCard}>
        <h2>Write questions people can answer in one pass</h2>

        <p>
          Mentors volunteer their time. Give them runnable context, expected
          versus actual behavior, and a tight scope so they can reproduce the
          issue without guessing your setup.
        </p>

        <h3>Checklist before you post</h3>

        <ul>
          <li>
            <strong>Title as a headline</strong> that states the symptom and
            tech stack.
          </li>

          <li>
            <strong>Repro steps</strong> numbered, with environment details.
          </li>

          <li>
            <strong>Minimal code</strong> in fenced Markdown blocks.
          </li>

          <li>
            <strong>Exact errors</strong> copied verbatim.
          </li>
        </ul>

        <h3>Validation rules</h3>

        <ul>
          <li>
            <strong>Title length:</strong> 5 to 255 characters.
          </li>

          <li>
            <strong>Body length:</strong> minimum 10 characters.
          </li>

          <li>
            <strong>Single topic:</strong> split unrelated bugs into separate
            threads.
          </li>
        </ul>
      </section>

      {/* Question form */}
      <section className={`${ui.panel} ${styles.questionFormCard}`}>
        {error && <ErrorMessage message={error} />}

        <Questionform
          onSubmit={post}
          onDraftCoach={coach}
          submitting={submitting}
          coaching={coaching}
          onCancel={() => nav("/dashboard")}
        />
      </section>

      {/* AI suggestions panel */}
      {coachTips !== null && (
        <section className={`${ui.panel} ${ui.aiPanel} ${styles.aiTipsPanel}`}>
          <h2>AI suggestions</h2>

          {coachNotice && <p role="status">{coachNotice}</p>}

          {coachTips.length === 0 ? (
            <p>No tips this time. Your draft already looks clear.</p>
          ) : (
            <ul className={styles.aiTipList}>
              {coachTips.map((tip, index) => (
                <li key={index}>
                  <Sparkles size={15} />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
