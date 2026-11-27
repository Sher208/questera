import { Controller, Get, Header, ServiceUnavailableException } from '@nestjs/common';
import type { HealthResponse } from '@questera/contracts';
import { DatabaseService } from './database.service.js';

@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  live() {
    return { status: 'ok' };
  }

  @Get(['', 'ready'])
  @Header('Cache-Control', 'no-store')
  async check(): Promise<HealthResponse> {
    try {
      await this.database.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'up' };
    } catch {
      const response: HealthResponse = { status: 'degraded', database: 'down' };
      throw new ServiceUnavailableException(response);
    }
  }
}
