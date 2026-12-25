// pages/api/quiz-upload.js
//
// A small, locked-down door for the Subject Content Manager (the Universal Uploader) to create quizzes
// and add their questions. It does NOT change pages/api/quiz.js: it checks who is calling, allows only three
// actions, and then hands the request to the same handler the portal already uses, so createQuiz and
// addQuestions validate exactly as before.
//
// Set these two environment variables on the Parents portal (Vercel > Settings > Environment Variables), then redeploy:
//   QUIZ_UPLOADER_ORIGINS   the address(es) the uploader page is opened from, comma separated, no path and no
//                           trailing slash, e.g.  https://my-uploader.vercel.app
//   QUIZ_UPLOAD_KEY         the upload password typed in the uploader's Settings

import crypto from 'crypto';
import quizHandler from '../quiz';

const ALLOWED_ACTIONS = new Set(['createQuiz', 'addQuestions', 'getMyQuizzes']);

function allowedOrigins() {
  return (process.env.QUIZ_UPLOADER_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function sameKey(given, expected) {
  const a = Buffer.from(String(given || ''));
  const b = Buffer.from(String(expected || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  const origin = String(req.headers.origin || '').replace(/\/+$/, '');
  const originOk = !!origin && (allowedOrigins().includes(origin) || origin.replace(/^https?:\/\//, '') === req.headers.host);

  if (originOk) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-upload-key');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!originOk) return res.status(403).json({ error: 'This address is not allowed to upload quizzes. Add it to QUIZ_UPLOADER_ORIGINS on the Parents portal.' });

  const key = process.env.QUIZ_UPLOAD_KEY;
  if (!key) return res.status(500).json({ error: 'QUIZ_UPLOAD_KEY is not set on the Parents portal.' });
  if (!sameKey(req.headers['x-upload-key'], key)) return res.status(401).json({ error: 'Wrong upload password.' });

  const action = req.body && req.body.action;
  if (!ALLOWED_ACTIONS.has(action)) return res.status(400).json({ error: 'That action is not available through the uploader.' });

  return quizHandler(req, res);
}
