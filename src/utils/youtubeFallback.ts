/**
 * Pure classification helpers for the YouTube captions -> AI video-notes
 * fallback. Shared by the server transcript extractor (server/), the
 * server routes (server.ts), the client Process flow
 * (src/components/YouTubeLearningView.tsx) and unit tests.
 * No DOM / network access here.
 *
 * Why this exists (Vel's video kTDj0_pNCII, transcript disabled): the
 * caption strategies classified a public, captions-disabled video as
 * VIDEO_UNAVAILABLE, and the client treated that code as final, so the
 * existing Gemini video-notes fallback (/api/youtube/video-notes) was
 * never triggered. "Unavailable" from a caption strategy is NOT proof a
 * video is private/deleted:
 *  - the youtube-transcript package throws "no longer available" when
 *    the scraped watch page simply lacks playabilityStatus (bot/consent
 *    pages from datacenter IPs), and "transcript is disabled" when the
 *    page has no caption tracks;
 *  - Innertube UNPLAYABLE covers embedding-disabled, age-gated and
 *    region-locked public videos, not only private/deleted ones.
 * So every disabled/blocked/unavailable-classified caption failure is
 * fallback-eligible. oEmbed+noembed are checked and reported, but they
 * cannot prove a video is TRULY private/deleted: verified locally
 * 2027-01-01, Vel's kTDj0_pNCII returns 404 from BOTH probes from this
 * server egress while control videos (dQw4w9WgXcQ, FF-ucq2hYRg) return
 * titles — region/copyright blocks and datacenter-IP treatment also
 * 404, and a 401 is private OR embedding-disabled. Hard-blocking on
 * probes would dead-end the exact video this fix is for. Gemini video
 * understanding (Google-side access, not our egress IP) is therefore
 * the final arbiter: exactly one lite call per Process click, success
 * cached, and a failure on a probe-unavailable video negative-cached
 * server-side so re-clicks cannot burn quota on a deleted video.
 */

export type TranscriptFailureCode = 'NO_CAPTIONS' | 'VIDEO_UNAVAILABLE' | 'TRANSCRIPT_BLOCKED';

export type PublicVideoStatus = 'public' | 'unavailable' | 'unknown';

export interface TranscriptFailureSignals {
  /** A playable player response with zero caption tracks was seen. */
  sawPlayableNoTracks?: boolean;
  /** "Transcript is disabled / no transcripts available" was reported. */
  sawCaptionsDisabled?: boolean;
  /** Bot check, LOGIN_REQUIRED, tracks present but unfetchable, etc. */
  sawBlocked?: boolean;
  /** Corroborated private/deleted signal (playability reason says so). */
  sawUnavailable?: boolean;
}

/**
 * Classify a total caption-extraction failure. Priority matters:
 * a corroborated unavailable beats everything; captions-disabled /
 * playable-with-no-tracks is NO_CAPTIONS unless we were also blocked
 * (then we cannot honestly claim captions do not exist).
 */
export function classifyTranscriptFailure(signals: TranscriptFailureSignals): TranscriptFailureCode {
  if (signals.sawUnavailable && !signals.sawPlayableNoTracks) return 'VIDEO_UNAVAILABLE';
  if ((signals.sawPlayableNoTracks || signals.sawCaptionsDisabled) && !signals.sawBlocked) {
    return 'NO_CAPTIONS';
  }
  return 'TRANSCRIPT_BLOCKED';
}

export type PlayabilityClass = 'playable' | 'blocked' | 'unavailable' | 'other';

const UNAVAILABLE_REASON_RE =
  /private video|video (is )?(private|deleted|removed)|deleted video|removed by|no longer available|does not exist|account (associated|terminated)|copyright claim/i;

/**
 * Classify an Innertube / watch-page playabilityStatus (+ reason).
 * UNPLAYABLE/ERROR alone is not proof of private/deleted — embedding
 * disabled, age gate and region locks are UNPLAYABLE too, and those
 * public videos are exactly what the Gemini fallback can still watch.
 * Only a reason that explicitly says private/deleted/removed counts as
 * unavailable; every other UNPLAYABLE is blocked-class (fallback-eligible).
 */
export function classifyPlayability(
  status: string | undefined | null,
  reason?: string | null
): PlayabilityClass {
  const s = (status || '').trim().toUpperCase();
  if (!s) return 'other';
  if (s === 'OK') return 'playable';
  if (s === 'LOGIN_REQUIRED' || s === 'CONTENT_CHECK_REQUIRED' || s === 'AGE_CHECK_REQUIRED') {
    return 'blocked';
  }
  if (s === 'UNPLAYABLE' || s === 'ERROR') {
    return reason && UNAVAILABLE_REASON_RE.test(reason) ? 'unavailable' : 'blocked';
  }
  return 'other';
}

export type PackageTranscriptErrorClass = 'disabled' | 'blocked' | 'unavailable-unconfirmed' | 'other';

/**
 * Classify a youtube-transcript package error message. "Transcript is
 * disabled" / "No transcripts are available" means captions are off —
 * a NO_CAPTIONS-class signal, never VIDEO_UNAVAILABLE. "No longer
 * available" is unconfirmed: the package throws it when the scraped
 * page lacks playabilityStatus, which also happens on bot/consent
 * pages for perfectly public videos, so it must not by itself produce
 * a final VIDEO_UNAVAILABLE.
 */
export function classifyPackageTranscriptError(message: string): PackageTranscriptErrorClass {
  const m = message || '';
  if (/transcript is disabled|no transcripts are available/i.test(m)) return 'disabled';
  if (/too many requests|captcha|sign in to confirm/i.test(m)) return 'blocked';
  if (/no longer available/i.test(m)) return 'unavailable-unconfirmed';
  return 'other';
}

export interface PublicVideoProbe {
  /** HTTP status of the probe, when a response was received. */
  status?: number;
  /** A real video title came back (proof the video is public). */
  hasTitle?: boolean;
  /** Error text from the probe body (noembed returns { error: "..." }). */
  error?: string;
}

function probeIsDefinitiveUnavailable(probe: PublicVideoProbe | undefined): boolean {
  if (!probe || probe.hasTitle) return false;
  if (probe.status === 404) return true;
  const err = probe.error || '';
  // Explicit existence wording only. "401 Unauthorized" is NOT here:
  // oEmbed/noembed return it for embedding-disabled public videos too.
  return /\b404\b|not found|does not exist|private video|video (is )?(private|deleted|removed)|deleted video/i.test(
    err
  );
}

/**
 * Decide public / probe-unavailable / unknown from oEmbed + noembed.
 * Any title proves public. 'unavailable' requires BOTH probes to 404 /
 * say so explicitly; a single 404, a 401/403, a 5xx or a network
 * failure stays 'unknown'. NOTE: 'unavailable' here means "unavailable
 * to these probes from this egress" (private/deleted OR region-blocked),
 * not proof the video does not exist — see decideVideoNotesFallback.
 */
export function classifyPublicVideoProbes(
  oembed: PublicVideoProbe | undefined,
  noembed: PublicVideoProbe | undefined
): PublicVideoStatus {
  if (oembed?.hasTitle || noembed?.hasTitle) return 'public';
  if (probeIsDefinitiveUnavailable(oembed) && probeIsDefinitiveUnavailable(noembed)) {
    return 'unavailable';
  }
  return 'unknown';
}

/** Caption-failure codes for which the Gemini video-notes fallback runs. */
export const VIDEO_NOTES_FALLBACK_CODES: ReadonlySet<string> = new Set([
  'NO_CAPTIONS',
  'TRANSCRIPT_BLOCKED',
  'VIDEO_UNAVAILABLE',
  // Client-side abort of the caption request is blocked-class: the
  // server extraction deadline is shorter, so this means the caption
  // path stalled; one cached/deduped lite video-notes call is the
  // designed next step, not a retry loop.
  'TIMEOUT',
]);

export interface VideoNotesFallbackDecision {
  eligible: boolean;
  reason: 'captions-unavailable' | 'server-says-ineligible' | 'not-a-caption-failure';
}

/**
 * Single decision used by both the client Process flow and the server
 * routes: run the (one lite call, cached, deduped) Gemini video-notes
 * fallback for disabled/blocked/unavailable-classified caption
 * failures. publicStatus is deliberately NOT a hard gate: oEmbed+
 * noembed both 404 for Vel's kTDj0_pNCII from server egress (region /
 * datacenter treatment) while the video is the one he is trying to
 * study, so probes cannot prove "truly private/deleted" — Gemini's
 * own result does, and its failure on a probe-unavailable video is
 * negative-cached server-side. Only an explicit server
 * fallbackEligible=false, or a non-caption error (invalid URL,
 * offline, quota/no-key), stops the fallback.
 */
export function decideVideoNotesFallback(input: {
  transcriptCode?: string | null;
  publicStatus?: PublicVideoStatus | null;
  fallbackEligible?: boolean | null;
}): VideoNotesFallbackDecision {
  if (input.fallbackEligible === false) return { eligible: false, reason: 'server-says-ineligible' };
  if (input.transcriptCode && VIDEO_NOTES_FALLBACK_CODES.has(input.transcriptCode)) {
    return { eligible: true, reason: 'captions-unavailable' };
  }
  return { eligible: false, reason: 'not-a-caption-failure' };
}
