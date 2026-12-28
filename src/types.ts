export type AppView =
  | 'home'
  | 'documents'
  | 'subjects'
  | 'quizzes'
  | 'flashcards'
  | 'dashboard'
  | 'daily'
  | 'leaderboard'
  | 'profile';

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

export type QuestionType = 'mcq' | 'true_false' | 'fill_blank' | 'match' | 'short_answer';

export type AnswerStyle = 'simple' | 'detailed' | 'exam';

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
}

export interface FlashcardSet {
  id: string;
  ownerId: string;
  title: string;
  sourceType: 'subject' | 'document';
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
  kind: 'quiz' | 'document' | 'summary' | 'chat' | 'flashcard' | 'daily' | 'level_up' | 'badge';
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
