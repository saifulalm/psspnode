import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
    // Worker thread, bukan `forks`: pool `forks` memakai `child_process.fork`
    // yang diblokir pada beberapa mesin Windows (EPERM).
    pool: 'threads',
  },
});
