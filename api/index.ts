// Vercel serverless entry point.
//
// vercel.json rewrites every /api/* request to this function, and Vercel
// invokes the exported Express app (a (req, res) handler) per request.
// The frontend itself is served as static files from dist/ by Vercel's CDN,
// so this function only handles the /api/* routes defined in ../server.ts.
//
// GEMINI_API_KEY (and optional GEMINI_MODEL) are read from Vercel
// environment variables at runtime — never hard-code secrets here.
import app from '../server.js';

// AI endpoints can take a while (summaries, OCR, YouTube Q&A); allow up to
// 60s per invocation instead of the platform default.
export const config = {
  maxDuration: 60,
};

export default app;
