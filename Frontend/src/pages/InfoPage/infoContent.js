/**
 * Editorial content for /about, /privacy, /terms, and /contact.
 * Written accurately around Evangadi Forum's real features and safeguards.
 */

export const INFO_TABS = [
  { key: "about", label: "About", path: "/about" },
  { key: "privacy", label: "Privacy", path: "/privacy" },
  { key: "terms", label: "Terms", path: "/terms" },
  { key: "contact", label: "Contact", path: "/contact" },
];

export const INFO_PAGES = {
  about: {
    eyebrow: "About Evangadi Forum",
    title: "Built for collaborative debugging, shared context, and faster mastery.",
    meta: "Platform Overview · Evangadi Learning Community",
    lead: "Evangadi Forum is a technical Q&A and AI-assisted study workspace designed specifically for software engineering cohorts. Instead of letting helpful answers disappear in ephemeral chat threads, every question, code snippet, clarification, and accepted solution becomes part of a structured, searchable knowledge commons.",
    sections: [
      {
        heading: "Our Mission",
        paragraphs: [
          "Learning full-stack development requires more than reading syntax—it takes asking clear questions, comparing approaches with peers, and understanding why a fix works. Traditional chat channels make it easy to lose great explanations within hours.",
          "Evangadi Forum preserves cohort problem-solving in a calm, distraction-free format so both current students and future learners can search past discussions, follow reasoning step by step, and build genuine technical confidence.",
        ],
      },
      {
        heading: "How the Workspace Helps You Learn",
        paragraphs: [
          "Every tool inside Evangadi Forum supports the full lifecycle of technical problem-solving—from drafting a clear question to reviewing solutions before interviews:",
        ],
        bullets: [
          {
            label: "Structured Q&A & Rich Code Formatting",
            text: "Write questions and answers with syntax-friendly code blocks, inline code, headings, and lists with one-click copy support.",
          },
          {
            label: "Accepted Solutions & Reputation",
            text: "Question authors can mark the most accurate reply as the Accepted Solution, pinning it to the top of the thread and awarding +15 solver reputation.",
          },
          {
            label: "Inline Follow-Up Comments",
            text: "Ask quick clarifying questions directly beneath any answer with author badges and automatic reply notifications.",
          },
          {
            label: "Semantic Discovery & AI Thread TL;DR",
            text: "Vector embeddings surface similar past threads automatically, while long discussions (5+ replies) can be condensed into an executive summary.",
          },
          {
            label: "Saved Threads & Private PDF Knowledge Base",
            text: "Bookmark essential threads for exam review and upload personal study PDFs for meaning-based semantic search and cited AI Q&A.",
          },
          {
            label: "Member Portfolios",
            text: "Click any peer's name or avatar to see their accepted solutions, reputation, frequent topics, and recent questions or answers.",
          },
        ],
      },
      {
        heading: "Community Stewardship",
        paragraphs: [
          "Healthy technical communities depend on clarity, kindness, and accountability. Moderators and administrators work alongside mentors and students to keep discussions accurate, constructive, and welcoming for learners at every stage.",
        ],
      },
    ],
  },
  privacy: {
    eyebrow: "Legal · Privacy Policy",
    title: "Privacy Policy",
    meta: "Effective Date: December 2026 · Applies to Evangadi Forum",
    lead: "We believe learners should always know what information is collected, what is visible to fellow cohort members, and how private study materials are protected. This Privacy Policy explains how Evangadi Forum collects, uses, and safeguards your data.",
    sections: [
      {
        heading: "1. Information We Collect",
        paragraphs: [
          "When you create an account or interact with Evangadi Forum, we store only the information needed to operate your learning workspace:",
        ],
        bullets: [
          {
            label: "Account & Profile Details",
            text: "Your first name, last name, email address, optional bio (up to 300 characters), optional profile picture, account role, and join date.",
          },
          {
            label: "Authentication Data",
            text: "Your password (stored exclusively as a salted bcrypt hash—never in plain text) or verified Google OAuth sign-in metadata.",
          },
          {
            label: "Forum Contributions",
            text: "Questions, answers, follow-up comments, likes/reactions, accepted-solution flags, view counts, and saved thread bookmarks you create.",
          },
          {
            label: "Private Study Documents",
            text: "PDF files you upload to the Knowledge Base, extracted text chunks, and vector embeddings generated for semantic search and Q&A.",
          },
        ],
      },
      {
        heading: "2. Public Cohort Visibility vs. Private Data",
        paragraphs: [
          "Evangadi Forum separates community contributions from private account records:",
        ],
        bullets: [
          {
            label: "Visible to Signed-In Cohort Members",
            text: "Your display name, avatar, optional bio, role badge (if moderator or admin), reputation score, active topics, and public questions, answers, and comments appear on discussion threads and your Member Profile.",
          },
          {
            label: "Never Exposed Publicly",
            text: "Your email address, password hash, authentication tokens, Saved Threads library, and uploaded Knowledge Base PDFs are never exposed on public member profiles or to other users.",
          },
        ],
      },
      {
        heading: "3. How We Use AI & Email Services",
        paragraphs: [
          "Certain optional features rely on external processing strictly to fulfill actions you trigger:",
        ],
        bullets: [
          {
            label: "AI Embeddings & Thread Assistance",
            text: "Question text, draft answers during answer-fit checks, thread summaries, and Knowledge Base PDF search/Q&A queries may be processed through the configured Gemini AI API to generate vectors, summaries, or cited answers.",
          },
          {
            label: "Transactional Emails",
            text: "When you request a password reset, we generate a short-lived (15-minute) signed reset token and deliver a reset link to your registered email address.",
          },
        ],
      },
      {
        heading: "4. Security, Sessions & Storage",
        paragraphs: [
          "Authentication relies on signed JSON Web Tokens (JWT) and encrypted HTTPS transport in production. Your browser stores your session token and theme preference locally so you remain signed in across page reloads without re-entering credentials.",
          "While we apply industry-standard password hashing, parameterized SQL queries, and strict per-user authorization checks, you should never upload private secrets, personal identification documents, or production API keys into public threads or uploaded files.",
        ],
      },
      {
        heading: "5. Your Rights & Account Deletion",
        paragraphs: [
          "You control your profile at all times. Open your Member Profile to update your name, bio, or avatar, or switch to the Delete Account tab to permanently remove your account after verifying your current password. Account deletion removes your profile record and uploaded avatar assets from active use.",
        ],
      },
    ],
  },
  terms: {
    eyebrow: "Legal · Terms of Service",
    title: "Terms of Service",
    meta: "Effective Date: December 2026 · Evangadi Forum Guidelines",
    lead: "By creating an account or participating in Evangadi Forum, you agree to follow these community and usage terms. They exist to preserve a respectful, honest, and productive learning environment for all students, mentors, and staff.",
    sections: [
      {
        heading: "1. Accounts & Eligibility",
        paragraphs: [
          "You are responsible for maintaining the confidentiality of your account credentials and for all activity conducted under your session. Provide an accurate name so mentors and peers can collaborate with you authentically, and notify support promptly if you suspect unauthorized access.",
        ],
      },
      {
        heading: "2. Community Conduct & Respect",
        paragraphs: [
          "Every member—from first-week beginners to senior mentors—deserves patient, constructive interaction. The following behaviors are strictly prohibited:",
        ],
        bullets: [
          {
            label: "Harassment or Discrimination",
            text: "Personal insults, intimidation, hate speech, or demeaning remarks toward any question or learner.",
          },
          {
            label: "Spam & Self-Promotion",
            text: "Unsolicited commercial links, repetitive off-topic posts, or automated scraping and bulk requests.",
          },
          {
            label: "Harmful or Deceptive Code",
            text: "Intentionally posting destructive commands, malware, credential stealers, or misleading instructions.",
          },
        ],
      },
      {
        heading: "3. Academic Honesty & Quality Standards",
        paragraphs: [
          "Ask questions that explain what you tried, what you expected, and what error or unexpected behavior occurred. When answering, focus on helping the learner understand the root cause rather than dumping unverified output.",
          "Do not manipulate reputation scores, create duplicate accounts to upvote or accept your own answers, or abuse moderation tools.",
        ],
      },
      {
        heading: "4. Content Ownership & Uploaded Materials",
        paragraphs: [
          "You retain responsibility for the questions, answers, images, and PDF study files you submit. Only upload documents and media that you own or have permission to use for educational study. Never include confidential employer data, third-party private keys, or database passwords in posts or attachments.",
        ],
      },
      {
        heading: "5. AI Features & Educational Disclaimer",
        paragraphs: [
          "AI-generated thread summaries, draft answer evaluations, similar-thread matches, and PDF RAG responses are study aids—not authoritative guarantees. Always review generated explanations, verify code changes in your local environment, and rely on peer and mentor review for critical decisions.",
        ],
      },
      {
        heading: "6. Moderation, Enforcement & Updates",
        paragraphs: [
          "Platform moderators and administrators may remove questions, answers, or comments that violate these terms and may suspend or restrict accounts involved in repeated or severe violations. We may update these Terms from time to time as platform capabilities evolve.",
        ],
      },
    ],
  },
  contact: {
    eyebrow: "Support & Inquiries",
    title: "Contact Evangadi Forum",
    meta: "Cohort Support · Technical Help & Feedback",
    lead: "Have a question about your account, encountered a bug during your cohort work, or want to share feedback on a feature? Use any of the direct channels below or compose a message using the form.",
    channels: [
      {
        label: "Support Email",
        value: "solomontareke41@gmail.com",
        note: "Best for account recovery, moderation questions, and bug reports.",
        href: "mailto:solomontareke41@gmail.com?subject=Evangadi%20Forum%20Support",
      },
      {
        label: "Phone / Cohort Desk",
        value: "+251 977 769 520",
        note: "Available Monday – Saturday, 9:00 AM – 6:00 PM EAT.",
        href: "tel:+251977769520",
      },
      {
        label: "Web Platform",
        value: "forum.abdusebur.com",
        note: "Production forum portal for cohort Q&A and study library.",
      },
    ],
    sections: [
      {
        heading: "Account Access & Password Resets",
        paragraphs: [
          "If you forgot your password, start from the Forgot Password link on the sign-in screen—reset links are valid for 15 minutes. If you do not receive an email or your account requires review, write to solomontareke41@gmail.com from your registered address.",
        ],
      },
      {
        heading: "Reporting Bugs Effectively",
        paragraphs: [
          "When reporting a visual glitch or API error, sharing the page route (for example, /questions/:hash or /admin), the steps you took, and a screenshot helps us diagnose and resolve the issue much faster.",
        ],
      },
    ],
  },
};
