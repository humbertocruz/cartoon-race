import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Migrações usam a conexão direta. O fallback deixa o `prisma generate` rodar sem banco.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? 'postgresql://localhost:5432/endurance' },
});
