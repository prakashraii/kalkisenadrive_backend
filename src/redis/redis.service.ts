import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client: Redis;

  constructor(config: ConfigService) {
    this.client = new Redis(config.get<string>('REDIS_URL', 'redis://127.0.0.1:6382'), {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
    });
    this.client.on('error', (err) => this.logger.warn(`Redis: ${err.message}`));
    void this.client.connect().catch((err) => this.logger.warn(`Redis connect: ${err.message}`));
  }

  async onModuleDestroy() {
    this.client.disconnect();
  }
}
