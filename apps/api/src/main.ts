import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  const port = Number.parseInt(process.env.API_PORT ?? '3100', 10);

  await app.listen(port, '0.0.0.0');

  console.log(`Logintec CargoOps API running on http://localhost:${port}`);
}

void bootstrap();
