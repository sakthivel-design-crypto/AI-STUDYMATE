import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalAnswers,
  buildLocalFlowchart,
  buildLocalMindMap,
  buildLocalQuestions,
  buildReadableFullText,
  buildYouTubeEmbedUrl,
  buildYouTubeTimestampUrl,
  detectSpokenLanguage,
  extractYouTubeVideoId,
  formatTimestamp,
  isProceduralTranscript,
  MARK_OPTIONS,
  parseManualTranscript,
  parseSrtOrVtt,
  searchTranscriptSegments,
  validateYouTubeUrl,
} from './youtubeUtils';

describe('youtubeUtils', () => {
  it('extracts valid YouTube video IDs from watch, short, embed, and live URLs', () => {
    assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYouTubeVideoId('https://youtu.be/abcDEF_1234?t=45'), 'abcDEF_1234');
    assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/9876543210a'), '9876543210a');
    assert.equal(extractYouTubeVideoId('https://youtube.com/embed/XYZ12345678'), 'XYZ12345678');
    assert.equal(extractYouTubeVideoId('https://youtube.com/live/LMN_1234567'), 'LMN_1234567');
    // Playlist param must not break extraction (Vel's CCS334 lecture link)
    assert.equal(
      extractYouTubeVideoId('https://www.youtube.com/watch?v=FF-ucq2hYRg&list=PLeT9NBuiWO-NxucWSyxBWLVoh01SOBih'),
      'FF-ucq2hYRg'
    );
  });

  it('validates YouTube URLs and returns helpful error messages for invalid URLs', () => {
    const validShort = validateYouTubeUrl('https://youtube.com/shorts/9876543210a');
    assert.equal(validShort.valid, true);
    assert.equal(validShort.kind, 'short');

    const badHost = validateYouTubeUrl('https://evil.example.com/watch?v=dQw4w9WgXcQ');
    assert.equal(badHost.valid, false);
    assert.ok(badHost.error?.includes('YouTube'));

    const empty = validateYouTubeUrl('   ');
    assert.equal(empty.valid, false);
    assert.ok(empty.error && empty.error.length > 10);

    assert.equal(extractYouTubeVideoId('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
    assert.equal(extractYouTubeVideoId('not-a-url'), null);
    assert.equal(extractYouTubeVideoId(''), null);
  });

  it('detects English and Tamil spoken transcripts accurately', () => {
    const ta = detectSpokenLanguage('வணக்கம் மாணவர்களே இன்று நாம் ஒளிச்சேர்க்கை பற்றி எளிமையாகப் பார்ப்போம்.');
    assert.equal(ta.detectedKey, 'tamil');
    assert.equal(ta.languageOption, 'tamil');
    assert.equal(ta.languageCode, 'ta');

    const en = detectSpokenLanguage('Today we will study how photosynthesis works inside plant cells.');
    assert.equal(en.detectedKey, 'english');
    assert.equal(en.languageOption, 'english');
    assert.equal(en.languageCode, 'en');
  });

  it('formats timestamps and builds safe embed & watch URLs', () => {
    assert.equal(formatTimestamp(65), '1:05');
    assert.equal(formatTimestamp(3661), '1:01:01');
    assert.equal(buildYouTubeTimestampUrl('dQw4w9WgXcQ', 90), 'https://youtu.be/dQw4w9WgXcQ?t=90');
    assert.equal(
      buildYouTubeEmbedUrl('dQw4w9WgXcQ', 120, true),
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1&start=120&autoplay=1'
    );
  });

  it('parses SRT and VTT subtitles verbatim with speaker labels', () => {
    const srt = `1
00:00:05,000 --> 00:00:12,500
Speaker A: Light refracts when entering water.

2
00:00:12,500 --> 00:00:18,000
This bends the ray toward the normal.`;
    const segs = parseSrtOrVtt(srt);
    assert.equal(segs.length, 2);
    assert.equal(segs[0].startSec, 5);
    assert.equal(segs[0].speaker, 'Speaker A');
    assert.equal(segs[0].text, 'Light refracts when entering water.');
    assert.equal(segs[1].startSec, 12.5);
  });

  it('parses manual transcripts with timestamps and searches accurately', () => {
    const segs = parseManualTranscript('[01:15] Newton first law explains inertia.\n[02:00] Force equals mass times acceleration.');
    assert.equal(segs.length, 2);
    assert.equal(segs[0].startSec, 75);
    assert.equal(searchTranscriptSegments(segs, 'inertia').length, 1);
  });

  it('builds readable paragraphs and grounded local Q&A, mind map, and procedural flowchart fallbacks', () => {
    const segs = [
      { startSec: 2, durationSec: 8, text: 'First, photosynthesis converts light energy into chemical energy inside chloroplasts.' },
      { startSec: 10, durationSec: 8, text: 'Next, check whether chlorophyll absorbs red and blue wavelengths during the initial stage.' },
      { startSec: 18, durationSec: 8, text: 'Then, the light-dependent process produces ATP and NADPH output.' },
      { startSec: 26, durationSec: 8, text: 'Finally, the Calvin cycle fixes carbon dioxide into glucose sugars.' },
    ];
    const fullText = buildReadableFullText(segs, 2);
    assert.ok(fullText.includes('\n\n'));

    const qs = buildLocalQuestions('Photosynthesis', segs, 4, ['short_answer', 'conceptual', 'application']);
    assert.equal(qs.length, 4);

    const ans = buildLocalAnswers(qs, segs);
    assert.equal(ans.length, 4);
    assert.equal(ans[0].number, 1);
    assert.notEqual(ans[0].answer, ans[1].answer);
    assert.ok(ans[1].answer.includes('chlorophyll'));
    assert.ok(ans[0].keywords.length > 0);

    const map = buildLocalMindMap('Photosynthesis', fullText);
    assert.ok(map.branches.length >= 2);

    const flow = buildLocalFlowchart('Photosynthesis', fullText, 'process');
    assert.equal(flow.isProcedural, true);
    assert.equal(flow.nodes.length, 4);
    assert.equal(flow.edges.length, 3);
    assert.ok(flow.nodes.some((n) => n.kind === 'decision'));
  });

  it('builds Tamil local Q&A and refuses flowchart for non-procedural transcripts', () => {
    const tamilSegs = [
      { startSec: 0, durationSec: 10, text: 'இயற்கை அழகு மிகவும் அமைதியாகவும் மனதிற்கு இனிமையாகவும் இருக்கிறது.' },
      { startSec: 10, durationSec: 10, text: 'மலைகளும் நதிகளும் நம் சுற்றுச்சூழலின் அழகான பகுதிகள் ஆகும்.' },
    ];
    const qs = buildLocalQuestions('இயற்கை', tamilSegs, 2, ['short_answer'], 'tamil');
    assert.equal(qs.length, 2);
    assert.ok(/[\u0B80-\u0BFF]/.test(qs[0].prompt));

    const ans = buildLocalAnswers(qs, tamilSegs, 'tamil');
    assert.ok(/[\u0B80-\u0BFF]/.test(ans[0].explanation));

    const nonProc = buildLocalFlowchart('இயற்கை', tamilSegs.map((s) => s.text).join(' '), 'process', 'tamil');
    assert.equal(nonProc.isProcedural, false);
    assert.equal(nonProc.nodes.length, 0);
  });

  it('detects procedural vs descriptive transcripts accurately in English and Tamil', () => {
    const proceduralEn = 'First, take the input array. Next, check whether it is sorted. Then repeat the loop for each stage until the final output is produced.';
    const proceduralTa = 'முதலில் உள்ளீடு தரவை எடுக்கவும். அடுத்து நிபந்தனை சரிபார்க்கவும். பின்னர் செயல்முறை முடிவில் வெளியீடு கிடைக்கும்.';
    const descriptive = 'The sky looked lovely over the quiet mountain village. Everyone remembered the warm poetry and calm afternoon sunlight.';
    assert.equal(isProceduralTranscript(proceduralEn).isProcedural, true);
    assert.equal(isProceduralTranscript(proceduralTa, 'tamil').isProcedural, true);
    assert.equal(isProceduralTranscript(descriptive).isProcedural, false);
  });

  it('supports 1, 2, 5, 13, and 16 mark answer structures with honest unverified status when offline', () => {
    assert.deepEqual(
      MARK_OPTIONS.map((m) => m.marks),
      [1, 2, 5, 13, 16]
    );
    const segs = [
      { startSec: 0, durationSec: 8, text: 'Photosynthesis occurs inside plant chloroplasts using sunlight and water.' },
      { startSec: 8, durationSec: 8, text: 'Chlorophyll absorbs light energy to produce ATP and NADPH.' },
      { startSec: 16, durationSec: 8, text: 'The Calvin cycle converts carbon dioxide into glucose molecules.' },
    ];
    const qs = buildLocalQuestions('Photosynthesis', segs, 2, ['short_answer']);

    const oneMark = buildLocalAnswers(qs, segs, 'english', 1);
    assert.equal(oneMark[0].marks, 1);
    assert.equal(oneMark[0].verificationStatus, 'unverified');
    assert.deepEqual(oneMark[0].references, []);
    assert.ok(oneMark[0].verificationNote?.toLowerCase().includes('unavailable'));

    const thirteenMark = buildLocalAnswers(qs, segs, 'english', 13);
    assert.equal(thirteenMark[0].marks, 13);
    assert.ok(thirteenMark[0].answer.includes('Introduction:'));
    assert.ok(thirteenMark[0].answer.includes('Conclusion:'));
    assert.ok(thirteenMark[0].diagramOrComparison);
    assert.equal(thirteenMark[0].verificationStatus, 'unverified');

    const sixteenMarkTa = buildLocalAnswers(qs, segs, 'tamil', 16);
    assert.equal(sixteenMarkTa[0].marks, 16);
    assert.ok(/[\u0B80-\u0BFF]/.test(sixteenMarkTa[0].answer));
    assert.equal(sixteenMarkTa[0].verificationStatus, 'unverified');
  });
});
