import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Catch, Injectable, HttpException, type ArgumentsHost, type ExceptionFilter, type LoggerService } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import * as Sentry from '@sentry/nestjs';
import { createObservability, type Attributes } from '@questera/observability';
import { telemetrySettings } from './instrument.js';

export const requestContext = new AsyncLocalStorage<Attributes>();
export const telemetry = createObservability('api', telemetrySettings.level, telemetrySettings.provider === 'sentry' ? {
  log(level, message, attributes) { Sentry.logger[level](message, { ...attributes }); },
  captureException(error, context) { Sentry.captureException(error, { tags: { ...context } }); },
  async flush() { await Sentry.flush(2000); },
} : undefined, () => ({ environment: telemetrySettings.environment, release: telemetrySettings.release, ...requestContext.getStore() }));

@Injectable()
export class TelemetryShutdown {
  async onApplicationShutdown() { await telemetry.flush(); }
}

export class ApplicationLogger implements LoggerService {
  log(message: unknown) {
    const started = message === 'Nest application successfully started';
    telemetry.log(started ? 'info' : 'debug', started ? 'API started' : 'Framework lifecycle event');
  }
  warn() { telemetry.log('warn', 'Framework warning'); }
  error() { telemetry.log('error', 'Framework error'); }
  fatal() { telemetry.log('error', 'Framework fatal error'); }
  debug() { telemetry.log('debug', 'Framework debug event'); }
  verbose() { telemetry.log('debug', 'Framework verbose event'); }
}

@Catch()
export class ApplicationExceptionFilter extends BaseExceptionFilter implements ExceptionFilter {
  constructor(adapter: HttpAdapterHost) { super(adapter.httpAdapter); }
  catch(error: unknown, host: ArgumentsHost) {
    const status = error instanceof HttpException ? error.getStatus() : 500;
    if (status >= 500) telemetry.captureException(error, { outcome: 'failed' });
    super.catch(error, host);
  }
}

// Structural types avoid requiring Express types in application code.
export function observeRequest(req: { headers: Record<string, unknown>; method: string; route?: { path?: string }; baseUrl?: string; originalUrl?: string }, res: { statusCode: number; setHeader(name: string, value: string): void; once(name: string, callback: () => void): void }, next: () => void) {
  const supplied = req.headers['x-request-id'];
  const requestId = typeof supplied === 'string' && /^[a-f0-9-]{36}$/i.test(supplied) ? supplied : randomUUID();
  res.setHeader('X-Request-ID', requestId);
  const started = performance.now();
  requestContext.run({ requestId, method: req.method }, () => {
    res.once('finish', () => {
      const route = req.route?.path ?? 'unmatched';
      if (route.includes('health')) return;
      telemetry.log(res.statusCode >= 500 ? 'error' : 'info', 'HTTP request completed', {
        requestId, method: req.method, route, status: res.statusCode,
        durationMs: Math.round(performance.now() - started), outcome: res.statusCode < 400 ? 'success' : 'failed',
      });
    });
    next();
  });
}
