# 📚 AI StudyMate — Learn Smarter with AI

**AI StudyMate** is a complete AI-powered learning platform for students and teachers — PDF study notes, YouTube learning with mark-wise exam Q&A, a talking AI tutor named **Black Panther**, quizzes, flashcards, answer evaluation, a teacher portal, and much more, all wrapped in a colourful animated 3D design that works beautifully on laptop and mobile.

### 🌐 Live App
**https://ai-studymate-henna.vercel.app**

Open it in any browser, or install it on your phone as an app (PWA) — no download store needed.

---

## ✨ What We Built — Features

### 🏠 Dashboard
- Welcome banner with streak, daily goal, XP and level progress
- Continue-learning cards, jump-back-in shortcuts and recent activity
- Data persists across refresh, close and reopen — and syncs to the cloud when signed in

### 📄 My Documents
- Upload study PDFs — fast loading with instant local summary, then AI summary
- Ask questions from your document, generate Q&A, mind maps and flowcharts
- One-click **Make Quiz** and **Make Flashcards** from any document
- Works even when the AI daily limit is reached (smart local fallback)

### ▶️ YouTube Learning
- Paste any YouTube link to extract the transcript in its original language
- Captions disabled? AI watches the public video and creates timestamped study notes
- **Important Questions** in Tamil Nadu exam pattern — 8×1-mark, 6×2-mark, 4×5-mark, 2×16-mark
- English / தமிழ் / Simple English answers, PDF download, flowchart & mind map

### 🐆 Black Panther AI Tutor
- Ask anything by typing or voice — answers spoken aloud in a deep voice
- Panther presents like a teacher: paw gestures, head nods, tail movement, jaw movement while speaking
- Drag to rotate the panther 360°, tap for a roar, double-tap to jump
- Simple / Detailed / Exam Ready / Step-by-Step / Revision answer styles

### 📝 Notes & Materials
- Write notes with explicit **Save Note** and **Create Next Note**
- Convert notes into quizzes and flashcards in one click

### 🎯 Quizzes & Mock Tests
- Smart Quiz, Timed Mock Tests and Daily Challenge
- Submit-gated flow: select → submit → see correct answer & explanation → next question
- XP, streaks, levels, badges and a leaderboard

### 🃏 Flashcards
- Unique colourful 3D flip cards for every topic

### 📋 Assignments
- View, submit and track assignments with due dates

### ✅ Answer Evaluation
- Upload a **question paper + student answer sheet** (PDF or photo)
- AI gives question-by-question marks, feedback, missing points and improvement tips
- Total marks configurable; results saved in your evaluation list

### 👩‍🏫 Teacher Portal
- Teacher mode opens only with the teacher login
- Create classes, see who enrolled, create assignments
- Upload answer keys: extract → review → confirm → submit

### 📊 Performance Analytics
- Weekly XP bars, accuracy line, subject mastery donut and XP level ring
- Clear, simple graphs — one per card, readable on mobile

### 🛠️ More Tools (side menu)
- **Photo Doubt Solver** — upload a question photo, get step-by-step solution
- **Study Timetable Generator** and **Study Planner**
- **Exam Countdown** with revision plan
- **Focus Timer** (Pomodoro) with custom focus/break presets
- **Spin & Learn** — daily wheel with unlockable gifts
- **Progress Card** — shareable PNG of your achievements
- **Achievements, Daily Challenge & Leaderboard**

### 👤 Profile
- Student / Teacher role, name saved only when you press Save
- Choose from animated 3D-style boy/girl avatars, or upload your own photo
- Google sign-in works on laptop browser and mobile app

### 🎨 Design
- Full-screen realistic 3D animated background for every section, matched to its subject
- Landing page with a 3D open book and orbiting study objects (grad cap, bulb, globe, π ∞ Σ Δ)
- Sidebar with minimize button for full-screen sections; smooth, fast, touch-friendly
- Installable PWA with offline shell and home-screen icon

---

## 🧰 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Three.js, Lucide icons |
| Backend | Express (Node 22), Vercel serverless function |
| AI | Google Gemini (`gemini-3.5-flash-lite`) with caching + local fallbacks |
| Auth & Data | Firebase Authentication (Google sign-in), Firestore |
| PDF | pdf.js extraction, jsPDF generation (incl. Tamil) |
| PWA | vite-plugin-pwa, service worker, maskable icons |

## 🚀 Run Locally

```bash
npm install
npm run dev
```

Create a `.env` file (see `.env.example`):

```bash
GEMINI_API_KEY=your_gemini_api_key_here
```

Get a free key from [Google AI Studio](https://aistudio.google.com/apikey). Without a key, the app still runs in guest/local mode.

```bash
npm run lint    # TypeScript check
npm test        # unit test suite
npm run build   # production build
```

## ☁️ Deployment

Deployed on **Vercel** — `vercel.json` builds with `npm run build`, serves `dist`, and routes `/api/*` to the Express serverless function in `api/index.ts`. Set `GEMINI_API_KEY` in Vercel → Settings → Environment Variables, and add your domain to Firebase Authentication → Authorized domains for Google sign-in.

## 🗂️ Project Structure

```
src/
  components/   All section views (Dashboard, Documents, YouTube, Tutor, Quiz, …)
  context/      App state, persistence and cloud sync
  services/     AI client with cache, storage services
  utils/        Quiz/evaluation/persistence engines + unit tests
  assets/       3D section backgrounds and Black Panther artwork
server/         YouTube transcript extraction, Important Q&A engine
server.ts       Express API (AI chat, summaries, evaluation, YouTube)
api/index.ts    Vercel serverless entry
public/         PWA icons and manifest assets
```

## 👨‍🎓 Author

Built by **Sakthivel S** — Anna University Regional Campus, Tirunelveli.

⭐ If AI StudyMate helps your studies, star this repo!
