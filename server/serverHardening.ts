import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface HealthPayload {
  ok: true;
  service: 'quorum';
  env: string;
  uptimeSec: number;
  timestamp: string;
}

export function buildHealthPayload(
  env: string = process.env.NODE_ENV || 'development',
  uptimeSec: number = Math.round(process.uptime()),
  timestamp: string = new Date().toISOString()
): HealthPayload {
  return {
    ok: true,
    service: 'quorum',
    env,
    uptimeSec,
    timestamp,
  };
}

export const BASELINE_API_RATE_LIMIT_MAX_PER_MIN = 600;

const HEAVY_READ_API_PATHS = new Set<string>([
  '/api/ground-market',
  '/api/council/evaluate',
  '/api/ai/council',
  '/api/live-voice/session',
  '/api/voice/session',
  '/api/chat',
  '/api/kalshi/demo-proxy-check',
]);

/**
 * Returns true ONLY for mutating or heavy /api/* endpoints.
 * Guarantees app loads (/), static assets (/assets/*, /favicon*), SPA routes,
 * GET/HEAD /api/health, and lightweight read-only API endpoints are NEVER
 * rate-limited or blocked by bot-guard middleware.
 */
export function shouldApplyApiRateLimitAndBotGuard(
  method: string,
  rawPath: string
): boolean {
  const cleanPath = (rawPath || '').split('?')[0].trim();
  if (!cleanPath.startsWith('/api/')) return false;
  if (cleanPath === '/api/health') return false;

  const upperMethod = (method || 'GET').toUpperCase();
  if (upperMethod === 'POST' || upperMethod === 'PUT' || upperMethod === 'PATCH' || upperMethod === 'DELETE') {
    return true;
  }

  return HEAVY_READ_API_PATHS.has(cleanPath);
}

/**
 * Atomically writes UTF-8 content to `targetPath` using a unique per-write temp
 * file (`${target}.${pid}.${randomHex}.tmp`) to eliminate concurrent write races,
 * and cleans up the temp file if writing or renaming fails.
 */
export function writeFileAtomically(targetPath: string, content: string): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Best-effort cleanup of temp file
    }
    throw err;
  }
}

export interface DistIndexResolution {
  exists: boolean;
  indexPath: string;
}

export function resolveDistIndexStatus(distPath: string): DistIndexResolution {
  const indexPath = path.join(distPath, 'index.html');
  return {
    exists: fs.existsSync(indexPath),
    indexPath,
  };
}

export interface GracefulShutdownServerLike {
  close: (callback?: () => void) => unknown;
  closeIdleConnections?: () => void;
  closeAllConnections?: () => void;
}

export interface GracefulShutdownViteLike {
  close: () => Promise<void>;
}

export function createGracefulShutdownHandler(options: {
  httpServer: GracefulShutdownServerLike;
  getViteServer?: () => GracefulShutdownViteLike | null;
  onExit?: (code: number) => void;
  forceTimeoutMs?: number;
}): () => void {
  const {
    httpServer,
    getViteServer,
    onExit = (code: number) => process.exit(code),
    forceTimeoutMs = 1500,
  } = options;

  let shuttingDown = false;

  return () => {
    if (shuttingDown) return;
    shuttingDown = true;

    let exited = false;
    const finishExit = () => {
      if (exited) return;
      exited = true;
      httpServer.closeAllConnections?.();
      onExit(0);
    };

    // Immediately drop idle keep-alive sockets so httpServer.close() resolves fast
    httpServer.closeIdleConnections?.();

    const forceTimer = setTimeout(() => {
      finishExit();
    }, forceTimeoutMs);
    forceTimer.unref?.();

    httpServer.close(() => {
      clearTimeout(forceTimer);
      const vite = getViteServer?.() ?? null;
      if (vite) {
        void vite.close().finally(() => finishExit());
      } else {
        finishExit();
      }
    });
  };
}
