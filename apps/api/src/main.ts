import './instrument.js';
import { ApplicationLogger, ApplicationExceptionFilter, observeRequest, telemetry, TelemetryShutdown } from './observability.js';
import { HttpAdapterHost } from '@nestjs/core';
import { SentryModule } from '@sentry/nestjs/setup';
import { Module, VersioningType } from '@nestjs/common';
import { RuntimeConfig } from './config.js';
import { NestFactory } from '@nestjs/core';
import { DatabaseService } from './database.service.js';
import { HealthController } from './health.controller.js';
import { ProfileController } from './profile.controller.js';
import { SessionService } from './session.service.js';
import { IdentityProvider } from './identity-provider.js';
import { IdentityWebhookController } from './identity-webhook.controller.js';
import { ProfileService } from './profile.service.js';
import { StudioController } from './studio.controller.js';
import { ChallengeController } from './challenge.controller.js';
import { ObjectStorage } from './object-storage.js';
import { S3Storage } from './s3-storage.js';
import { PhotoStorageService } from './photo-storage.service.js';
import { ScheduledSessionController } from './scheduled-session.controller.js';
import { SessionTeamController } from './session-team.controller.js';
import { SessionModerationController } from './session-moderation.controller.js';

@Module({
  imports: [SentryModule.forRoot()],
  controllers: [
    HealthController, ProfileController, StudioController, ChallengeController,
    ScheduledSessionController, SessionTeamController, SessionModerationController, IdentityWebhookController,
  ],
  providers: [
    TelemetryShutdown, RuntimeConfig, DatabaseService, SessionService, ProfileService, PhotoStorageService,
    { provide: IdentityProvider, useExisting: SessionService },
    { provide: ObjectStorage, useClass: S3Storage },
  ],
})
class AppModule {}

async function bootstrap() {
  const config = new RuntimeConfig();
  const logger = new ApplicationLogger();
  const app = await NestFactory.create(AppModule, { logger, rawBody: true, abortOnError: false });
  app.use(observeRequest);
  app.useGlobalFilters(new ApplicationExceptionFilter(app.get(HttpAdapterHost)));
  if (config.values.corsOrigins.length) app.enableCors({ origin: config.values.corsOrigins });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI });
  app.enableShutdownHooks();
  const server = app.getHttpServer() as import('node:http').Server;
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  server.setTimeout(35_000, socket => socket.destroy());
  await app.listen(config.values.port, config.values.host);
}

void bootstrap().catch(async error => {
  telemetry.captureException(error, { operation: 'startup' });
  await telemetry.flush();
  process.exitCode = 1;
});
