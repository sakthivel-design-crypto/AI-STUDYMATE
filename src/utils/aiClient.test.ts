import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalTutorFallback,
  createKeyedDedupe,
  isUsableTutorAnswer,
  parseTutorReply,
  requestTutorReply,
} from '../services/aiClient';

describe('parseTutorReply', () => {
  it('keeps plain Markdown as-is with no follow-ups', () => {
    const out = parseTutorReply('**RAG** retrieves documents, then generates an answer.');
    assert.equal(out.answer, '**RAG** retrieves documents, then generates an answer.');
    assert.deepEqual(out.followUps, []);
  });

  it('strips a trailing FOLLOW_UPS line into followUps', () => {
    const out = parseTutorReply(
      'RAG grounds answers in retrieved documents.\n\nFOLLOW_UPS: How does retrieval work? | RAG vs fine-tuning?'
    );
    assert.equal(out.answer, 'RAG grounds answers in retrieved documents.');
    assert.deepEqual(out.followUps, ['How does retrieval work?', 'RAG vs fine-tuning?']);
  });

  it('parses a bulleted follow-up section leniently', () => {
    const out = parseTutorReply('Answer body.\nFollow-up questions:\n- First question?\n- Second question?');
    assert.equal(out.answer, 'Answer body.');
    assert.deepEqual(out.followUps, ['First question?', 'Second question?']);
  });

  it('still accepts the legacy JSON shape', () => {
    const out = parseTutorReply(JSON.stringify({ answer: 'Legacy answer.', followUps: ['Next?'] }));
    assert.equal(out.answer, 'Legacy answer.');
    assert.deepEqual(out.followUps, ['Next?']);
  });

  it('unwraps code fences and survives empty input', () => {
    assert.equal(parseTutorReply('```markdown\nHello\n```').answer, 'Hello');
    assert.deepEqual(parseTutorReply('  '), { answer: '', followUps: [] });
  });

  it('does not eat a normal answer that merely mentions follow-ups mid-text', () => {
    const raw = 'Good students ask follow-ups: they clarify doubts early.';
    assert.equal(parseTutorReply(raw).answer, raw);
  });
});

describe('buildLocalTutorFallback', () => {
  it('answers "what is rag?" helpfully and labels itself offline', () => {
    const out = buildLocalTutorFallback('what is rag?', 'english');
    assert.match(out, /Retrieval-Augmented Generation/);
    assert.match(out, /Local \(offline\) answer/);
    assert.match(out, /Retry/);
  });

  it('gives a structured, non-refusal fallback for unknown questions', () => {
    const out = buildLocalTutorFallback('Explain the French Revolution causes', 'english');
    assert.match(out, /How to build the full answer/);
    assert.doesNotMatch(out, /I (cannot|can't|am unable)/i);
  });

  it('uses proper Tamil script when Tamil is selected', () => {
    const out = buildLocalTutorFallback('what is rag?', 'tamil');
    assert.match(out, /[\u0B80-\u0BFF]/);
    assert.match(out, /RAG/);
  });
});

describe('createKeyedDedupe (Important Q&A single generation)', () => {
  it('runs the factory once for concurrent same-key callers', async () => {
    const dedupe = createKeyedDedupe<string>();
    let calls = 0;
    const factory = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 10));
      return 'english-set';
    };
    const [a, b, c] = await Promise.all([
      dedupe.run('video:english', factory),
      dedupe.run('video:english', factory),
      dedupe.run('video:english', factory),
    ]);
    assert.equal(calls, 1);
    assert.deepEqual([a, b, c], ['english-set', 'english-set', 'english-set']);
  });

  it('serves the cached result per video+language without regenerating', async () => {
    const dedupe = createKeyedDedupe<string>();
    let calls = 0;
    const factory = async () => `set-${++calls}`;
    assert.equal(await dedupe.run('v:english', factory), 'set-1');
    assert.equal(await dedupe.run('v:english', factory), 'set-1');
    assert.equal(calls, 1);
    // A different language is a different key: generated only on switch.
    assert.equal(await dedupe.run('v:tamil', factory), 'set-2');
    // Switching back reuses English — no second English generation.
    assert.equal(await dedupe.run('v:english', factory), 'set-1');
    assert.equal(calls, 2);
  });

  it('force (Regenerate button) bypasses cache but joins in-flight', async () => {
    const dedupe = createKeyedDedupe<string>();
    let calls = 0;
    const factory = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 10));
      return `set-${calls}`;
    };
    assert.equal(await dedupe.run('v:english', factory), 'set-1');
    const [a, b] = await Promise.all([
      dedupe.run('v:english', factory, { force: true }),
      dedupe.run('v:english', factory, { force: true }),
    ]);
    assert.equal(calls, 2);
    assert.equal(a, 'set-2');
    assert.equal(b, 'set-2');
  });

  it('does not cache failures, so an explicit retry can succeed', async () => {
    const dedupe = createKeyedDedupe<string>();
    let calls = 0;
    const factory = async () => {
      calls += 1;
      if (calls === 1) throw new Error('boom');
      return 'ok';
    };
    await assert.rejects(dedupe.run('v:english', factory));
    assert.equal(dedupe.hasInFlight('v:english'), false);
    assert.equal(await dedupe.run('v:english', factory), 'ok');
    assert.equal(calls, 2);
  });
});

describe('isUsableTutorAnswer (tutor never empty)', () => {
  it('rejects empty and degenerate placeholder replies', () => {
    assert.equal(isUsableTutorAnswer(''), false);
    assert.equal(isUsableTutorAnswer('   '), false);
    assert.equal(isUsableTutorAnswer('...'), false);
    assert.equal(isUsableTutorAnswer(null), false);
    assert.equal(isUsableTutorAnswer(undefined), false);
    // The exact placeholder a student once saw for the question "Rag".
    assert.equal(
      isUsableTutorAnswer('I did not receive any response text. Please retry.'),
      false
    );
    assert.equal(isUsableTutorAnswer('Please retry.'), false);
    assert.equal(isUsableTutorAnswer('Black Panther returned an empty reply.'), false);
  });

  it('accepts short-but-real and normal teaching answers', () => {
    assert.equal(isUsableTutorAnswer('42'), true);
    assert.equal(isUsableTutorAnswer('H₂O is water.'), true);
    assert.equal(
      isUsableTutorAnswer('**RAG** retrieves relevant documents first, then generates a grounded answer.'),
      true
    );
    const long =
      'Photosynthesis converts sunlight, water and carbon dioxide into glucose and oxygen. ' +
      'It happens in chloroplasts, in two stages: light reactions and the Calvin cycle. ' +
      'If any step is unclear, please retry asking about that specific stage and we will go deeper.';
    assert.equal(isUsableTutorAnswer(long), true);
  });
});

describe('requestTutorReply (auto-retry, never empty)', () => {
  const params = {
    question: 'Rag',
    mode: 'detailed' as const,
    language: 'english' as const,
    hintsFirst: false,
    history: [],
  };

  const stubFetch = (handler: (call: number) => { ok: boolean; status: number; payload: unknown }) => {
    const g = globalThis as unknown as Record<string, unknown>;
    const originalFetch = g.fetch;
    const originalWindow = g.window;
    g.window = globalThis;
    let calls = 0;
    g.fetch = async () => {
      calls += 1;
      const { ok, status, payload } = handler(calls);
      return { ok, status, json: async () => payload };
    };
    return {
      calls: () => calls,
      restore: () => {
        g.fetch = originalFetch;
        g.window = originalWindow;
      },
    };
  };

  it('retries after a degenerate empty reply and returns the real answer', async () => {
    const stub = stubFetch((call) =>
      call === 1
        ? { ok: true, status: 200, payload: { answer: 'I did not receive any response text. Please retry.' } }
        : { ok: true, status: 200, payload: { answer: '**RAG** means Retrieval-Augmented Generation.', source: 'ai' } }
    );
    try {
      const out = await requestTutorReply(params);
      assert.equal(stub.calls(), 2);
      assert.equal(out.source, 'ai');
      assert.match(out.answer, /Retrieval-Augmented Generation/);
    } finally {
      stub.restore();
    }
  });

  it('falls back to the labelled local answer after all attempts fail', async () => {
    const stub = stubFetch(() => ({
      ok: false,
      status: 502,
      payload: { code: 'EMPTY_OUTPUT', message: 'Black Panther returned an empty reply. Please retry.' },
    }));
    try {
      const out = await requestTutorReply(params);
      assert.equal(stub.calls(), 2); // v15: one retry max
      assert.equal(out.source, 'local_fallback');
      assert.match(out.answer, /Local \(offline\) answer/);
      assert.match(out.answer, /Retrieval-Augmented Generation/);
      assert.doesNotMatch(out.answer, /I did not receive any response text/);
    } finally {
      stub.restore();
    }
  });

  it('only throws on user cancellation, without calling the server', async () => {
    const stub = stubFetch(() => ({ ok: true, status: 200, payload: { answer: 'unused' } }));
    try {
      const controller = new AbortController();
      controller.abort();
      await assert.rejects(
        requestTutorReply({ ...params, signal: controller.signal }),
        (err: unknown) => (err as { code?: string }).code === 'CANCELLED'
      );
      assert.equal(stub.calls(), 0);
    } finally {
      stub.restore();
    }
  });
});
