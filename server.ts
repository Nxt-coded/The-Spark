import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.length >= 16
    ? process.env.ADMIN_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const DEFAULT_ADMIN_EMAIL = 'futurelab@gmail.com';
const DEFAULT_PASSWORD_SALT = '506ed8b1cafe8d007ebf4d016755c83b';
const DEFAULT_PASSWORD_HASH =
  '678d40868048d037abbd62e4021b2a1a5867b09da3be929aeb6acdb2eb4271aca3aee63266d6d29167b40164bb4bbe64a4797314b5d0df0d49793fda31760553';

interface LoginAttemptBucket {
  count: number;
  resetAt: number;
}

const loginAttempts = new Map<string, LoginAttemptBucket>();
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX = 25;

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const bucket = loginAttempts.get(clientKey);
  if (!bucket || now > bucket.resetAt) {
    loginAttempts.set(clientKey, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT_MAX) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function verifyAdminCredentials(rawEmail: string, rawPassword: string): string | null {
  const normalizedInputEmail = rawEmail.trim().toLowerCase();
  const configuredEmail = (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();

  const emailMatches = crypto.timingSafeEqual(
    sha256Buffer(normalizedInputEmail),
    sha256Buffer(configuredEmail),
  );
  if (!emailMatches) {
    return null;
  }

  const configuredPassword = process.env.ADMIN_PASSWORD;
  if (configuredPassword && configuredPassword.length > 0) {
    const passMatches = crypto.timingSafeEqual(
      sha256Buffer(rawPassword),
      sha256Buffer(configuredPassword),
    );
    return passMatches ? configuredEmail : null;
  }

  const derived = crypto.scryptSync(rawPassword, DEFAULT_PASSWORD_SALT, 64);
  const expected = Buffer.from(DEFAULT_PASSWORD_HASH, 'hex');
  if (derived.length !== expected.length) {
    return null;
  }
  return crypto.timingSafeEqual(derived, expected) ? configuredEmail : null;
}

interface AdminTokenPayload {
  email: string;
  role: 'admin';
  exp: number;
}

function signAdminToken(email: string): string {
  const payload: AdminTokenPayload = {
    email,
    role: 'admin',
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyAdminToken(token: string): AdminTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest();
  const providedSig = Buffer.from(signature, 'base64url');
  if (expectedSig.length !== providedSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as AdminTokenPayload;
    if (
      parsed.role !== 'admin' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function requireBearerAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing administrator session token.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired administrator session.' });
    return;
  }
  res.locals.adminSession = payload;
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many sign-in attempts. Please wait a few minutes before retrying.',
      });
      return;
    }

    const body = req.body as { email?: unknown; password?: unknown } | undefined;
    if (!body || typeof body.email !== 'string' || typeof body.password !== 'string') {
      res.status(400).json({ error: 'Please provide both email and password.' });
      return;
    }

    const email = body.email.trim();
    const password = body.password;
    if (!email || !password || email.length > 160 || password.length > 256) {
      res.status(400).json({ error: 'Please enter a valid email and password.' });
      return;
    }

    const verifiedEmail = verifyAdminCredentials(email, password);
    if (!verifiedEmail) {
      res.status(401).json({ error: 'Invalid administrator email or password.' });
      return;
    }

    const token = signAdminToken(verifiedEmail);
    res.status(200).json({
      token,
      email: verifiedEmail,
      role: 'admin',
    });
  });

  app.get('/api/admin/session', requireBearerAdmin, (_req: Request, res: Response) => {
    const session = res.locals.adminSession as AdminTokenPayload;
    res.status(200).json({
      authenticated: true,
      email: session.email,
      role: session.role,
    });
  });

  app.post('/api/admin/logout', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  const isDev = process.env.NODE_ENV === 'development';
  if (isDev) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndex = path.join(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
    }
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(distIndex)) {
        res.sendFile(distIndex);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ScholarLedger server listening on port ${PORT}`);
  });
}

void startServer();
