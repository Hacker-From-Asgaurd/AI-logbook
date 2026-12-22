const mongoose = require('mongoose');
const request = require('supertest');
const app = require('./helpers/app');
const { connectDB, clearDB, disconnectDB } = require('./helpers/db');
const { registerUser } = require('./helpers/auth');
const entryService = require('../src/services/entry.service');

const validEntryPayload = (overrides = {}) => ({
  task: 'Implement VerifyLog entry routes',
  tool: 'Code0',
  prompt: 'Write Express CRUD routes with Zod validation',
  outputSummary: 'Created model, validator, service, controller, and routes',
  verificationSteps: ['Ran integration tests'],
  bugsFound: 1,
  outcome: 'accepted',
  tags: ['Auth', 'auth', 'API'],
  ...overrides,
});

beforeAll(async () => {
  await connectDB();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await clearDB();
});

afterAll(async () => {
  await disconnectDB();
});

describe('Entries API', () => {
  describe('Auth and CRUD basics', () => {
    it('returns 401 when accessing entries without token', async () => {
      const res = await request(app).get('/api/entries');
      expect(res.status).toBe(401);
    });

    it('creates valid entry (201), lowercases tool, lowercases and deduplicates tags', async () => {
      const { token } = await registerUser();

      const res = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${token}`)
        .send(validEntryPayload());

      expect(res.status).toBe(201);
      expect(res.body.tool).toBe('code0');
      expect(res.body.tags).toEqual(['auth', 'api']);
      expect(res.body.outcome).toBe('accepted');
    });

    it('rejects accepted entry with empty verificationSteps (400)', async () => {
      const { token } = await registerUser();

      const res = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${token}`)
        .send(validEntryPayload({ outcome: 'accepted', verificationSteps: [] }));

      expect(res.status).toBe(400);
      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'verificationSteps' }),
        ])
      );
    });

    it('rejects accepted entry when verification rule is checked in service directly', async () => {
      const { user } = await registerUser();

      await expect(
        entryService.createEntry(
          user._id,
          validEntryPayload({ outcome: 'accepted', verificationSteps: [] })
        )
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it('allows rejected entry with empty verificationSteps (201)', async () => {
      const { token } = await registerUser();

      const res = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${token}`)
        .send(validEntryPayload({ outcome: 'rejected', verificationSteps: [] }));

      expect(res.status).toBe(201);
      expect(res.body.outcome).toBe('rejected');
      expect(res.body.verificationSteps).toEqual([]);
    });

    it('rejects PATCH from rejected to accepted without steps (400 merged rule)', async () => {
      const { token } = await registerUser();

      const created = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${token}`)
        .send(validEntryPayload({ outcome: 'rejected', verificationSteps: [] }));

      const res = await request(app)
        .patch(`/api/entries/${created.body._id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ outcome: 'accepted' });

      expect(res.status).toBe(400);
      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'verificationSteps' }),
        ])
      );
    });

    it('rejects PATCH with empty body {} (400)', async () => {
      const { token } = await registerUser();

      const created = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${token}`)
        .send(validEntryPayload());

      const res = await request(app)
        .patch(`/api/entries/${created.body._id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({});

      expect(res.status).toBe(400);
    });

    it('updates entry with valid PATCH (200)', async () => {
      const { token } = await registerUser();

      const created = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${token}`)
        .send(validEntryPayload());

      const res = await request(app)
        .patch(`/api/entries/${created.body._id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ task: 'Updated entry task title', bugsFound: 3 });

      expect(res.status).toBe(200);
      expect(res.body.task).toBe('Updated entry task title');
      expect(res.body.bugsFound).toBe(3);
    });

    it('rejects unknown field and user field in POST (400)', async () => {
      const { user, token } = await registerUser();

      const unknownRes = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${token}`)
        .send(validEntryPayload({ extraField: 'not-allowed' }));

      const userFieldRes = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${token}`)
        .send(validEntryPayload({ user: user._id }));

      expect(unknownRes.status).toBe(400);
      expect(userFieldRes.status).toBe(400);
    });

    it('returns 400 for invalid ObjectId and 404 for nonexistent id', async () => {
      const { token } = await registerUser();
      const missingId = new mongoose.Types.ObjectId().toString();

      const invalidRes = await request(app)
        .get('/api/entries/not-an-id')
        .set('Authorization', `Bearer ${token}`);

      const missingRes = await request(app)
        .get(`/api/entries/${missingId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(invalidRes.status).toBe(400);
      expect(missingRes.status).toBe(404);
    });

    it('deletes entry (204) and returns 404 on subsequent GET', async () => {
      const { token } = await registerUser();

      const created = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${token}`)
        .send(validEntryPayload());

      const delRes = await request(app)
        .delete(`/api/entries/${created.body._id}`)
        .set('Authorization', `Bearer ${token}`);

      const getRes = await request(app)
        .get(`/api/entries/${created.body._id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(delRes.status).toBe(204);
      expect(getRes.status).toBe(404);
    });
  });

  describe('Privacy isolation', () => {
    it('returns 404 when user B tries GET, PATCH, DELETE on user A entry and keeps A unchanged', async () => {
      const userA = await registerUser();
      const userB = await registerUser();

      const created = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${userA.token}`)
        .send(validEntryPayload({ task: 'Private A task' }));

      const entryId = created.body._id;

      const getB = await request(app)
        .get(`/api/entries/${entryId}`)
        .set('Authorization', `Bearer ${userB.token}`);

      const patchB = await request(app)
        .patch(`/api/entries/${entryId}`)
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ task: 'Hijacked by B' });

      const deleteB = await request(app)
        .delete(`/api/entries/${entryId}`)
        .set('Authorization', `Bearer ${userB.token}`);

      expect(getB.status).toBe(404);
      expect(patchB.status).toBe(404);
      expect(deleteB.status).toBe(404);

      const getA = await request(app)
        .get(`/api/entries/${entryId}`)
        .set('Authorization', `Bearer ${userA.token}`);

      expect(getA.status).toBe(200);
      expect(getA.body.task).toBe('Private A task');

      const listB = await request(app)
        .get('/api/entries')
        .set('Authorization', `Bearer ${userB.token}`);

      expect(listB.status).toBe(200);
      expect(listB.body.total).toBe(0);
      expect(listB.body.data).toEqual([]);
    });
  });

  describe('Query, search, pagination, and validation', () => {
    it('filters by outcome, tool (case-insensitive), tag, q text search, and paginates', async () => {
      const { token } = await registerUser();

      const fixtures = [
        validEntryPayload({
          task: 'Build VerifyLog auth middleware',
          tool: 'Code0',
          outcome: 'accepted',
          tags: ['auth', 'security'],
        }),
        validEntryPayload({
          task: 'Refactor database connector',
          tool: 'Copilot',
          outcome: 'modified',
          tags: ['db', 'infra'],
        }),
        validEntryPayload({
          task: 'Draft caching experiment',
          tool: 'Cursor',
          outcome: 'rejected',
          verificationSteps: [],
          tags: ['cache'],
        }),
      ];

      for (const item of fixtures) {
        const res = await request(app)
          .post('/api/entries')
          .set('Authorization', `Bearer ${token}`)
          .send(item);
        expect(res.status).toBe(201);
      }

      const byOutcome = await request(app)
        .get('/api/entries?outcome=modified')
        .set('Authorization', `Bearer ${token}`);
      expect(byOutcome.status).toBe(200);
      expect(byOutcome.body.total).toBe(1);
      expect(byOutcome.body.data[0].tool).toBe('copilot');

      const byTool = await request(app)
        .get('/api/entries?tool=CODE0')
        .set('Authorization', `Bearer ${token}`);
      expect(byTool.status).toBe(200);
      expect(byTool.body.total).toBe(1);
      expect(byTool.body.data[0].tool).toBe('code0');

      const byTag = await request(app)
        .get('/api/entries?tag=SECURITY')
        .set('Authorization', `Bearer ${token}`);
      expect(byTag.status).toBe(200);
      expect(byTag.body.total).toBe(1);

      const byText = await request(app)
        .get('/api/entries?q=VerifyLog')
        .set('Authorization', `Bearer ${token}`);
      expect(byText.status).toBe(200);
      expect(byText.body.total).toBe(1);
      expect(byText.body.data[0].task).toContain('VerifyLog');

      const page1 = await request(app)
        .get('/api/entries?page=1&limit=2')
        .set('Authorization', `Bearer ${token}`);
      expect(page1.status).toBe(200);
      expect(page1.body.total).toBe(3);
      expect(page1.body.totalPages).toBe(2);
      expect(page1.body.data).toHaveLength(2);

      const page2 = await request(app)
        .get('/api/entries?page=2&limit=2')
        .set('Authorization', `Bearer ${token}`);
      expect(page2.status).toBe(200);
      expect(page2.body.data).toHaveLength(1);
    });

    it('rejects limit=51, page=0, and operator injection ?tool[$ne]=x with 400', async () => {
      const { token } = await registerUser();

      const overLimit = await request(app)
        .get('/api/entries?limit=51')
        .set('Authorization', `Bearer ${token}`);
      const zeroPage = await request(app)
        .get('/api/entries?page=0')
        .set('Authorization', `Bearer ${token}`);
      const injection = await request(app)
        .get('/api/entries?tool[$ne]=x')
        .set('Authorization', `Bearer ${token}`);

      expect(overLimit.status).toBe(400);
      expect(zeroPage.status).toBe(400);
      expect(injection.status).toBe(400);
    });
  });

  describe('Unexpected errors', () => {
    it('returns 500 with exact generic message and hides internal error details', async () => {
      const { token } = await registerUser();
      jest.spyOn(console, 'error').mockImplementation(() => {});
      jest
        .spyOn(entryService, 'listEntries')
        .mockRejectedValueOnce(new Error('Sensitive DB failure details'));

      const res = await request(app)
        .get('/api/entries')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(500);
      expect(res.body).toEqual({ message: 'Internal Server Error' });
    });
  });
});
