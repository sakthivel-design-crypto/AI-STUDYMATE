import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPackageTranscriptError,
  classifyPlayability,
  classifyPublicVideoProbes,
  classifyTranscriptFailure,
  decideVideoNotesFallback,
} from './youtubeFallback';

describe('classifyTranscriptFailure', () => {
  it('captions disabled / playable with no tracks is NO_CAPTIONS, not VIDEO_UNAVAILABLE', () => {
    // Regression (kTDj0_pNCII): transcript-disabled public video was
    // classified VIDEO_UNAVAILABLE and the Gemini fallback never ran.
    assert.equal(classifyTranscriptFailure({ sawCaptionsDisabled: true }), 'NO_CAPTIONS');
    assert.equal(classifyTranscriptFailure({ sawPlayableNoTracks: true }), 'NO_CAPTIONS');
  });

  it('corroborated private/deleted is VIDEO_UNAVAILABLE', () => {
    assert.equal(classifyTranscriptFailure({ sawUnavailable: true }), 'VIDEO_UNAVAILABLE');
    assert.equal(
      classifyTranscriptFailure({ sawUnavailable: true, sawBlocked: true }),
      'VIDEO_UNAVAILABLE'
    );
  });

  it('a playable player response beats an unavailable signal', () => {
    assert.equal(
      classifyTranscriptFailure({ sawUnavailable: true, sawPlayableNoTracks: true }),
      'NO_CAPTIONS'
    );
  });

  it('blocked or signal-free failures are TRANSCRIPT_BLOCKED (fallback-eligible)', () => {
    assert.equal(classifyTranscriptFailure({ sawBlocked: true }), 'TRANSCRIPT_BLOCKED');
    assert.equal(
      classifyTranscriptFailure({ sawCaptionsDisabled: true, sawBlocked: true }),
      'TRANSCRIPT_BLOCKED'
    );
    assert.equal(classifyTranscriptFailure({}), 'TRANSCRIPT_BLOCKED');
  });
});

describe('classifyPlayability', () => {
  it('OK is playable, LOGIN_REQUIRED is blocked', () => {
    assert.equal(classifyPlayability('OK'), 'playable');
    assert.equal(classifyPlayability('LOGIN_REQUIRED', 'Sign in to confirm'), 'blocked');
  });

  it('UNPLAYABLE without a private/deleted reason is blocked, not unavailable', () => {
    // Embedding-disabled / age-gated / region-locked public lectures.
    assert.equal(classifyPlayability('UNPLAYABLE', 'Playback on other websites has been disabled'), 'blocked');
    assert.equal(classifyPlayability('UNPLAYABLE'), 'blocked');
    assert.equal(classifyPlayability('ERROR', ''), 'blocked');
  });

  it('UNPLAYABLE with an explicit private/deleted reason is unavailable', () => {
    assert.equal(classifyPlayability('UNPLAYABLE', 'Private video'), 'unavailable');
    assert.equal(
      classifyPlayability('ERROR', 'This video is no longer available because the account was terminated'),
      'unavailable'
    );
  });

  it('missing/unknown status is other', () => {
    assert.equal(classifyPlayability(undefined), 'other');
    assert.equal(classifyPlayability(''), 'other');
    assert.equal(classifyPlayability('LIVE_STREAM_OFFLINE'), 'other');
  });
});

describe('classifyPackageTranscriptError', () => {
  it('disabled / no transcripts is a captions-off signal', () => {
    assert.equal(
      classifyPackageTranscriptError('Transcript is disabled on this video (kTDj0_pNCII)'),
      'disabled'
    );
    assert.equal(
      classifyPackageTranscriptError('No transcripts are available for this video (x)'),
      'disabled'
    );
  });

  it('"no longer available" from the package is unconfirmed, never final', () => {
    assert.equal(
      classifyPackageTranscriptError('The video is no longer available (kTDj0_pNCII)'),
      'unavailable-unconfirmed'
    );
  });

  it('captcha / rate-limit is blocked, anything else is other', () => {
    assert.equal(classifyPackageTranscriptError('Too many requests'), 'blocked');
    assert.equal(classifyPackageTranscriptError('fetch failed'), 'other');
  });
});

describe('classifyPublicVideoProbes (oEmbed + noembed)', () => {
  it('any title proves the video is public', () => {
    assert.equal(classifyPublicVideoProbes({ status: 200, hasTitle: true }, { status: 404 }), 'public');
    assert.equal(
      classifyPublicVideoProbes({ status: 401 }, { status: 200, hasTitle: true }),
      'public'
    );
  });

  it('both probes 404 means probe-unavailable (private/deleted OR region-blocked)', () => {
    assert.equal(classifyPublicVideoProbes({ status: 404 }, { error: '404 Not Found' }), 'unavailable');
    assert.equal(classifyPublicVideoProbes({ status: 404 }, { status: 404 }), 'unavailable');
  });

  it('401 from both is ambiguous (private OR embedding-disabled) -> unknown, fallback runs', () => {
    assert.equal(
      classifyPublicVideoProbes({ status: 401 }, { error: '401 Unauthorized' }),
      'unknown'
    );
  });

  it('a single 404, 5xx or network failure stays unknown', () => {
    assert.equal(classifyPublicVideoProbes({ status: 404 }, undefined), 'unknown');
    assert.equal(classifyPublicVideoProbes({ status: 503 }, { status: 500 }), 'unknown');
    assert.equal(classifyPublicVideoProbes(undefined, undefined), 'unknown');
  });
});

describe('decideVideoNotesFallback', () => {
  it('runs for disabled/blocked/unavailable-classified caption failures', () => {
    for (const code of ['NO_CAPTIONS', 'TRANSCRIPT_BLOCKED', 'VIDEO_UNAVAILABLE', 'TIMEOUT']) {
      assert.equal(decideVideoNotesFallback({ transcriptCode: code }).eligible, true, code);
      assert.equal(
        decideVideoNotesFallback({ transcriptCode: code, publicStatus: 'public' }).eligible,
        true,
        code
      );
      assert.equal(
        decideVideoNotesFallback({ transcriptCode: code, publicStatus: 'unknown' }).eligible,
        true,
        code
      );
    }
  });

  it('still runs once when probes say unavailable (region/datacenter false-404)', () => {
    // Verified 2027-01-01: kTDj0_pNCII 404s on oEmbed AND noembed from
    // server egress while control videos return titles. Probes cannot
    // prove truly private/deleted; Gemini is the final arbiter and its
    // failure is negative-cached server-side (quota discipline).
    const d = decideVideoNotesFallback({
      transcriptCode: 'VIDEO_UNAVAILABLE',
      publicStatus: 'unavailable',
    });
    assert.deepEqual(d, { eligible: true, reason: 'captions-unavailable' });
  });

  it('respects an explicit server ineligible flag', () => {
    assert.equal(
      decideVideoNotesFallback({ transcriptCode: 'NO_CAPTIONS', fallbackEligible: false }).eligible,
      false
    );
  });

  it('does not run for invalid URL / offline / quota / unknown errors', () => {
    for (const code of ['INVALID_YOUTUBE_URL', 'INVALID_INPUT', 'OFFLINE', 'CANCELLED', 'QUOTA_EXHAUSTED', 'NO_API_KEY', '']) {
      assert.equal(decideVideoNotesFallback({ transcriptCode: code }).eligible, false, code);
    }
    assert.equal(decideVideoNotesFallback({}).eligible, false);
  });
});
