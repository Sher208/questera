import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

@Injectable()
export class DatabaseService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('Set DATABASE_URL before starting the API.');

    super({
      adapter: new PrismaPg({
        connectionString,
        connectionTimeoutMillis: 1500,
        query_timeout: 1500,
      }),
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
