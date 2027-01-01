<div align="center">

# 📚 AI StudyMate — Learn Smarter with AI

### A complete AI-powered learning platform for students & teachers

[![Live App](https://img.shields.io/badge/Live%20App-Open%20Now-7C3AED?style=for-the-badge)](https://ai-studymate-henna.vercel.app)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Gemini AI](https://img.shields.io/badge/Google%20Gemini-Flash--Lite-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com)
[![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge)](https://web.dev/progressive-web-apps/)

**🌐 Live:** https://ai-studymate-henna.vercel.app

Open in any browser, or install it on your phone as an app — no app store needed.

</div>

---

## 🎯 What is AI StudyMate?

AI StudyMate turns how students already study — **PDF notes, YouTube lectures, written answers and revision** — into one smart, colourful, animated 3D learning platform.

Upload a PDF for summaries, Q&A, quizzes and flashcards. Paste a YouTube lecture for the transcript plus **1 / 2 / 5 / 16-mark exam questions** in English or Tamil. Ask **Black Panther**, the talking AI tutor, any doubt by typing or voice. Teachers get their own portal with classes, assignments and answer keys.

It works in **guest mode without sign-in**, keeps your data **exactly as you left it** after refresh/reopen, and keeps working in **local mode even if the AI quota is finished**.

---

## ✨ Features

### 📖 Learn
- **🏠 Dashboard** — streak, daily goal, XP, level and continue-learning cards
- **📄 My Documents** — PDF upload → instant summary, AI summary, Q&A, mind map, flowchart, quiz & flashcards; chat with your document
- **▶️ YouTube Learning** — transcript extraction, AI video notes when captions are off, mark-wise Q&A (English / தமிழ்), PDF download
- **🐆 Black Panther AI Tutor** — talking panther with presenter movement, 360° drag rotation, voice input/output in English & Tamil
- **📝 Notes & Materials** — save notes, create the next note, convert notes to quiz/flashcards

### 🎯 Practise & Assess
- **🎯 Quizzes & Mock Tests** — submit-gated flow: answer → submit → explanation → next
- **🃏 Flashcards** — unique themed cards with true 3D flip
- **📋 Assignments** — view, submit and track with due dates
- **✅ Answer Evaluation** — upload question paper + answer sheet → marks & feedback per question
- **👩‍🏫 Teacher Portal** — teacher login, classes, enrolled students, assignments, answer-key flow
- **📊 Performance Analytics** — weekly XP, accuracy, subject mastery and level progress graphs

### 🛠️ Study Tools & More
- **Photo Doubt Solver** — snap a question photo, get a step-by-step solution
- **Study Timetable, Planner, Exam Countdown, Focus Timer, Spin & Learn, Progress Card**
- **👤 Profile** — Google sign-in, student/teacher role, 3D animated boy/girl avatars, profile photo
- **🎨 Design** — full-screen animated 3D section backgrounds, landing book animation, mobile + laptop layouts, installable PWA

---

## 🧰 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Three.js |
| Backend | Express (Vercel serverless) |
| AI | Google Gemini Flash-Lite + local fallback engines |
| Auth & Data | Firebase Authentication + Firestore, localStorage persistence |
| Documents | pdf.js, jsPDF |
| App | PWA (installable, offline shell) |

---

## 🚀 Run Locally

```bash
npm install
npm run dev
```

Create a `.env` file with your Gemini key (never commit it):

```env
GEMINI_API_KEY=your_key_here
```

Useful commands: `npm run lint` · `npm test` · `npm run build`

---

## ☁️ Deployment

Deployed on **Vercel** — build `npm run build`, output `dist`, with `GEMINI_API_KEY` set in Vercel Environment Variables. For Google sign-in, add your domain under **Firebase Console → Authentication → Settings → Authorized domains**.

---

## 🗂️ Project Structure

```text
src/          React app — views, components, context, lib
server/       Express API — AI, YouTube transcript, evaluation
api/          Vercel serverless entry
public/       PWA manifest, icons, images
tests/        Unit tests (197 passing)
```

---

## 👨‍🎓 Author

**Sakthivel S** — built for students who want to learn smarter.

⭐ If you like this project, give it a star!
