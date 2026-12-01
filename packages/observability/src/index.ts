export type Level = 'debug' | 'info' | 'warn' | 'error';
export type Attributes = Partial<Record<'service' | 'environment' | 'release' | 'requestId' | 'route' | 'method' | 'status' | 'durationMs' | 'operation' | 'outcome', string | number>>;
export interface Observability {
  log(level: Level, message: string, attributes?: Attributes): void;
  captureException(error: unknown, context?: Attributes): void;
  flush(): Promise<void>;
}
const keys = new Set(['service', 'environment', 'release', 'requestId', 'route', 'method', 'status', 'durationMs', 'operation', 'outcome']);
export function safeAttributes(value: Record<string, unknown> = {}): Attributes {
  return Object.fromEntries(Object.entries(value).filter(([key, item]) => keys.has(key) && (typeof item === 'number' || typeof item === 'string')).map(([key, item]) => [key, typeof item === 'string' ? item.slice(0, 200) : item]));
}
export function settings(env: Record<string, string | undefined>) {
  const provider = env.OBSERVABILITY_PROVIDER ?? 'console';
  if (provider !== 'console' && provider !== 'sentry') throw new Error('OBSERVABILITY_PROVIDER must be console or sentry');
  const rate = Number(env.OBSERVABILITY_TRACE_SAMPLE_RATE ?? '0.1');
  if (!Number.isFinite(rate) || rate < 0 || rate > 1) throw new Error('OBSERVABILITY_TRACE_SAMPLE_RATE must be between 0 and 1');
  const level = env.LOG_LEVEL ?? 'info';
  if (!['debug', 'info', 'warn', 'error'].includes(level)) throw new Error('Invalid LOG_LEVEL');
  if (provider === 'sentry') {
    try {
      const dsn = new URL(env.SENTRY_DSN ?? '');
      if (dsn.protocol !== 'https:' || !dsn.username || dsn.password || dsn.search || dsn.hash || !/\/\d+$/.test(dsn.pathname)) throw new Error();
    } catch { throw new Error('Set a valid HTTPS SENTRY_DSN'); }
  }
  return { provider, rate, level: level as Level, dsn: env.SENTRY_DSN, environment: env.APP_ENV ?? 'development', release: env.SENTRY_RELEASE };
}
export function createObservability(service: string, level: Level, sink?: Observability, context: () => Attributes = () => ({}), consoleOutput = true): Observability {
  const ranks = { debug: 0, info: 1, warn: 2, error: 3 };
  return {
    log(severity, message, attributes) {
      if (ranks[severity] < ranks[level]) return;
      const safe = safeAttributes({ service, ...context(), ...attributes });
      if (consoleOutput) console[severity](JSON.stringify({ timestamp: new Date().toISOString(), level: severity, message, ...safe }));
      try { sink?.log(severity, message, safe); } catch { /* Telemetry never interrupts requests. */ }
    },
    captureException(error, attributes) {
      const safe = safeAttributes({ service, ...context(), ...attributes });
      this.log('error', 'Unexpected application failure', safe);
      try { sink?.captureException(error, safe); } catch { /* Best effort. */ }
    },
    async flush() { try { await sink?.flush(); } catch { /* Best effort. */ } },
  };
}
// Preserve code locations for debugging, never arbitrary exception messages or locals.
export function scrubEvent<T extends { request?: unknown; user?: unknown; extra?: unknown; contexts?: unknown; breadcrumbs?: unknown; tags?: unknown; message?: unknown; logentry?: unknown; transaction?: string; exception?: { values?: { value?: string; mechanism?: { data?: unknown }; stacktrace?: { frames?: { vars?: unknown; pre_context?: unknown; post_context?: unknown; context_line?: unknown }[] } }[] } }>(event: T): T {
  const trace = (event.contexts as { trace?: { trace_id?: string; span_id?: string; parent_span_id?: string; op?: string } } | undefined)?.trace;
  delete event.request; delete event.user; delete event.extra; delete event.contexts; delete event.breadcrumbs;
  if (trace) event.contexts = { trace: { trace_id: trace.trace_id, span_id: trace.span_id, parent_span_id: trace.parent_span_id, op: trace.op } };
  event.tags = safeAttributes((event.tags ?? {}) as Record<string, unknown>);
  delete event.logentry;
  if (event.transaction) event.transaction = 'Application request';
  if (event.message) event.message = 'Application event';
  for (const exception of event.exception?.values ?? []) {
    if (exception.mechanism) delete exception.mechanism.data;
    exception.value = 'Application failure (message withheld)';
    for (const frame of exception.stacktrace?.frames ?? []) {
      delete frame.vars; delete frame.pre_context; delete frame.post_context; delete frame.context_line;
    }
  }
  return event;
}
export function scrubSpan<T extends { description?: string; data?: Record<string, unknown> }>(span: T): T {
  span.description = 'Application operation';
  span.data = safeAttributes(span.data);
  return span;
}

export function scrubStreamedSpan<T extends { name: string; attributes: Record<string, unknown>; links?: unknown }>(span: T): T {
  const op = span.attributes['sentry.op'];
  span.name = typeof op === 'string' ? op : 'Application operation';
  const identity = Object.fromEntries(['sentry.environment', 'sentry.release'].flatMap(key => typeof span.attributes[key] === 'string' ? [[key, span.attributes[key]]] : []));
  span.attributes = { ...safeAttributes(span.attributes), ...identity, ...(typeof op === 'string' ? { 'sentry.op': op } : {}) };
  delete span.links;
  return span;
}

export const privateDataCollection = {
  userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false,
  databaseQueryData: false, queues: false, stackFrameVariables: false, frameContextLines: 0,
  graphQL: { document: false, variables: false }, genAI: { inputs: false, outputs: false }, mcp: { inputs: false, outputs: false },
};
