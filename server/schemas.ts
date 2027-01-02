import { z } from 'zod';

export const SUMMARY_MODE_PROMPTS: Record<string, string> = {
  quick: 'Provide a crisp Quick Summary in 5-7 high-impact bullet points capturing only the core ideas from the source.',
  short: 'Provide a clear Short Summary (around 150-220 words) organized into 2 concise paragraphs.',
  detailed: 'Provide a thorough Detailed Summary with structured headings and clear explanations of every major section found in the document.',
  chapter: 'Provide a Chapter-wise / Section-wise Summary preserving the document order and referencing page numbers where present.',
  topic: 'Provide a Topic-wise Summary grouping concepts logically by theme with concise explanations and page references.',
  exam: 'Provide Exam Preparation Notes focusing on high-yield concepts, likely exam questions, memory hooks, and structured takeaways.',
  points: 'Extract a numbered list of Important Points directly supported by the document text (include page references).',
  definitions: 'Extract Key Definitions from the document as clean "Term: Definition (p. X)" entries. Only include terms actually defined or explained in the text.',
  pros_cons: 'Extract Advantages and Disadvantages (or strengths and limitations) explicitly discussed in the document. If none are discussed, state that clearly without inventing content.',
  formulas: 'Extract Important Formulas, equations, laws, or core rules present in the document with brief explanations of variables. If none exist in the text, state that clearly.',
  conclusion: 'Provide a clear Conclusion synthesizing the document’s primary findings, implications, and takeaways.',
  revision: 'Create rapid Revision Notes designed for last-minute review: bold key terms, concise takeaways, and 3 self-check questions based only on the text.',
};

export const LANGUAGE_INSTRUCTIONS: Record<string, string> = {
  english: 'Write in clear, polished academic English.',
  tamil: 'Write the summary clearly in Tamil (தமிழ்), keeping universal technical terms, formulas, and English acronyms in parentheses where helpful for students.',
  simple_english: 'Write in Simple English using short sentences, plain everyday words, and brief analogies that a beginner student can immediately grasp.',
};

export const chunkSchema = z.object({
  pageStart: z.number().int().min(1).max(5000),
  pageEnd: z.number().int().min(1).max(5000),
  text: z.string().min(1).max(16000),
});

export const summarizeReqSchema = z.object({
  docHash: z.string().min(4).max(128),
  fileName: z.string().min(1).max(200),
  mode: z.enum([
    'quick', 'short', 'detailed', 'chapter', 'topic', 'exam',
    'points', 'definitions', 'pros_cons', 'formulas', 'conclusion', 'revision',
  ]),
  language: z.enum(['english', 'tamil', 'simple_english']),
  chunks: z.array(chunkSchema).min(1).max(40),
  forceRegenerate: z.boolean().optional(),
});

export const chatReqSchema = z.object({
  fileName: z.string().min(1).max(200),
  question: z.string().min(1).max(2000),
  style: z.enum(['simple', 'detailed', 'exam']).default('detailed'),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) }))
    .max(12)
    .optional(),
  relevantChunks: z.array(chunkSchema).min(1).max(8),
});

export const ocrReqSchema = z.object({
  pageNumber: z.number().int().min(1).max(5000),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']).default('image/png'),
  imageBase64: z.string().min(100).max(12_000_000),
});

export const embedReqSchema = z.object({
  texts: z.array(z.string().min(1).max(8000)).min(1).max(24),
});

export const quizReqSchema = z.object({
  subjectName: z.string().min(1).max(100),
  topic: z.string().min(1).max(120),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced', 'expert']),
  count: z.number().int().min(1).max(15),
  questionTypes: z
    .array(z.enum(['mcq', 'true_false', 'fill_blank', 'match', 'short_answer', 'numerical']))
    .min(1)
    .max(6),
  excludePrompts: z.array(z.string().max(300)).max(60).optional(),
  documentExcerpt: z.string().max(12000).optional(),
});

export const flashcardsReqSchema = z.object({
  title: z.string().min(1).max(140),
  sourceText: z.string().min(20).max(20000),
  count: z.number().int().min(3).max(20).default(8),
});

export const youtubeTranscriptReqSchema = z.object({
  url: z.string().min(5).max(400),
  preferredLang: z.enum(['auto', 'en', 'ta', 'hi']).default('auto'),
});

export const youtubeContentReqSchema = z.object({
  title: z.string().min(1).max(200),
  mode: z.enum([
    'complete_summary',
    'short_notes',
    'detailed_notes',
    'topic_explanation',
    'key_points',
    'definitions',
    'important_concepts',
    'qa',
    'revision_notes',
    'timestamp_outline',
  ]),
  language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
  segments: z
    .array(
      z.object({
        startSec: z.number().min(0).max(86400),
        durationSec: z.number().min(0).max(3600).default(5),
        text: z.string().min(1).max(1000),
      })
    )
    .min(1)
    .max(600),
});

export const tutorReqSchema = z.object({
  question: z.string().min(1).max(2500),
  mode: z
    .enum(['simple', 'detailed', 'exam', 'beginner', 'step_by_step', 'revision'])
    .default('detailed'),
  language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
  hintsFirst: z.boolean().default(false),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) }))
    .max(16)
    .optional(),
  documentName: z.string().max(200).optional(),
  documentChunks: z.array(chunkSchema).max(8).optional(),
});

export const parseAnswerKeyReqSchema = z.object({
  rawText: z.string().min(10).max(35000),
  assignmentTitle: z.string().min(1).max(200),
});

export const evaluateReqSchema = z.object({
  assignmentTitle: z.string().min(1).max(200),
  questionPrompt: z.string().min(1).max(3000),
  expectedAnswer: z.string().min(1).max(6000),
  markingCriteria: z.string().max(3000).optional(),
  partialMarkRules: z.string().max(2000).optional(),
  studentAnswer: z.string().max(12000),
  maxMarks: z.number().min(0.5).max(100),
});

