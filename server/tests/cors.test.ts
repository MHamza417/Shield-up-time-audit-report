import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/api/app';

const app = createApp();

describe('CORS', () => {
  it.each(['http://localhost:5173', 'http://localhost:5174'])('allows %s', async (origin) => {
    const r = await request(app).options('/api/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');
    expect(r.status).toBe(204);
    expect(r.headers['access-control-allow-origin']).toBe(origin);
  });

  it.each([
    'https://shield-up-time-audit-report-qrjd.vercel.app',
    'https://shield-up-time-audit-report-qrjd-35gfulc37-m-hamza2.vercel.app',
  ])('allows the production frontend %s', async (origin) => {
    const r = await request(app).options('/api/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');
    expect(r.status).toBe(204);
    expect(r.headers['access-control-allow-origin']).toBe(origin);
  });

  it('does not allow unrelated Vercel deployments', async () => {
    const r = await request(app).options('/api/auth/login')
      .set('Origin', 'https://unrelated-project.vercel.app')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');
    expect(r.headers['access-control-allow-origin']).toBeUndefined();
  });
});
