import 'dotenv/config';
import { Module, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DatabaseService } from './database.service.js';
import { HealthController } from './health.controller.js';
import { ProfileController } from './profile.controller.js';
import { SessionService } from './session.service.js';
import { ProfileService } from './profile.service.js';
import { StudioController } from './studio.controller.js';

@Module({ controllers: [HealthController, ProfileController, StudioController], providers: [DatabaseService, SessionService, ProfileService] })
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI });
  app.enableShutdownHooks();
  await app.listen(3001, '127.0.0.1');
}

void bootstrap();
