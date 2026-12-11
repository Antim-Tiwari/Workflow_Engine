import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import type { ConnectionOptions } from 'bullmq';

function buildRedisConnection(config: ConfigService): ConnectionOptions {
  const redisUrl = config.get<string>('REDIS_URL')?.trim();
  if (redisUrl) {
    const parsed = new URL(redisUrl);
    const isTls = parsed.protocol === 'rediss:';
    const dbMatch = parsed.pathname.match(/^\/(\d+)/);
    return {
      host: parsed.hostname,
      port: Number(parsed.port) || (isTls ? 6380 : 6379),
      username: parsed.username
        ? decodeURIComponent(parsed.username)
        : undefined,
      password: parsed.password
        ? decodeURIComponent(parsed.password)
        : undefined,
      db: dbMatch ? Number(dbMatch[1]) : undefined,
      tls: isTls ? { rejectUnauthorized: false } : undefined,
      maxRetriesPerRequest: null,
    };
  }

  return {
    host: config.get<string>('REDIS_HOST') || 'localhost',
    port: Number(config.get<string>('REDIS_PORT')) || 6379,
    maxRetriesPerRequest: null,
  };
}

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: buildRedisConnection(config),
      }),
    }),

    BullModule.registerQueue({
      name: 'workflow-execution',
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: false,
      },
    }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
