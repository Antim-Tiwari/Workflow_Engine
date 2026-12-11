import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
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
      useFactory: (config: ConfigService) => ({
        dialect: 'postgres',
        host: config.get<string>('DB_HOST'),
        port: config.get<number>('DB_PORT'),
        username: config.get<string>('DB_USERNAME'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_NAME'),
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
      }),
    }),
    QueueModule,
    WorkflowModule,
  ],
})
export class AppModule {}
