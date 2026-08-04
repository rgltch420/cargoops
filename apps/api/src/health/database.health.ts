import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { PrismaService } from '../infrastructure/database/prisma.service';

@Injectable()
export class DatabaseHealthIndicator {
  constructor(
    private readonly prisma: PrismaService,
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  async isHealthy(key: string) {
    const indicator = this.healthIndicatorService.check(key);

    try {
      await this.prisma.ping();

      return indicator.up({
        provider: 'postgresql',
      });
    } catch {
      return indicator.down({
        provider: 'postgresql',
        reason: 'Database is not reachable',
      });
    }
  }
}
