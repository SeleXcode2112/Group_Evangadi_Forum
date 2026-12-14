# Evangadi Forum — AI-Powered Community Forum

> An intelligent, full-stack discussion platform built for the **Evangadi Tech Cohort**. It combines classic developer forum discussion threads with modern **Google Gemini AI** capabilities, including automated vector embeddings, semantic search, an AI question draft coach, and an answer relevance evaluator.

---

* **Milestone 1 (Authentication & User Access)**:
  * **"Who are you, and can you enter?"**
  * Sets up the entire identity and security foundation. Users can register securely with hashed passwords, sign in to receive signed JWT session tokens, navigate public marketing pages, and be guarded by protected routes so private forum content remains secure.
* **Milestone 2 (Questions, Answers & AI Assistance)**:
  * **"What do you need help with, and how does the community & AI solve it?"**
  * The core community forum engine. Users can ask questions (with Gemini AI analyzing drafts in real time to give tips), automatically generate AI vector embeddings for semantic search, browse questions by keyword or meaning, view threads with related questions, and post answers (with Gemini AI evaluating answer fit to ensure quality).
* **Milestone 3 (Knowledge Base & RAG Intelligence)**:
  * **"What private technical materials are you studying, and how can AI search and query them directly?"**
  * Advanced Retrieval-Augmented Generation (RAG). Users can securely upload course PDFs, parse text and chunk documents with overlapping sliding windows, compute 768-dimensional vector embeddings, perform semantic search over document excerpts, and query AI grounded exclusively in their uploaded study material with citations.

---

```
                       ┌────────────────────────────────────────────────────────┐
                       │                Evangadi Forum Platform                 │
                       └────────────────────────────────────────────────────────┘
                                                   │
         ┌─────────────────────────────────────────┼─────────────────────────────────────────┐
         ▼                                         ▼                                         ▼
┌─────────────────────────────────┐       ┌─────────────────────────────────┐       ┌─────────────────────────────────┐
│     Milestone 1: Auth Base      │       │  Milestone 2: Q&A + AI Engine   │       │   Milestone 3: RAG Knowledge    │
├─────────────────────────────────┤       ├─────────────────────────────────┤       ├─────────────────────────────────┤
│ • User Registration (bcrypt)    │       │ • Question CRUD + Auto-Embed    │       │ • PDF Upload & Stream (Multer)  │
│ • Secure Login & JWT Tokens     │       │ • Keyword & Semantic Search     │       │ • Text Parsing (pdf-parse)      │
│ • Axios Interceptors + Auto-Auth│       │ • Vector Cosine Similarity      │       │ • Overlapping Sliding Chunking  │
│ • AuthContext & Protected Routes│       │ • Answers & Self-Answer Guard   │       │ • Gemini Chunk Vector Embeddings│
│ • Animated Auth Page UI         │       │ • AI Question Draft Coach       │       │ • Semantic Excerpt Search       │
│ • Public Marketing Landing Page │       │ • AI Answer Fit Evaluator       │       │ • Grounded AI Query & Citations │
└─────────────────────────────────┘       └─────────────────────────────────┘       └─────────────────────────────────┘
```

---

## 🔐 Milestone 1: Authentication (Auth) & Core Shell

Milestone 1 establishes user authentication, session security, and the initial frontend route protection. Without Milestone 1, no user could securely log in, retain a session, or access private forum areas.

### 1. What Milestone 1 Solves

* **User Identity**: Allows new students and mentors to create an account with verifiable credentials.
* **Password Security**: Protects passwords using industry-standard salted hashing with `bcryptjs`.
* **Stateless Sessions**: Issues cryptographically signed JSON Web Tokens (JWT) so requests are authenticated without server-side session bottlenecks.
* **Route Protection**: Automatically attaches tokens to outgoing requests, catches expired sessions (401), and bounces unauthenticated users away from private forum pages.

---

### 2. Backend Tasks (`T-04` & `T-05`)

#### 📝 Task `T-04`: Register User

* **Endpoint**: `POST /api/auth/register`
* **Access**: Public
* **What it does**:
  1. **Input Validation**: Validates `firstName` (min 3 chars), `lastName` (min 3 chars), `email` (valid email format), and `password` (min 6 chars).
  2. **Normalization**: Trims names and normalizes `email` to lowercase to avoid duplicate casing accounts.
  3. **Duplicate Prevention**: Queries MySQL to verify the email is not already in use.
  4. **Password Hashing**: Salts and hashes the password using `bcryptjs` (never stores plain text).
  5. **Account Creation**: Inserts the new record into the `users` table.
  6. **Response**: Returns HTTP `201 Created` with the sanitized user profile (excluding the password hash).

#### 🔑 Task `T-05`: Login User

* **Endpoint**: `POST /api/auth/login`
* **Access**: Public
* **What it does**:
  1. **Input Validation**: Checks for required `email` and `password`.
  2. **User Lookup**: Retrieves the stored user record by normalized email.
  3. **Password Verification**: Uses `bcrypt.compare` to verify the plain-text password against the stored bcrypt hash.
  4. **JWT Issuance**: Signs a JWT token containing `{ id, firstName, lastName }` using `process.env.JWT_SECRET` with an expiration (e.g. `1d`).
  5. **Response**: Returns HTTP `200 OK` with the user profile and signed `token`.

---

### 3. Frontend Tasks (`T-06`, `T-07`, `T-08`, `T-00`)

#### 🌐 Task `T-06`: Axios Interceptors & Auth Service

* **File**: `Frontend/src/services/core/api.client.js` & `Frontend/src/services/auth/auth.service.js`
* **What it does**:
  * **Request Interceptor**: Inspects `localStorage` for a stored JWT token; if present, automatically attaches `Authorization: Bearer <token>` to headers.
  * **Response Interceptor**: Listens globally for HTTP `401 Unauthorized` responses. If an unauthenticated error occurs outside login/register, it purges `localStorage` and redirects the user to `/auth`.
  * **Service Methods**: Centralizes `register()`, `login()`, `logout()`, `getStoredToken()`, and `getStoredUser()`.

#### 🎨 Task `T-07`: Auth Page UI (`/auth`)

* **File**: `Frontend/src/pages/Auth/Auth.jsx`
* **What it does**:
  * **Split Layout**: Left side showcases forum highlights and cohort value propositions; right side houses the interactive form.
  * **Framer Motion Animations**: Smoothly toggles between "Sign In" and "Create Account" states without triggering browser reloads.
  * **UX Enhancements**: Password visibility toggle (eye icon), inline form validation, error banners, and loading spinners.
  * **Post-Login Routing**: Remembers the page the user originally tried to visit (`location.state.from`) and redirects them straight there upon signing in.

#### 🛡️ Task `T-08`: AuthContext & ProtectedRoute

* **File**: `Frontend/src/contexts/AuthContext.jsx` & `Frontend/src/components/ProtectedRoute/ProtectedRoute.jsx`
* **What it does**:
  * **`AuthContext`**: React Context that stores the reactive `user`, `loading`, and `isAuthenticated` states across the whole application.
  * **Session Hydration**: Restores user details from `localStorage` upon page refresh.
  * **`ProtectedRoute` Component**: Route guard wrapping all private pages (`/dashboard`, `/questions/ask`, `/my-questions`, `/questions/:questionHash`). If unauthenticated, safely routes users to `/auth`.

#### 🚀 Task `T-00`: Public Landing Page (`/`)

* **File**: `Frontend/src/pages/Landing/Landing.jsx`
* **What it does**:
  * **Marketing Homepage**: Introduces cohort members to the forum and features (AI Draft Coach, Semantic Vector Search, RAG Knowledge Base).
  * **Call to Action**: "Join Now" and "Log In" direct unauthenticated visitors to `/auth`.
  * **Smart Session Check**: If a user is already signed in, the button dynamically switches to **"Open Forum"** linking directly to `/dashboard`.

---

## 💡 Milestone 2: Questions, Answers & AI Intelligence

Milestone 2 is the beating heart of the community forum. It provides full thread interactions (asking, browsing, searching, and answering) supercharged by **Google Gemini AI**.

### 1. What Milestone 2 Solves

* **Community Troubleshooting**: Cohort learners can post questions formatted in rich Markdown with code blocks.
* **Keyword & Semantic Search**: Learners can search by exact keywords or by natural concept (e.g., searching *"state is lost after browser refresh"* conceptually finds questions titled *"localStorage in useEffect"* using vector math).
* **AI Draft Coach**: Beginners often write vague questions like *"My code doesn't work"*. Gemini AI reviews drafts and offers immediate, constructive tips (e.g., *"Include your error message"*, *"Share your API route"*).
* **AI Answer Fit**: Mentors and peers can check whether their proposed solution directly solves the author's question before posting.
* **Community Integrity**: Authors are barred from answering their own questions to preserve unbiased discussions.

---

### 2. Backend Tasks (`T-09` to `T-12`, `T-17`, `T-18`)

#### 📝 Task `T-09`: Create Question & Auto-Embed

* **Endpoint**: `POST /api/questions`
* **Access**: Protected (Bearer Token)
* **What it does**:
  1. Validates `title` (5–255 chars) and `content` (min 10 chars).
  2. Generates a unique 16-character hexadecimal `question_hash` for clean, safe URLs.
  3. Inserts the question into MySQL `questions` linked to `req.user.id`.
  4. Calls Google Gemini Embedding API with `taskType: "RETRIEVAL_DOCUMENT"` to generate a 768-dimensional numerical vector representing the question.
  5. Upserts the vector into the `question_vectors` table with status `ready`.

#### 📋 Task `T-10`: List Questions

* **Endpoint**: `GET /api/questions`
* **Access**: Protected (Bearer Token)
* **Query Parameters**:
  * `search` or `q` (optional): Filter questions by keyword in title or content.
  * `mine` (optional `true`/`false`): Filter questions authored strictly by the requesting user.
  * `page` & `limit`: Pagination controls (defaults to limit 20, max 100).
* **What it does**:
  * Executes dynamic SQL joining `users` for author initials/names and a subquery counting answers.
  * Protects against SQL wildcard injection with `escapeLike`.
  * Returns formatted question objects with reply counts and timestamps.

#### 🔍 Task `T-10`: Get Single Question Details

* **Endpoint**: `GET /api/questions/:questionHash`
* **Access**: Protected (Bearer Token)
* **What it does**:
  * Validates the 16-character hexadecimal hash.
  * Retrieves question details, author profile, and total answer count.
  * Fetches all associated answers ordered from newest to oldest, including responder profiles.

#### 🧠 Task `T-11`: Semantic Search Questions

* **Endpoint**: `GET /api/questions/search?query=...&k=5&threshold=0.75`
* **Access**: Protected (Bearer Token)
* **What it does**:
  1. Receives a natural language query string (min 5 characters).
  2. Converts the query into a vector embedding via Gemini API (`taskType: "RETRIEVAL_QUERY"`).
  3. Pulls all `ready` question vectors from MySQL `question_vectors`.
  4. Calculates **Cosine Similarity**:
     $$
     \text{similarity} = \frac{A \cdot B}{\|A\| \|B\|}
     $$
  5. Filters scores above `threshold` (default `0.75`), sorts descending, and takes top `k`.
  6. Hydrates full question and author data for top matching questions.

#### 🔗 Task `T-11`: Find Similar Questions

* **Endpoint**: `GET /api/questions/:questionHash/similar`
* **Access**: Protected (Bearer Token)
* **What it does**:
  * Retrieves the pre-calculated vector for `:questionHash`.
  * Computes cosine similarity against all other forum questions (excluding itself).
  * Returns top related questions for the sidebar, preventing duplicate threads.

#### 💬 Task `T-12`: Create Answer

* **Endpoint**: `POST /api/answers`
* **Access**: Protected (Bearer Token)
* **What it does**:
  1. Validates `questionId` (positive integer) and `content` (min 20 chars).
  2. **Self-Answer Guard**: Queries the question's `user_id`. If `question.user_id === req.user.id`, throws HTTP `400 Bad Request` ("You cannot answer your own question").
  3. Inserts the answer into the `answers` table.
  4. Returns HTTP `201 Created` with full answer details and author metadata.

#### 🤖 Task `T-17`: AI Question Draft Coach

* **Endpoint**: `POST /api/questions/draft-coach`
* **Access**: Protected (Bearer Token)
* **What it does**:
  * Takes draft `title` and `content`.
  * Sends a system-prompted request to Google Gemini requesting 3 to 5 actionable suggestions on clarity, error logs, and code reproducibility.
  * Returns `{ tips: ["Add expected vs actual output", "Specify React version"] }`.

#### 🎯 Task `T-18`: AI Answer Fit Evaluation

* **Endpoint**: `POST /api/questions/:questionHash/answer-fit`
* **Access**: Protected (Bearer Token)
* **What it does**:
  * Retrieves the original question's title and content.
  * Submits both the question context and the draft answer text to Gemini.
  * Returns a structured fit assessment:
    * `level`: `"strong"`, `"partial"`, or `"weak"`.
    * `note`: Constructive feedback explaining why the answer solves the problem or what it lacks.

---

### 3. Frontend Tasks (`T-13` to `T-16`, `T-20`, `T-21`)

#### 🏗️ Task `T-13`: Layout Shell (`Layout`, `Navbar`, `Sidebar`)

* **Files**: `Frontend/src/components/Layout/`, `Navbar/`, `Sidebar/`
* **What it does**:
  * **Sidebar**: Quick links to **Home** (`/dashboard`), **Your Topics** (`/my-questions`), **Knowledge Base** (`/rag-documents`), and a prominent **"+ New Question"** button (`/questions/ask`).
  * **Navbar**: Displays dynamic context-aware titles and subtitles based on current route, current user name avatar, and a one-click **Sign Out** button.

#### 📊 Task `T-14`: Dashboard Page (`/dashboard`)

* **File**: `Frontend/src/pages/Dashboard/Dashboard.jsx`
* **What it does**:
  * **Community Feed**: Lists questions with author initials avatar, title, excerpt, answer counts, relative timestamp (`timeAgo`), and a "YOURS" indicator for personal posts.
  * **Dual Search Modes**: Allows switching between **Keyword Search** (exact SQL LIKE) and **AI Semantic Search** (meaning-based vector comparison).
  * **URL Synced Search**: Synchronizes query strings with the browser URL (`?q=` or `?semantic=`).

#### ✏️ Task `T-15`: Post Question Page (`/questions/ask`)

* **File**: `Frontend/src/pages/PostQuestion/PostQuestion.jsx` & `Questionform.jsx`
* **What it does**:
  * **Guidance Card**: Instructs learners on effective bug report structure (repro steps, minimal code, error messages).
  * **Rich Markdown Editor**: Supports bold, italic, code blocks, lists, and links with live preview.
  * **AI Draft Coach**: Users click *"AI suggestions"* to receive real-time Gemini feedback on how to improve their draft before posting.
  * **Submission**: Posts to `POST /api/questions` and navigates to `/questions/published` (`QuestionPublished.jsx`) with links to view the thread, return to Dashboard, or ask another question.

#### 📖 Task `T-16` & `T-20`: Question Detail Page (`/questions/:questionHash`)

* **File**: `Frontend/src/pages/QuestionDetail/QuestionDetail.jsx`
* **What it does**:
  * **Thread View**: Renders the complete question body and author details.
  * **Answers Section**: Shows all community replies sorted by newest.
  * **Contribute Answer Form**: Allows users to write markdown replies (with live character counter).
  * **AI Answer Fit Checker**: Users click *"Check draft fit"* to trigger Gemini evaluation and see a Strong / Partial / Weak fit badge with advice before posting.
  * **Self-Answering Restriction**: If the logged-in user wrote the question, the answer box is replaced with a notice explaining that authors cannot answer their own questions.
  * **Sidebar Recommendations**: Displays AI-computed "Related Questions" matching the current thread's vector embedding.

#### 👤 Task `T-21`: My Questions Page (`/my-questions`)

* **File**: `Frontend/src/pages/MyQuestions/MyQuestions.jsx`
* **What it does**:
  * Displays a personalized collection of only the questions created by the authenticated user (`GET /api/questions?mine=true`).
  * Uses the same styled question cards as the Dashboard with a distinct "YOURS" badge.
  * Provides an empty state pointing users to `/questions/ask` if they haven't asked any questions yet.

---

## 📚 Milestone 3: Knowledge Base (RAG - Retrieval-Augmented Generation)

Milestone 3 equips the Evangadi Forum with an enterprise-grade **Private Knowledge Base**. Students and cohort members can upload technical documentation, lecture slide decks, syllabus PDFs, or official guides, which are automatically parsed, sliced into overlapping semantic chunks, embedded into vector representations, and indexed for semantic search and AI-grounded question answering.

### 1. What Milestone 3 Solves

* **Private Material Grounding**: Forum members don't just rely on general AI knowledge—they can query specific cohort PDFs (e.g., *"React 19 Server Components Overview"*).
* **PDF Ingestion & Text Extraction**: Reads binary PDF buffers in memory using `pdf-parse`, sanitizing and preserving textual structure.
* **Overlapping Sliding Chunking**: Splitting raw text into fixed chunks (e.g., 1000 characters) with sliding overlap (e.g., 150 characters) guarantees that sentences or code blocks are never abruptly severed at chunk boundaries.
* **Vector Indexing with Gemini**: Generates 768-dimensional numerical vectors for every chunk using Google's `gemini-embedding-001` model.
* **Semantic Vector Search**: Computes Cosine Similarity between user search queries and individual document chunks, returning ranked excerpts above a similarity threshold (default `0.70`).
* **Document Ownership & Isolation**: PDF files and vector chunks are strictly segregated per user (`user_id`). Users can only query, preview, or delete documents that they own.
* **Security & Path Traversal Guards**: The file streaming engine enforces strict path verification, ensuring no requests can traverse outside the designated `uploads/` directory.

---

### 2. Backend Tasks (`T-22`, `T-23`, `T-24`)

#### 📤 Task `T-22`: Upload & Process RAG Document

* **Endpoints**:
  * `POST /api/rag/documents/upload`
  * `POST /api/rag/documents/:documentId/process`
* **Access**: Protected (Bearer Token)
* **What it does**:
  1. **Multer Memory Buffer**: Receives `multipart/form-data` with PDF size limits (configurable up to 15MB) and strict MIME type enforcement.
  2. **Initial Record Creation**: Saves PDF to disk under `uploads/<timestamp>-<userId>-<sanitized_name>.pdf` and inserts a database row with status `PROCESSING`.
  3. **PDF Text Extraction**: Uses `pdf-parse` to read textual streams from the saved PDF buffer.
  4. **Sliding Chunking**: Segments the extracted text into 1,000-character segments with 150-character sliding overlap.
  5. **Gemini Vector Embeddings**: Iterates through each chunk and generates vector embeddings via Google Gemini Embedding API.
  6. **Vector Storage**: Stores chunk texts in `document_chunks` and serialized vector float arrays in `document_chunk_vectors`.
  7. **Status Update**: Transitions document status to `READY`. If any step fails, updates status to `FAILED` with error message.

#### 🔎 Task `T-23`: Semantic Search in RAG Document

* **Endpoint**: `GET /api/rag/documents/:documentId/search?query=...&k=5&threshold=0.7`
* **Access**: Protected (Bearer Token)
* **What it does**:
  1. Validates that the document exists, belongs to the authenticated user, and is in `READY` status.
  2. Converts the natural language search `query` into a 768-dimensional vector embedding (`taskType: "RETRIEVAL_QUERY"`).
  3. Retrieves all stored chunk vectors for the target document.
  4. Computes cosine similarity between the query vector and every chunk vector.
  5. Filters out any chunks with similarity below `threshold` (default `0.70`).
  6. Sorts matching excerpts by similarity score in descending order and returns the top `k` passages with chunk indices.

#### 🤖 Task `T-23`: AI Query Grounded in RAG Document

* **Endpoint**: `POST /api/rag/documents/:documentId/query`
* **Access**: Protected (Bearer Token)
* **Request Body**: `{ "query": "What are the rules for useEffect cleanup?", "k": 5 }` (`k` optional, 1–20)
* **What it does**:
  1. Performs semantic search across the document chunks to retrieve the top relevant context passages (re-uses `searchInDocumentService`, so ownership and `ready` status are checked).
  2. Builds an injection-safe Gemini prompt strictly enclosing the retrieved document excerpts within `<passage>` delimiters.
  3. Directs Gemini to answer the user query *exclusively* from the supplied document context.
  4. Extracts and returns the synthesized answer along with exact citation references and chunk indices used.
* **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Answer and citations",
    "data": {
      "answer": "Cleanup runs before the effect re-runs and on unmount [1].",
      "citations": [{ "ref": 1, "chunkIndex": 12 }],
      "chunksUsed": [42],
      "sources": [{ "ref": 1, "chunkId": 42, "chunkIndex": 12, "score": 0.88, "excerpt": "..." }]
    }
  }
  ```
* **Safety & reliability**:
  * If no passage is relevant, returns *"I couldn't find information about that in this document."* **without calling the AI**, so it cannot invent an answer.
  * Total context is capped (`RAG_QUERY_MAX_CONTEXT_CHARS`, default 8000) to keep prompts small.
  * Gemini calls time out after `RAG_QUERY_TIMEOUT_MS` (default 20000) and are retried once.
* **Errors**: `400` invalid body / document not ready · `401` no token · `404` document not found or not owned · `503` AI unavailable.
* **Optional `.env` settings**: `RAG_QUERY_K` (default 5), `RAG_QUERY_MAX_CONTEXT_CHARS`, `RAG_QUERY_TIMEOUT_MS`, `GEMINI_TEXT_MODEL` (default `gemini-2.5-flash-lite`).

#### 📋 Task `T-24`: List My RAG Documents

* **Endpoint**: `GET /api/rag/documents`
* **Access**: Protected (Bearer Token)
* **What it does**:
  * Retrieves all uploaded PDFs owned by the authenticated user (`WHERE user_id = ?`).
  * Returns metadata for each document: `document_id`, `title`, `mime_type`, `byte_size`, `status` (`PROCESSING`, `READY`, `FAILED`), and timestamps.

#### ℹ️ Task `T-24`: Get RAG Document Metadata

* **Endpoint**: `GET /api/rag/documents/:documentId`
* **Access**: Protected (Bearer Token)
* **What it does**:
  * Verifies ownership and fetches metadata for a specific document ID.
  * Used by the client to poll processing status while a PDF is undergoing chunking and vector indexing.

#### 📄 Task `T-24`: Stream RAG Document PDF

* **Endpoint**: `GET /api/rag/documents/:documentId/file`
* **Access**: Protected (Bearer Token)
* **What it does**:
  * Verifies that the authenticated user owns the requested document ID.
  * Resolves absolute file path and validates that it does not escape `UPLOADS_ROOT` (preventing directory traversal attacks).
  * Streams the PDF file binary with `Content-Type: application/pdf` and `Content-Disposition: inline` for authenticated browser preview inside an `<iframe>`.

#### 🗑️ Task `T-24`: Delete RAG Document

* **Endpoint**: `DELETE /api/rag/documents/:documentId`
* **Access**: Protected (Bearer Token)
* **What it does**:
  * Verifies document ownership.
  * Unlinks and deletes the physical PDF file from the server disk.
  * Cascade-deletes all associated records from `document_chunk_vectors`, `document_chunks`, and `documents` tables.

---

### 3. Frontend Tasks (`T-24` & `T-25`)

#### 📚 Task `T-24` & `T-25`: RAG Knowledge Base Page (`/rag-documents`)

* **File**: `Frontend/src/pages/RagDocuments/RagDocuments.jsx` & `RagDocuments.module.css`
* **What it does**:
  * **Library Sidebar**: Lists all user-uploaded PDFs with interactive status badges (`PROCESSING`, `READY`, `FAILED`) and polls every 4 seconds while any document is processing.
  * **Upload Dropzone**: Allows selecting `.pdf` files and triggering upload/processing.
  * **Active Document Workspace**: Selecting a `READY` PDF enables three stacked sections in the reader pane:
    * **Reader (PDF Preview)**: Embedded PDF viewer rendering the authenticated PDF stream via `fetch` Blob URL.
    * **Semantic Search**: Search bar to query document chunks with similarity scores and chunk indices.
    * **Ask with AI**: Question input grounded strictly in retrieved document passages (`RagAnswerBody`).
  * **Deletion Handling**: One-click removal to delete files from both UI and backend storage.

---

## 🌟 Additional Functionality 1: Google OAuth & Gmail Sign-In

This section documents Google account authentication and the development-friendly local Gmail picker fallback integrated into the login flow.

### 1. Overview & Architecture

* **Dual Authentication Modes**: Supports standard Google OAuth (`credential` ID token / `accessToken` verified via Google userinfo) as well as a local Gmail picker fallback when `GOOGLE_CLIENT_ID` is not configured in development.
* **Auto-Provisioning & Avatar Sync**: Signing in with a new Google account automatically provisions a record in `users` and syncs the user's profile avatar if none is set.
* **Suspension & Password Safety**: In local fallback mode, existing accounts require password verification before revealing account status; suspended accounts receive `HTTP 403 Forbidden`.

### 2. Features Breakdown

* **Endpoints**:
  * `GET /api/auth/google/config` — Public endpoint exposing `{ googleOAuthEnabled, clientId, localFallbackEnabled }`.
  * `POST /api/auth/google` — Public endpoint authenticating or provisioning a user from `credential`, `accessToken`, or local `mode: "local"` credentials.
* **Validation (`auth.validation.js`)**:
  * Validates optional `credential`, `accessToken`, `mode` (`"local"`), and enforces valid `email` and non-empty `password` when using local fallback mode.

### 3. UI / UX Specifications

* **Auth Page (`Auth.jsx` & `GoogleAuthModal.jsx`)**:
  * Reveals the **Login with Google account** trigger under **Additional options** and opens `GoogleAuthModal` for selecting/signing in with a Google or local Gmail account.
  * Stores the issued JWT and hydrated user profile in `localStorage` and `AuthContext`, then navigates to `/dashboard` or the originally requested route.

---

## 🌟 Additional Functionality 2: Forgot & Reset Password Flow

This section documents the self-service password recovery pipeline with email verification links and strong-password validation.

### 1. Overview & Architecture

* **Email-Based Reset Tokens**: Users who forget their password can request a time-limited reset link sent via Nodemailer (`Backend/src/services/email/email.service.js`).
* **Anti-Enumeration & Token Validation**: Requests handle unknown addresses safely without leaking account existence, and reset submissions validate token integrity before updating the bcrypt password hash.
* **Strong Password Enforcement**: Both backend validation and the reset screen enforce uppercase, lowercase, numeric, special-character, and minimum 8-character rules.

### 2. Features Breakdown

* **Endpoints**:
  * `POST /api/auth/forgot-password` — Public endpoint validating `email` (`forgotPasswordValidation`) and dispatching the reset link email.
  * `POST /api/auth/reset-password` — Public endpoint validating `token` and `newPassword` (`resetPasswordValidation`), hashing the new password with `bcryptjs`, and saving it to `users`.

### 3. UI / UX Specifications

* **Auth & Reset Pages (`Auth.jsx` & `ResetPassword.jsx`)**:
  * **Forgot Password View (`Auth.jsx`)**: Allows entering an email address and displays confirmation feedback without leaving `/auth`.
  * **Reset Password Page (`/reset-password`, `ResetPassword.jsx`)**: Reads the reset token from the URL query string, displays the brand logo header and password inputs, and redirects back to `/auth` after a successful reset.

---

## 🌟 Additional Functionality 3: Interactive Password Strength Checklist

This section documents real-time password validation criteria displayed during registration and synchronized with backend rules.

### 1. Overview & Architecture

* **Live Client Feedback**: Users see all password rules upfront before typing and watch each requirement transition from pending to met in real time.
* **Client-Server Parity**: Shared validation rules (`passwordValidator.js` on the frontend and `registerValidation` / `resetPasswordValidation` in `auth.validation.js` on the backend) prevent mismatched form rejections.

### 2. Validation Rules Breakdown

| Requirement | Rule | Enforcement |
| :--- | :--- | :--- |
| **Minimum Length** | At least 8 characters | Frontend + `express-validator` |
| **Uppercase Letter** | At least one `A-Z` | Frontend + `express-validator` |
| **Lowercase Letter** | At least one `a-z` | Frontend + `express-validator` |
| **Number** | At least one `0-9` | Frontend + `express-validator` |
| **Special Character** | At least one symbol (`!@#$%^&*...`) | Frontend + `express-validator` |

### 3. UI / UX Specifications

* **Component (`PasswordRequirements.jsx`)**:
  * Renders an `aria-live="polite"` checklist showing `<Circle />` for unmet criteria and green `<Check />` icons as each rule passes during input in `Auth.jsx`.

---

## 🌟 Additional Functionality 4: User Profile, Password Update & Avatar Upload

This section documents personal profile management, bio customization, password updates, and cropped profile image uploads.

### 1. Overview & Architecture

* **Authenticated Profile Controls**: Signed-in users can view and update their `firstName`, `lastName`, and `bio`, change their password after verifying their current password, and upload a cropped profile picture.
* **Persistent Avatar Storage**: Uploads are processed via Multer (`user.upload.config.js`), automatically creating `uploads/avatars/` if missing, and served from the backend so avatars appear across threads, replies, and sidebars.

### 2. Features Breakdown

* **Endpoints** (`Backend/src/api/user/routes/user.routes.js`, Protected):
  * `GET /api/users/profile` — Returns the authenticated user's profile (`id`, `firstName`, `lastName`, `email`, `bio`, `avatar`, `role`).
  * `PUT /api/users/profile` — Updates `firstName`, `lastName`, and `bio`.
  * `PUT /api/users/password` — Verifies `currentPassword` with `bcrypt.compare` before hashing and saving `newPassword`.
  * `PUT /api/users/avatar` — Accepts `multipart/form-data` (`avatar`) and persists the updated image URL.

### 3. UI / UX Specifications

* **Profile Modal (`ProfileModal.jsx`) & Sidebar (`Sidebar.jsx`)**:
  * Triggered from the user avatar/card in the Sidebar; integrates interactive image cropping via `react-easy-crop` before upload.
  * Syncs updates immediately into `AuthContext` and `localStorage` so the new name and avatar reflect across the app without re-logging in.

---

## 🌟 Additional Functionality 5: Password-Confirmed Account Deletion

This section documents permanent self-service account removal with password verification and full file/database cleanup.

### 1. Overview & Architecture

* **Password Verification Guard**: Prevents accidental or unauthorized account deletion by verifying the authenticated user's current password (`bcrypt.compare`) before any data is removed. Wrong passwords return `HTTP 400 Bad Request` so the active session remains intact.
* **Cascade & Disk Cleanup**: Deleting the user row cascades across child database records, while local avatar files (`uploads/avatars/`) and private Knowledge Base PDFs (`documents.storage_path`) are unlinked from disk.

### 2. Features Breakdown

* **Endpoint**: `DELETE /api/users/profile` (Protected, `deleteAccountValidation` + `deleteAccountController` + `deleteAccountService`)
* **Request Body**: `{ "password": "..." }`

### 3. UI / UX Specifications

* **Profile Modal (`ProfileModal.jsx`) & Sidebar (`Sidebar.jsx`)**:
  * Includes a password-protected danger zone for account deletion with confirmation feedback and toast/banner error handling if verification fails.
  * On success, clears stored credentials and redirects back to `/auth`.

---

## 🌟 Additional Functionality 6: Public Member Profiles & Role Badges

This section documents public member activity portfolios accessible by clicking any author's avatar or name across the forum.

### 1. Overview & Architecture

* **Privacy-Safe Portfolios**: Exposes a member's public identity (`firstName`, `lastName`, `avatar`, `bio`, `role`, `joinedAt`), contribution stats, recurring technical topics, and recent questions/answers—never returning email or password hashes.
* **Topic Extraction**: Automatically scans the member's authored threads and replies to surface their most frequent technical topics (`javascript`, `react`, `node`, `express`, `mysql`, etc.).

### 2. Features Breakdown

* **Endpoint**: `GET /api/users/:userId/public-profile` (Protected, `memberIdParamValidation` + `getPublicMemberProfileController`)
* **Returned Metrics**:
  * `reputation`, `questionsAsked`, `answersPosted`, `acceptedSolutions`, `commentsPosted`, and `likesReceived` (combined question & answer likes).
  * `topTopics`, recent `questions`, and recent `answers`.

### 3. UI / UX Specifications

* **Member Profile Page (`/members/:userId`, `MemberProfile.jsx`)**:
  * Displays hero identity card with role badge (`user` / `moderator` / `super_admin`), bio, reputation summary, topic pills, and clickable links back to threads.
  * Linked directly from author avatars and names on `Dashboard.jsx`, `MyQuestions.jsx`, and `QuestionDetail.jsx`.

---

## 🌟 Additional Functionality 7: Admin Console (Roles, Moderation & Audit Log)

This section documents the role-based `/admin` console for platform statistics, member management, content moderation, and traceable staff audit logging.

### 1. Overview & Architecture

* **Three-Tier Role Hierarchy (`user < moderator < super_admin`)**: Guarded in both the UI (`AdminRoute` + conditional Sidebar link) and backend (`requireRole` middleware).
* **Live Database Role & Suspension Checks**: `authenticateUser` reads `role` and `is_suspended` from MySQL on every request, ensuring role changes and suspensions take effect immediately even for existing JWT tokens.
* **Transactional Audit Trail**: Every role change, suspension/reactivation, and content removal writes a record to `admin_audit_log` within the same database transaction.

### 2. Roles & Permissions

| Role | Who | Can do |
| :--- | :--- | :--- |
| `user` | Every new account (default) | Normal forum use — no admin access |
| `moderator` | Trusted helpers | View stats, suspend/reactivate **members**, remove any question/answer |
| `super_admin` | Project owners | Everything a moderator can, **plus** change roles and read the audit log |

> 🔑 **First super admin**: nobody can promote themselves through the API. Set the first one directly in MySQL:
> ```sql
> UPDATE users SET role = 'super_admin' WHERE email = 'your-email@example.com';
> ```

### 3. Safety Rules (Enforced on the Backend)

* Suspended accounts receive `403` at login and on every API call; the frontend clears the session and redirects to `/auth`.
* Staff can only suspend members with a **lower** role than their own, and nobody can suspend themselves or change their own role.
* The **last super admin** can never be demoted.
* Admins cannot open other users' private RAG PDFs.

### 4. Backend & Frontend Breakdown

* **Backend (`Backend/src/api/admin/` & `middleware/require-role.js`)**:
  * Endpoints mounted at `/api/admin` (`stats`, `users`, `users/:userId/role`, `users/:userId/status`, `questions`, `answers`, `audit-log`).
  * Schema migrations (`002_add_admin_roles.sql` and `runSchemaMigrations`) add `users.role`, `users.is_suspended`, and `admin_audit_log`.
* **Frontend (`Frontend/src/pages/Admin/`)**:
  * **Overview** — six stat tiles and a 14-day questions/answers activity chart.
  * **Users** — search by name/email, filter by role and status, change roles (super admin), suspend/reactivate with a reason.
  * **Content** — switch between questions and answers, search, remove with confirmation + reason.
  * **Audit log** — history of every staff action (super admin only).

---

## 🌟 Additional Functionality 8: Question Likes, Edit, Update & Delete

This section documents question like toggles and author-restricted edit, update, and delete lifecycle controls for both questions and answers.

### 1. Overview & Architecture

* **Question Like Engagement**: Authenticated members can like or unlike questions in real time with a **Heart** toggle (`question_likes` composite primary key prevents duplicate votes).
* **Author-Restricted Edit & Update**: Authors retain full control over their contributed questions (`title` and `content`) and answers (`content`) with inline rich-text editing controls.
* **Author-Restricted Deletion**: Authors can safely delete their questions (with MySQL cascade cleanup for answers, vector embeddings, and likes) and answers.
* **Defense-in-Depth Security**: Ownership restrictions are strictly validated in the backend controller and service layers, returning `HTTP 403 Forbidden` to non-authors.
* **Consistent UI Icons**: Built with `lucide-react` (`Heart` for question likes, `Pencil` for edit, and `Trash2` for delete).

---

### 2. Features Breakdown

#### ❤️ Feature A: Question Likes System (Open to All Authenticated Users)

* **Endpoints**:
  * `POST /api/questions/:questionHash/like`
  * `GET /api/questions/:questionHash/likes`
* **Access**: Protected (Bearer Token)
* **What it does**:
  1. **Atomic Toggle Logic**: Clicking `<Heart />` calls `toggleQuestionLikeService`, inserting or removing a row in `question_likes` (`PRIMARY KEY (user_id, question_id)`) and returning `liked`, `userLiked`, and `likesCount`.
  2. **Optimistic UI & Persistence**: `QuestionDetail.jsx` applies instant optimistic updates with automatic rollback on failure and hydrates active state via `GET /api/questions/:questionHash/likes`.
  3. **Multi-Page Integration**: Available in the bottom `.question-footer` on `/questions/:questionHash` and directly after the replies counter on `/my-questions`.

#### ✏️ Feature B: Edit & Update System (Author Only)

* **Endpoints**:
  * `PUT /api/questions/:questionHash`
  * `PUT /api/answers/:answerId`
* **Access**: Protected (Original Author Only)
* **What it does**:
  1. **Input Validation**: Questions require `title` (5–255 characters) and `content` (minimum 10 characters). Answers require `content` (minimum 20 characters; frontend caps plain text at 5,000 characters).
  2. **Ownership Guard**: Backend compares `question.user_id` / `answer.user_id` against authenticated `req.user.id`.
  3. **Inline Editor UI**: Clicking `<Pencil /> Edit` toggles an inline rich-text editor (`.edit-question-box` / `.edit-answer-box`) with **Save Changes** and **Cancel** buttons.

#### 🗑️ Feature C: Delete System (Author Only)

* **Endpoints**:
  * `DELETE /api/questions/:questionHash`
  * `DELETE /api/answers/:answerId`
* **Access**: Protected (Original Author Only)
* **What it does**:
  1. **Ownership Guard**: Non-authors are blocked with `HTTP 403 Forbidden`.
  2. **Cascade Clean-up**: Deleting a question triggers MySQL `ON DELETE CASCADE` to clean up child answers, likes, and `question_vectors`.
  3. **Confirmation Dialog**: Prompts confirmation before permanently deleting a question or answer on `QuestionDetail.jsx` and `MyQuestions.jsx`.

---

### 3. Security & Authorization Matrix

| Action                     | Authenticated User | Content Author |    Non-Author Attempt    | Response on Violation                   |
| :------------------------- | :----------------: | :------------: | :-----------------------: | :-------------------------------------- |
| **Like / Unlike Question** |     ✅ Allowed     |   ✅ Allowed   | ❌ 401 if unauthenticated | `HTTP 401 Unauthorized`                 |
| **Edit / Update Question** |     ❌ Blocked     |   ✅ Allowed   |        ❌ Blocked        | `HTTP 403 Forbidden` (`ForbiddenError`) |
| **Delete Question**        |     ❌ Blocked     |   ✅ Allowed   |        ❌ Blocked        | `HTTP 403 Forbidden` (`ForbiddenError`) |
| **Edit / Update Answer**   |     ❌ Blocked     |   ✅ Allowed   |        ❌ Blocked        | `HTTP 403 Forbidden` (`ForbiddenError`) |
| **Delete Answer**          |     ❌ Blocked     |   ✅ Allowed   |        ❌ Blocked        | `HTTP 403 Forbidden` (`ForbiddenError`) |

---

### 4. UI / UX Design Specifications

* **Main Question Card (`QuestionDetail.jsx`)**:
  * Like (`<Heart />`), Edit (`<Pencil />`), and Delete (`<Trash2 />`) sit in the bottom `.question-footer` / `.question-actions` alongside Share, Save, and Answer count.
* **Community Answers List (`QuestionDetail.jsx`)**:
  * Author-only Edit (`<Pencil />`) and Delete (`<Trash2 />`) buttons appear in the top-right `.answer-header` / `.answer-actions`.
* **My Questions Overview (`MyQuestions.jsx`)**:
  * Delete (`<Trash2 />`) sits in `.myQuestions__headerRow`, and the `<Heart />` like toggle sits in `.myQuestions__meta`.

---

## 🌟 Additional Functionality 9: Answer Like & Dislike Reactions

This section documents the thumbs-up like and thumbs-down dislike reaction system on community answers.

### 1. Overview & Architecture

* **Single Reaction Per Answer**: Uses `answer_reactions` (`PRIMARY KEY (user_id, answer_id)`, `reaction ENUM('like', 'dislike')`) so each authenticated user holds at most one active vote per answer.
* **Atomic Toggle & Switching**: Clicking the currently active reaction deletes it; clicking the opposite reaction atomically switches between `like` and `dislike` and returns updated counts.

### 2. Features Breakdown

* **Endpoints** (`Backend/src/api/answer/routes/answer.routes.js`, Protected):
  * `POST /api/answers/:answerId/like` — Toggles `like` or switches from `dislike` to `like`.
  * `POST /api/answers/:answerId/dislike` — Toggles `dislike` or switches from `like` to `dislike`.
  * `GET /api/answers/:answerId/likes` — Returns `likesCount`, `dislikesCount`, `liked` / `userLiked`, and `disliked` / `userDisliked`.

### 3. UI / UX Specifications

* **Community Answers (`QuestionDetail.jsx`)**:
  * `<ThumbsUp />` and `<ThumbsDown />` buttons sit in the top-right `.answer-header` / `.answer-actions` of each answer card with optimistic updates and automatic rollback on API failure.

---

## 🌟 Additional Functionality 10: Accepted Answer & User Reputation Tracking

This section documents solution acceptance controls restricted to question authors and automatic member reputation synchronization.

### 1. Overview & Architecture

* **Question-Author-Only Control**: Only the author of the parent question can mark or unmark an answer as the accepted solution (`403 Forbidden` for all other users).
* **Single Accepted Solution Per Thread**: Accepting a new answer automatically clears any previously accepted answer on the same question so only one solution is active at a time.
* **Authoritative Reputation Sync**: `syncUsersReputation` recalculates solver reputation (`+15` per accepted solution) across affected authors without double-counting when switching accepted answers.

### 2. Features Breakdown

* **Endpoint**: `POST /api/answers/:answerId/accept` (Protected — Question Author Only)
* **Response Data**: `{ answerId, questionId, isAccepted, solverId, solverReputation, updatedReputations }`

### 3. UI / UX Specifications

* **Question Detail Page (`QuestionDetail.jsx`)**:
  * Displays an accept/unaccept solution toggle on each answer when viewed by the question author, highlights accepted answers with an **Accepted Solution** badge, and updates solver reputation badges in real time.

---

## 🌟 Additional Functionality 11: Follow-Up Comments on Answers

This section documents nested follow-up comment threads under individual answers for clarifications and discussion.

### 1. Overview & Architecture

* **Nested Answer Discussions**: Any authenticated member (including the question author) can post follow-up comments under an answer without violating the top-level self-answering rule.
* **Author-Restricted Edit & Delete**: Only the comment creator can edit or delete their follow-up comment (`403 Forbidden` for other users).
* **Automatic Answer-Author Notification**: Posting a reply under another user's answer inserts a notification into `notifications` for the answer author.

### 2. Features Breakdown

* **Endpoints** (`Backend/src/api/answer/routes/answer.routes.js`, Protected):
  * `POST /api/answers/:answerId/comments` — Creates a follow-up comment (`2–1000` characters) in `answer_comments`.
  * `PUT /api/answers/comments/:commentId` — Updates comment content (comment author only).
  * `DELETE /api/answers/comments/:commentId` — Deletes comment (comment author only).

### 3. UI / UX Specifications

* **Question Detail Page (`QuestionDetail.jsx`)**:
  * Renders `.comments-section` beneath each answer with inline reply input, question-author highlight indicator, and author-only edit/delete controls.

---

## 🌟 Additional Functionality 12: Question Bookmarks & Saved Threads Library

This section documents personal bookmarking so members can save helpful threads for quick study review.

### 1. Overview & Architecture

* **Atomic Bookmark Toggle**: Uses `question_bookmarks` (`PRIMARY KEY (user_id, question_id)`) to toggle saved status cleanly without duplicate rows.
* **Cross-Page Synchronization**: Bookmark state is loaded both on the Dashboard feed and on individual thread pages with optimistic UI updates.

### 2. Features Breakdown

* **Endpoints** (`Backend/src/api/question/routes/question.routes.js`, Protected):
  * `POST /api/questions/:questionHash/bookmark` — Toggles bookmark status and returns `{ bookmarked, isBookmarked }`.
  * `GET /api/questions/saved` — Returns all threads bookmarked by the authenticated user along with view, reply, and like metadata.

### 3. UI / UX Specifications

* **Saved Threads Page (`/saved-questions`, `SavedQuestions.jsx`)**:
  * Linked from the Sidebar (**Saved Threads**) and Dashboard quick-action cards; lists saved threads with quick removal and empty-state guidance.
* **Feed & Thread Cards (`Dashboard.jsx` & `QuestionDetail.jsx`)**:
  * `<Bookmark />` pill toggles saved status immediately with optimistic rollback on error.

---

## 🌟 Additional Functionality 13: AI Thread Summarizer (TL;DR)

This section documents AI-powered summarization for long question and answer threads using Google Gemini.

### 1. Overview & Architecture

* **Thread Context Aggregation**: Loads the original question alongside all community answers ordered chronologically, strips formatting noise, and builds a structured Gemini prompt (`summarizeThreadService` in `geminiTextCoach.service.js`).
* **Empty-Thread Short-Circuit**: Threads with zero answers return an immediate structured notice without spending Gemini API quota.

### 2. Features Breakdown

* **Endpoint**: `POST /api/questions/:questionHash/summarize` (Protected)
* **Response Data**: `{ questionTitle, answerCount, summary, keyTakeaways, consensusSolution }`

### 3. UI / UX Specifications

* **Question Detail Page (`QuestionDetail.jsx`)**:
  * Renders an AI **Summarize Thread** action button and summary card displaying the overall TL;DR, bulleted key takeaways, and consensus solution.

---

## 🌟 Additional Functionality 14: Notification System

This section documents in-app user notifications triggered by thread replies and follow-up comments.

### 1. Overview & Architecture

* **Database-Backed Alerts**: Stores `type`, `message`, `question_hash`, `is_read`, and `created_at` per recipient in the `notifications` table (up to 50 newest notifications per user alongside an unread count).
* **Ownership Isolation**: Every read, mark-read, and delete query filters strictly by authenticated `user_id` (`404 Not Found` if missing or owned by another account).

### 2. Features Breakdown

* **Endpoints** (`Backend/src/api/notification/routes/notification.routes.js`, Protected):
  * `GET /api/notifications` — Lists notifications (newest first) and `unreadCount`.
  * `PATCH /api/notifications/read-all` — Marks all unread notifications as read.
  * `PATCH /api/notifications/:id/read` — Marks a single notification as read.
  * `DELETE /api/notifications/:id` — Deletes one notification.
  * `DELETE /api/notifications` — Clears all notifications for the current user.

### 3. UI / UX Specifications

* **Navbar Notification Bell (`NotificationBell.jsx` in `Navbar.jsx`)**:
  * Displays an unread badge counter and dropdown popover to inspect notifications, jump to the linked `/questions/:questionHash`, mark items read, or clear all alerts.

---

## 🌟 Additional Functionality 15: Light & Dark Theme Mode

This section documents global light and dark (night) mode switching across public and authenticated pages.

### 1. Overview & Architecture

* **Global Theme Context (`ThemeContext.jsx`)**: Initializes theme preference from `localStorage` (`"theme"`) with automatic `prefers-color-scheme: dark` OS fallback.
* **DOM Token Synchronization**: Applies `data-theme="light" | "dark"` and `colorScheme` on `document.documentElement` so CSS custom properties switch without page reloads.

### 2. UI / UX Specifications

* **Theme Toggle (`ThemeToggle.jsx`)**:
  * Integrated in `Navbar.jsx`, `Landing.jsx`, and `Auth.jsx`, persisting preference across sessions and styling `Dashboard`, `QuestionDetail`, `SavedQuestions`, `MemberProfile`, `ProfileModal`, `ResetPassword`, and `RagDocuments`.

---

## 🌟 Additional Functionality 16: Dashboard Advanced Filters, Date Range & Pagination

This section documents feed filtering, date-range queries, URL state synchronization, and client/server pagination across the forum feed.

### 1. Overview & Architecture

* **Server-Side Filtering & Date Validation (`question.validation.js` & `question.service.js`)**: Validates `page`, `limit` (1–100), `q`/`search`, `mine`, and inclusive `startDate` / `endDate` (`YYYY-MM-DD` or ISO-8601) ensuring `startDate <= endDate`.
* **URL-Synced Feed State (`Dashboard.jsx`)**: Synchronizes keyword/semantic search, feed type filters (`?type=`), and date ranges in query parameters so filtered views survive refreshes and shared links.

### 2. UI / UX Specifications

* **Interactive Stat Filter Cards (`Dashboard.jsx`)**:
  * Clicking **Questions**, **Replies**, **Unanswered**, or **Yours** filters the feed dynamically.
* **Date Range Panel & Pagination (`Pagination.jsx`)**:
  * Expandable **Filter** panel (`#home-date-filter-panel`) applies inclusive start/end date filters with reset support, paired with numbered pagination controls across `Dashboard.jsx` and `MyQuestions.jsx`.

---

## 🌟 Additional Functionality 17: Rich-Text Editor, Responsive Sidebar & Custom Dialogs

This section documents the formatted writing/rendering pipeline, responsive navigation layout, and custom in-app alert/confirmation UI polish.

### 1. Overview & Architecture

* **Tiptap Rich-Text Editing & Sanitized Rendering**: Question forms, answer forms, and inline edit modes use Tiptap (`@tiptap/react` + `@tiptap/starter-kit` + `@tiptap/extension-underline`), while `RichTextContent.jsx` and `richText.js` sanitize HTML with `dompurify` and render structured question sections and formatted code blocks safely.
* **Responsive Collapsible Sidebar (`Sidebar.jsx` & `Layout.jsx`)**: Supports desktop rail collapse/expand (`PanelLeftClose` / `PanelLeftOpen`) as well as a mobile slide-out drawer with Escape-key and backdrop dismissal.
* **Custom In-App Toasts & Confirm Dialogs (`QuestionDetail.jsx`)**: Replaces native browser `alert()` and `window.confirm()` dialogs with styled floating alert toasts and confirmation modals for deleting questions, answers, and comments.

---

## 🌟 Additional Functionality 18: Theme-Adaptive Loading Icon & Connection Overlay

This section documents the theme-aware circular Evangadi Forum loader displayed on initial launch, route transitions, session restoration, and slow or unstable network conditions.

### 1. Overview & Architecture

* **Pure SVG + CSS Branded Loader (`ForumLoader.jsx` & `ForumLoader.module.css`)**: Renders concentric rings, a glowing `#f97316` rotating arc, and the Evangadi speech-bubble icon with support for both `fullscreen` and `inline` layouts, automatically adapting between Light and Dark (`:root[data-theme="dark"]`) modes.
* **Timed Launch & Route Transitions (`AppStatusOverlay.jsx`)**: Mounted inside `<BrowserRouter>` in `App.jsx`:
  * **Initial Website Open**: Displays `"Loading Evangadi Forum..."` for `0.8 seconds` (`800ms`, once per tab via `sessionStorage`).
  * **Page Navigation**: Watches `useLocation()` and displays `"Loading questions & answers..."` for `0.1 seconds` (`100ms`) when opening another route.
* **Slow & Unstable Network Detection (`api.client.js` & `AppStatusOverlay.jsx`)**:
  * **Slow Internet (`> 2s` GET)**: Tracks active `GET` requests and emits `app:network` (`"slow"`) if a response takes longer than `2000ms`.
  * **Offline / Unstable Connection**: Listens to `online` / `offline` events and Axios network/timeout errors (`!navigator.onLine`, `ECONNABORTED`, `Network Error`), displaying `"Connection is unstable or offline"` with a **Retry connection** button and auto-recovering once back online.

### 2. UI / UX Specifications

* **Session Guard (`ProtectedRoute.jsx`)**: Replaces the basic CSS spinner with `<ForumLoader variant="fullscreen" label="Checking your session..." />` while `AuthContext` restores the session.
* **Accessibility**: Uses `role="status"`, `aria-live="polite"`, and `@media (prefers-reduced-motion: reduce)` animation pacing.

---

## 📡 API Endpoint Reference Summary

|   Milestone   |   Method   | Endpoint                                    | Protection | Description                                               |
| :-----------: | :--------: | :------------------------------------------ | :--------: | :-------------------------------------------------------- |
| **M-1** |  `POST`  | `/api/auth/register`                      |   Public   | Register new user with bcrypt password hash               |
| **M-1** |  `POST`  | `/api/auth/login`                         |   Public   | Verify credentials and issue signed JWT                   |
| **Add-on** |  `GET`   | `/api/auth/google/config`                 |   Public   | Expose Google OAuth and local fallback configuration      |
| **Add-on** |  `POST`  | `/api/auth/google`                        |   Public   | Sign in or register via Google OAuth or local Gmail mode  |
| **Add-on** |  `POST`  | `/api/auth/forgot-password`               |   Public   | Send password reset link to verified account email        |
| **Add-on** |  `POST`  | `/api/auth/reset-password`                |   Public   | Validate reset token and update password hash             |
| **Add-on** |  `GET`   | `/api/users/profile`                      | Protected | Fetch authenticated user's profile, bio, avatar, and role |
| **Add-on** |  `PUT`   | `/api/users/profile`                      | Protected | Update first name, last name, and bio                     |
| **Add-on** |  `DELETE` | `/api/users/profile`                      | Protected | Permanently delete account after password confirmation    |
| **Add-on** |  `GET`   | `/api/users/:userId/public-profile`       | Protected | View member activity portfolio, stats, and role badge     |
| **Add-on** |  `PUT`   | `/api/users/password`                     | Protected | Change password after verifying current password          |
| **Add-on** |  `PUT`   | `/api/users/avatar`                       | Protected | Upload and update user profile picture                    |
| **M-2** |  `POST`  | `/api/questions`                          | Protected | Create question & auto-embed via Gemini                   |
| **M-2** |  `GET`  | `/api/questions`                          | Protected | List questions (supports keyword search & `mine=true`)  |
| **M-2** |  `GET`  | `/api/questions/:questionHash`            | Protected | Get question details & community answers                  |
| **M-2** |  `GET`  | `/api/questions/search`                   | Protected | AI semantic vector search with cosine similarity          |
| **M-2** |  `GET`  | `/api/questions/:questionHash/similar`    | Protected | Recommend related questions based on vector embedding     |
| **M-2** |  `POST`  | `/api/answers`                            | Protected | Post an answer (guards against self-answering)            |
| **M-2** |  `POST`  | `/api/questions/draft-coach`              | Protected | AI writing suggestions for question drafts                |
| **M-2** |  `POST`  | `/api/questions/:questionHash/answer-fit` | Protected | AI evaluation of answer relevance before posting          |
| **Add-on** |  `POST`  | `/api/questions/:questionHash/like`         | Protected | Toggle like/unlike on question (open to anyone)           |
| **Add-on** |  `GET`   | `/api/questions/:questionHash/likes`        | Protected | Fetch question like count and user like status            |
| **Add-on** |  `PUT`   | `/api/questions/:questionHash`              | Protected | Update question title & content (author only)             |
| **Add-on** | `DELETE` | `/api/questions/:questionHash`              | Protected | Delete question & cascade answers/vectors (author only)   |
| **Add-on** |  `POST`  | `/api/questions/:questionHash/bookmark`     | Protected | Toggle bookmark on a question for saved study library     |
| **Add-on** |  `GET`   | `/api/questions/saved`                      | Protected | List all questions bookmarked by the authenticated user   |
| **Add-on** |  `POST`  | `/api/questions/:questionHash/summarize`    | Protected | Summarize question and answer thread with Gemini AI       |
| **Add-on** |  `POST`  | `/api/answers/:answerId/like`               | Protected | Toggle like on answer (switches from dislike if active)   |
| **Add-on** |  `POST`  | `/api/answers/:answerId/dislike`            | Protected | Toggle dislike on answer (switches from like if active)   |
| **Add-on** |  `GET`   | `/api/answers/:answerId/likes`              | Protected | Fetch answer like/dislike counts and reaction status      |
| **Add-on** |  `PUT`   | `/api/answers/:answerId`                    | Protected | Update answer content (author only)                       |
| **Add-on** | `DELETE` | `/api/answers/:answerId`                    | Protected | Delete answer (author only)                               |
| **Add-on** |  `POST`  | `/api/answers/:answerId/accept`             | Protected | Mark/unmark accepted solution & sync reputation (Q author)|
| **Add-on** |  `POST`  | `/api/answers/:answerId/comments`           | Protected | Post a follow-up comment under an answer                  |
| **Add-on** |  `PUT`   | `/api/answers/comments/:commentId`          | Protected | Update a follow-up comment (comment author only)          |
| **Add-on** | `DELETE` | `/api/answers/comments/:commentId`          | Protected | Delete a follow-up comment (comment author only)          |
| **M-3** |  `GET`  | `/api/rag/documents`                      | Protected | List all uploaded PDF documents for current user          |
| **M-3** |  `POST`  | `/api/rag/documents/upload`               | Protected | Upload PDF file via Multer into memory buffer             |
| **M-3** |  `POST`  | `/api/rag/documents/:documentId/process`  | Protected | Extract text, chunk with overlap, generate Gemini vectors |
| **M-3** |  `GET`  | `/api/rag/documents/:documentId`          | Protected | Fetch processing status & document metadata               |
| **M-3** |  `GET`  | `/api/rag/documents/:documentId/file`     | Protected | Stream PDF file for authenticated inline preview          |
| **M-3** |  `GET`  | `/api/rag/documents/:documentId/search`   | Protected | Semantic vector cosine search inside document chunks      |
| **M-3** |  `POST`  | `/api/rag/documents/:documentId/query`    | Protected | Ask AI questions grounded strictly in PDF excerpts        |
| **M-3** | `DELETE` | `/api/rag/documents/:documentId`          | Protected | Safely delete PDF from disk and cascade DB vectors        |
| **Admin** |  `GET`   | `/api/admin/stats`                        | Moderator+ | Platform totals and 14-day activity                       |
| **Admin** |  `GET`   | `/api/admin/users`                        | Moderator+ | List members (`search`, `role`, `status`, `page`, `limit`) |
| **Admin** | `PATCH`  | `/api/admin/users/:userId/role`           | Super Admin | Change a member's role                                   |
| **Admin** | `PATCH`  | `/api/admin/users/:userId/status`         | Moderator+ | Suspend / reactivate a member (`{ suspended, reason? }`)  |
| **Admin** |  `GET`   | `/api/admin/questions`                    | Moderator+ | List all questions for moderation                         |
| **Admin** | `DELETE` | `/api/admin/questions/:questionId`        | Moderator+ | Remove any question (`{ reason? }`)                       |
| **Admin** |  `GET`   | `/api/admin/answers`                      | Moderator+ | List all answers for moderation                           |
| **Admin** | `DELETE` | `/api/admin/answers/:answerId`            | Moderator+ | Remove any answer (`{ reason? }`)                         |
| **Admin** |  `GET`   | `/api/admin/audit-log`                    | Super Admin | History of every staff action                            |
| **Add-on** |  `GET`   | `/api/notifications`                      | Protected | List user notifications and unread count                  |
| **Add-on** | `PATCH`  | `/api/notifications/read-all`             | Protected | Mark all user notifications as read                       |
| **Add-on** | `PATCH`  | `/api/notifications/:id/read`             | Protected | Mark a single notification as read                        |
| **Add-on** | `DELETE` | `/api/notifications/:id`                  | Protected | Delete a single notification                              |
| **Add-on** | `DELETE` | `/api/notifications`                      | Protected | Clear all notifications for current user                  |

---

## 🛠️ Tech Stack & Architecture

### Backend

* **Runtime**: Node.js (ES Modules)
* **Framework**: Express 5.x
* **Database**: MySQL with connection pooling (`mysql2/promise`, including `question_views` view tracking)
* **Security & Auth**: `bcryptjs` (password hashing), `jsonwebtoken` (JWT access tokens)
* **Validation**: `express-validator`
* **Email**: `nodemailer` (password reset email delivery)
* **File Processing & PDF**: `multer` (multipart upload buffer), `pdf-parse` (PDF binary text extraction)
* **AI & Embeddings**: `@google/genai` (Google Gemini 2.5/3.5 models & `gemini-embedding-001`)

### Frontend

* **Build Tool**: Vite 8.x
* **Library**: React 19.x
* **Routing**: React Router v7
* **Animation & Icons**: Framer Motion, Lucide React
* **Rich Text & Media**: `@tiptap/react` (with StarterKit & Underline), `dompurify`, `react-easy-crop`, `react-markdown`
* **Styling**: CSS Modules with design tokens (`ThemeContext` light/dark variables)
* **HTTP Client**: Axios with interceptors

---

## 🚀 Getting Started

### 1. Database Setup

Create the MySQL database and run the schema:

```sql
CREATE DATABASE evangadi_forum CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Import `Backend/db/schema.sql` into your database.

### 2. Backend Setup

```bash
cd Backend
npm install
```

Configure `Backend/.env`:

```ini
PORT=3777
DB_HOST=localhost
DB_USER=your_db_user
DB_PASSWORD=your_db_password
DB_NAME=evangadi_forum
JWT_SECRET=your_jwt_secret_key
JWT_EXPIRES_IN=1d
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
UPLOADS_DIR=uploads
RAG_MAX_UPLOAD_MB=15
```

Start the backend:

```bash
npm run dev
```

### 3. Frontend Setup

```bash
cd Frontend
npm install
```

Start the development server:

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.
