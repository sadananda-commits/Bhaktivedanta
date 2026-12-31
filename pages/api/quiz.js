// pages/api/quiz.js
//
// Replaces Code.gs (Apps Script) entirely. Same request shape as before —
// lib/quizApi.js already POSTs { action, ...params } to /api/quiz, so it
// needed NO changes at all. This file dispatches by action, exactly like
// Code.gs's handlers map did, but reads/writes Firestore via firebase-admin
// instead of a spreadsheet — no more Apps Script /exec cold starts, which
// were very likely the biggest single source of the slowness.
//
// Data model (see also firestore.rules):
//   quizzes/{quizId}                       — public live state (safe to
//                                             read directly from the browser
//                                             via lib/quizFirestore.js)
//   quizzes/{quizId}/questions/{qNum}      — the actual question bank,
//                                             INCLUDING the correct answer —
//                                             admin-only, never sent to a
//                                             participant's browser directly
//   quizzes/{quizId}/participants/{id}     — joined participants. Self-paced
//                                             ("take it later") participants
//                                             are regular docs in this SAME
//                                             subcollection, just with 3
//                                             extra fields: mode: 'solo',
//                                             soloQuestionIndex (0-based,
//                                             which question they're
//                                             currently on), soloStartedAt
//                                             (ISO — when THEY were served
//                                             that question, their own
//                                             per-participant clock instead
//                                             of the shared
//                                             currentQuestionStartedAt).
//                                             Live participants simply don't
//                                             have these fields at all —
//                                             every check below treats a
//                                             missing/non-'solo' mode as
//                                             live. No Firestore schema
//                                             migration needed for this —
//                                             new fields just start
//                                             appearing on new solo joins.
//   quizzes/{quizId}/answers/{partId_qNum} — one doc per (participant,
//                                             question) — the deterministic
//                                             doc ID doubles as the
//                                             duplicate-submit guard. Used
//                                             for both live and solo answers
//                                             identically.
//   quizSecrets/{quizId}                   — { hostEmail, hostCodeLower,
//                                             hostCode } — NEVER readable
//                                             from the client; only this
//                                             file (via firebase-admin) ever
//                                             touches it

import { db, FieldValue } from '../../lib/firebaseAdmin';

const ACTIONS = {
  createQuiz: createQuiz,
  verifyHostCode: verifyHostCode,
  addQuestions: addQuestions,
  getQuestions: getQuestions,
  updateQuestion: updateQuestion,
  deleteQuestion: deleteQuestion,
  deleteQuestions: deleteQuestions,           // multi-select delete
  deleteAllQuestions: deleteAllQuestions,     // clear the whole question bank
  deleteQuiz: deleteQuiz,
  joinQuiz: joinQuiz,
  getQuizState: getQuizState,
  getParticipants: getParticipants,
  removeParticipant: removeParticipant,
  startQuiz: startQuiz,
  nextQuestion: nextQuestion,
  revealAnswer: revealAnswer,
  submitAnswer: submitAnswer,
  pauseQuiz: pauseQuiz,
  resumeQuiz: resumeQuiz,
  resetQuiz: resetQuiz,
  endQuiz: endQuiz,
  getMyQuizzes: getMyQuizzes,
  getResults: getResults,
  // Self-paced ("take it later") actions — see the comment above
  // joinSoloQuiz for what these add to the participant doc shape.
  joinSoloQuiz: joinSoloQuiz,
  getSoloState: getSoloState,
  submitSoloAnswer: submitSoloAnswer,
  soloNextQuestion: soloNextQuestion,
  // One permanent link for the daily self-paced quiz, plus the previous-days list
  // shown on the completion screen. See dailyQuiz / listQuizDays below.
  dailyQuiz: dailyQuiz,
  listQuizDays: listQuizDays,
  getUnattemptedDays: getUnattemptedDays,
  dailyPhrase: dailyPhrase,
  // One "Today's Quiz" hub: Word + Phrase of the day, per-person progress, side-by-side boards.
  todayHub: todayHub,
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const { action, ...params } = req.body || {};
  const fn = ACTIONS[action];
  if (!fn) {
    res.status(400).json({ error: 'Unknown action: ' + action });
    return;
  }
  try {
    const result = await fn(params);
    res.status(200).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || String(err) });
  }
}

// ── Small helpers (ported from Code.gs) ────────────────────────────────────

function nowIso() {
  return new Date().toISOString();
}

// ── Daily quiz (one permanent link) ───────────────────────────────────────
// "Today" is always worked out in ONE configured timezone, on the server, so
// every visitor gets the same day no matter where their device thinks it is.
// Set QUIZ_TIMEZONE in Vercel (e.g. Europe/Copenhagen) to change it.
const QUIZ_TIMEZONE = process.env.QUIZ_TIMEZONE || 'Europe/Copenhagen';

function todayInQuizTz() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: QUIZ_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const get = (t) => Number(parts.find(p => p.type === t).value);
  return { year: get('year'), month: get('month'), day: get('day') };
}

// Quiz codes follow the DAY01 .. DAY31 pattern (day of the month).
const dayCode = (n) => 'DAY' + String(n).padStart(2, '0');

// ── Month-and-day names ────────────────────────────────────────────────────
// MW<month>D<day> = Word Quiz, MP<month>D<day> = Phrase Quiz (MW1D1 = 1 January).
// The name may be the quiz code or the quiz title. A named quiz wins; a day
// without one falls back to DAY<nn> (Word) or "Phrase <n>" (Phrase).
// Both queries read only this month's quizzes of one kind.
async function namedQuizzes(kind, month, day) {
  const prefix = `M${kind}${month}D`;
  const col = db.collection('quizzes');
  const [byTitle, byCode] = await Promise.all([
    col.where('title', '>=', prefix).where('title', '<', prefix + '\uf8ff').get(),
    col.orderBy('__name__').startAt(prefix).endAt(prefix + '\uf8ff').get(),
  ]);
  const re = new RegExp(`^${prefix}0?(\\d{1,2})$`, 'i');
  const byDay = {};
  const add = (doc, name) => {
    const data = doc.data();
    const m = re.exec(String(name || '').trim());
    if (!m || (Number(data.totalQuestions) || 0) <= 0) return;
    const d = Number(m[1]);
    if (d >= 1 && d <= day) byDay[d] = { code: doc.id, title: data.title || doc.id };
  };
  byTitle.forEach(doc => add(doc, doc.data().title));
  byCode.forEach(doc => add(doc, doc.id)); // a matching code beats a matching title
  return byDay;
}

// One quiz per day, newest first: the named quiz if there is one, else the fallback.
function mergeByDay(named, fallback, label) {
  const byDay = {};
  fallback.forEach(x => { byDay[x.num] = x; });
  Object.entries(named).forEach(([d, q]) => {
    const n = Number(d);
    byDay[n] = { code: q.code, day: n, num: n, label: `${label} ${n}`, title: q.title };
  });
  return Object.values(byDay).sort((a, b) => b.num - a.num);
}

// Existing Word Quizzes for day 1 .. today of this month (never future days),
// newest first, remembered for 5 minutes.
let daysCache = { key: '', at: 0, list: null };
async function availableDays() {
  const { year, month, day } = todayInQuizTz();
  const key = `${year}-${month}-${day}`;
  if (daysCache.list && daysCache.key === key && Date.now() - daysCache.at < 5 * 60 * 1000) return daysCache.list;
  const refs = [];
  for (let d = day; d >= 1; d--) refs.push(db.collection('quizzes').doc(dayCode(d)));
  const [snaps, named] = await Promise.all([db.getAll(...refs), namedQuizzes('W', month, day)]);
  const fallback = snaps
    .filter(s => s.exists && (Number(s.data().totalQuestions) || 0) > 0)
    .map(s => ({ code: s.id, day: Number(s.id.slice(3)), num: Number(s.id.slice(3)), label: `Day ${Number(s.id.slice(3))}`, title: s.data().title || s.id }));
  const list = mergeByDay(named, fallback, 'Day');
  daysCache = { key, at: Date.now(), list };
  return list;
}

// ── Phrase quizzes ("Phrase 1", "Phrase 2", …) ─────────────────────────────
// Same idea as the DAY quizzes, a second series: the day of the month picks the
// quiz (the 25th opens "Phrase 25"). A phrase quiz is found by its TITLE
// ("Phrase 7", any capitalisation / spacing) or by a quiz code that starts with
// PHRASE (PHRASE7, PHRASE-07 …) — whichever you used when creating it — so no
// particular code format is required. Cost: only the matching quizzes are read.
const PHRASE_RE = /^phrase[\s_-]*0*(\d+)$/i;
let phraseCache = { key: '', at: 0, list: null };
async function availablePhrases() {
  const { year, month, day } = todayInQuizTz();
  const key = `${year}-${month}-${day}`;
  if (phraseCache.list && phraseCache.key === key && Date.now() - phraseCache.at < 5 * 60 * 1000) return phraseCache.list;

  const col = db.collection('quizzes');
  const queries = [
    ...['Phrase', 'PHRASE', 'phrase'].map(p => col.where('title', '>=', p).where('title', '<', p + '\uf8ff').limit(200).get()),
    col.orderBy('__name__').startAt('PHRASE').endAt('PHRASE\uf8ff').limit(200).get(),
  ];
  const [snaps, named] = await Promise.all([Promise.all(queries), namedQuizzes('P', month, day)]);
  const byCode = {};
  snaps.forEach(snap => snap.forEach(d => {
    const data = d.data();
    if ((Number(data.totalQuestions) || 0) <= 0) return;
    const m = PHRASE_RE.exec(String(data.title || '').trim()) || PHRASE_RE.exec(d.id);
    if (!m) return;
    const num = Number(m[1]);
    byCode[d.id] = { code: d.id, num, day: num, label: `Phrase ${num}`, title: data.title || d.id };
  }));
  // Never today's-future: only phrases up to today's day number, newest first.
  const fallback = Object.values(byCode).filter(x => x.num <= day);
  const list = mergeByDay(named, fallback, 'Phrase');
  phraseCache = { key, at: Date.now(), list };
  return list;
}

const seriesList = (series) => (series === 'phrase' ? availablePhrases() : availableDays());

async function dailyPhrase() {
  const { day } = todayInQuizTz();
  const list = await availablePhrases();
  const hit = list.find(x => x.num === day);
  return {
    ok: true,
    available: !!hit,
    code: hit ? hit.code : null,
    label: `Phrase ${day}`,
    timezone: QUIZ_TIMEZONE,
    latestAvailable: list[0] ? list[0].code : null,
    latestLabel: list[0] ? list[0].label : null,
  };
}

async function dailyQuiz() {
  const { day } = todayInQuizTz();
  const days = await availableDays();
  const hit = days.find(d => d.day === day);
  const code = hit ? hit.code : dayCode(day);
  const available = !!hit;
  return {
    ok: true,
    code,
    available,
    timezone: QUIZ_TIMEZONE,
    // Handy for the friendly "not published yet" screen.
    latestAvailable: available ? code : (days[0] ? days[0].code : null),
  };
}

// Which available days has this person (identified by name — there is no
// login) never joined? One tiny query pair per day, each capped at a single
// document, so the cost is bounded (≤ 2 reads per day, ≤ 62 total).
// Matches ignore case for everyone who has joined since nameLower was
// introduced; older records are matched on the common spellings of the name
// (as typed, lower-case, UPPER-CASE, Title Case). "Attempted" means any join —
// live or self-paced — so a day drops off the list as soon as it is started.
async function getUnattemptedDays(p) {
  const name = String(p.name || '').trim();
  if (!name) throw new Error('name required');
  const days = await seriesList(p.series === 'phrase' ? 'phrase' : 'day');
  const lower = name.toLowerCase();
  const title = lower.replace(/\b\w/g, (c) => c.toUpperCase());
  const variants = [...new Set([name, lower, name.toUpperCase(), title])];

  const checked = await Promise.all(days.map(async (d) => {
    const col = db.collection('quizzes').doc(d.code).collection('participants');
    const [byLower, byName] = await Promise.all([
      col.where('nameLower', '==', lower).limit(1).get(),
      col.where('name', 'in', variants).limit(1).get(),
    ]);
    return { day: d, attempted: !byLower.empty || !byName.empty };
  }));

  return {
    ok: true,
    totalDays: days.length,
    days: checked.filter(c => !c.attempted).map(c => c.day),
  };
}

async function listQuizDays(p) {
  const { day } = todayInQuizTz();
  const series = p && p.series === 'phrase' ? 'phrase' : 'day';
  const days = await seriesList(series);
  const todayItem = days.find(d => d.num === day);
  return { ok: true, series, today: todayItem ? todayItem.code : '', days };
}

// ── Today's Quiz hub (Word Quiz + Phrase Quiz of the day) ───────────────────
// One call answers everything the "Today's Quiz" screens need:
//   • which of today's two quizzes exist (MW/MP names first, else DAYnn / Phrase n)
//   • (when `name` is given) whether that person has FINISHED each of them
//   • (when `quizCode` is given) whether that code is one of today's two
//   • (only when BOTH are finished) both leaderboards, top 10 + the person's own row
// Cost: 2 quiz-doc reads + ≤4 tiny capped queries; the leaderboards are only
// computed when the person really has completed both.
async function finishedToday(code, name) {
  const { ref, data } = await getQuizDoc(code);
  const total = Number(data.totalQuestions) || 0;
  const lower = name.toLowerCase();
  const title = lower.replace(/\b\w/g, (c) => c.toUpperCase());
  const variants = [...new Set([name, lower, name.toUpperCase(), title])];
  const col = ref.collection('participants');
  const [a, b] = await Promise.all([
    col.where('nameLower', '==', lower).limit(20).get(),
    col.where('name', 'in', variants).limit(20).get(),
  ]);
  const seen = {};
  a.docs.concat(b.docs).forEach(d => { seen[d.id] = d.data(); });
  const solo = Object.values(seen).some(x =>
    x.status !== 'left' && isSolo(x) && Number(x.soloQuestionIndex) >= total);
  const live = (data.leaderboard || []).some(r => String(r.name || '').trim().toLowerCase() === lower);
  return { done: solo || live, ref, data, total };
}

async function todayBoard(ctx, lower) {
  const solo = await computeSoloLeaderboard(ctx.ref, ctx.total);
  const rows = dedupeBestPerName((ctx.data.leaderboard || []).concat(solo));
  rows.sort((a, b) =>
    (b.totalScore || 0) - (a.totalScore || 0) ||
    (a.avgResponseMs ?? 1e12) - (b.avgResponseMs ?? 1e12));
  const ranked = rows.map((r, i) => ({
    rank: i + 1,
    name: r.name,
    totalScore: r.totalScore || 0,
    correctAnswers: r.correctAnswers || 0,
    isMe: String(r.name || '').trim().toLowerCase() === lower,
  }));
  const top = ranked.slice(0, 10);
  const me = ranked.find(r => r.isMe);
  if (me && me.rank > 10) top.push(me);
  return { total: ranked.length, rows: top };
}

async function todayHub(p) {
  const { day } = todayInQuizTz();
  const name = String((p && p.name) || '').trim();
  const lower = name.toLowerCase();
  const [days, phrases] = await Promise.all([availableDays(), availablePhrases()]);
  const wHit = days.find(d => d.num === day);
  const pHit = phrases.find(x => x.num === day);

  const make = (key, title, hit, fallbackLabel) => ({
    key, title,
    label: hit ? hit.label : fallbackLabel,
    code: hit ? hit.code : null,
    available: !!hit,
    done: false,
  });
  const word = make('word', 'Word Quiz', wHit, `Day ${day}`);
  const phrase = make('phrase', 'Phrase Quiz', pHit, `Phrase ${day}`);

  const ctx = {};
  if (name) {
    await Promise.all([[word, 'word'], [phrase, 'phrase']].map(async ([item, key]) => {
      if (!item.available) return;
      const r = await finishedToday(item.code, name);
      item.done = r.done;
      ctx[key] = r;
    }));
  }

  const code = String((p && p.quizCode) || '').toUpperCase();
  const isTodays = !!code && ((word.code && word.code.toUpperCase() === code) || (phrase.code && phrase.code.toUpperCase() === code));
  const bothDone = word.done && phrase.done;

  let boards = null;
  if (bothDone) {
    const [w, ph] = await Promise.all([todayBoard(ctx.word, lower), todayBoard(ctx.phrase, lower)]);
    boards = { word: w, phrase: ph };
  }
  return { ok: true, day, timezone: QUIZ_TIMEZONE, word, phrase, isTodays, bothDone, boards };
}

// Turns "a, c" / "C,A" / "a" into a canonical, order-independent form
// ("A,C" / "A") so selected-vs-correct comparisons don't care about the
// order the student tapped things in, or stray casing/whitespace.
function normalizeAnswer(str) {
  return String(str || '')
    .split(',')
    .map(s => s.trim().toUpperCase())
    .filter(Boolean)
    .sort()
    .join(',');
}

function isSolo(participant) {
  return participant.mode === 'solo';
}

async function getQuizDoc(quizId) {
  const id = String(quizId || '').trim().toUpperCase();
  const snap = await db.collection('quizzes').doc(id).get();
  if (!snap.exists) throw new Error('Quiz not found: ' + id);
  return { id, ref: snap.ref, data: snap.data() };
}

async function getSecretDoc(quizId) {
  const snap = await db.collection('quizSecrets').doc(quizId).get();
  if (!snap.exists) throw new Error('Quiz not found: ' + quizId);
  return snap.data();
}

// Every host-only action (start/next/reveal/pause/resume/end/getParticipants/
// addQuestions) must pass hostCode, and it must match this quiz's own host
// code exactly — the short code the teacher/parent set themselves when
// creating the quiz. hostEmail is only ever used for getMyQuizzes (the
// dashboard's "my quizzes" list), not for host-panel authorization.
function assertHost(secret, hostCode) {
  if (!hostCode || String(secret.hostCode).trim().toUpperCase() !== String(hostCode).trim().toUpperCase()) {
    throw new Error('Incorrect host code for this quiz.');
  }
}

// Strips the correct answer before anything goes to a participant. qDoc is
// the raw Firestore question doc data; quizData is the parent quiz doc data
// (for totalQuestions / defaultTimeLimitSec fallbacks).
function publicQuestion(qDoc, quizData) {
  // Deliberately excludes both correctAnswer AND explanation — an
  // explanation of "why B is right" is itself a giveaway before someone's
  // actually answered. Both get sent back separately, only after an answer
  // is submitted — see revealAnswer/broadcastQuestionEnded (live) and
  // submitSoloAnswer (self-paced).
  return {
    qNum: Number(qDoc.qNum),
    // Lets every screen (participant AND host) show "Question X of Y".
    totalQuestions: Number(quizData.totalQuestions) || 0,
    questionText: qDoc.questionText,
    options: {
      A: qDoc.optionA || '',
      B: qDoc.optionB || '',
      C: qDoc.optionC || '',
      D: qDoc.optionD || '',
    },
    mediaUrl: qDoc.mediaUrl || '',
    timeLimitSec: Number(qDoc.timeLimitSec) || Number(quizData.defaultTimeLimitSec) || 20,
    // Multi-select is inferred from the Correct Answer field containing more
    // than one letter (e.g. "A,C") — tells the client to render checkbox-
    // style toggles instead of radio-style single-pick, WITHOUT revealing
    // which letters are actually correct.
    multiSelect: normalizeAnswer(qDoc.correctAnswer).split(',').length > 1,
  };
}

function computeScore(isCorrect, responseDurationMs, timeLimitSec, qDoc, quizData) {
  if (!isCorrect) return Number(quizData.wrongAnswerPoints) || 0;

  const questionPoints = Number(qDoc.points) || Number(quizData.basePoints) || 1000;
  if (quizData.speedBonusEnabled === false) return questionPoints;

  const minPoints = Number(quizData.minCorrectPoints) || 0;
  const fractionRemaining = Math.max(0, Math.min(1, 1 - (responseDurationMs / (timeLimitSec * 1000))));
  return Math.round(minPoints + (questionPoints - minPoints) * fractionRemaining);
}

// Reads one participant's aggregate score/correct/response-time totals.
// Prefers the running totals submitAnswer/submitSoloAnswer now maintain on
// the participant doc itself (zero extra reads). Falls back to a single
// SCOPED query of just this participant's own answers — bounded by however
// many questions exist, never by how many other people have played — for
// participant docs written before this change, so old data keeps working
// correctly while it ages out naturally.
async function participantAggregate(quizRef, pDoc) {
  const participant = pDoc.data();
  if (typeof participant.runningAnsweredCount === 'number') {
    return {
      totalScore: Number(participant.runningScore) || 0,
      correctCount: Number(participant.runningCorrectCount) || 0,
      answeredCount: participant.runningAnsweredCount,
      responseMsSum: Number(participant.runningResponseMsSum) || 0,
    };
  }
  const snap = await quizRef.collection('answers').where('participantId', '==', pDoc.id).get();
  const mine = snap.docs.map(d => d.data());
  return {
    totalScore: mine.reduce((sum, a) => sum + (Number(a.pointsEarned) || 0), 0),
    correctCount: mine.filter(a => a.isCorrect === true).length,
    answeredCount: mine.length,
    responseMsSum: mine.reduce((sum, a) => sum + (Number(a.responseDurationMs) || 0), 0),
  };
}

// Running leaderboard computed from every participant's own running totals —
// used to show "where do I stand" after each round, distinct from the
// frozen `leaderboard` field written once at endQuiz.
//
// Takes an already-fetched participantsSnap (the caller, broadcastQuestionEnded,
// needs one anyway for its own participantCount) instead of fetching its own
// copy, and no longer touches the `answers` collection at all for anyone
// with running totals — see the Sept 2026 read-quota incident this fixed:
// this used to re-read every answer ever submitted, every single question,
// an O(questions²) cost that scaled with both quiz length and class size.
async function computeStandings(quizRef, participantsSnap) {
  const eligible = participantsSnap.docs.filter(pDoc =>
    // Self-paced takers are excluded from the LIVE running standings shown
    // between questions — their scores aren't "final" yet and mixing them
    // in would blur the Live/Self-Paced split that's meant to only really
    // show up in the final results (see endQuiz).
    pDoc.data().status !== 'left' && !isSolo(pDoc.data())
  );

  const standings = await Promise.all(eligible.map(async (pDoc) => {
    const agg = await participantAggregate(quizRef, pDoc);
    return { participantId: pDoc.id, name: pDoc.data().name, totalScore: agg.totalScore };
  }));

  standings.sort((a, b) => b.totalScore - a.totalScore);
  standings.forEach((r, i) => { r.rank = i + 1; });
  return standings.slice(0, 8); // top 8 keeps the payload small and the screen readable
}

// ── Actions ─────────────────────────────────────────────────────────────

async function createQuiz(p) {
  const quizId = String(p.quizId || '').trim().toUpperCase();
  if (!quizId) throw new Error('quizId required');
  if (!p.hostEmail) throw new Error('hostEmail required');
  const hostCode = String(p.hostCode || '').trim().toUpperCase();
  if (!hostCode) throw new Error('hostCode required');
  if (!/^[A-Za-z0-9]{4,10}$/.test(hostCode)) throw new Error('Host code should be 4–10 letters/numbers.');

  const quizRef = db.collection('quizzes').doc(quizId);
  const secretRef = db.collection('quizSecrets').doc(quizId);

  await db.runTransaction(async (txn) => {
    const existing = await txn.get(quizRef);
    if (existing.exists) throw new Error('Quiz ID already exists: ' + quizId);

    txn.set(quizRef, {
      quizId,
      title: p.title || quizId,
      description: p.description || '',
      status: 'lobby',
      currentQuestionIndex: -1,
      currentQuestionStartedAt: null,
      currentQuestion: null,
      pausedAt: null,
      answeredCount: 0,
      participantCount: 0,
      soloParticipantCount: 0,
      totalQuestions: 0,
      reveal: null,
      leaderboard: null,
      defaultTimeLimitSec: Number(p.defaultTimeLimit) || 20,
      basePoints: Number(p.basePoints) || 1000,
      minCorrectPoints: Number(p.minCorrectPoints) || 500,
      wrongAnswerPoints: Number(p.wrongAnswerPoints) || 0,
      speedBonusEnabled: p.speedBonusEnabled !== false,
      createdAt: nowIso(),
    });

    txn.set(secretRef, {
      hostEmail: p.hostEmail,
      hostEmailLower: String(p.hostEmail).trim().toLowerCase(),
      hostCode,
    });
  });

  return { ok: true, quizId };
}

// Lightweight check used by the host-panel entry screen (pages/quiz-host/
// [code].js) before it renders anything host-only — lets that page show a
// clean "wrong code" error without needing any other action to fail first.
async function verifyHostCode(p) {
  const { data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(String(p.quizId).trim().toUpperCase());
  assertHost(secret, p.hostCode);
  return { ok: true, quizId: quizData.quizId, title: quizData.title };
}

// Bulk-adds questions parsed client-side from the teacher's uploaded Excel
// Shared by addQuestions (bulk Excel import) and updateQuestion (single edit
// from the front-end question manager) — same rules either way: Question
// Text + at least Option A/B required, and every letter in Correct Answer
// must have a matching option filled in.
function validateQuestionFields(q, label) {
  const questionText = String(q.questionText || '').trim();
  if (!questionText) throw new Error(label + ': Question Text is required.');

  const options = {
    A: String(q.optionA || '').trim(),
    B: String(q.optionB || '').trim(),
    C: String(q.optionC || '').trim(),
    D: String(q.optionD || '').trim(),
  };
  if (!options.A || !options.B) {
    throw new Error(label + ' ("' + questionText + '"): needs at least Option A and Option B.');
  }

  const correctAnswer = normalizeAnswer(q.correctAnswer);
  if (!correctAnswer) {
    throw new Error(label + ' ("' + questionText + '"): Correct Answer is required.');
  }
  const badLetter = correctAnswer.split(',').find(letter => !options[letter]);
  if (badLetter) {
    throw new Error(label + ' ("' + questionText + '"): Correct Answer "' + badLetter + '" has no matching option filled in.');
  }

  return {
    questionText,
    optionA: options.A,
    optionB: options.B,
    optionC: options.C,
    optionD: options.D,
    correctAnswer,
    timeLimitSec: q.timeLimitSec || null,
    points: q.points || null,
    mediaUrl: String(q.mediaUrl || '').trim(),
    // Optional — shown to a participant right after THEY answer this
    // question (see publicQuestion's comment on why it's kept out of the
    // question payload itself, and revealAnswer/submitSoloAnswer for where
    // it actually gets sent).
    explanation: String(q.explanation || '').trim(),
  };
}

// Question-bank edits (add/update/delete/reorder-via-delete) are only
// allowed before the quiz has started — editing a question mid-quiz while
// it's live on a projector is a can of worms (renumbering, an already-active
// question changing under students' feet) that's out of scope here. Once
// status leaves 'lobby', the question bank is frozen.
function assertEditableQuestions(quizData) {
  if (quizData.status !== 'lobby') {
    throw new Error('Questions can only be added, edited, or deleted before the quiz is started (it\'s currently ' + quizData.status + ').');
  }
}

// file (see components/QuizQuestionUploader.js). Ignores any "Q Num" the
// sheet/template had — questions are numbered by appending after whatever
// already exists for this quiz, so two uploads back-to-back can never
// collide on question numbers. Question docs use the question number itself
// as their Firestore doc ID (e.g. "1", "2"...), so every later read
// (startQuiz/nextQuestion/submitAnswer) is a cheap direct doc.get() instead
// of a query.
async function addQuestions(p) {
  const { id: quizId, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);
  assertEditableQuestions(quizData);
  if (!Array.isArray(p.questions) || !p.questions.length) throw new Error('No questions to add.');

  const existingTotal = Number(quizData.totalQuestions) || 0;
  const questionsRef = db.collection('quizzes').doc(quizId).collection('questions');

  // validateQuestionFields throws on the first bad row, so nothing is
  // written until every row in this batch has passed.
  const rowsToAdd = p.questions.map((q, i) => ({
    qNum: existingTotal + i + 1,
    ...validateQuestionFields(q, 'Row ' + (i + 1)),
  }));

  const batch = db.batch();
  rowsToAdd.forEach(row => {
    batch.set(questionsRef.doc(String(row.qNum)), row);
  });
  batch.update(db.collection('quizzes').doc(quizId), {
    totalQuestions: FieldValue.increment(rowsToAdd.length),
  });
  await batch.commit();

  return {
    ok: true,
    added: rowsToAdd.length,
    firstQNum: existingTotal + 1,
    lastQNum: existingTotal + rowsToAdd.length,
  };
}

// Lists the full question bank (INCLUDING correct answers) for the
// front-end question manager — host-only, since this is exactly the data
// participants must never see directly.
async function getQuestions(p) {
  const { id: quizId } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);

  const snap = await db.collection('quizzes').doc(quizId).collection('questions').get();
  const questions = snap.docs
    .map(d => d.data())
    .sort((a, b) => Number(a.qNum) - Number(b.qNum));

  return { questions };
}

// Edits one existing question in place — same validation as adding one,
// just overwriting the doc at that qNum instead of appending a new one.
async function updateQuestion(p) {
  const { id: quizId, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);
  assertEditableQuestions(quizData);

  const qNum = Number(p.qNum);
  if (!qNum) throw new Error('qNum required');
  const questionRef = db.collection('quizzes').doc(quizId).collection('questions').doc(String(qNum));
  const existing = await questionRef.get();
  if (!existing.exists) throw new Error('Question ' + qNum + ' not found.');

  const validated = validateQuestionFields(p, 'Question ' + qNum);
  await questionRef.set({ qNum, ...validated });

  return { ok: true, qNum };
}

// Deletes one question and renumbers everything after it so the question
// bank stays gap-free (1, 2, 3... with no holes) — startQuiz/nextQuestion
// depend on that contiguous numbering to find "the next doc" by number.
// Small collection, so a full read-and-rewrite is simpler and safer than
// trying to patch just the affected range.
async function deleteQuestion(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);
  assertEditableQuestions(quizData);

  const targetQNum = Number(p.qNum);
  if (!targetQNum) throw new Error('qNum required');

  const questionsRef = quizRef.collection('questions');
  const snap = await questionsRef.get();
  const remaining = snap.docs
    .map(d => d.data())
    .filter(q => Number(q.qNum) !== targetQNum)
    .sort((a, b) => Number(a.qNum) - Number(b.qNum));

  const batch = db.batch();
  // Clear every existing doc first, then rewrite 1..N fresh — avoids any
  // ambiguity about which old doc IDs to reuse vs delete.
  snap.docs.forEach(d => batch.delete(d.ref));
  remaining.forEach((q, i) => {
    batch.set(questionsRef.doc(String(i + 1)), { ...q, qNum: i + 1 });
  });
  batch.update(quizRef, { totalQuestions: remaining.length });
  await batch.commit();

  return { ok: true, remaining: remaining.length };
}

// Multi-select delete — the "check a batch, delete them" button next to
// each question's individual trash icon. Same read-all/delete-all/rewrite-
// renumbered approach as deleteQuestion above, just filtering out a whole
// Set of qNums instead of one.
async function deleteQuestions(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);
  assertEditableQuestions(quizData);
  if (!Array.isArray(p.qNums) || !p.qNums.length) throw new Error('No questions selected to delete.');

  const toRemove = new Set(p.qNums.map(n => Number(n)));
  const questionsRef = quizRef.collection('questions');
  const snap = await questionsRef.get();
  const remaining = snap.docs
    .map(d => d.data())
    .filter(q => !toRemove.has(Number(q.qNum)))
    .sort((a, b) => Number(a.qNum) - Number(b.qNum));

  const batch = db.batch();
  snap.docs.forEach(d => batch.delete(d.ref));
  remaining.forEach((q, i) => {
    batch.set(questionsRef.doc(String(i + 1)), { ...q, qNum: i + 1 });
  });
  batch.update(quizRef, { totalQuestions: remaining.length });
  await batch.commit();

  return { ok: true, removed: toRemove.size, remaining: remaining.length };
}

// Wipes the whole question bank in one shot — the "start over" button for a
// host who uploaded the wrong Excel file and wants to re-upload a fresh one,
// instead of deleting questions one row (or one checkbox-batch) at a time.
async function deleteAllQuestions(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);
  assertEditableQuestions(quizData);

  const snap = await quizRef.collection('questions').get();
  const batch = db.batch();
  snap.docs.forEach(d => batch.delete(d.ref));
  batch.update(quizRef, { totalQuestions: 0 });
  await batch.commit();

  return { ok: true, removed: snap.size };
}

// Deletes every doc in a collection, in chunks — a plain single batch (as
// used above for questions, which are always few) isn't safe here: after
// self-paced mode, a quiz's participants/answers can keep growing
// indefinitely for as long as the link stays shared, and Firestore batches
// cap out at 500 writes. Looping in pages means this can't silently leave
// leftover docs behind on a quiz that's had a lot of traffic.
async function deleteCollectionDocs(collRef) {
  const PAGE_SIZE = 450;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const snap = await collRef.limit(PAGE_SIZE).get();
    if (snap.empty) return;
    const batch = db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    if (snap.size < PAGE_SIZE) return;
  }
}

// Permanently removes a quiz and everything tied to it — its questions,
// participants (live AND self-paced), answers, and the quizSecrets doc
// holding its host code. Irreversible; the confirm dialog for this lives
// client-side (OnlineQuizManager.js) since there's no undo once it runs.
async function deleteQuiz(p) {
  const { id: quizId, ref: quizRef } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);

  await deleteCollectionDocs(quizRef.collection('questions'));
  await deleteCollectionDocs(quizRef.collection('participants'));
  await deleteCollectionDocs(quizRef.collection('answers'));
  await quizRef.delete();
  await db.collection('quizSecrets').doc(quizId).delete();

  return { ok: true };
}

async function joinQuiz(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  if (quizData.status === 'ended') throw new Error('This quiz has already ended.');
  if (!p.name) throw new Error('name required');

  const participantRef = quizRef.collection('participants').doc();
  await participantRef.set({
    name: String(p.name).trim(),
    nameLower: String(p.name).trim().toLowerCase(),
    age: p.age || '',
    joinTime: nowIso(),
    status: 'active',
  });
  await quizRef.update({ participantCount: FieldValue.increment(1) });

  return { ok: true, participantId: participantRef.id, quizId, status: quizData.status };
}

async function getQuizState(p) {
  const { id: quizId, data } = await getQuizDoc(p.quizId);
  return {
    quizId,
    title: data.title,
    description: data.description,
    status: data.status,
    currentQuestionIndex: data.currentQuestionIndex,
    // serverNow lets each device measure how far its own clock is from the
    // server's, so countdowns never depend on the device clock being right.
    serverNow: nowIso(),
    currentQuestion: data.currentQuestion ? { ...data.currentQuestion, serverNow: nowIso() } : null,
    totalQuestions: data.totalQuestions || 0,
    participantCount: data.participantCount || 0,
    // Surfaced separately from participantCount (which only ever counts
    // live joins — see joinQuiz/joinSoloQuiz) so the host can see at a
    // glance that people are taking it self-paced, without it inflating
    // the live lobby/"X answered" numbers.
    soloParticipantCount: data.soloParticipantCount || 0,
    answeredCount: data.answeredCount || 0,
  };
}

async function getParticipants(p) {
  const { id: quizId } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);

  const snap = await db.collection('quizzes').doc(quizId).collection('participants').get();
  return {
    // Self-paced takers are deliberately left out of this list — it feeds
    // the host's live "Participants" panel (with a Remove button that kicks
    // someone out of the LIVE round), which isn't a meaningful action for
    // someone playing entirely on their own timer.
    participants: snap.docs
      .filter(d => d.data().status !== 'left' && !isSolo(d.data()))
      .map(d => ({ participantId: d.id, name: d.data().name, age: d.data().age, joinTime: d.data().joinTime })),
  };
}

// Removes one participant — allowed at ANY quiz status (lobby, live, paused,
// ended), unlike question edits or reset which are restricted to specific
// states. A soft delete (status: 'left'), not an actual doc delete, so their
// past answers/scores stay intact for anything already computed (results
// tables, CSV export) — they just stop counting going forward: excluded
// from participantCount, the live "X of Y answered" tally, and the
// standings/leaderboard the next time either is recomputed. The participant
// themselves gets kicked to a "removed" screen (see lib/quizFirestore.js's
// optional self-participant listener) rather than being silently forgotten
// while still sitting in the quiz.
async function removeParticipant(p) {
  const { id: quizId, ref: quizRef } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);
  if (!p.participantId) throw new Error('participantId required');

  const participantRef = quizRef.collection('participants').doc(p.participantId);
  await db.runTransaction(async (txn) => {
    const snap = await txn.get(participantRef);
    if (!snap.exists) throw new Error('Participant not found.');
    if (snap.data().status === 'left') return; // already removed — no-op, not an error
    txn.update(participantRef, { status: 'left' });
    txn.update(quizRef, { participantCount: FieldValue.increment(-1) });
  });

  return { ok: true };
}

async function startQuiz(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);
  if (quizData.status !== 'lobby') throw new Error('Quiz is not in lobby (status: ' + quizData.status + ')');

  const qSnap = await quizRef.collection('questions').doc('1').get();
  if (!qSnap.exists) throw new Error('Quiz has no questions.');

  const startedAt = nowIso();
  const currentQuestion = { ...publicQuestion(qSnap.data(), quizData), startedAt };

  await quizRef.update({
    status: 'live',
    currentQuestionIndex: 0,
    currentQuestionStartedAt: startedAt,
    currentQuestion,
    answeredCount: 0,
    reveal: null,
  });

  return { ok: true };
}

// Advances to the next question (or ends the quiz if this was the last
// one). Deliberately does NOT re-broadcast the reveal/standings itself —
// that's a separate host action (see revealAnswer), paced entirely by the
// host's own two clicks — see OnlineQuizHost.js's "Reveal Answers Now" /
// "Next Question" buttons.
async function nextQuestion(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);
  if (quizData.status !== 'live') throw new Error('Quiz is not live.');

  const currentIdx = Number(quizData.currentQuestionIndex);
  const nextIdx = currentIdx + 1;
  const qSnap = await quizRef.collection('questions').doc(String(nextIdx + 1)).get();

  if (!qSnap.exists) {
    return endQuiz(p); // no more questions — auto-end
  }

  const startedAt = nowIso();
  const currentQuestion = { ...publicQuestion(qSnap.data(), quizData), startedAt };

  await quizRef.update({
    currentQuestionIndex: nextIdx,
    currentQuestionStartedAt: startedAt,
    currentQuestion,
    answeredCount: 0,
    reveal: null,
  });

  return { ok: true, qNum: nextIdx + 1 };
}

// Lets the host reveal the answer breakdown for the CURRENT question
// without advancing — supports a "show results, then next" two-step flow.
async function revealAnswer(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);

  const idx = Number(quizData.currentQuestionIndex);
  if (idx < 0) throw new Error('No question is currently active.');
  await broadcastQuestionEnded(quizId, quizRef, idx + 1);
  return { ok: true };
}

async function broadcastQuestionEnded(quizId, quizRef, qNum) {
  const qSnap = await quizRef.collection('questions').doc(String(qNum)).get();
  if (!qSnap.exists) return;
  const q = qSnap.data();

  const [answersSnap, participantsSnap] = await Promise.all([
    quizRef.collection('answers').where('qNum', '==', qNum).get(),
    quizRef.collection('participants').get(),
  ]);
  const answers = answersSnap.docs.map(d => d.data());
  // Excludes self-paced takers — this feeds the "no answer" bucket for THIS
  // live round (participantCount minus who answered), and solo players
  // aren't on this round at all, live or otherwise.
  const participantCount = participantsSnap.docs.filter(d => d.data().status !== 'left' && !isSolo(d.data())).length;

  // Each participant may have selected more than one letter (multi-select),
  // so a single answer doc can contribute to more than one bucket here.
  const counts = { A: 0, B: 0, C: 0, D: 0 };
  let correctCount = 0;
  answers.forEach(a => {
    String(a.selectedAnswer || '').split(',').forEach(letter => {
      const l = letter.trim().toUpperCase();
      if (counts[l] !== undefined) counts[l]++;
    });
    if (a.isCorrect === true) correctCount++;
  });
  const incorrectCount = answers.length - correctCount; // among those who answered
  const noAnswerCount = Math.max(0, participantCount - answers.length); // timed out with nothing submitted

  const standings = await computeStandings(quizRef, participantsSnap);

  await quizRef.update({
    reveal: {
      qNum,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || '',
      answerCounts: counts,
      correctCount,
      incorrectCount: incorrectCount + noAnswerCount, // no-answer counts as incorrect, same rule as final scoring
      standings,
    },
  });
}

async function submitAnswer(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  if (quizData.status !== 'live') throw new Error('Quiz is not live.');
  if (!p.participantId) throw new Error('participantId required');

  const qNum = Number(quizData.currentQuestionIndex) + 1;
  if (Number(p.qNum) !== qNum) throw new Error('Answer submitted for wrong/expired question.');

  const qSnap = await quizRef.collection('questions').doc(String(qNum)).get();
  if (!qSnap.exists) throw new Error('Question not found.');
  const question = qSnap.data();

  const timeLimitSec = Number(question.timeLimitSec) || Number(quizData.defaultTimeLimitSec) || 20;
  const startedAtMs = Date.parse(quizData.currentQuestionStartedAt);
  const answeredAtMs = Date.now();
  let responseDurationMs = answeredAtMs - startedAtMs;
  responseDurationMs = Math.max(0, Math.min(responseDurationMs, timeLimitSec * 1000));
  const isLate = (answeredAtMs - startedAtMs) > timeLimitSec * 1000;

  const isCorrect = normalizeAnswer(p.selectedAnswer) !== '' &&
    normalizeAnswer(p.selectedAnswer) === normalizeAnswer(question.correctAnswer);
  const pointsEarned = isLate ? 0 : computeScore(isCorrect, responseDurationMs, timeLimitSec, question, quizData);

  // The doc ID (participantId_qNum) IS the duplicate-submit guard — a
  // transaction here makes "does it already exist" and "write it" atomic,
  // which is actually a stronger guarantee than the original Sheets-based
  // check had.
  //
  // Also maintains running totals (score/correct/responseMs/answered count)
  // directly on the participant doc — see the big comment above
  // computeStandings for why: without these, showing "standings so far"
  // after every question meant re-reading every answer ever submitted, an
  // O(questions²) cost that was the real driver of a Sept 2026 read-quota
  // incident. `.set(..., {merge:true})` rather than `.update()` so this
  // still works even if a participant doc were ever missing these fields.
  const answerRef = quizRef.collection('answers').doc(`${p.participantId}_${qNum}`);
  const participantRef = quizRef.collection('participants').doc(p.participantId);
  await db.runTransaction(async (txn) => {
    const existing = await txn.get(answerRef);
    if (existing.exists) throw new Error('Already answered this question.');
    txn.set(answerRef, {
      participantId: p.participantId,
      qNum,
      selectedAnswer: p.selectedAnswer,
      isCorrect,
      answeredAt: nowIso(),
      responseDurationMs,
      pointsEarned,
    });
    txn.update(quizRef, { answeredCount: FieldValue.increment(1) });
    txn.set(participantRef, {
      runningScore: FieldValue.increment(pointsEarned),
      runningCorrectCount: FieldValue.increment(isCorrect ? 1 : 0),
      runningAnsweredCount: FieldValue.increment(1),
      runningResponseMsSum: FieldValue.increment(responseDurationMs),
    }, { merge: true });
  });

  // Personal feedback goes back in the direct HTTP response, not the
  // realtime channel — only the answering participant should see whether
  // THEY were right; the Firestore doc stays aggregate-only (answeredCount),
  // same rule the old Pusher-based setup followed.
  return { ok: true, isCorrect, pointsEarned };
}

// Resets a paused-or-ended quiz back to a fresh lobby so it can be run again
// from Question 1 — for a re-run with a new group, or a redo with the same
// one. Deliberately keeps the participant roster (so already-joined devices
// don't need to re-enter the join code) and the question bank untouched —
// only wipes the THINGS THAT WERE PRODUCED BY RUNNING IT: every submitted
// answer, the running/final leaderboard, and the quiz's own progress
// pointers (currentQuestionIndex, reveal, etc). Deliberately only allowed
// from 'paused' or 'ended' — never mid-'live' — so a reset can't be fired
// out from under a question that's actively counting down on a projector.
async function resetQuiz(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);

  if (quizData.status !== 'paused' && quizData.status !== 'ended') {
    throw new Error('Quiz can only be reset while paused or ended (it\'s currently ' + quizData.status + ').');
  }

  const [answersSnap, participantsSnap] = await Promise.all([
    quizRef.collection('answers').get(),
    quizRef.collection('participants').get(),
  ]);
  const batch = db.batch();
  answersSnap.docs.forEach(d => batch.delete(d.ref));
  // Every answer is about to be wiped, so any self-paced participant's
  // progress pointer needs to go back to Question 1 too — otherwise they'd
  // be left "on Question 5" with none of questions 1–5's answers actually
  // existing anymore. Live participants don't have these fields at all, so
  // this only ever touches solo docs.
  participantsSnap.docs.forEach(d => {
    if (isSolo(d.data())) {
      batch.update(d.ref, { soloQuestionIndex: 0, soloStartedAt: nowIso() });
    }
  });
  batch.update(quizRef, {
    status: 'lobby',
    currentQuestionIndex: -1,
    currentQuestionStartedAt: null,
    currentQuestion: null,
    pausedAt: null,
    answeredCount: 0,
    reveal: null,
    leaderboard: null,
  });
  await batch.commit();

  return { ok: true };
}


async function pauseQuiz(p) {
  const { id: quizId, ref: quizRef } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);
  // Remember the moment we paused — resumeQuiz uses this to shift the
  // question's clock forward by exactly however long the pause lasted, so
  // the countdown truly freezes and continues rather than resetting.
  await quizRef.update({ status: 'paused', pausedAt: nowIso() });
  return { ok: true };
}

async function resumeQuiz(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);

  // Shift "currentQuestionStartedAt" forward by exactly how long the pause
  // lasted. Time that elapsed BEFORE the pause still counts (no free extra
  // time), but time spent paused doesn't count against the student at all —
  // the deadline moves out by the same amount, so remaining time is
  // preserved precisely.
  let newStartedAt = quizData.currentQuestionStartedAt;
  if (quizData.pausedAt) {
    const pausedDurationMs = Date.now() - Date.parse(quizData.pausedAt);
    newStartedAt = new Date(Date.parse(quizData.currentQuestionStartedAt) + pausedDurationMs).toISOString();
  }

  const idx = Number(quizData.currentQuestionIndex);
  const qSnap = await quizRef.collection('questions').doc(String(idx + 1)).get();
  const timeLimitSec = qSnap.exists
    ? (Number(qSnap.data().timeLimitSec) || Number(quizData.defaultTimeLimitSec) || 20)
    : (Number(quizData.defaultTimeLimitSec) || 20);

  // Broadcast the corrected startedAt + timeLimitSec (embedded in
  // currentQuestion, which is what lib/quizFirestore.js reads for the
  // 'quiz-resumed' payload) so every client recomputes its countdown
  // against the SAME shifted deadline, instead of each device just resuming
  // its own stale local timer.
  await quizRef.update({
    status: 'live',
    currentQuestionStartedAt: newStartedAt,
    pausedAt: null,
    'currentQuestion.startedAt': newStartedAt,
    'currentQuestion.timeLimitSec': timeLimitSec,
  });

  return { ok: true };
}

async function endQuiz(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const secret = await getSecretDoc(quizId);
  assertHost(secret, p.hostCode);

  const idx = Number(quizData.currentQuestionIndex);
  if (idx >= 0) await broadcastQuestionEnded(quizId, quizRef, idx + 1);

  const participantsSnap = await quizRef.collection('participants').get();
  const totalQuestions = Number(quizData.totalQuestions) || 0;

  // Only the LIVE cohort gets scored/frozen here — self-paced participants
  // are deliberately excluded. Ending the quiz closes the live round, but
  // self-paced stays open indefinitely (see the big comment above
  // joinSoloQuiz), so there's no single moment where "final" self-paced
  // results could ever be frozen — getResults below recomputes those fresh
  // on every call instead.
  const liveResults = await Promise.all(participantsSnap.docs
    .filter(pDoc => pDoc.data().status !== 'left' && !isSolo(pDoc.data()))
    .map(async (pDoc) => {
      const participant = pDoc.data();
      const agg = await participantAggregate(quizRef, pDoc);
      const avgResponseMs = agg.answeredCount ? Math.round(agg.responseMsSum / agg.answeredCount) : 0;
      return {
        participantId: pDoc.id,
        // Matches what OnlineQuizHost.js's Final Results screen and CSV
        // export actually read (r.name / r.rank) — same shape getResults
        // below returns.
        name: participant.name,
        totalScore: agg.totalScore,
        // Counted against the total question count, not just answered ones —
        // a skipped/timed-out question is still an incorrect, not invisible.
        correctAnswers: agg.correctCount,
        incorrectAnswers: Math.max(0, totalQuestions - agg.correctCount),
        avgResponseMs,
        mode: 'live',
      };
    }));

  liveResults.sort((a, b) => b.totalScore - a.totalScore || a.avgResponseMs - b.avgResponseMs);
  liveResults.forEach((r, i) => { r.rank = i + 1; });

  await quizRef.update({ status: 'ended', leaderboard: liveResults });

  // Returned merged with the current self-paced standings so whoever's
  // watching live right when the host ends it sees the complete picture
  // immediately, not just the live half — matches what getResults returns.
  const soloResults = await computeSoloLeaderboard(quizRef, totalQuestions);
  return { ok: true, leaderboard: liveResults.concat(soloResults) };
}

// Lists every quiz created by a given host — used by the teacher-facing
// "Online Quizzes" panel (Parent/Teacher Portal) to show "my quizzes"
// without exposing anyone else's.
async function getMyQuizzes(p) {
  if (!p.hostEmail) throw new Error('hostEmail required');
  const hostEmailLower = String(p.hostEmail).trim().toLowerCase();

  const secretsSnap = await db.collection('quizSecrets').where('hostEmailLower', '==', hostEmailLower).get();
  const quizIds = secretsSnap.docs.map(d => d.id);
  const secretsById = Object.fromEntries(secretsSnap.docs.map(d => [d.id, d.data()]));

  if (!quizIds.length) return { quizzes: [] };

  const quizDocs = await Promise.all(quizIds.map(id => db.collection('quizzes').doc(id).get()));
  const quizzes = quizDocs
    .filter(snap => snap.exists)
    .map(snap => {
      const data = snap.data();
      return {
        quizId: data.quizId,
        title: data.title,
        description: data.description,
        status: data.status,
        hostCode: secretsById[snap.id]?.hostCode,
        createdAt: data.createdAt,
      };
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))); // newest first

  return { quizzes };
}

// Returns the FULL current report — the live cohort's one-time frozen
// result (empty until the host presses "End Quiz") concatenated with a
// freshly recomputed self-paced leaderboard (see computeSoloLeaderboard).
// Called with no host code required — anyone with the join link can check
// it, live or self-paced, at any time, including long after the live
// session ended. Every call recomputes the self-paced half from scratch, so
// this genuinely is "the latest rankings" each time it's fetched.
async function getResults(p) {
  const { ref: quizRef, data } = await getQuizDoc(p.quizId);
  const liveLeaderboard = data.leaderboard || [];
  const totalQuestions = Number(data.totalQuestions) || 0;
  const soloLeaderboard = await computeSoloLeaderboard(quizRef, totalQuestions);
  return { leaderboard: liveLeaderboard.concat(soloLeaderboard) };
}

// ── Self-paced ("take it later") mode ───────────────────────────────────
// Lets someone who missed the live session join the SAME quiz and move
// through it entirely on their own: they get Question 1 the instant they
// join, click "Next" themselves instead of waiting on the host, and see
// their own independent per-question countdown (their own soloStartedAt,
// not the shared currentQuestionStartedAt). Nothing here touches the live
// quiz doc's currentQuestion/currentQuestionIndex — those stay 100% about
// the host-driven live round — so this never interferes with (or gets
// interfered with by) whatever's happening live.
//
// The quiz stays open to new self-paced joiners FOREVER — including well
// after the host has pressed "End Quiz". That's the entire point of this
// mode: someone who missed the live session should be able to click the
// same link days later and still take the quiz from Question 1. So unlike
// the rest of this file, none of the functions below ever check
// quizData.status at all.
//
// Because of that, self-paced results can never be "frozen" the way the
// live cohort's are in endQuiz — new solo completions keep happening
// indefinitely. So there IS no stored solo leaderboard: computeSoloLeaderboard
// below recomputes it fresh, from scratch, on every single call. getResults
// merges that fresh computation with the live cohort's one-time frozen
// snapshot every time it's called — see its comment for why that split is
// the right one.

async function joinSoloQuiz(p) {
  const { id: quizId, ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  if (!p.name) throw new Error('name required');

  const qSnap = await quizRef.collection('questions').doc('1').get();
  if (!qSnap.exists) throw new Error('This quiz has no questions yet.');

  const startedAt = nowIso();
  const participantRef = quizRef.collection('participants').doc();
  await participantRef.set({
    name: String(p.name).trim(),
    nameLower: String(p.name).trim().toLowerCase(),
    age: p.age || '',
    joinTime: startedAt,
    status: 'active',
    mode: 'solo',
    soloQuestionIndex: 0,
    soloStartedAt: startedAt,
  });
  // Deliberately does NOT increment participantCount — that field drives
  // the host's live headcount/lobby screen, which self-paced takers aren't
  // part of. Tracked separately below so the host still has visibility.
  await quizRef.update({ soloParticipantCount: FieldValue.increment(1) });

  return {
    ok: true,
    participantId: participantRef.id,
    quizId,
    title: quizData.title,
    question: { ...publicQuestion(qSnap.data(), quizData), startedAt, serverNow: nowIso() },
  };
}

// Re-fetches whatever a self-paced participant should currently be looking
// at — the solo equivalent of getQuizState, used on page reload/reconnect
// (see the client's "Restore identity on reload" effect).
async function getSoloState(p) {
  const { ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const pSnap = await quizRef.collection('participants').doc(p.participantId).get();
  if (!pSnap.exists) throw new Error('Participant not found.');
  const participant = pSnap.data();
  if (!isSolo(participant)) throw new Error('Not a self-paced participant.');

  const totalQuestions = Number(quizData.totalQuestions) || 0;
  const idx = Number(participant.soloQuestionIndex);
  const qSnap = idx < totalQuestions
    ? await quizRef.collection('questions').doc(String(idx + 1)).get()
    : null;

  if (!qSnap || !qSnap.exists) {
    const { summary, leaderboard } = await soloCompletionPayload(quizRef, quizData, p.participantId, participant);
    return { ok: true, completed: true, summary, leaderboard };
  }

  // If this question was already answered (they answered, then reloaded or
  // reopened the tab before pressing Next), say so and hand back the saved
  // result — the player then shows the feedback screen + Next button rather
  // than restarting an expired countdown that would auto-submit a second time.
  const answerSnap = await quizRef.collection('answers').doc(`${p.participantId}_${idx + 1}`).get();
  const answered = answerSnap.exists ? {
    isCorrect: !!answerSnap.data().isCorrect,
    pointsEarned: Number(answerSnap.data().pointsEarned) || 0,
    correctAnswer: qSnap.data().correctAnswer,
    explanation: qSnap.data().explanation || '',
  } : null;

  return {
    ok: true,
    title: quizData.title,
    question: { ...publicQuestion(qSnap.data(), quizData), startedAt: participant.soloStartedAt, serverNow: nowIso() },
    answered,
  };
}

async function submitSoloAnswer(p) {
  const { ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const participantRef = quizRef.collection('participants').doc(p.participantId);
  const pSnap = await participantRef.get();
  if (!pSnap.exists) throw new Error('Participant not found.');
  const participant = pSnap.data();
  if (!isSolo(participant)) throw new Error('Not a self-paced participant.');

  const qNum = Number(participant.soloQuestionIndex) + 1;
  if (Number(p.qNum) !== qNum) throw new Error('Answer submitted for wrong/expired question.');

  const qSnap = await quizRef.collection('questions').doc(String(qNum)).get();
  if (!qSnap.exists) throw new Error('Question not found.');
  const question = qSnap.data();

  const timeLimitSec = Number(question.timeLimitSec) || Number(quizData.defaultTimeLimitSec) || 20;
  const startedAtMs = Date.parse(participant.soloStartedAt);
  const answeredAtMs = Date.now();
  let responseDurationMs = answeredAtMs - startedAtMs;
  responseDurationMs = Math.max(0, Math.min(responseDurationMs, timeLimitSec * 1000));
  const isLate = (answeredAtMs - startedAtMs) > timeLimitSec * 1000;

  const isCorrect = normalizeAnswer(p.selectedAnswer) !== '' &&
    normalizeAnswer(p.selectedAnswer) === normalizeAnswer(question.correctAnswer);
  const pointsEarned = isLate ? 0 : computeScore(isCorrect, responseDurationMs, timeLimitSec, question, quizData);

  // Same doc-ID-as-guard trick as the live submitAnswer — participantId_qNum
  // makes "already exists" and "write it" atomic inside the transaction.
  // Also maintains the same running totals used on the live side (see the
  // comment in submitAnswer / above computeSoloLeaderboard) — solo's own
  // O(n²) cost was actually worse than live's, since computeSoloLeaderboard
  // re-scans EVERY solo participant's ENTIRE answer history on EVERY single
  // completion, not just once per question.
  const answerRef = quizRef.collection('answers').doc(`${p.participantId}_${qNum}`);
  // A repeat submit for the same question (page reload after answering, a
  // retry, a double-tap) is not an error — it just gets the original result
  // back, so the player lands on the normal feedback screen + Next button
  // instead of an "Already answered" dead end.
  let duplicate = null;
  await db.runTransaction(async (txn) => {
    const existing = await txn.get(answerRef);
    if (existing.exists) { duplicate = existing.data(); return; }
    txn.set(answerRef, {
      participantId: p.participantId,
      qNum,
      selectedAnswer: p.selectedAnswer,
      isCorrect,
      answeredAt: nowIso(),
      responseDurationMs,
      pointsEarned,
    });
    txn.set(participantRef, {
      runningScore: FieldValue.increment(pointsEarned),
      runningCorrectCount: FieldValue.increment(isCorrect ? 1 : 0),
      runningAnsweredCount: FieldValue.increment(1),
      runningResponseMsSum: FieldValue.increment(responseDurationMs),
    }, { merge: true });
  });

  if (duplicate) {
    return {
      ok: true,
      isCorrect: !!duplicate.isCorrect,
      pointsEarned: Number(duplicate.pointsEarned) || 0,
      correctAnswer: question.correctAnswer,
      explanation: question.explanation || '',
      alreadyAnswered: true,
    };
  }

  // No leaderboard-patching needed here (unlike an earlier version of this
  // function) — solo standings are never frozen in the first place, see
  // computeSoloLeaderboard/getResults below. This answer is simply live the
  // instant the next getResults call runs.

  // Solo mode has no host to press "Reveal Answer" — so unlike the live
  // path (where correctAnswer/explanation only go out via
  // revealAnswer/broadcastQuestionEnded), they're sent back right here,
  // immediately after each answer, since this IS the reveal for self-paced.
  return {
    ok: true,
    isCorrect,
    pointsEarned,
    correctAnswer: question.correctAnswer,
    explanation: question.explanation || '',
  };
}

// Advances a self-paced participant to their next question, or reports
// completion once they've answered every question. No quiz-status check of
// any kind — self-paced never gets cut off by the host ending the live
// quiz; that's the whole point of this mode (see the file-level comment
// above joinSoloQuiz).
async function soloNextQuestion(p) {
  const { ref: quizRef, data: quizData } = await getQuizDoc(p.quizId);
  const participantRef = quizRef.collection('participants').doc(p.participantId);
  const pSnap = await participantRef.get();
  if (!pSnap.exists) throw new Error('Participant not found.');
  const participant = pSnap.data();
  if (!isSolo(participant)) throw new Error('Not a self-paced participant.');

  const totalQuestions = Number(quizData.totalQuestions) || 0;
  const nextIdx = Number(participant.soloQuestionIndex) + 1;

  if (nextIdx >= totalQuestions) {
    await participantRef.update({ soloQuestionIndex: totalQuestions });
    const { summary, leaderboard } = await soloCompletionPayload(quizRef, quizData, p.participantId, participant);
    return { ok: true, completed: true, summary, leaderboard };
  }

  const qSnap = await quizRef.collection('questions').doc(String(nextIdx + 1)).get();
  const startedAt = nowIso();
  await participantRef.update({ soloQuestionIndex: nextIdx, soloStartedAt: startedAt });

  return { ok: true, question: { ...publicQuestion(qSnap.data(), quizData), startedAt, serverNow: nowIso() } };
}

// Bundles a just-finished solo participant's own score together with the
// CURRENT self-paced standings — so their "you're done!" screen can show
// "here's how you rank among everyone who's taken this so far" immediately,
// without a second round trip. Reused by getSoloState's completed branch
// (reload-after-finishing) for the exact same reason.
async function soloCompletionPayload(quizRef, quizData, participantId, participant) {
  const totalQuestions = Number(quizData.totalQuestions) || 0;
  // `participant` here was read at the top of soloNextQuestion, strictly
  // after the last submitSoloAnswer for this attempt already committed —
  // so its running totals are already final. Falls back to a scoped
  // per-participant answers read only for a pre-migration doc missing
  // those fields (see participantAggregate's own comment for why).
  // Answers are always read now (at most one small query per finished
  // attempt): they drive the "questions to revisit" review. The running
  // totals on the participant doc are still the source of truth for scores.
  const [answersSnap, questionsSnap] = await Promise.all([
    quizRef.collection('answers').where('participantId', '==', participantId).get(),
    quizRef.collection('questions').get(),
  ]);
  const answers = answersSnap.docs.map(d => d.data());
  let totalScore, correct, answeredCount;
  if (typeof participant.runningAnsweredCount === 'number') {
    totalScore = Number(participant.runningScore) || 0;
    correct = Number(participant.runningCorrectCount) || 0;
    answeredCount = participant.runningAnsweredCount;
  } else {
    correct = answers.filter(a => a.isCorrect === true).length;
    totalScore = answers.reduce((sum, a) => sum + (Number(a.pointsEarned) || 0), 0);
    answeredCount = answers.length;
  }

  // Every question this attempt got wrong, in quiz order, with what the
  // person picked and the right answer — safe to send now that the attempt is over.
  const questionByNum = {};
  questionsSnap.forEach(d => { const qd = d.data(); questionByNum[Number(qd.qNum) || Number(d.id)] = qd; });
  const review = answers
    .filter(a => a.isCorrect !== true)
    .sort((a, b) => Number(a.qNum) - Number(b.qNum))
    .map(a => {
      const qd = questionByNum[Number(a.qNum)] || {};
      return {
        qNum: Number(a.qNum),
        questionText: qd.questionText || '',
        options: { A: qd.optionA || '', B: qd.optionB || '', C: qd.optionC || '', D: qd.optionD || '' },
        yourAnswer: String(a.selectedAnswer || ''),
        correctAnswer: normalizeAnswer(qd.correctAnswer),
        explanation: qd.explanation || '',
      };
    });

  const summary = {
    name: participant.name,
    totalScore,
    correctAnswers: correct,
    incorrectAnswers: Math.max(0, (totalQuestions || answeredCount) - correct),
    questionsAnswered: answeredCount,
    totalQuestions,
    percentage: totalQuestions ? Math.round((correct / totalQuestions) * 100) : 0,
    review,
  };
  const leaderboard = await computeSoloLeaderboard(quizRef, totalQuestions);
  return { summary, leaderboard };
}

// Computes the self-paced leaderboard from every finished participant's own
// running totals — there's no stored/frozen version of this, unlike the
// live cohort's leaderboard field (see endQuiz). Self-paced participants can
// finish at any time, indefinitely, so "the" self-paced ranking is only
// ever "as of right now" — every call here IS the report updating "as and
// when anyone else takes the test".
//
// This used to ALSO re-read every answer ever submitted by anyone, on every
// single call — and because it's called on every solo completion (not just
// once per question, like the live side), this was actually the worse of
// the two O(n²) costs behind the Sept 2026 read-quota incident: 34 people
// finishing one quiz meant 34 full re-scans of an answers collection that
// kept growing underneath them. Now it only reads `participants` — no
// `answers` read at all for anyone with running totals — via the same
// participantAggregate() helper computeStandings uses.
//
// No login means a student just retypes their name each attempt, so
// self-paced replays (allowed by design — see the file-level comment
// above joinSoloQuiz) show up as several separate participant docs for
// the same person. Collapse those down to that name's single best
// attempt before ranking, same tie-break used everywhere else in this
// file: higher score wins, ties go to whoever answered faster on
// average. Matching (and kept in sync with) dedupeBestPerName in
// pages/api/quiz-leaderboard.js, which does the same thing for the
// cross-quiz leaderboard.
function dedupeBestPerName(rows) {
  const bestByName = {};
  rows.forEach(r => {
    const key = String(r.name || '').trim().toLowerCase();
    const existing = bestByName[key];
    if (!existing) { bestByName[key] = r; return; }
    const better = r.totalScore > existing.totalScore ||
      (r.totalScore === existing.totalScore && (r.avgResponseMs ?? Infinity) < (existing.avgResponseMs ?? Infinity));
    if (better) bestByName[key] = r;
  });
  return Object.values(bestByName);
}

// Only counts participants who've actually FINISHED (soloQuestionIndex >=
// totalQuestions) — someone three questions into their own attempt
// shouldn't show up mid-list with an inflated partial score.
async function computeSoloLeaderboard(quizRef, totalQuestions) {
  const participantsSnap = await quizRef.collection('participants').get();

  const finished = participantsSnap.docs.filter(pDoc =>
    pDoc.data().status !== 'left' && isSolo(pDoc.data()) &&
    Number(pDoc.data().soloQuestionIndex) >= totalQuestions
  );

  const rows = await Promise.all(finished.map(async (pDoc) => {
    const participant = pDoc.data();
    const agg = await participantAggregate(quizRef, pDoc);
    const avgResponseMs = agg.answeredCount ? Math.round(agg.responseMsSum / agg.answeredCount) : 0;
    return {
      participantId: pDoc.id,
      name: participant.name,
      totalScore: agg.totalScore,
      correctAnswers: agg.correctCount,
      incorrectAnswers: Math.max(0, totalQuestions - agg.correctCount),
      avgResponseMs,
      mode: 'solo',
    };
  }));

  // Retaking (mainly self-paced, which allows replays) used to leave every
  // attempt in the results/leaderboard screens under the same name — keep
  // only each person's best attempt here, so it's true everywhere this
  // function is used: getResults (public results page), endQuiz's returned
  // solo half, and soloCompletionPayload (the "you're done!" screen +
  // getSoloState's completed branch).
  const deduped = dedupeBestPerName(rows);

  deduped.sort((a, b) => b.totalScore - a.totalScore || a.avgResponseMs - b.avgResponseMs);
  deduped.forEach((r, i) => { r.rank = i + 1; });
  return deduped;
}

