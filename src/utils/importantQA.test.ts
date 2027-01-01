import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { TranscriptSegment } from '../types';
import { buildLocalImportantQA, detectSubject, QA_LABELS } from './importantQA';

function segments(sentences: string[]): TranscriptSegment[] {
  return sentences.map((text, i) => ({ startSec: i * 20, durationSec: 18, text }));
}

const PHYSICS = segments([
  '[Music] Subscribe to our channel and press the bell icon for more videos.',
  'Force is a push or pull that changes the state of motion of an object.',
  'The SI unit of force is newton and it is represented by the symbol N.',
  'Velocity is the rate of change of displacement with time.',
  'Acceleration is the rate of change of velocity with time.',
  'Momentum is the product of mass and velocity of a moving object.',
  'The formula for momentum is p = m v where m is mass and v is velocity.',
  "Newton's first law states that an object remains at rest or in uniform motion unless an external force acts on it.",
  "Newton's second law states that force is equal to mass multiplied by acceleration.",
  'The formula for force is F = m a where F is force, m is mass and a is acceleration.',
  "Newton's third law states that every action has an equal and opposite reaction.",
  'Friction is the force that opposes the relative motion between two surfaces in contact.',
  'Gravity is the force of attraction between objects with mass.',
  'The acceleration due to gravity on Earth is 9.8 metres per second squared.',
  'Inertia is the tendency of an object to resist a change in its state of motion.',
  'Mass is the amount of matter contained in an object and its SI unit is kilogram.',
  'Weight is the force with which Earth attracts an object towards its centre.',
  'The difference between mass and weight is that mass remains constant while weight changes from place to place.',
  'Work is done when a force moves an object through a distance in the direction of the force.',
  'Energy is the capacity to do work and its SI unit is joule.',
  'Kinetic energy is the energy possessed by an object due to its motion.',
  'Potential energy is the energy possessed by an object due to its position or shape.',
  'Power is the rate at which work is done or energy is transferred.',
  'Pressure is the force acting per unit area of a surface.',
  'The applications of friction include walking on the ground, writing with a pen and stopping vehicles with brakes.',
  'For example, a goalkeeper pulls his hands backward while catching a fast ball to reduce the force of impact.',
  'Balanced forces do not change the state of motion of an object because their net force is zero.',
  'Unbalanced forces produce acceleration because the net force acting on the object is not zero.',
  'The types of friction are static friction, sliding friction, rolling friction and fluid friction.',
  'Lubricants reduce friction between moving parts of machines and prevent wear and tear.',
  'Momentum is conserved in a closed system when no external force acts on it.',
]);
const PHYSICS_TITLE = 'Class 10 Physics - Force and Laws of Motion | TN Board';

const TAMIL_BIOLOGY = segments([
  'ஒளிச்சேர்க்கை என்பது பசுந்தாவரங்கள் சூரிய ஒளியைப் பயன்படுத்தி உணவு தயாரிக்கும் செயல்முறை ஆகும்.',
  'பச்சையம் என்பது இலைகளில் உள்ள பச்சை நிறமி ஆகும்.',
  'பச்சையம் சூரிய ஒளி ஆற்றலை உறிஞ்சுகிறது.',
  'கார்பன் டை ஆக்சைடு இலைகளில் உள்ள இலைத்துளைகள் வழியாக நுழைகிறது.',
  'இலைத்துளைகள் என்பது இலையின் மேற்பரப்பில் உள்ள சிறிய துளைகள் ஆகும்.',
  'நீர் வேர்கள் மூலம் உறிஞ்சப்பட்டு தண்டு வழியாக இலைகளை அடைகிறது.',
  'ஒளிச்சேர்க்கையின் போது குளுக்கோஸ் உருவாகிறது.',
  'ஆக்சிஜன் ஒளிச்சேர்க்கையின் துணை விளைபொருளாக வெளியிடப்படுகிறது.',
  'ஒளிச்சேர்க்கைக்கு சூரிய ஒளி, நீர் மற்றும் கார்பன் டை ஆக்சைடு தேவைப்படுகிறது.',
  'குளுக்கோஸ் என்பது தாவரங்கள் உருவாக்கும் எளிய சர்க்கரை ஆகும்.',
  'ஸ்டார்ச் என்பது தாவரங்களில் சேமிக்கப்படும் உணவுப் பொருள் ஆகும்.',
  'ஒளிச்சேர்க்கை விலங்குகளுக்கு உணவை வழங்குகிறது.',
  'ஒளிச்சேர்க்கை வளிமண்டலத்தில் ஆக்சிஜன் அளவைப் பராமரிக்கிறது.',
  'எடுத்துக்காட்டாக, மரங்கள் நிழலும் ஆக்சிஜனும் தருகின்றன.',
  'ஒளியின் செறிவு அதிகரிக்கும் போது ஒளிச்சேர்க்கையின் வீதமும் அதிகரிக்கிறது.',
  'கார்பன் டை ஆக்சைடு அளவு குறைந்தால் ஒளிச்சேர்க்கை வீதம் குறைகிறது.',
  'வெப்பநிலை ஒளிச்சேர்க்கையின் வீதத்தைப் பாதிக்கிறது.',
  'இலைகள் அகலமாக இருப்பதால் அதிக சூரிய ஒளியை உறிஞ்ச முடிகிறது.',
  'செல் என்பது உயிரினங்களின் அடிப்படை அலகு ஆகும்.',
  'பசுங்கணிகம் என்பது ஒளிச்சேர்க்கை நடைபெறும் செல் உறுப்பு ஆகும்.',
  'பசுங்கணிகத்தில் பச்சையம் காணப்படுகிறது.',
  'தாவரங்கள் தங்கள் உணவைத் தாங்களே தயாரிப்பதால் தற்சார்பு உயிரினங்கள் எனப்படும்.',
  'விலங்குகள் உணவுக்காகத் தாவரங்களைச் சார்ந்துள்ளன.',
  'ஒளிச்சேர்க்கையின் பயன்கள் உணவு உற்பத்தி மற்றும் ஆக்சிஜன் வழங்கல் ஆகும்.',
  'சுவாசம் என்பது உணவிலிருந்து ஆற்றலை வெளியிடும் செயல்முறை ஆகும்.',
  'ஒளிச்சேர்க்கையும் சுவாசமும் ஒன்றுக்கொன்று எதிரான செயல்முறைகள் ஆகும்.',
]);
const TAMIL_TITLE = '10ஆம் வகுப்பு உயிரியல் - ஒளிச்சேர்க்கை';

const TAMIL_SCRIPT = /[\u0B80-\u0BFF]/;

function assertCounts(set: ReturnType<typeof buildLocalImportantQA>) {
  assert.ok(set.groups[1].length >= 6 && set.groups[1].length <= 10, `1-mark count ${set.groups[1].length}`);
  assert.ok(set.groups[2].length >= 5 && set.groups[2].length <= 8, `2-mark count ${set.groups[2].length}`);
  assert.ok(set.groups[5].length >= 3 && set.groups[5].length <= 5, `5-mark count ${set.groups[5].length}`);
  assert.ok(set.groups[16].length >= 1 && set.groups[16].length <= 3, `16-mark count ${set.groups[16].length}`);
  for (const marks of [1, 2, 5, 16] as const) {
    for (const item of set.groups[marks]) {
      assert.equal(item.marks, marks);
      assert.ok(item.question.length > 8);
      assert.ok(item.answer.length > 10);
      assert.ok(item.keywords.length > 0);
      assert.doesNotMatch(item.question, /timestamp|what was said|at \d+:\d+|subscribe/i);
      assert.doesNotMatch(item.answer, /subscribe|bell icon|\[music\]/i);
    }
  }
}

describe('importantQA local engine', () => {
  it('builds mark-wise exam Q&A from an English physics transcript', () => {
    const set = buildLocalImportantQA({ title: PHYSICS_TITLE, segments: PHYSICS, language: 'english' });
    assert.equal(set.subject, 'Physics');
    assert.equal(set.source, 'local');
    assert.equal(set.languageNote, undefined);
    assertCounts(set);

    // 1-mark answers are short one-liners.
    for (const item of set.groups[1]) {
      assert.ok(item.answer.split(/\s+/).length <= 34, item.answer);
      assert.ok(!item.answer.includes('\n'));
    }
    // Questions are about real topics, e.g. definitions/formulas/units.
    const allQuestions = [1, 2, 5, 16].flatMap((m) => set.groups[m as 1].map((q) => q.question)).join(' ');
    assert.match(allQuestions, /force|momentum|friction|energy/i);
    assert.match(allQuestions, /What is|Define|formula|SI unit|Explain|Discuss/i);

    // 2-mark answers carry points; 5/16-mark answers carry headed sections.
    for (const item of set.groups[2]) assert.ok((item.points?.length ?? 0) >= 2);
    for (const item of set.groups[5]) {
      assert.ok((item.sections?.length ?? 0) >= 3);
      assert.equal(item.sections?.[0].heading, QA_LABELS.english.introduction);
      assert.equal(item.sections?.[item.sections.length - 1].heading, QA_LABELS.english.conclusion);
    }
    for (const item of set.groups[16]) {
      assert.ok((item.sections?.length ?? 0) >= 4, JSON.stringify(item.sections?.map((s) => s.heading)));
      assert.equal(item.sections?.[0].heading, 'Introduction');
      assert.equal(item.sections?.[item.sections.length - 1].heading, 'Conclusion');
      assert.ok(item.answer.length > set.groups[5][0].answer.length);
    }
  });

  it('builds proper Tamil-script Q&A from a Tamil transcript', () => {
    const set = buildLocalImportantQA({ title: TAMIL_TITLE, segments: TAMIL_BIOLOGY, language: 'tamil' });
    assert.equal(set.subject, 'உயிரியல்');
    assert.equal(set.languageNote, undefined);
    assertCounts(set);
    for (const marks of [1, 2, 5, 16] as const) {
      for (const item of set.groups[marks]) {
        assert.match(item.question, TAMIL_SCRIPT, item.question);
        assert.match(item.answer, TAMIL_SCRIPT, item.answer);
      }
    }
    assert.match(set.groups[16][0].sections?.[0].heading ?? '', TAMIL_SCRIPT);
    assert.equal(QA_LABELS.tamil.importantQuestions, 'முக்கிய வினாக்கள்');
    assert.match(QA_LABELS.tamil.sixteenMarks, TAMIL_SCRIPT);
    assert.match(QA_LABELS.tamil.downloadPdf, TAMIL_SCRIPT);
  });

  it('switches templates to Tamil but honestly notes untranslated English answers', () => {
    const set = buildLocalImportantQA({ title: PHYSICS_TITLE, segments: PHYSICS, language: 'tamil' });
    assert.equal(set.subject, 'இயற்பியல்');
    assertCounts(set);
    assert.ok(set.languageNote && TAMIL_SCRIPT.test(set.languageNote));
    assert.match(set.languageNote ?? '', /Gemini/);
    for (const item of set.groups[1]) {
      assert.match(item.question, TAMIL_SCRIPT, item.question);
      // Answer body stays English — no fake translation.
      assert.match(item.answer, /[A-Za-z]{4,}/);
    }
    assert.equal(set.groups[5][0].sections?.[0].heading, QA_LABELS.tamil.introduction);
  });

  it('notes untranslated Tamil answers when English is requested', () => {
    const set = buildLocalImportantQA({ title: TAMIL_TITLE, segments: TAMIL_BIOLOGY, language: 'english' });
    assert.equal(set.subject, 'Biology');
    assert.match(set.languageNote ?? '', /Gemini/);
    assert.match(set.groups[1][0].question, /What is|Define|State|Give|Name/);
    assert.match(set.groups[1][0].answer, TAMIL_SCRIPT);
  });

  it('supports simple English with short templates and no language note', () => {
    const set = buildLocalImportantQA({ title: PHYSICS_TITLE, segments: PHYSICS, language: 'simple_english' });
    assert.equal(set.languageNote, undefined);
    assertCounts(set);
    for (const item of set.groups[1]) {
      assert.ok(item.answer.split(/\s+/).length <= 26, item.answer);
    }
  });

  it('detects subjects including Tamil names and falls back honestly', () => {
    assert.equal(detectSubject('Quadratic Equations - Class 10 Maths', segments([
      'A quadratic equation is a polynomial equation of degree two.',
      'The roots of the equation can be found by factorisation or the quadratic formula.',
    ])), 'Mathematics');
    assert.equal(
      detectSubject('Acids and Bases in Tamil', segments(['An acid turns blue litmus red and a base turns red litmus blue.'])),
      'Chemistry'
    );
    assert.equal(detectSubject(TAMIL_TITLE, TAMIL_BIOLOGY), 'உயிரியல்');
    assert.equal(detectSubject('My Daily Routine', segments(['I wake up early and go for a walk near my home every morning.'])), 'General Studies');
  });

  it('returns empty groups with an explanatory note when there is no transcript', () => {
    const set = buildLocalImportantQA({ title: 'Some Video', segments: [], language: 'tamil' });
    assert.deepEqual(
      [set.groups[1].length, set.groups[2].length, set.groups[5].length, set.groups[16].length],
      [0, 0, 0, 0]
    );
    assert.match(set.languageNote ?? '', TAMIL_SCRIPT);
  });
});
