import type { Express } from 'express';
import request from 'supertest';

/**
 * Helper test: login memakai supertest agent dan mengembalikan token CSRF.
 *
 * Token CSRF diambil dari body response login (`data.csrfToken`) karena
 * cookie `csrf_token` sengaja httpOnly sehingga tidak bisa dibaca frontend.
 */

/** Hasil login: agent yang menyimpan cookie + token CSRF. */
export interface LoggedAgent {
  agent: request.Agent;
  csrfToken: string;
  userId: number;
}

/** Login dan mengembalikan agent beserta token CSRF-nya. */
export async function loginAgent(
  app: Express,
  username: string,
  password: string,
): Promise<LoggedAgent> {
  const agent = request.agent(app);
  const response = await agent.post('/api/auth/login').send({ username, password });

  if (response.status !== 200) {
    throw new Error(
      `Login gagal untuk ${username}: status ${response.status} ${JSON.stringify(response.body)}`,
    );
  }

  return {
    agent,
    csrfToken: response.body.data.csrfToken as string,
    userId: response.body.data.user.id as number,
  };
}

/** Header CSRF untuk request mutasi. */
export function csrfHeaders(csrfToken: string): Record<string, string> {
  return { 'X-CSRF-Token': csrfToken };
}
