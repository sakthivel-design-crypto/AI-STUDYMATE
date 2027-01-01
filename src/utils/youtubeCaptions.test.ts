import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractWatchPageInfo,
  normalizePackageItems,
  normalizeSegments,
  parseJson3Captions,
  parseSrv3Captions,
  parseTimedtextTrackList,
  rankCaptionTracks,
  selectCaptionTrack,
  type CaptionTrack,
} from './youtubeCaptions';

const track = (languageCode: string, kind?: string): CaptionTrack => ({
  baseUrl: `https://www.youtube.com/api/timedtext?v=x&lang=${languageCode}${kind ? `&kind=${kind}` : ''}`,
  languageCode,
  ...(kind ? { kind } : {}),
});

describe('caption track selection', () => {
  it('prefers the requested language, manual before ASR', () => {
    const tracks = [track('en'), track('ta', 'asr'), track('ta'), track('hi', 'asr')];
    assert.equal(selectCaptionTrack(tracks, 'ta')?.kind, undefined);
    assert.equal(selectCaptionTrack(tracks, 'ta')?.languageCode, 'ta');
    assert.equal(selectCaptionTrack(tracks, 'hi')?.languageCode, 'hi');
  });

  it('falls back to an existing track when the preferred language is missing', () => {
    // Regression: preferredLang=en on a Tamil-only video used to fail outright.
    const tracks = [track('ta', 'asr')];
    assert.equal(selectCaptionTrack(tracks, 'en')?.languageCode, 'ta');
    assert.equal(selectCaptionTrack([track('en'), track('en', 'asr')], 'ta')?.kind, undefined);
  });

  it('auto keeps YouTube order except manual beats ASR', () => {
    assert.equal(selectCaptionTrack([track('ta', 'asr'), track('en')], 'auto')?.languageCode, 'en');
    assert.equal(selectCaptionTrack([track('ta', 'asr')], 'auto')?.languageCode, 'ta');
    assert.equal(rankCaptionTracks([], 'auto').length, 0);
    assert.equal(selectCaptionTrack([], 'en'), null);
  });

  it('matches regional language codes by base language', () => {
    assert.equal(selectCaptionTrack([track('de-DE'), track('en-US')], 'en')?.languageCode, 'en-US');
  });
});

describe('caption payload parsing', () => {
  it('parses json3 events with entities and skips empty/append events', () => {
    const raw = JSON.stringify({
      events: [
        { tStartMs: 500, dDurationMs: 2000, segs: [{ utf8: 'Hello &amp; welcome' }] },
        { tStartMs: 2500, dDurationMs: 1500, segs: [{ utf8: '\n' }], aAppend: 1 },
        { tStartMs: 4000, dDurationMs: 3000, segs: [{ utf8: 'வணக்கம் ' }, { utf8: 'மாணவர்களே' }] },
        { tStartMs: 7000, segs: [{ utf8: 'It&#39;s fine' }] },
      ],
    });
    const segs = parseJson3Captions(raw);
    assert.equal(segs.length, 3);
    assert.equal(segs[0].startSec, 0.5);
    assert.equal(segs[0].text, 'Hello & welcome');
    assert.equal(segs[1].text, 'வணக்கம் மாணவர்களே');
    assert.equal(segs[2].text, "It's fine");
    assert.deepEqual(parseJson3Captions('not json'), []);
    assert.deepEqual(parseJson3Captions('{"events":[]}'), []);
  });

  it('parses srv3 XML word fragments', () => {
    const raw =
      '<timedtext format="3"><body>' +
      '<p t="1360" d="1680"><s>[♪♪♪]</s></p>' +
      '<p t="18480" d="3600"><s>We</s><s> are</s><s> no strangers</s></p>' +
      '</body></timedtext>';
    const segs = parseSrv3Captions(raw);
    assert.equal(segs.length, 2);
    assert.equal(segs[0].startSec, 1.36);
    assert.equal(segs[1].text, 'We are no strangers');
  });

  it('parses classic timedtext XML', () => {
    const raw =
      '<transcript><text start="1.5" dur="2.5">First &quot;line&quot;</text>' +
      '<text start="4" dur="3">Second line</text></transcript>';
    const segs = parseSrv3Captions(raw);
    assert.equal(segs.length, 2);
    assert.equal(segs[0].startSec, 1.5);
    assert.equal(segs[0].text, 'First "line"');
  });

  it('parses the legacy timedtext track list', () => {
    const raw =
      '<transcript_list><track id="0" name="" lang_code="ta" lang_original="Tamil" kind="asr"/>' +
      '<track id="1" name="" lang_code="en" lang_original="English"/></transcript_list>';
    const tracks = parseTimedtextTrackList(raw, 'dQw4w9WgXcQ');
    assert.equal(tracks.length, 2);
    assert.equal(tracks[0].kind, 'asr');
    assert.ok(tracks[0].baseUrl.includes('kind=asr'));
    assert.deepEqual(parseTimedtextTrackList('', 'dQw4w9WgXcQ'), []);
  });

  it('normalizes youtube-transcript package units per transcript, not per item', () => {
    // srv3 (ms): a 500ms first offset must stay 0.5s, not become 500s.
    const ms = normalizePackageItems([
      { text: 'start', offset: 500, duration: 2000 },
      { text: 'later', offset: 65000, duration: 3000 },
    ]);
    assert.equal(ms[0].startSec, 0.5);
    assert.equal(ms[1].startSec, 65);
    // classic (seconds)
    const sec = normalizePackageItems([
      { text: 'start', offset: 0.5, duration: 2 },
      { text: 'later', offset: 65, duration: 3 },
    ]);
    assert.equal(sec[0].startSec, 0.5);
    assert.equal(sec[1].startSec, 65);
  });

  it('dedupes rolling repeats and merges fragments on long lectures', () => {
    const dup = normalizeSegments([
      { startSec: 0, durationSec: 2, text: 'same line' },
      { startSec: 0.4, durationSec: 2, text: 'same line' },
      { startSec: 3, durationSec: 2, text: 'next line' },
    ]);
    assert.equal(dup.length, 2);

    const many = Array.from({ length: 2000 }, (_, i) => ({
      startSec: i * 3,
      durationSec: 3,
      text: `segment number ${i} spoken here`,
    }));
    const merged = normalizeSegments(many);
    assert.ok(merged.length < many.length);
    assert.ok(merged[0].text.includes('segment number 0'));
    assert.ok(merged[merged.length - 1].text.includes('segment number 1999'));
  });
});

describe('watch page extraction', () => {
  it('extracts caption tracks, playability and metadata from ytInitialPlayerResponse HTML', () => {
    const html =
      '<script>var ytInitialPlayerResponse = {"playabilityStatus":{"status":"OK"},' +
      '"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[' +
      '{"baseUrl":"https://www.youtube.com/api/timedtext?v=x\\u0026lang=ta","name":{"simpleText":"Tamil (auto-generated)"},"languageCode":"ta","kind":"asr","isTranslatable":true}' +
      '],"audioTracks":[]}},"videoDetails":{"videoId":"x","title":"Tamil Physics \\u0026 More","lengthSeconds":"3475","author":"Drona"}};</script>';
    const info = extractWatchPageInfo(html);
    assert.equal(info.playabilityStatus, 'OK');
    assert.equal(info.captionTracks.length, 1);
    assert.equal(info.captionTracks[0].languageCode, 'ta');
    assert.equal(info.captionTracks[0].kind, 'asr');
    assert.ok(info.captionTracks[0].baseUrl.includes('&lang=ta'));
    assert.equal(info.title, 'Tamil Physics & More');
    assert.equal(info.author, 'Drona');
    assert.equal(info.durationSec, 3475);
    assert.equal(info.isBotCheck, false);
  });

  it('flags bot-check pages and missing tracks', () => {
    const info = extractWatchPageInfo('<div class="g-recaptcha"></div> Sign in to confirm you are not a bot');
    assert.equal(info.isBotCheck, true);
    assert.equal(info.captionTracks.length, 0);
  });
});
