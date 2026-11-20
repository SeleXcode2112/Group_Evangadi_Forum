# Evangadi Forum — AI-Powered Community Forum

> An intelligent, full-stack discussion platform built for the **Evangadi Tech Cohort**. It combines classic developer forum discussion threads with modern **Google Gemini AI** capabilities, including automated vector embeddings, semantic search, an AI question draft coach, and an answer relevance evaluator.

---

* **Milestone 1 (Authentication & User Access)**:

* **"Who are you, and can you enter?"**
* It sets up the entire identity and security foundation. Users can register securely with hashed passwords, sign in to receive signed JWT session tokens, navigate public marketing pages, and be guarded by protected routes so private forum content remains secure.
* **Milestone 2 (Questions, Answers & AI Assistance)**:

  * **"What do you need help with, and how does the community & AI solve it?"**
  * It is the core community forum engine. Users can ask questions (with Gemini AI analyzing drafts in real time to give tips), automatically generate AI vector embeddings for semantic search, browse questions by keyword or meaning, view threads with related questions, and post answers (with Gemini AI evaluating answer fit to ensure quality).

---

```
                       ┌────────────────────────────────────────┐
                       │        Evangadi Forum Platform         │
                       └────────────────────────────────────────┘
                                           │
         ┌─────────────────────────────────┴─────────────────────────────────┐
         ▼                                                                   ▼
┌─────────────────────────────────┐                         ┌─────────────────────────────────┐
│     Milestone 1: Auth Base      │                         │  Milestone 2: Q&A + AI Engine   │
├─────────────────────────────────┤                         ├─────────────────────────────────┤
│ • User Registration (bcrypt)    │                         │ • Question CRUD + Auto-Embed    │
│ • Secure Login & JWT Tokens     │                         │ • Keyword & Semantic Search     │
│ • Axios Interceptors + Auto-Auth│                         │ • Vector Cosine Similarity      │
│ • AuthContext & Protected Routes│                         │ • Answers & Self-Answer Guard   │
│ • Animated Auth Page UI         │                         │ • AI Question Draft Coach       │
│ • Public Marketing Landing Page │                         │ • AI Answer Fit Evaluator       │
└─────────────────────────────────┘                         └─────────────────────────────────┘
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
  * **Submission**: Posts to `POST /api/questions` and redirects directly to the newly created question thread.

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

## 📡 API Endpoint Reference Summary

|   Milestone   |  Method  | Endpoint                                    | Protection | Description                                              |
| :-----------: | :------: | :------------------------------------------ | :--------: | :------------------------------------------------------- |
| **M-1** | `POST` | `/api/auth/register`                      |   Public   | Register new user with bcrypt password hash              |
| **M-1** | `POST` | `/api/auth/login`                         |   Public   | Verify credentials and issue signed JWT                  |
| **M-2** | `POST` | `/api/questions`                          | Protected | Create question & auto-embed via Gemini                  |
| **M-2** | `GET` | `/api/questions`                          | Protected | List questions (supports keyword search & `mine=true`) |
| **M-2** | `GET` | `/api/questions/:questionHash`            | Protected | Get question details & community answers                 |
| **M-2** | `GET` | `/api/questions/search`                   | Protected | AI semantic vector search with cosine similarity         |
| **M-2** | `GET` | `/api/questions/:questionHash/similar`    | Protected | Recommend related questions based on vector embedding    |
| **M-2** | `POST` | `/api/answers`                            | Protected | Post an answer (guards against self-answering)           |
| **M-2** | `POST` | `/api/questions/draft-coach`              | Protected | AI writing suggestions for question drafts               |
| **M-2** | `POST` | `/api/questions/:questionHash/answer-fit` | Protected | AI evaluation of answer relevance before posting         |

---

## 🛠️ Tech Stack & Architecture

### Backend

* **Runtime**: Node.js (ES Modules)
* **Framework**: Express 5.x
* **Database**: MySQL with connection pooling (`mysql2/promise`)
* **Security & Auth**: `bcryptjs` (password hashing), `jsonwebtoken` (JWT access tokens)
* **Validation**: `express-validator`
* **AI & Embeddings**: `@google/genai` (Google Gemini 2.5/3.5 models)

### Frontend

* **Build Tool**: Vite 8.x
* **Library**: React 19.x
* **Routing**: React Router v7
* **Animation & Icons**: Framer Motion, Lucide React
* **Styling**: CSS Modules with design tokens
* **HTTP Client**: Axios with interceptors
* **Markdown**: React Markdown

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
