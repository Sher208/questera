import 'dotenv/config';
import * as Sentry from '@sentry/nestjs';
import { settings, scrubEvent, scrubSpan, scrubStreamedSpan, safeAttributes, privateDataCollection } from '@questera/observability';
export const telemetrySettings = settings(process.env);
if (telemetrySettings.provider === 'sentry') {
  Sentry.init({
    dsn: telemetrySettings.dsn, environment: telemetrySettings.environment, release: telemetrySettings.release,
    dataCollection: privateDataCollection, tracePropagationTargets: [],
    tracesSampler: ({ name, inheritOrSampleWith }) => name.includes('/health') ? 0 : inheritOrSampleWith(telemetrySettings.rate),
    beforeSendMetric: () => null,
    beforeSend: scrubEvent,
    beforeSendTransaction(event) {
      scrubEvent(event); event.transaction = 'API request';
      event.spans?.forEach(scrubSpan); return event;
    },
    beforeSendSpan: scrubStreamedSpan,
    beforeSendLog(log) { log.attributes = safeAttributes(log.attributes); return log; },
    integrations: defaults => defaults.filter(integration => !['Console', 'LocalVariables', 'RequestData'].includes(integration.name)),
  });
}
