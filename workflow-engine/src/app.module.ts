import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { buildDbConfig } from './database/config/db-options';
import { WorkflowModule } from './workflow/workflow.module';
import { QueueModule } from './queue/queue.module';
// import { format } from 'sql-formatter';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    SequelizeModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const dbConfig = buildDbConfig({
          DB_CONNECTION_STRING: config.get<string>('DB_CONNECTION_STRING'),
          DB_HOST: config.get<string>('DB_HOST'),
          DB_PORT: config.get<string>('DB_PORT'),
          DB_USERNAME: config.get<string>('DB_USERNAME'),
          DB_PASSWORD: config.get<string>('DB_PASSWORD'),
          DB_NAME: config.get<string>('DB_NAME'),
          NODE_ENV: config.get<string>('NODE_ENV'),
        });

        return {
          ...dbConfig,
          autoLoadModels: true,
          synchronize: false,
          logging: false,

          // // Inside SequelizeModule.forRootAsync() configuration:
          // logging: (message: string) => {
          //   const sql = message.replace(/^Executing \([^)]+\):\s*/, '').trim();

          //   // Ignore transaction messages and other non-SQL output.
          //   if (
          //     !/^(SELECT|INSERT|UPDATE|DELETE|START TRANSACTION|COMMIT|ROLLBACK|SAVEPOINT|SET|ALTER|CREATE|DROP)\b/i.test(
          //       sql,
          //     )
          //   ) {
          //     return;
          //   }

          //   try {
          //     console.log('\n🔹 SQL Query');
          //     console.log('──────────────────────────────────');
          //     console.log(
          //       format(sql, {
          //         language: 'postgresql',
          //       }),
          //     );
          //     console.log('──────────────────────────────────\n');
          //   } catch {
          //     // Logging must never interrupt application/database operations.
          //     console.log(sql);
          //   }
          // },
        };
      },
    }),
    QueueModule,
    WorkflowModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
