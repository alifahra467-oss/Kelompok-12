import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth as FirebaseAdminAuth } from 'firebase-admin/auth';
import {
  ULUMUL_QURAN_QUESTIONS,
  getPublicUlumulQuranQuestions,
} from './src/lib/ulumulQuranQuestions.ts';
import {
  createDefaultNadiaQuizDeck,
  sanitizeNadiaQuizDeck,
  type NadiaQuizDeck,
} from './src/lib/nadiaQuizData.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_ADMIN_EMAIL = 'alifahra467@gmail.com';

function resolveIdentitySecret(): string {
  if (process.env.ARENA_IDENTITY_SECRET && process.env.ARENA_IDENTITY_SECRET.length >= 16) {
    return process.env.ARENA_IDENTITY_SECRET;
  }
  return crypto.randomBytes(32).toString('hex');
}

const IDENTITY_SECRET = resolveIdentitySecret();

function initFirebaseAdminAuth(): FirebaseAdminAuth | null {
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    const projectId = typeof raw?.projectId === 'string' ? raw.projectId.trim() : '';
    if (!projectId || projectId === 'remixed-project-id') return null;
    const adminApp = getApps().length ? getApp() : initializeApp({ projectId });
    return getAuth(adminApp);
  } catch {
    return null;
  }
}

const adminAuth = initFirebaseAdminAuth();

function signStudentIdentity(sessionId: string, participantId: string, proofHash: string): string {
  return crypto
    .createHmac('sha256', IDENTITY_SECRET)
    .update(`${sessionId}:${participantId}:${proofHash}`)
    .digest('hex');
}

function extractBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const legacyHeader = req.headers['x-admin-unlock-token'];
  if (typeof legacyHeader === 'string' && legacyHeader.trim().length > 0) {
    return legacyHeader.trim();
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const verifyAllowedAdminIdToken = async (
    token: string | null
  ): Promise<{ ok: true; email: string } | { ok: false; email?: string }> => {
    if (!token || !adminAuth) return { ok: false };
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
      if (decoded.email_verified === true && email === ALLOWED_ADMIN_EMAIL) {
        return { ok: true, email };
      }
      return { ok: false, email: email || undefined };
    } catch {
      return { ok: false };
    }
  };

  const requireAdminAuth: express.RequestHandler = async (req, res, next) => {
    const token = extractBearerToken(req);
    const result = await verifyAllowedAdminIdToken(token);
    if (!result.ok) {
      res.status(403).json({
        error: `Akses khusus Admin. Hanya akun Google ${ALLOWED_ADMIN_EMAIL} yang diizinkan masuk.`,
      });
      return;
    }
    next();
  };

  const BOOT_ID = crypto.randomBytes(6).toString('hex');
  let cachedProdVersion: string | null = null;
  const getAppBuildVersion = (): string => {
    if (process.env.NODE_ENV === 'production') {
      if (cachedProdVersion) return cachedProdVersion;
      try {
        const distIndex = path.join(__dirname, 'dist', 'index.html');
        if (fs.existsSync(distIndex)) {
          const content = fs.readFileSync(distIndex, 'utf8');
          cachedProdVersion = crypto.createHash('sha256').update(content).digest('hex').slice(0, 12);
          return cachedProdVersion;
        }
      } catch {
        // Fallback to boot id
      }
      cachedProdVersion = BOOT_ID;
      return cachedProdVersion;
    }

    try {
      const watchPaths = [
        path.join(__dirname, 'index.html'),
        path.join(__dirname, 'src', 'App.tsx'),
        path.join(__dirname, 'src', 'pages', 'HomePage.tsx'),
        path.join(__dirname, 'src', 'pages', 'QuizPlayPage.tsx'),
        path.join(__dirname, 'src', 'pages', 'AdminPage.tsx'),
        path.join(__dirname, 'src', 'pages', 'QuizEditorPage.tsx'),
        path.join(__dirname, 'src', 'lib', 'nadiaQuizData.ts'),
        path.join(__dirname, 'server.ts'),
      ];
      let maxMtime = 0;
      for (const p of watchPaths) {
        if (fs.existsSync(p)) {
          const mtime = Math.floor(fs.statSync(p).mtimeMs);
          if (mtime > maxMtime) maxMtime = mtime;
        }
      }
      return `dev_${BOOT_ID}_${maxMtime}`;
    } catch {
      return `dev_${BOOT_ID}`;
    }
  };

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'ok', appVersion: getAppBuildVersion(), serverTimeMs: Date.now() });
  });

  app.get('/api/time', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ serverTimeMs: Date.now() });
  });

  app.post('/api/student/mint-identity', (req, res) => {
    const { sessionId, displayName, teamId } = req.body ?? {};
    if (
      typeof sessionId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(sessionId) ||
      typeof displayName !== 'string' ||
      displayName.trim().length < 2 ||
      displayName.trim().length > 60 ||
      typeof teamId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(teamId)
    ) {
      res.status(400).json({ error: 'Data identitas peserta tidak valid.' });
      return;
    }

    const participantId = `p_${crypto.randomBytes(10).toString('hex')}`;
    const authProof = crypto.randomBytes(24).toString('hex');
    const proofHash = crypto.createHash('sha256').update(authProof, 'utf8').digest('hex');
    const identitySignature = signStudentIdentity(sessionId, participantId, proofHash);

    res.json({
      participantId,
      authProof,
      proofHash,
      identitySignature,
      issuedAtMs: Date.now(),
    });
  });

  app.post('/api/student/verify-identity', (req, res) => {
    const { sessionId, participantId, authProof, identitySignature } = req.body ?? {};
    if (
      typeof sessionId !== 'string' ||
      typeof participantId !== 'string' ||
      typeof authProof !== 'string' ||
      typeof identitySignature !== 'string'
    ) {
      res.status(400).json({ valid: false });
      return;
    }

    const proofHash = crypto.createHash('sha256').update(authProof, 'utf8').digest('hex');
    const expected = signStudentIdentity(sessionId, participantId, proofHash);
    const sigBuf = Buffer.from(identitySignature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');

    const valid = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
    res.json({ valid, proofHash: valid ? proofHash : null });
  });

  app.post('/api/student/bridge-identity', (req, res) => {
    const { fromSessionId, toSessionId, participantId, authProof, identitySignature } = req.body ?? {};
    if (
      typeof fromSessionId !== 'string' ||
      typeof toSessionId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(toSessionId) ||
      typeof participantId !== 'string' ||
      typeof authProof !== 'string' ||
      typeof identitySignature !== 'string'
    ) {
      res.status(400).json({ error: 'Parameter jembatan identitas tidak valid.' });
      return;
    }

    const proofHash = crypto.createHash('sha256').update(authProof, 'utf8').digest('hex');
    const expected = signStudentIdentity(fromSessionId, participantId, proofHash);
    const sigBuf = Buffer.from(identitySignature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(403).json({ error: 'Identitas tidak terverifikasi.' });
      return;
    }

    const nextSignature = signStudentIdentity(toSessionId, participantId, proofHash);
    res.json({
      participantId,
      authProof,
      proofHash,
      identitySignature: nextSignature,
    });
  });

  app.post('/api/admin/verify-google', async (req, res) => {
    const bearer = extractBearerToken(req);
    const bodyToken = typeof req.body?.idToken === 'string' ? req.body.idToken : null;
    const token = bearer || bodyToken;

    if (!adminAuth) {
      res.status(503).json({
        authorized: false,
        error: 'Layanan autentikasi Google Admin belum siap.',
      });
      return;
    }

    const result = await verifyAllowedAdminIdToken(token);
    if (!result.ok) {
      res.status(403).json({
        authorized: false,
        email: result.email ?? null,
        error: result.email
          ? `Akses ditolak untuk ${result.email}. Hanya akun Google ${ALLOWED_ADMIN_EMAIL} yang boleh masuk sebagai Admin.`
          : `Sesi Google tidak valid atau belum terverifikasi. Masuk dengan akun ${ALLOWED_ADMIN_EMAIL}.`,
      });
      return;
    }

    res.json({
      authorized: true,
      email: result.email,
    });
  });

  // Self-paced 15-question Ulumul Qur'an Multiple-Choice Quiz
  // Correct answers & explanations remain hidden until all 15 questions are submitted.
  interface StoredQuizAttempt {
    attemptId: string;
    studentName: string;
    studentNim: string;
    totalCorrect: number;
    totalQuestions: number;
    percentage: number;
    topicSummary: Array<{
      topicName: string;
      correct: number;
      total: number;
    }>;
    submittedAtMs: number;
  }

  const attemptsFile = path.join(__dirname, 'data', 'ulumul_quran_attempts.json');
  let quizAttempts: StoredQuizAttempt[] = [];
  try {
    if (fs.existsSync(attemptsFile)) {
      const parsed = JSON.parse(fs.readFileSync(attemptsFile, 'utf8')) as StoredQuizAttempt[];
      if (Array.isArray(parsed)) quizAttempts = parsed;
    }
  } catch {
    quizAttempts = [];
  }

  const persistAttempt = (attempt: StoredQuizAttempt) => {
    quizAttempts = [attempt, ...quizAttempts].slice(0, 500);
    try {
      fs.mkdirSync(path.dirname(attemptsFile), { recursive: true });
      fs.writeFileSync(attemptsFile, JSON.stringify(quizAttempts, null, 2), 'utf8');
    } catch {
      // Non-blocking in ephemeral container filesystems
    }
  };

  app.get('/api/quiz/ulumul-quran/questions', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      title: 'Kuis Pilihan Ganda ‘Ulûmul Qur’ân (4 Bab)',
      totalQuestions: ULUMUL_QURAN_QUESTIONS.length,
      questions: getPublicUlumulQuranQuestions(),
    });
  });

  app.post('/api/quiz/ulumul-quran/submit', (req, res) => {
    const { studentName, studentNim, answers } = req.body ?? {};
    if (
      typeof studentName !== 'string' ||
      studentName.trim().length < 2 ||
      studentName.trim().length > 60
    ) {
      res.status(400).json({ error: 'Masukkan nama lengkap mahasiswi (2–60 karakter).' });
      return;
    }

    const cleanNim = typeof studentNim === 'string' ? studentNim.trim().slice(0, 30) : '';

    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
      res.status(400).json({ error: 'Format jawaban tidak valid.' });
      return;
    }

    const answerMap = answers as Record<string, unknown>;
    const unanswered: number[] = [];

    ULUMUL_QURAN_QUESTIONS.forEach((q, idx) => {
      const chosen = answerMap[q.questionId];
      if (typeof chosen !== 'string' || !q.options?.includes(chosen)) {
        unanswered.push(idx + 1);
      }
    });

    if (unanswered.length > 0) {
      res.status(400).json({
        error: `Harap selesaikan seluruh 15 pertanyaan terlebih dahulu sebelum melihat jawaban akhir. Soal belum terjawab: nomor ${unanswered.join(', ')}.`,
      });
      return;
    }

    let totalCorrect = 0;
    const topicBucket = new Map<string, { topicName: string; correct: number; total: number }>();

    const reviewItems = ULUMUL_QURAN_QUESTIONS.map((q, idx) => {
      const selectedOption = String(answerMap[q.questionId]);
      const isCorrect = selectedOption === q.correctAnswer;
      if (isCorrect) totalCorrect += 1;

      const bucket = topicBucket.get(q.topicName) ?? {
        topicName: q.topicName,
        correct: 0,
        total: 0,
      };
      bucket.total += 1;
      if (isCorrect) bucket.correct += 1;
      topicBucket.set(q.topicName, bucket);

      return {
        questionId: q.questionId,
        number: idx + 1,
        topicName: q.topicName,
        subtopic: q.subtopic ?? '',
        questionText: q.questionText,
        options: q.options ?? [],
        selectedOption,
        correctAnswer: q.correctAnswer,
        isCorrect,
        explanation: q.explanation ?? '',
        reference: q.reference ?? '',
      };
    });

    const totalQuestions = ULUMUL_QURAN_QUESTIONS.length;
    const percentage = Math.round((totalCorrect / totalQuestions) * 100);
    const submittedAtMs = Date.now();
    const attemptId = `uq_${crypto.randomBytes(6).toString('hex')}`;

    const attemptSummary: StoredQuizAttempt = {
      attemptId,
      studentName: studentName.trim(),
      studentNim: cleanNim,
      totalCorrect,
      totalQuestions,
      percentage,
      topicSummary: Array.from(topicBucket.values()),
      submittedAtMs,
    };

    persistAttempt(attemptSummary);

    res.json({
      ...attemptSummary,
      reviewItems,
    });
  });

  app.get('/api/quiz/ulumul-quran/attempts', requireAdminAuth, (_req, res) => {
    res.json({ attempts: quizAttempts });
  });

  // Student Entry Check-in Registry (Nama Lengkap & NIM — readable exclusively by Admin)
  interface StoredStudentCheckin {
    checkinId: string;
    fullName: string;
    nim: string;
    targetMode: 'KUIS_PG' | 'SESI_KELAS';
    checkedInAtMs: number;
  }

  const checkinsFile = path.join(__dirname, 'data', 'student_checkins.json');
  let studentCheckins: StoredStudentCheckin[] = [];
  try {
    if (fs.existsSync(checkinsFile)) {
      const parsed = JSON.parse(fs.readFileSync(checkinsFile, 'utf8')) as StoredStudentCheckin[];
      if (Array.isArray(parsed)) studentCheckins = parsed;
    }
  } catch {
    studentCheckins = [];
  }

  const persistCheckins = () => {
    try {
      fs.mkdirSync(path.dirname(checkinsFile), { recursive: true });
      fs.writeFileSync(checkinsFile, JSON.stringify(studentCheckins, null, 2), 'utf8');
    } catch {
      // Non-blocking in ephemeral filesystems
    }
  };

  app.post('/api/student/check-in', (req, res) => {
    const { checkinId, fullName, nim, targetMode } = req.body ?? {};
    if (
      typeof fullName !== 'string' ||
      fullName.trim().length < 2 ||
      fullName.trim().length > 60
    ) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    const cleanNim = typeof nim === 'string' ? nim.replace(/\s+/g, '').trim().slice(0, 30) : '';
    if (cleanNim.length < 3) {
      res.status(400).json({ error: 'NIM minimal 3 karakter.' });
      return;
    }
    const validMode: 'KUIS_PG' | 'SESI_KELAS' =
      targetMode === 'SESI_KELAS' ? 'SESI_KELAS' : 'KUIS_PG';

    const cleanId =
      typeof checkinId === 'string' && /^[a-zA-Z0-9_-]{4,128}$/.test(checkinId)
        ? checkinId
        : `chk_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const record: StoredStudentCheckin = {
      checkinId: cleanId,
      fullName: fullName.trim(),
      nim: cleanNim,
      targetMode: validMode,
      checkedInAtMs: Date.now(),
    };

    studentCheckins = [
      record,
      ...studentCheckins.filter((item) => item.checkinId !== cleanId),
    ].slice(0, 1000);
    persistCheckins();

    res.json({ ok: true, checkinId: cleanId });
  });

  app.get('/api/admin/student-checkins', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ checkins: studentCheckins });
  });

  app.delete('/api/admin/student-checkins/:checkinId', requireAdminAuth, (req, res) => {
    const { checkinId } = req.params;
    studentCheckins = studentCheckins.filter((item) => item.checkinId !== checkinId);
    persistCheckins();
    res.json({ ok: true });
  });

  // Kelompok 12 Quizizz Bank + Admin-only Participant Registry & Timer Settings

  const kelompok12QuizFile = path.join(__dirname, 'data', 'kelompok12_quiz.json');
  let kelompok12QuizDeck: NadiaQuizDeck = createDefaultNadiaQuizDeck();
  try {
    if (fs.existsSync(kelompok12QuizFile)) {
      const parsed = JSON.parse(fs.readFileSync(kelompok12QuizFile, 'utf8')) as unknown;
      kelompok12QuizDeck = sanitizeNadiaQuizDeck(parsed);
    }
  } catch {
    kelompok12QuizDeck = createDefaultNadiaQuizDeck();
  }

  const persistKelompok12Quiz = (deck: NadiaQuizDeck) => {
    kelompok12QuizDeck = deck;
    try {
      fs.mkdirSync(path.dirname(kelompok12QuizFile), { recursive: true });
      fs.writeFileSync(kelompok12QuizFile, JSON.stringify(deck, null, 2), 'utf8');
    } catch {
      // Non-blocking in ephemeral container filesystems
    }
  };

  type QuestionOutcome = 'correct' | 'wrong' | 'timeout' | 'pending';

  interface QuestionResultDetail {
    questionId: string;
    outcome: QuestionOutcome;
    responseTimeMs: number | null;
    answeredAtMs: number | null;
  }

  interface StoredParticipantRecord {
    participantId: string;
    name: string;
    avatarId: number;
    questionIds: string[];
    firstQuestionId: string;
    answeredCount: number;
    correctCount: number;
    totalScore: number;
    currentStreak: number;
    bestStreak: number;
    questionOutcomes: QuestionOutcome[];
    questionResults: QuestionResultDetail[];
    accuracy: number;
    status: 'PLAYING' | 'FINISHED';
    startedAtMs: number;
    updatedAtMs: number;
    finishedAtMs: number | null;
    studentTokenHash: string;
  }

  const participantsFile = path.join(__dirname, 'data', 'kelompok12_participants.json');
  let kelompok12Participants: StoredParticipantRecord[] = [];
  try {
    if (fs.existsSync(participantsFile)) {
      const parsed = JSON.parse(fs.readFileSync(participantsFile, 'utf8')) as StoredParticipantRecord[];
      if (Array.isArray(parsed)) kelompok12Participants = parsed;
    }
  } catch {
    kelompok12Participants = [];
  }

  const persistParticipants = () => {
    try {
      fs.mkdirSync(path.dirname(participantsFile), { recursive: true });
      fs.writeFileSync(participantsFile, JSON.stringify(kelompok12Participants, null, 2), 'utf8');
    } catch {
      // Non-blocking in ephemeral container filesystems
    }
  };

  const computeAvatarId = (name: string, indexOffset: number): number => {
    const clean = name.trim().toLowerCase();
    let hash = indexOffset * 7;
    for (let i = 0; i < clean.length; i += 1) {
      hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
    }
    return hash % 12;
  };

  const assignOrderedQuestionsForParticipant = (deck: NadiaQuizDeck): string[] => {
    const allIds = deck.questions.map((q) => q.id);
    const targetCount = Math.min(deck.questionsPerStudent || allIds.length || 15, allIds.length);
    if (targetCount <= 0) return [];
    return allIds.slice(0, targetCount);
  };

  // Versi aplikasi & revisi bank soal untuk auto-update web tanpa perlu hard-refresh
  app.get('/api/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.json({
      appVersion: getAppBuildVersion(),
      deckUpdatedAtMs: kelompok12QuizDeck.updatedAtMs,
      serverTimeMs: Date.now(),
    });
  });

  // Konfigurasi publik non-rahasia untuk layar masuk mahasiswi (jumlah soal & info waktu admin)
  app.get('/api/kelompok12/public-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.json({
      title: kelompok12QuizDeck.title,
      subtitle: kelompok12QuizDeck.subtitle,
      defaultTimeSec: kelompok12QuizDeck.defaultTimeSec,
      timerRule: kelompok12QuizDeck.timerRule,
      questionsPerStudent: Math.min(
        kelompok12QuizDeck.questionsPerStudent || 15,
        kelompok12QuizDeck.questions.length
      ),
      totalBankQuestions: kelompok12QuizDeck.questions.length,
      deckUpdatedAtMs: kelompok12QuizDeck.updatedAtMs,
      appVersion: getAppBuildVersion(),
    });
  });

  // Pendaftaran peserta (nama mahasiswi) -> langsung mendapat avatar Muslimah otomatis & daftar soal berurutan yang sama
  app.post('/api/kelompok12/participants', (req, res) => {
    const { name } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 60) {
      res.status(400).json({ error: 'Masukkan nama lengkap mahasiswi (2–60 karakter).' });
      return;
    }

    const cleanName = name.trim();
    const assignedIds = assignOrderedQuestionsForParticipant(kelompok12QuizDeck);
    const questionMap = new Map(kelompok12QuizDeck.questions.map((q) => [q.id, q]));
    const assignedQuestions = assignedIds
      .map((id) => questionMap.get(id))
      .filter((q): q is NonNullable<typeof q> => Boolean(q));

    const participantId = `mhs_${crypto.randomBytes(6).toString('hex')}`;
    const studentToken = crypto.randomBytes(24).toString('hex');
    const studentTokenHash = crypto.createHash('sha256').update(studentToken, 'utf8').digest('hex');

    // Hindari avatar kembar berurutan jika berbeda nama
    let avatarId = computeAvatarId(cleanName, kelompok12Participants.length);
    if (kelompok12Participants[0] && kelompok12Participants[0].avatarId === avatarId) {
      avatarId = (avatarId + 1) % 12;
    }

    const now = Date.now();
    const record: StoredParticipantRecord = {
      participantId,
      name: cleanName,
      avatarId,
      questionIds: assignedIds,
      firstQuestionId: assignedIds[0] ?? '',
      answeredCount: 0,
      correctCount: 0,
      totalScore: 0,
      currentStreak: 0,
      bestStreak: 0,
      questionOutcomes: assignedIds.map(() => 'pending'),
      questionResults: assignedIds.map((qid) => ({
        questionId: qid,
        outcome: 'pending',
        responseTimeMs: null,
        answeredAtMs: null,
      })),
      accuracy: 0,
      status: 'PLAYING',
      startedAtMs: now,
      updatedAtMs: now,
      finishedAtMs: null,
      studentTokenHash,
    };

    kelompok12Participants = [record, ...kelompok12Participants].slice(0, 500);
    persistParticipants();

    res.json({
      participantId,
      studentToken,
      name: cleanName,
      avatarId,
      questions: assignedQuestions,
      timerRule: kelompok12QuizDeck.timerRule,
      defaultTimeSec: kelompok12QuizDeck.defaultTimeSec,
      title: kelompok12QuizDeck.title,
      subtitle: kelompok12QuizDeck.subtitle,
      deckUpdatedAtMs: kelompok12QuizDeck.updatedAtMs,
      appVersion: getAppBuildVersion(),
    });
  });

  // Sinkronisasi daftar soal & pengaturan terbaru untuk sesi peserta yang sedang terbuka
  app.get('/api/kelompok12/participants/:participantId/sync', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const { participantId } = req.params;
    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';

    const idx = kelompok12Participants.findIndex((p) => p.participantId === participantId);
    if (idx < 0) {
      res.status(404).json({ error: 'Data peserta tidak ditemukan.' });
      return;
    }

    const existing = kelompok12Participants[idx];
    const incomingHash = crypto.createHash('sha256').update(token, 'utf8').digest();
    const storedHash = Buffer.from(existing.studentTokenHash, 'hex');
    if (
      !token ||
      incomingHash.length !== storedHash.length ||
      !crypto.timingSafeEqual(incomingHash, storedHash)
    ) {
      res.status(403).json({ error: 'Token sesi peserta tidak valid.' });
      return;
    }

    const assignedIds = assignOrderedQuestionsForParticipant(kelompok12QuizDeck);
    const questionMap = new Map(kelompok12QuizDeck.questions.map((q) => [q.id, q]));
    const assignedQuestions = assignedIds
      .map((id) => questionMap.get(id))
      .filter((q): q is NonNullable<typeof q> => Boolean(q));

    const prevById = new Map<string, QuestionResultDetail>();
    existing.questionIds.forEach((qid, pos) => {
      const detail = existing.questionResults?.[pos];
      if (detail) {
        prevById.set(qid, detail);
      } else {
        prevById.set(qid, {
          questionId: qid,
          outcome: existing.questionOutcomes?.[pos] ?? 'pending',
          responseTimeMs: null,
          answeredAtMs: null,
        });
      }
    });

    const idsChanged =
      assignedIds.length !== existing.questionIds.length ||
      assignedIds.some((qid, pos) => qid !== existing.questionIds[pos]);

    if (idsChanged) {
      const nextResults: QuestionResultDetail[] = assignedIds.map((qid) => {
        const old = prevById.get(qid);
        return (
          old ?? {
            questionId: qid,
            outcome: 'pending',
            responseTimeMs: null,
            answeredAtMs: null,
          }
        );
      });
      const nextOutcomes: QuestionOutcome[] = nextResults.map((r) => r.outcome);
      const answeredCount = nextOutcomes.filter((o) => o !== 'pending').length;
      const correctCount = nextOutcomes.filter((o) => o === 'correct').length;
      const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

      kelompok12Participants[idx] = {
        ...existing,
        questionIds: assignedIds,
        firstQuestionId: assignedIds[0] ?? '',
        questionOutcomes: nextOutcomes,
        questionResults: nextResults,
        answeredCount,
        correctCount,
        accuracy,
        updatedAtMs: Date.now(),
      };
      persistParticipants();
    }

    res.json({
      questions: assignedQuestions,
      timerRule: kelompok12QuizDeck.timerRule,
      defaultTimeSec: kelompok12QuizDeck.defaultTimeSec,
      title: kelompok12QuizDeck.title,
      subtitle: kelompok12QuizDeck.subtitle,
      deckUpdatedAtMs: kelompok12QuizDeck.updatedAtMs,
      appVersion: getAppBuildVersion(),
    });
  });

  // Sinkronisasi progres skor peserta (dilindungi token milik peserta sendiri)
  app.patch('/api/kelompok12/participants/:participantId', (req, res) => {
    const { participantId } = req.params;
    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';

    const idx = kelompok12Participants.findIndex((p) => p.participantId === participantId);
    if (idx < 0) {
      res.status(404).json({ error: 'Data peserta tidak ditemukan.' });
      return;
    }

    const existing = kelompok12Participants[idx];
    const incomingHash = crypto.createHash('sha256').update(token, 'utf8').digest();
    const storedHash = Buffer.from(existing.studentTokenHash, 'hex');
    if (
      !token ||
      incomingHash.length !== storedHash.length ||
      !crypto.timingSafeEqual(incomingHash, storedHash)
    ) {
      res.status(403).json({ error: 'Token sesi peserta tidak valid.' });
      return;
    }

    const maxQuestions = existing.questionIds.length;
    const answeredCount = Math.min(
      maxQuestions,
      Math.max(0, Math.round(Number(req.body?.answeredCount) || 0))
    );
    const correctCount = Math.min(
      answeredCount,
      Math.max(0, Math.round(Number(req.body?.correctCount) || 0))
    );
    const totalScore = Math.max(0, Math.min(100000, Math.round(Number(req.body?.totalScore) || 0)));
    const currentStreak = Math.min(
      maxQuestions,
      Math.max(0, Math.round(Number(req.body?.currentStreak) || 0))
    );
    const bestStreak = Math.min(
      maxQuestions,
      Math.max(0, Math.round(Number(req.body?.bestStreak) || 0))
    );
    const rawOutcomes = Array.isArray(req.body?.questionOutcomes)
      ? (req.body.questionOutcomes as unknown[])
      : null;
    const sanitizedOutcomes: QuestionOutcome[] = Array.from({ length: maxQuestions }, (_, pos) => {
      const val = rawOutcomes?.[pos];
      if (val === 'correct' || val === 'wrong' || val === 'timeout' || val === 'pending') {
        return val;
      }
      return existing.questionOutcomes?.[pos] ?? 'pending';
    });

    const rawResults = Array.isArray(req.body?.questionResults)
      ? (req.body.questionResults as Array<Record<string, unknown>>)
      : null;
    const nowMs = Date.now();
    const sanitizedResults: QuestionResultDetail[] = existing.questionIds.map((qid, pos) => {
      const outcome = sanitizedOutcomes[pos];
      const prev = existing.questionResults?.[pos];
      if (outcome === 'pending') {
        return {
          questionId: qid,
          outcome: 'pending',
          responseTimeMs: null,
          answeredAtMs: null,
        };
      }
      // Pertahankan catatan waktu jawaban pertama jika sudah tercatat sebelumnya agar tidak berubah
      if (prev && prev.outcome !== 'pending' && prev.answeredAtMs !== null) {
        return {
          questionId: qid,
          outcome: prev.outcome,
          responseTimeMs: prev.responseTimeMs,
          answeredAtMs: prev.answeredAtMs,
        };
      }
      const incoming = rawResults?.[pos];
      const rawRt = Number(incoming?.responseTimeMs);
      const responseTimeMs =
        Number.isFinite(rawRt) && rawRt >= 0
          ? Math.min(3600000, Math.round(rawRt))
          : null;
      const rawAt = Number(incoming?.answeredAtMs);
      const answeredAtMs =
        Number.isFinite(rawAt) && rawAt >= existing.startedAtMs - 5000 && rawAt <= nowMs + 60000
          ? Math.round(rawAt)
          : nowMs;
      return {
        questionId: qid,
        outcome,
        responseTimeMs,
        answeredAtMs,
      };
    });

    const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
    const isFinished = Boolean(req.body?.finished);

    const updated: StoredParticipantRecord = {
      ...existing,
      answeredCount,
      correctCount,
      totalScore,
      currentStreak,
      bestStreak,
      questionOutcomes: sanitizedOutcomes,
      questionResults: sanitizedResults,
      accuracy,
      status: isFinished ? 'FINISHED' : 'PLAYING',
      updatedAtMs: nowMs,
      finishedAtMs: isFinished ? existing.finishedAtMs ?? nowMs : existing.finishedAtMs,
    };

    kelompok12Participants[idx] = updated;
    persistParticipants();

    res.json({ ok: true });
  });

  // Endpoint Admin: lihat daftar nama peserta & papan skor lengkap (HANYA ADMIN)
  app.get('/api/admin/participants', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const safeList = kelompok12Participants.map(({ studentTokenHash: _omit, ...rest }) => {
      const outcomes: QuestionOutcome[] = Array.isArray(rest.questionOutcomes)
        ? rest.questionOutcomes
        : rest.questionIds.map(() => 'pending' as QuestionOutcome);
      const results: QuestionResultDetail[] = Array.isArray(rest.questionResults)
        ? rest.questionResults
        : rest.questionIds.map((qid, idx) => ({
            questionId: qid,
            outcome: outcomes[idx] ?? 'pending',
            responseTimeMs: null,
            answeredAtMs: null,
          }));
      return {
        ...rest,
        currentStreak: typeof rest.currentStreak === 'number' ? rest.currentStreak : 0,
        bestStreak: typeof rest.bestStreak === 'number' ? rest.bestStreak : 0,
        questionOutcomes: outcomes,
        questionResults: results,
      };
    });
    res.json({
      participants: safeList,
      deckUpdatedAtMs: kelompok12QuizDeck.updatedAtMs,
      appVersion: getAppBuildVersion(),
    });
  });

  app.delete('/api/admin/participants/:participantId', requireAdminAuth, (req, res) => {
    const { participantId } = req.params;
    kelompok12Participants = kelompok12Participants.filter(
      (p) => p.participantId !== participantId
    );
    persistParticipants();
    res.json({ ok: true });
  });

  app.delete('/api/admin/participants', requireAdminAuth, (_req, res) => {
    kelompok12Participants = [];
    persistParticipants();
    res.json({ ok: true });
  });

  // Endpoint Admin: atur durasi waktu & jumlah soal per peserta
  app.put('/api/admin/settings', requireAdminAuth, (req, res) => {
    const rawTime = Number(req.body?.defaultTimeSec);
    const rawPerStudent = Number(req.body?.questionsPerStudent);
    const timerRule = req.body?.timerRule === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL';

    const nextUpdatedAtMs = Math.max(Date.now(), (kelompok12QuizDeck.updatedAtMs || 0) + 1);
    const nextDeck = sanitizeNadiaQuizDeck({
      ...kelompok12QuizDeck,
      defaultTimeSec:
        Number.isFinite(rawTime) && rawTime >= 0 && rawTime <= 600
          ? Math.round(rawTime)
          : kelompok12QuizDeck.defaultTimeSec,
      timerRule,
      questionsPerStudent:
        Number.isFinite(rawPerStudent) && rawPerStudent >= 1 && rawPerStudent <= 500
          ? Math.round(rawPerStudent)
          : kelompok12QuizDeck.questionsPerStudent,
      updatedAtMs: nextUpdatedAtMs,
    });

    persistKelompok12Quiz(nextDeck);
    res.json({ ok: true, deck: nextDeck });
  });

  // Endpoint Admin: kelola bank soal lengkap
  app.get('/api/kelompok12/quiz', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ deck: kelompok12QuizDeck });
  });

  app.put('/api/kelompok12/quiz', requireAdminAuth, (req, res) => {
    const incoming = req.body?.deck ?? req.body;
    const sanitized = sanitizeNadiaQuizDeck(incoming);
    sanitized.updatedAtMs = Math.max(Date.now(), (kelompok12QuizDeck.updatedAtMs || 0) + 1);
    persistKelompok12Quiz(sanitized);
    res.json({ ok: true, deck: sanitized });
  });

  app.post('/api/kelompok12/quiz/reset', requireAdminAuth, (_req, res) => {
    const resetDeck = createDefaultNadiaQuizDeck();
    resetDeck.updatedAtMs = Math.max(Date.now(), (kelompok12QuizDeck.updatedAtMs || 0) + 1);
    persistKelompok12Quiz(resetDeck);
    res.json({ ok: true, deck: resetDeck });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ARENA KELAS 2.0 server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
