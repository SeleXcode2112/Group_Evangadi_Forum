/**
 * Post question page integrating form submission and AI draft coaching.
 * Allows users to write a question and request AI feedback to improve clarity
 * and detail before publishing.
 */

import { useState } from "react";
import { useNavigate } from "react-router-dom";

import Questionform from "../../components/Questionform/Questionform.jsx";
import ErrorMessage from "../../components/ErrorMessage/ErrorMessage.jsx";

import styles from "./PostQuestion.module.css";
import ui from "../../styles/pageStates.module.css";

import {
  createQuestion,
  generateQuestionDraftCoach,
} from "../../services/questions/question.service.js";

function getErrorMessage(error, fallback) {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    fallback
  );
}

function extractQuestionHash(responseData) {
  const createdQuestion =
    responseData?.data ?? responseData?.question ?? responseData;

  return (
    createdQuestion?.questionHash ??
    createdQuestion?.question_hash ??
    createdQuestion?.id ??
    createdQuestion?.questionId ??
    null
  );
}

export default function PostQuestion() {
  const nav = useNavigate();

  // Page states
  const [submitting, setSubmitting] = useState(false);
  const [coaching, setCoaching] = useState(false);
  const [error, setError] = useState("");
  const [coachTips, setCoachTips] = useState(null);
  const [coachNotice, setCoachNotice] = useState("");

  async function post(payload) {
    setSubmitting(true);
    setError("");

    try {
      const response = await createQuestion(payload);
      const questionHash = extractQuestionHash(response.data);

      if (!questionHash) {
        throw new Error(
          "Question was submitted, but the question hash was not returned.",
        );
      }

      nav("/questions/published", { state: { questionHash } });
    } catch (e) {
      setError(getErrorMessage(e, "Could not post the question."));
    } finally {
      setSubmitting(false);
    }
  }

  async function coach(payload) {
    setCoaching(true);
    setError("");
    setCoachTips(null);
    setCoachNotice("");

    try {
      const response = await generateQuestionDraftCoach(payload);
      const result = response.data?.data ?? response.data;

      if (!Array.isArray(result?.tips)) {
        throw new Error(
          "The AI response did not contain a valid suggestions list.",
        );
      }

      setCoachTips(result.tips);

      if (result.source === "fallback") {
        setCoachNotice(
          result.warning ||
            "AI is temporarily unavailable. These are general writing suggestions, not AI-generated feedback.",
        );
      }
    } catch (e) {
      setError(getErrorMessage(e, "AI draft coach is unavailable."));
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
            <strong>Minimal code</strong> in formatted code blocks.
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
          coachTips={coachTips}
          coachNotice={coachNotice}
        />
      </section>
    </div>
  );
}
