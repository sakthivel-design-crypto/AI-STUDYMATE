export type AppView =
  | 'landing'
  | 'dashboard'
  | 'learning'
  | 'documents'
  | 'subjects'
  | 'youtube'
  | 'notes'
  | 'tutor'
  | 'assignments'
  | 'evaluation'
  | 'quizzes'
  | 'flashcards'
  | 'planner'
  | 'analytics'
  | 'teacher'
  | 'achievements'
  | 'daily'
  | 'leaderboard'
  | 'profile'
  | 'photo-doubt'
  | 'spin-learn'
  | 'focus-timer'
  | 'exam-countdown'
  | 'progress-card'
  | 'timetable';

export type UserRole = 'student' | 'teacher';

export type SummaryMode =
  | 'quick'
  | 'short'
  | 'detailed'
  | 'chapter'
  | 'topic'
  | 'exam'
  | 'points'
  | 'definitions'
  | 'pros_cons'
  | 'formulas'
  | 'conclusion'
  | 'revision';

export type LanguageOption = 'english' | 'tamil' | 'simple_english';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export type QuestionType =
  | 'mcq'
  | 'true_false'
  | 'fill_blank'
  | 'match'
  | 'short_answer'
  | 'numerical';

export type AnswerStyle = 'simple' | 'detailed' | 'exam';

export type TutorMode =
  | 'simple'
  | 'detailed'
  | 'exam'
  | 'beginner'
  | 'step_by_step'
  | 'revision';

export type YouTubeContentMode =
  | 'complete_summary'
  | 'short_notes'
  | 'detailed_notes'
  | 'topic_explanation'
  | 'key_points'
  | 'definitions'
  | 'important_concepts'
  | 'qa'
  | 'revision_notes'
  | 'timestamp_outline';

export type SubmissionStatus =
  | 'upcoming'
  | 'available'
  | 'in_progress'
  | 'submitted'
  | 'under_review'
  | 'evaluated'
  | 'returned'
  | 'overdue';

export interface DocumentChunk {
  id: string;
  index: number;
  pageStart: number;
  pageEnd: number;
  text: string;
  embedding?: number[];
}

export interface DocumentSummary {
  id: string;
  mode: SummaryMode;
  language: LanguageOption;
  content: string;
  source: 'ai' | 'local_fallback';
  createdAt: string;
}

export interface Citation {
  fileName: string;
  pageStart: number;
  pageEnd: number;
  excerpt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  style?: AnswerStyle;
  citations?: Citation[];
  followUps?: string[];
  createdAt: string;
}

export interface StudyDocument {
  id: string;
  ownerId: string;
  contentHash: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  wordCount: number;
  isScanned: boolean;
  ocrUsed: boolean;
  subject: string;
  status: 'ready' | 'processing' | 'error';
  previewText: string;
  chunks: DocumentChunk[];
  summaries: Record<string, DocumentSummary>;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface SubjectCategory {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
}

export interface SubjectInfo {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  topics: string[];
  studyNotes: string;
  sampleFormulas?: string[];
}

export interface MatchPair {
  left: string;
  right: string;
}

export interface QuizQuestion {
  id: string;
  subjectId: string;
  topic: string;
  difficulty: DifficultyLevel;
  type: QuestionType;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  matchPairs?: MatchPair[];
  keywords?: string[];
  numericTolerance?: number;
}

export interface QuizAttempt {
  id: string;
  ownerId: string;
  subjectId: string;
  subjectName: string;
  topic: string;
  difficulty: DifficultyLevel;
  totalQuestions: number;
  correctCount: number;
  accuracy: number;
  xpEarned: number;
  isPerfect: boolean;
  isDailyChallenge: boolean;
  durationSeconds: number;
  questionIds: string[];
  createdAt: string;
}

export interface FlashcardItem {
  id: string;
  question: string;
  answer: string;
  hint?: string;
  status: 'new' | 'learned' | 'revision';
  intervalDays?: number;
  easeFactor?: number;
  repetitions?: number;
  nextReviewAt?: string;
  lastReviewedAt?: string;
}

export interface FlashcardSet {
  id: string;
  ownerId: string;
  title: string;
  sourceType: 'subject' | 'document' | 'youtube';
  sourceId?: string;
  cards: FlashcardItem[];
  learnedCount: number;
  revisionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityEntry {
  id: string;
  ownerId: string;
  kind:
    | 'quiz'
    | 'document'
    | 'summary'
    | 'chat'
    | 'flashcard'
    | 'daily'
    | 'level_up'
    | 'badge'
    | 'youtube'
    | 'note'
    | 'assignment'
    | 'tutor';
  title: string;
  xpDelta: number;
  createdAt: string;
}

export interface DailyChallengeRecord {
  dateKey: string;
  correctCount: number;
  totalQuestions: number;
  xpEarned: number;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  /** Selected 3D avatar id (utils/avatars.ts); localStorage is source of truth. */
  avatarId?: string;
  role?: UserRole;
  dailyGoalMinutes?: number;
  preferredLanguage: LanguageOption;
  theme: 'light' | 'dark';
  notificationsEnabled: boolean;
  showOnLeaderboard: boolean;
  selectedSubjects: string[];
  totalXp: number;
  weeklyXp: number;
  weeklyXpResetKey: string;
  level: number;
  streak: number;
  lastActiveDate: string;
  quizzesCompleted: number;
  questionsAttempted: number;
  correctAnswers: number;
  perfectScores: number;
  totalStudyMinutes: number;
  cardsLearned: number;
  unlockedBadges: string[];
  createdAt: string;
  updatedAt: string;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  totalXp: number;
  weeklyXp: number;
  level: number;
  streak: number;
  quizzesCompleted: number;
  accuracy: number;
  showOnLeaderboard: boolean;
  updatedAt: string;
}

export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  requirement: string;
  icon: 'trophy' | 'star' | 'target' | 'flame' | 'award' | 'compass' | 'book' | 'zap';
}

export interface LevelDefinition {
  level: number;
  title: string;
  minXp: number;
}

// --- New Student Learning & Teacher Assessment Platform Types ---

export interface LearningEnrollment {
  id: string;
  ownerId: string;
  subjectId: string;
  level: DifficultyLevel;
  bookmarked: boolean;
  completedTopics: string[];
  lastTopic?: string;
  lastStepIndex?: number;
  updatedAt: string;
  createdAt: string;
}

export interface TranscriptSegment {
  startSec: number;
  durationSec: number;
  text: string;
  speaker?: string;
}

export type YouTubeQuestionType =
  | '1m'
  | '2m'
  | '5m'
  | '10m'
  | 'mcq'
  | 'short_answer'
  | 'long_answer'
  | 'conceptual'
  | 'application';

export interface GeneratedQuestionItem {
  number: number;
  type: YouTubeQuestionType | string;
  marks: number;
  difficulty: string;
  prompt: string;
  options?: string[];
  timestampSec?: number;
  topic?: string;
}

export type AnswerMarksOption = 1 | 2 | 5 | 13 | 16;

export interface GoogleReferenceSource {
  title: string;
  url: string;
}

export interface GeneratedAnswerItem {
  number: number;
  marks?: AnswerMarksOption;
  answer: string;
  explanation: string;
  videoBasis?: string;
  verifiedAdditions?: string;
  corrections?: string;
  diagramOrComparison?: string;
  verificationStatus?: 'verified' | 'unverified';
  verificationNote?: string;
  references?: GoogleReferenceSource[];
  timestampSec?: number;
  keywords: string[];
}

export interface MindMapChildNode {
  id: string;
  label: string;
  explanation: string;
  kind?: 'concept' | 'definition' | 'example';
}

export interface MindMapBranch {
  id: string;
  label: string;
  explanation: string;
  children: MindMapChildNode[];
}

export interface MindMapData {
  title: string;
  centralSummary: string;
  branches: MindMapBranch[];
}

export type FlowchartType = 'process' | 'decision' | 'algorithm' | 'concept' | 'architecture';

export interface FlowchartNode {
  id: string;
  label: string;
  detail: string;
  kind: 'start' | 'process' | 'decision' | 'output' | 'end';
}

export interface FlowchartEdge {
  from: string;
  to: string;
  label?: string;
}

export interface FlowchartData {
  title: string;
  flowType: FlowchartType;
  isProcedural?: boolean;
  notProceduralReason?: string;
  nodes: FlowchartNode[];
  edges: FlowchartEdge[];
}

export type ParagraphActionType = 'explain' | 'questions' | 'notes' | 'tamil' | 'simplify';

export interface YouTubeStudyItem {
  id: string;
  ownerId: string;
  videoId: string;
  url: string;
  title: string;
  author: string;
  durationSec?: number;
  thumbnailUrl?: string;
  source: 'youtube_captions' | 'manual_paste';
  language: LanguageOption;
  segments: TranscriptSegment[];
  fullText: string;
  generatedNotes: Record<string, { mode: YouTubeContentMode | string; content: string; source: 'ai' | 'local_fallback'; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface TutorChatSession {
  id: string;
  ownerId: string;
  title: string;
  mode: TutorMode;
  language: LanguageOption;
  hintsFirst: boolean;
  docId?: string;
  docName?: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface NoteItem {
  id: string;
  ownerId: string;
  title: string;
  folder: string;
  tags: string[];
  content: string;
  bookmarked: boolean;
  linkedDocId?: string;
  linkedDocName?: string;
  sourceKind?: 'manual' | 'ai_summary' | 'tutor' | 'youtube';
  createdAt: string;
  updatedAt: string;
}

export interface StudyScheduleItem {
  id: string;
  dayOfWeek: number; // 0=Sun..6=Sat
  startTime: string; // HH:MM
  endTime: string;
  subject: string;
  topic: string;
  completed: boolean;
}

export interface StudyGoalItem {
  id: string;
  title: string;
  targetMinutes: number;
  completedMinutes: number;
  done: boolean;
  dateKey: string;
}

export interface ExamCountdownItem {
  id: string;
  title: string;
  subject: string;
  examDate: string; // YYYY-MM-DD
}

export interface StudyPlannerData {
  ownerId: string;
  schedule: StudyScheduleItem[];
  goals: StudyGoalItem[];
  exams: ExamCountdownItem[];
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  ownerId: string;
  kind: 'assignment' | 'deadline' | 'grade' | 'feedback' | 'study' | 'revision' | 'achievement' | 'system';
  title: string;
  body: string;
  read: boolean;
  targetView?: AppView;
  createdAt: string;
}

// --- Teacher Portal & Assessment Engine ---

export interface ClassMaterial {
  id: string;
  title: string;
  kind: 'note' | 'pdf_ref' | 'link';
  content: string;
  addedAt: string;
}

export interface ClassRoom {
  id: string;
  teacherId: string;
  teacherName: string;
  name: string;
  subject: string;
  description: string;
  joinCode: string;
  studentIds: string[];
  studentNames?: Record<string, string>;
  materials: ClassMaterial[];
  createdAt: string;
  updatedAt: string;
}

export type AnswerKeyQuestionType =
  | 'mcq'
  | 'true_false'
  | 'fill_blank'
  | 'numerical'
  | 'short_answer'
  | 'long_answer';

export interface AnswerKeyQuestion {
  id: string;
  number: number;
  type: AnswerKeyQuestionType;
  prompt: string;
  maxMarks: number;
  options?: string[];
  expectedAnswer: string;
  acceptedVariants?: string[];
  numericTolerance?: number;
  markingCriteria?: string;
  partialMarkRules?: string;
  explanation?: string;
}

export interface AnswerKey {
  id: string;
  assignmentId: string;
  teacherId: string;
  version: number;
  sourceFileName?: string;
  rawText?: string;
  confirmedByTeacher: boolean;
  confirmedAt?: string;
  questions: AnswerKeyQuestion[];
  updatedAt: string;
  createdAt: string;
}

export interface Assignment {
  id: string;
  classId: string;
  className: string;
  teacherId: string;
  teacherName: string;
  title: string;
  subject: string;
  instructions: string;
  questionFileName?: string;
  questionText?: string;
  maxMarks: number;
  dueDate: string; // ISO string
  availableFrom?: string;
  durationMinutes?: number;
  allowResubmit: boolean;
  autoReleaseObjective: boolean;
  status: 'draft' | 'published' | 'closed';
  answerKeyId?: string;
  answerKeyConfirmed?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudentAnswerEntry {
  questionId: string;
  answer: string;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  classId: string;
  studentId: string;
  studentName: string;
  answers: StudentAnswerEntry[];
  overallText: string;
  attachmentFileName?: string;
  attachmentExcerpt?: string;
  attemptNumber: number;
  status: 'in_progress' | 'submitted' | 'under_review' | 'evaluated' | 'returned';
  submittedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionEvaluationItem {
  questionId: string;
  number: number;
  type: AnswerKeyQuestionType;
  studentAnswer: string;
  expectedAnswer: string;
  awardedMarks: number;
  maxMarks: number;
  method: 'exact' | 'numerical' | 'ai_rubric' | 'teacher_override';
  confidence: number; // 0..1
  needsReview: boolean;
  feedback: string;
  missingPoints: string[];
  overriddenByTeacher?: boolean;
}

export interface EvaluationHistoryEntry {
  at: string;
  actorName: string;
  action: 'ai_evaluated' | 'teacher_override' | 'approved_released';
  totalMarks: number;
  note?: string;
}

export interface AssignmentEvaluation {
  id: string;
  submissionId: string;
  assignmentId: string;
  classId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  rubricVersion: number;
  items: QuestionEvaluationItem[];
  totalAwarded: number;
  totalMax: number;
  overallFeedback: string;
  needsReview: boolean;
  status: 'provisional' | 'approved_released';
  releasedAt?: string;
  history: EvaluationHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}
