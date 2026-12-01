import * as Sentry from '@sentry/nextjs';
import { createObservability, settings, scrubEvent, scrubSpan, scrubStreamedSpan, safeAttributes, privateDataCollection } from '@questera/observability';

const browser = typeof window !== 'undefined';
const config = settings(browser ? {
  OBSERVABILITY_PROVIDER: process.env.NEXT_PUBLIC_OBSERVABILITY_PROVIDER,
  SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  OBSERVABILITY_TRACE_SAMPLE_RATE: process.env.NEXT_PUBLIC_OBSERVABILITY_TRACE_SAMPLE_RATE,
  APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
  SENTRY_RELEASE: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
} : process.env);

export function initialize() {
  if (config.provider !== 'sentry') return;
  Sentry.init({
    dsn: config.dsn, environment: config.environment, release: config.release,
    dataCollection: privateDataCollection,
    tracesSampler: ({ name, inheritOrSampleWith }) => name.includes('/status') || name.includes('/health') ? 0 : inheritOrSampleWith(config.rate),
    tracePropagationTargets: browser ? [/^\/(?!\/)/] : [new RegExp('^' + (process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/api/')],
    beforeSendMetric: () => null,
    beforeSend: scrubEvent,
    beforeSendTransaction(event) { scrubEvent(event); event.transaction = 'Web request'; event.spans?.forEach(scrubSpan); return event; },
    beforeSendSpan: scrubStreamedSpan,
    beforeSendLog(log) { log.attributes = safeAttributes(log.attributes); return log; },
    integrations: defaults => defaults.filter(integration => !['Breadcrumbs', 'Console', 'RequestData'].includes(integration.name)),
  });
}
export const telemetry = createObservability('web', config.level, config.provider === 'sentry' ? {
  log(level, message, attributes) { Sentry.logger[level](message, { ...attributes }); },
  captureException(error, context) { Sentry.captureException(error, { tags: { ...context } }); },
  async flush() { await Sentry.flush(2000); },
} : undefined, () => ({ environment: config.environment, release: config.release }), !browser);
export function traceHeaders(): Record<string, string> {
  return config.provider === 'sentry' ? Object.fromEntries(Object.entries(Sentry.getTraceData()).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) : {};
}
