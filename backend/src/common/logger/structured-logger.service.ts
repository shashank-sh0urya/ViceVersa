import { Injectable, LoggerService } from '@nestjs/common';

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'email',
  'apikey',
  'secret',
]);

function sanitizeMeta(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitizeMeta(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = sanitizeMeta(v, depth + 1);
    }
  }
  return out;
}

@Injectable()
export class StructuredLoggerService implements LoggerService {
  private write(level: 'INFO' | 'WARN' | 'ERROR' | 'DEBUG', message: unknown, context?: string, meta?: unknown) {
    const entry = {
      timestamp: new Date().toISOString(),
      severity: level,
      service: 'viceverse-api',
      context: context || 'Application',
      message: typeof message === 'string' ? message : JSON.stringify(sanitizeMeta(message)),
      ...(meta !== undefined ? { meta: sanitizeMeta(meta) } : {}),
    };
    const line = JSON.stringify(entry);
    if (level === 'ERROR') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }

  log(message: unknown, context?: string) {
    this.write('INFO', message, context);
  }

  error(message: unknown, trace?: string, context?: string) {
    this.write('ERROR', message, context, trace ? { trace } : undefined);
  }

  warn(message: unknown, context?: string) {
    this.write('WARN', message, context);
  }

  debug(message: unknown, context?: string) {
    if (process.env.NODE_ENV !== 'production') {
      this.write('DEBUG', message, context);
    }
  }

  verbose(message: unknown, context?: string) {
    this.debug(message, context);
  }

  audit(event: string, meta: Record<string, unknown>) {
    this.write('INFO', event, 'SecurityAudit', meta);
  }
}
