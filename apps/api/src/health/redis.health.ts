import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { RedisService } from '../infrastructure/redis/redis.service';

@Injectable()
export class RedisHealthIndicator {
  constructor(
    private readonly redis: RedisService,
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  async isHealthy(key: string) {
    const indicator = this.healthIndicatorService.check(key);

    try {
      const response = await this.redis.ping();

      if (response !== 'PONG') {
        return indicator.down({
          reason: 'Unexpected Redis response',
        });
      }

      return indicator.up({
        provider: 'redis',
      });
    } catch {
      return indicator.down({
        provider: 'redis',
        reason: 'Redis is not reachable',
      });
    }
  }
}
