import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../server/app';
import { verifyTelegramInitData } from '../server/services/telegramAuth';
import { validateFormValuesAgainstSchema } from '../server/services/persistentStore';

function buildSignedInitData(
  user: { id: number; first_name: string; username?: string },
  botToken: string,
  authDate = Math.floor(Date.now() / 1000)
): string {
  const params = new URLSearchParams({
    auth_date: String(authDate),
    query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
    user: JSON.stringify(user),
  });
  const entries: string[] = [];
  params.forEach((v, k) => entries.push(`${k}=${v}`));
  entries.sort();
  const dataCheckString = entries.join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

describe('Telegram Mini App Platform — End-to-End API & Security Suite', () => {
  const BOT_TOKEN = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';
  const ADMIN_ID = '900001';
  const USER_ID = '100002';
  let tmpDir: string;
  let dataFile: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tma-test-'));
    dataFile = path.join(tmpDir, 'datastore.json');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('1-3. Verifies valid Telegram initData, rejects expired auth_date, and rejects invalid signature', () => {
    const valid = buildSignedInitData(
      { id: 100002, first_name: 'Alice', username: 'alice' },
      BOT_TOKEN
    );
    const verified = verifyTelegramInitData(valid, BOT_TOKEN, 86400);
    expect(verified.user.id).toBe(100002);

    const expired = buildSignedInitData(
      { id: 100002, first_name: 'Alice' },
      BOT_TOKEN,
      Math.floor(Date.now() / 1000) - 90000
    );
    expect(() => verifyTelegramInitData(expired, BOT_TOKEN, 86400)).toThrow(/expired/i);

    const tampered = valid.replace('Alice', 'Mallory');
    expect(() => verifyTelegramInitData(tampered, BOT_TOKEN, 86400)).toThrow(/Invalid/i);
  });

  it('4-7. Submission creation, case-insensitive duplicate merging, submission limits, and leaderboard calculations', async () => {
    const { app } = createApp({
      botToken: BOT_TOKEN,
      sessionSecret: 'test-secret',
      adminTelegramIds: [ADMIN_ID],
      dataFilePath: dataFile,
      devAuthEnabled: false,
    });

    const initData = buildSignedInitData(
      { id: Number(USER_ID), first_name: 'Bob', username: 'bob' },
      BOT_TOKEN
    );
    const authRes = await request(app).post('/api/auth/telegram').send({ initData });
    expect(authRes.status).toBe(200);
    const token = authRes.body.data.token as string;

    // Submit "Loader Alpha" and "  loader   alpha  " -> should merge into 2 requests
    const s1 = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Loader Alpha' } });
    expect(s1.status).toBe(201);

    const s2 = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: '  loader   alpha  ' } });
    expect(s2.status).toBe(201);

    const s3 = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Loader Beta' } });
    expect(s3.status).toBe(201);

    const lb = await request(app).get('/api/leaderboard?campaignId=loader_requests');
    expect(lb.status).toBe(200);
    expect(lb.body.data.items).toHaveLength(2);
    expect(lb.body.data.items[0].suggestionName).toBe('Loader Alpha');
    expect(lb.body.data.items[0].totalRequests).toBe(2);
    expect(lb.body.data.items[0].percentage).toBe(66.7);
    expect(lb.body.data.items[0].totalVotes).toBe(0); // Submissions never auto-count as votes

    // Default maxPerUser is 5: submit 2 more, then 6th must fail with 409
    await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Loader Gamma' } });
    await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Loader Delta' } });

    const limitRes = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Loader Epsilon' } });
    expect(limitRes.status).toBe(409);
  });

  it('8-9. Voting restrictions (onePerUser + allowChange) and campaign isolation', async () => {
    const { app, store } = createApp({
      botToken: BOT_TOKEN,
      sessionSecret: 'test-secret',
      adminTelegramIds: [ADMIN_ID],
      dataFilePath: dataFile,
      devAuthEnabled: false,
    });

    const userInit = buildSignedInitData({ id: Number(USER_ID), first_name: 'Bob' }, BOT_TOKEN);
    const adminInit = buildSignedInitData({ id: Number(ADMIN_ID), first_name: 'Owner' }, BOT_TOKEN);

    const userToken = (await request(app).post('/api/auth/telegram').send({ initData: userInit })).body.data.token;
    const adminToken = (await request(app).post('/api/auth/telegram').send({ initData: adminInit })).body.data.token;

    // Create a second isolated campaign
    const cmp2Res = await request(app)
      .post('/api/admin/campaigns')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Feature Requests',
        description: 'Features',
        submitButtonText: 'Submit',
        formSchema: [{ id: 'f1', name: 'title', label: 'Title', type: 'text', required: true, isPrimarySuggestionField: true }],
        visibility: 'all',
        identityVisibility: 'hidden',
        moderationMode: 'auto_approve',
        duplicateRule: 'merge',
        votingConfig: { enabled: true, onePerUser: true, allowChange: true, allowMultiple: false, anonymous: true, publicResults: true },
        submissionLimits: { maxPerUser: 5, maxTotal: null, closingDate: null },
        status: 'active',
      });
    expect(cmp2Res.status).toBe(201);
    const cmp2Id = cmp2Res.body.data.campaignId;

    const subA = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Alpha' } });
    const subB = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Beta' } });

    const sugA = subA.body.data.suggestion.suggestionId;
    const sugB = subB.body.data.suggestion.suggestionId;

    // Vote on Alpha, then switch vote to Beta (allowChange=true)
    const v1 = await request(app)
      .post('/api/votes')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ campaignId: 'loader_requests', suggestionId: sugA });
    expect(v1.status).toBe(201);

    const v2 = await request(app)
      .post('/api/votes')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ campaignId: 'loader_requests', suggestionId: sugB });
    expect(v2.status).toBe(201);

    const lb1 = store.getLeaderboard('loader_requests');
    expect(lb1.items.find((i) => i.suggestionId === sugA)?.totalVotes).toBe(0);
    expect(lb1.items.find((i) => i.suggestionId === sugB)?.totalVotes).toBe(1);

    // Campaign isolation: cmp2 has 0 items and cannot vote on loader_requests suggestion
    const lb2 = await request(app).get(`/api/leaderboard?campaignId=${cmp2Id}`);
    expect(lb2.body.data.items).toHaveLength(0);

    const crossVote = await request(app)
      .post('/api/votes')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ campaignId: cmp2Id, suggestionId: sugB });
    expect(crossVote.status).toBe(404);
  });

  it('10-12. Admin permissions, moderation, and API validation', async () => {
    const { app } = createApp({
      botToken: BOT_TOKEN,
      sessionSecret: 'test-secret',
      adminTelegramIds: [ADMIN_ID],
      dataFilePath: dataFile,
      devAuthEnabled: false,
    });

    const userInit = buildSignedInitData({ id: Number(USER_ID), first_name: 'Bob' }, BOT_TOKEN);
    const adminInit = buildSignedInitData({ id: Number(ADMIN_ID), first_name: 'Owner' }, BOT_TOKEN);

    const userToken = (await request(app).post('/api/auth/telegram').send({ initData: userInit })).body.data.token;
    const adminToken = (await request(app).post('/api/auth/telegram').send({ initData: adminInit })).body.data.token;

    // Non-admin blocked from admin endpoints
    const forbidden = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbidden.status).toBe(403);

    // Invalid payload rejected
    const badReq = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: '' } });
    expect(badReq.status).toBe(400);

    // Valid submission -> Admin rejects -> hidden from leaderboard
    const subRes = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Spam Loader' } });
    const subId = subRes.body.data.submission.submissionId;

    const rejRes = await request(app)
      .post(`/api/admin/submissions/${subId}/reject`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rejRes.status).toBe(200);
    expect(rejRes.body.data.status).toBe('rejected');

    const lb = await request(app).get('/api/leaderboard?campaignId=loader_requests');
    expect(lb.body.data.items).toHaveLength(0);
  });

  it('13-15. Make.com failure handling, idempotent retries, and form schema validation', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('Make.com Gateway Timeout', { status: 504 })
    );

    const { app } = createApp({
      botToken: BOT_TOKEN,
      sessionSecret: 'test-secret',
      adminTelegramIds: [ADMIN_ID],
      dataFilePath: dataFile,
      devAuthEnabled: false,
      makeSubmitWebhookUrl: 'https://hook.make.com/test-webhook',
      makeWebhookSecret: 'secret-123',
    });

    const userInit = buildSignedInitData({ id: Number(USER_ID), first_name: 'Bob' }, BOT_TOKEN);
    const userToken = (await request(app).post('/api/auth/telegram').send({ initData: userInit })).body.data.token;

    // Make.com failure returns 502 cleanly without silently discarding
    const failRes = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Reliable Loader' } });
    expect(failRes.status).toBe(502);

    // Now Make.com succeeds; test idempotent retry returns identical response without duplicating
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const idemKey = 'idem-key-001';
    const first = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', idemKey)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Reliable Loader' } });
    expect(first.status).toBe(201);

    const retry = await request(app)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', idemKey)
      .send({ campaignId: 'loader_requests', values: { loader_name: 'Reliable Loader' } });
    expect(retry.status).toBe(201);
    expect(retry.body.data.submission.submissionId).toBe(
      first.body.data.submission.submissionId
    );

    // Form schema validation unit check
    const errs = validateFormValuesAgainstSchema(
      [
        { id: '1', name: 'email', label: 'Email', type: 'email', required: true },
        { id: '2', name: 'age', label: 'Age', type: 'number', validation: { min: 18 } },
      ],
      { email: 'not-an-email', age: 12 }
    );
    expect(errs.email).toBeDefined();
    expect(errs.age).toBeDefined();
  });
});
