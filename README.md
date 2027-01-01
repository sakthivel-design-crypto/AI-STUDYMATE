<div align="center">

# 📚 AI StudyMate — Learn Smarter with AI

### A complete AI-powered learning platform for students & teachers

[![Live App](https://img.shields.io/badge/Live%20App-ai--studymate--henna.vercel.app-7C3AED?style=for-the-badge)](https://ai-studymate-henna.vercel.app)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev)
[![Gemini AI](https://img.shields.io/badge/Google%20Gemini-Flash--Lite-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com)
[![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge)](https://web.dev/progressive-web-apps/)
[![Tests](https://img.shields.io/badge/Tests-197%20passing-22C55E?style=for-the-badge)](#-testing)

**🌐 Live:** https://ai-studymate-henna.vercel.app — open in any browser, or install it on your phone as an app. No app store needed.

[Features](#-features-in-detail) · [How It Works](#-how-it-works--architecture) · [Run Locally](#-run-locally-step-by-step) · [Deployment](#-deployment) · [Roadmap](#-roadmap)

</div>

---

## 🎯 What is AI StudyMate?

AI StudyMate turns the way students already study — **PDF notes, YouTube lectures, written answers and revision** — into one smart, colourful, animated 3D learning platform.

Upload a PDF and get summaries, Q&A, quizzes and flashcards. Paste a YouTube lecture and get the transcript plus **1 / 2 / 5 / 16-mark exam questions** in English or Tamil. Ask **Black Panther**, the talking AI tutor, any doubt by typing or voice. Submit a written answer and get it evaluated question-by-question. Teachers get their own portal with classes, assignments and answer keys.

Everything is designed **mobile-first and laptop-friendly**, works in **guest mode without sign-in**, keeps your data **exactly as you left it** after refresh/reopen, and keeps working in a **local mode even if the AI quota is finished**.

---

## 📸 Feature Highlights

| Area | What you get |
|---|---|
| 📄 **Documents** | PDF upload → instant summary, AI summary, Q&A, mind map, flowchart, quiz, flashcards |
| ▶️ **YouTube Learning** | Transcript extraction, AI video notes when captions are off, mark-wise Q&A (EN / தமிழ்), PDF download |
| 🐆 **Black Panther AI** | Talking tutor with presenter movement, voice input/output, 360° drag rotation |
| 🎯 **Quiz & Mock Tests** | Submit-gated questions — answer, submit, see explanation, then next |
| 🃏 **Flashcards** | Unique themed cards with true 3D flip |
| ✅ **Answer Evaluation** | Upload question paper + answer sheet → marks & feedback per question |
| 👩‍🏫 **Teacher Portal** | Teacher login, classes, enrolled students, assignments, answer-key flow |
| 📊 **Analytics** | Weekly XP, accuracy, subject mastery, level progress — clear graphs |
| 🛠️ **Study Tools** | Photo Doubt Solver, Timetable, Planner, Exam Countdown, Focus Timer, Spin & Learn |
| 🎨 **Design** | Full-screen animated 3D section backgrounds, landing book animation, PWA install |

---

## ✨ Features in Detail

### 🏠 Dashboard
- Welcome banner with your name, day streak, daily goal, XP and level progress
- Continue-learning cards for recent documents and videos
- Jump-back-in shortcuts to every tool
- Sidebar with a **Minimize** button — collapse it for full-screen sections, reopen with the **⋮ (3-dot)** button; the sidebar scrolls inside itself

### 📄 My Documents
- Upload study PDFs (notes, guides, question banks) — pages load fast with progress
- **Instant local summary** appears immediately; the AI summary improves it in the background
- Quick Summary, detailed notes, Q&A generation, **Mind Map** and **Flowchart** views
- One-click **Make Quiz** and **Make Flashcards** from any document
- Chat with your document — answers come from its own pages, with page citations
- Copy / download / print summaries

### ▶️ YouTube Learning
- Paste any YouTube link (watch, youtu.be, playlist links all work)
- Multi-strategy **transcript extraction** in the video's original language
- **Captions disabled?** AI watches the public video and creates timestamped study notes, clearly labelled as AI notes (not a verbatim transcript)
- **Important Questions** in Tamil Nadu exam pattern: **8×1-mark, 6×2-mark, 4×5-mark, 2×16-mark**
- Language switch: **English / தமிழ் (proper Tamil script) / Simple English** — generated once per language, no duplicates
- Timestamp chips jump to that moment in the video
- **PDF download** of Q&A + notes (Tamil PDF renders correctly), flowchart & mind map export (PNG/PDF)
- Manual transcript paste (plain / SRT / VTT) as a fallback

### 🐆 Black Panther AI Tutor
- A realistic black panther tutor on a rock — **drag to rotate 360°**, tap for a roar + greeting, double-tap to jump
- **Presenter movement while answering** — paw gestures, head nods, tail wag, body sway, mouth movement while speaking
- Ask by **typing or voice** (English / தமிழ் mic input), answers spoken aloud in a deep voice with stop/replay
- Answer styles: Simple, Detailed, Exam Ready, Beginner, Step-by-Step, Revision
- Chat history saved; follow-up question suggestions; save answers to Notes; mind map / flowchart from any answer
- Never-empty answers: fast lite model, retry, and a labelled local fallback

### 📝 Notes & Materials
- Write notes with an explicit **Save** button, unsaved indicator, and **Create Next Note**
- Notes convert to quiz/flashcards in one click
- Subject-wise organisation with study materials

### 🎯 Quizzes & Mock Tests
- **Submit-gated flow everywhere**: select → **Submit Answer** → correct/incorrect + explanation → Next Question. No skipping.
- Smart Quiz, Timed Mock Test, Daily Challenge, and notes-generated quizzes
- XP, streaks and accuracy tracked into Analytics

### 🃏 Flashcards
- Every card has a **unique theme** and a true **3D flip** (tap / click / keyboard)
- Generate from documents, notes or YouTube content

### 📋 Assignments
- View, submit and track assignments with due dates and status

### ✅ Answer Evaluation
- **Self-evaluation upload**: question paper (PDF/photo/text) + student answer sheet + total marks
- AI evaluates **question-by-question**: marks, feedback, missing points, improvement tips
- Local keyword-coverage scoring fallback if AI is unavailable
- Results saved in your evaluations list; teacher-released evaluations shown below

### 👩‍🏫 Teacher Portal
- **Teacher mode is login-gated** (teacher email + password) — students use the normal flow
- Create classes with join codes; click a class to **see who enrolled**
- Create assignments and review student submissions
- **Answer-key flow**: give key → AI extracts → review → confirm → submit — guided step by step, never stuck
- Student / Teacher role persists across refresh and sign-in

### 📊 Performance Analytics
- Deep indigo "data lab" theme with clear, non-overlapping graphs
- Weekly XP bars, accuracy line (value on every point), subject mastery donut, XP level ring + stat grid
- Honest empty states — real data only, no fake preview numbers

### 🛠️ More Tools (side menu)
- 📷 **Photo Doubt Solver** — photograph a maths/physics question, get a step-by-step solution
- 🗓️ **AI Study Timetable Generator** — subjects + exam date → day-wise plan
- 📅 **Study Planner** — tasks, subjects and revision planning
- ⏳ **Exam Countdown + Revision Plan** — days left with a revision checklist
- ⏱️ **Focus Timer** — Pomodoro with custom focus/break times and saved presets; resumes after reopen
- 🎡 **Spin & Learn** — one spin per 24 hours, gift collection with unlocks
- 🏆 **Achievements, Daily Challenge, Leaderboard, Progress Card** — shareable progress image

### 👤 Profile & Accounts
- **Google sign-in** on laptop (popup) and mobile/installed app (redirect)
- Guest mode works fully; guest data **merges** into your account on sign-in — nothing is lost
- Profile name saves only on explicit **Save** click
- **Boy / girl 3D animated avatars** for Student and Teacher (5 + 5 each), plus gallery photo upload
- Data persistence: notes, XP, streak, chats, timetable, exams, spin, profile — all survive refresh, close and reopen; cloud sync when signed in

### 🎨 Design
- Bright landing page with a **3D open book** — pages turn one by one, orbiting graduation cap, bulb, globe and maths-symbol coins, EN | தமிழ் toggle
- Every section has its own **full-screen animated 3D background** related to its subject (documents, planner, teacher classroom, trophy podium, panther rock…)
- Stable cards — no sliding/tilting on touch; smooth, fast scrolling; code-split sections load on demand
- **PWA**: installable on mobile, standalone portrait mode, offline shell, maskable icons

---

## 🧠 AI Features & Local Fallback

| Capability | AI path | Local fallback (no AI needed) |
|---|---|---|
| Document summary | Gemini summary | Extractive key-point summary with page citations |
| Document chat | Gemini grounded answers | Chunk retrieval answers |
| YouTube Q&A | Mark-wise generation EN/தமிழ் | Local question engine |
| Captions-off videos | Gemini video understanding notes | Manual transcript paste |
| Tutor | Gemini answers + voice | Labelled local explanation |
| Answer evaluation | Question-wise marking | Keyword-coverage scoring |
| Quiz / flashcards | AI generation | Local builders + question bank |

**Quota-smart by design:** lightest fast model (`gemini-3.5-flash-lite`), one call per action (no duplicate/racing calls), result caching (re-testing the same document/video costs zero quota), and a circuit breaker that stops calling AI for 10 minutes after a quota error and switches to local mode with a clear message. Daily quota resets around **1:30 PM IST** (midnight Pacific).

---

## 🏗️ How It Works — Architecture

```
┌──────────────────────────── Browser / Installed PWA ────────────────────────────┐
│  React 19 + TypeScript + Tailwind CSS 4 + Three.js                              │
│  Landing · Dashboard · Documents · YouTube · Black Panther · Quiz · Teacher …   │
│  localStorage persistence (guest)  ⇄  Firestore sync (signed-in)                │
└──────────────────────────────────┬──────────────────────────────────────────────┘
                                   │  /api/*
┌──────────────────────────────────▼──────────────────────────────────────────────┐
│  Express server (Vercel serverless function, api/index.ts)                      │
│  AI endpoints · YouTube transcript strategies · evaluation · health             │
└──────────────┬───────────────────────────────┬──────────────────────────────────┘
               │                               │
        Google Gemini API               Firebase Auth + Firestore
        (flash-lite, cached,            (Google sign-in, cloud data,
         quota circuit breaker)          guest→account merge)
```

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Three.js, Lucide icons, pdf.js (PDF reading), jsPDF (PDF export)
- **Backend:** Express 4 running as a Vercel serverless function (`api/index.ts`, 60s max duration)
- **AI:** Google Gemini via `@google/genai` — summaries, Q&A, tutor, evaluation, video notes, photo solving
- **Auth & data:** Firebase Authentication (Google) + Cloud Firestore with offline cache; guest data in localStorage with versioned, quota-safe payloads
- **YouTube:** multi-strategy transcript extraction (caption tracks, Innertube clients, timedtext, public fallback) + Gemini video-understanding fallback
- **PWA:** vite-plugin-pwa, service worker with update checks, installable manifest

---

## 🚀 Run Locally (Step by Step)

### Prerequisites
- **Node.js 22.x** and npm
- A **Gemini API key** (free) from [Google AI Studio](https://aistudio.google.com/apikey) — optional for local-mode testing, required for live AI

### Steps

```bash
# 1. Clone the repository
git clone https://github.com/sakthivel-design-crypto/AI-STUDYMATE.git
cd AI-STUDYMATE

# 2. Install dependencies
npm install

# 3. Create your environment file
#    (copy .env.example to .env and add your key)
cp .env.example .env

# 4. Start the dev server (frontend + API together)
npm run dev
```

Then open the URL shown in the terminal (default `http://localhost:3000` or as printed).

> 🔐 **Never commit your API key.** Keep it only in `.env` locally and in your hosting provider's environment variables in production.

### Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | For live AI | Google Gemini API key for summaries, tutor, Q&A, evaluation, video notes |
| `GEMINI_MODEL` | Optional | Override the AI model (default `gemini-3.5-flash-lite`) |
| `PORT` | Optional | Local server port |

Firebase client configuration lives in `src/firebase.ts` (public client config). For Google sign-in on your own domain, add that domain under **Firebase Console → Authentication → Settings → Authorized domains**.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start Express + Vite dev server |
| `npm run build` | Production build into `dist/` |
| `npm run start` | Run the production server |
| `npm run preview` | Preview the production build |
| `npm run lint` | TypeScript type-check (`tsc --noEmit`) |
| `npm test` | Run the unit test suite |
| `npm run clean` | Remove build output |

---

## ☁️ Deployment

The live app is deployed on **Vercel**:

1. Import this repository into Vercel (framework: Vite, build `npm run build`, output `dist`, Node 22.x).
2. Add environment variable **`GEMINI_API_KEY`** (Production) in Vercel → Project → Settings → Environment Variables.
3. Deploy. `vercel.json` rewrites `/api/*` to the serverless function and falls back to `index.html` for SPA routing.
4. In **Firebase Console → Authentication → Settings → Authorized domains**, add your Vercel domain so Google sign-in works on laptop and mobile.
5. Redeploy after adding the key, then check `https://your-domain/api/health` — it should report `"aiConfigured": true`.

---

## 🗂️ Project Structure

```
AI-STUDYMATE/
├── api/
│   └── index.ts              # Vercel serverless entry (Express app)
├── public/                   # PWA icons, manifest assets, assetlinks
├── server/                   # AI + YouTube transcript server logic
├── src/
│   ├── assets/images/        # 3D section art, Black Panther images
│   ├── components/           # All views: Dashboard, Documents, YouTube,
│   │                         #   Tutor, Quiz, Flashcards, Teacher, Analytics…
│   ├── context/              # App state, auth, persistence, guest merge
│   ├── utils/                # Q&A engine, evaluation, caching, tests
│   ├── firebase.ts           # Firebase Auth + Firestore setup
│   ├── index.css             # Design system (split: index-part2/3.css)
│   └── main.tsx              # App entry + service-worker updates
├── server.ts                 # Express server (local + serverless)
├── vercel.json               # Rewrites, cache headers
└── package.json
```

---

## 🧪 Testing

```bash
npm run lint   # TypeScript — must be clean
npm test       # Unit tests (197 passing)
npm run build  # Production build must succeed
```

Test coverage includes persistence/merge logic, YouTube fallback classification, mark-wise Q&A generation, evaluation scoring, spin cooldown, profile role persistence, and landing route resolution.

**Manual test checklist:** landing → dashboard · PDF upload → summary/quiz · YouTube link → transcript + mark Q&A · Black Panther question (type + voice) · quiz submit flow · answer evaluation upload · teacher login → class → answer key · mobile install + Google sign-in.

---

## 🗺️ Roadmap

- [ ] True 3D panther model (currently layered animated artwork with 360° turntable)
- [ ] Firestore rules update for avatar cloud sync
- [ ] More regional-language support beyond English/Tamil
- [ ] Teacher analytics: class-wise performance reports
- [ ] Offline document library with full-text search
- [ ] Further bundle splitting for even faster first load

---

## 👨‍🎓 Author

**Sakthivel S** — student developer building AI StudyMate to make exam preparation smarter for every student.

- 🌐 Live app: https://ai-studymate-henna.vercel.app
- 💻 GitHub: https://github.com/sakthivel-design-crypto

---

<div align="center">

⭐ **If AI StudyMate helped you study smarter, give this repo a star!** ⭐

*Made with ❤️ for students — Learn Smarter with AI.*

</div>
