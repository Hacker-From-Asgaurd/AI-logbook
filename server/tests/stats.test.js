const request = require('supertest');
const app = require('./helpers/app');
const { connectDB, clearDB, disconnectDB } = require('./helpers/db');
const { registerUser } = require('./helpers/auth');

const createEntry = (token, overrides) =>
  request(app)
    .post('/api/entries')
    .set('Authorization', `Bearer ${token}`)
    .send({
      task: 'Stats fixture coding task',
      tool: 'copilot',
      prompt: 'Generate implementation',
      outputSummary: 'Generated implementation',
      verificationSteps: ['Ran tests'],
      bugsFound: 0,
      outcome: 'accepted',
      tags: ['api'],
      ...overrides,
    });

beforeAll(async () => {
  await connectDB();
});

afterEach(async () => {
  await clearDB();
});

afterAll(async () => {
  await disconnectDB();
});

describe('Entries Stats API (GET /api/entries/stats)', () => {
  it('requires authentication (401)', async () => {
    const res = await request(app).get('/api/entries/stats');
    expect(res.status).toBe(401);
  });

  it('returns zeros for user with no entries and is not captured by /:id', async () => {
    const { token } = await registerUser();

    const res = await request(app)
      .get('/api/entries/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total: 0,
      totalBugs: 0,
      avgBugs: 0,
      outcomes: {
        accepted: { count: 0, percent: 0 },
        modified: { count: 0, percent: 0 },
        rejected: { count: 0, percent: 0 },
      },
      byTool: [],
      topTags: [],
    });
  });

  it('computes exact stats for a 6-entry fixture and excludes other users', async () => {
    const userA = await registerUser();
    const userB = await registerUser();

    const fixtureA = [
      {
        outcome: 'accepted',
        tool: 'copilot',
        bugsFound: 1,
        tags: ['api', 'auth', 'mongo', 'zod', 'express', 'react'],
      },
      {
        outcome: 'accepted',
        tool: 'copilot',
        bugsFound: 0,
        tags: ['api', 'auth', 'mongo', 'zod', 'express'],
      },
      {
        outcome: 'accepted',
        tool: 'cursor',
        bugsFound: 2,
        tags: ['api', 'auth', 'mongo', 'zod'],
      },
      {
        outcome: 'modified',
        tool: 'copilot',
        bugsFound: 4,
        tags: ['api', 'auth', 'mongo'],
      },
      {
        outcome: 'modified',
        tool: 'claude',
        bugsFound: 3,
        tags: ['api', 'auth'],
      },
      {
        outcome: 'rejected',
        tool: 'cursor',
        bugsFound: 1,
        verificationSteps: [],
        tags: ['api', 'testing'],
      },
    ];

    for (const item of fixtureA) {
      const res = await createEntry(userA.token, item);
      expect(res.status).toBe(201);
    }

    // User B's entry must not affect User A's stats
    const bRes = await createEntry(userB.token, {
      outcome: 'rejected',
      tool: 'windsurf',
      bugsFound: 50,
      verificationSteps: [],
      tags: ['other-user-tag'],
    });
    expect(bRes.status).toBe(201);

    const statsRes = await request(app)
      .get('/api/entries/stats')
      .set('Authorization', `Bearer ${userA.token}`);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body).toEqual({
      total: 6,
      totalBugs: 11,
      avgBugs: 1.83,
      outcomes: {
        accepted: { count: 3, percent: 50 },
        modified: { count: 2, percent: 33.3 },
        rejected: { count: 1, percent: 16.7 },
      },
      byTool: [
        { tool: 'copilot', count: 3, avgBugs: 1.67 },
        { tool: 'cursor', count: 2, avgBugs: 1.5 },
        { tool: 'claude', count: 1, avgBugs: 3 },
      ],
      topTags: [
        { tag: 'api', count: 6 },
        { tag: 'auth', count: 5 },
        { tag: 'mongo', count: 4 },
        { tag: 'zod', count: 3 },
        { tag: 'express', count: 2 },
      ],
    });
  });
});
