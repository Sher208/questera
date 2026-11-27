import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { RuntimeConfig } from './config.js';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

@Injectable()
export class DatabaseService extends PrismaClient implements OnApplicationShutdown {
  constructor(config: RuntimeConfig) {
    super({ adapter: new PrismaPg(config.values.database) });
  }

  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
