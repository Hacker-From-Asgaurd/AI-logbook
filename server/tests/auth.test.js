const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('./helpers/app');
const { connectDB, clearDB, disconnectDB } = require('./helpers/db');
const { registerUser } = require('./helpers/auth');

beforeAll(async () => {
  await connectDB();
});

afterEach(async () => {
  await clearDB();
});

afterAll(async () => {
  await disconnectDB();
});

describe('Auth API', () => {
  describe('POST /api/auth/register', () => {
    it('registers a user with 201 and omits password field', async () => {
      const { res, user, token } = await registerUser({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'Password123!',
      });

      expect(res.status).toBe(201);
      expect(token).toEqual(expect.any(String));
      expect(user).toMatchObject({
        name: 'Alice',
        email: 'alice@example.com',
      });
      expect(user.password).toBeUndefined();
    });

    it('returns 409 for duplicate email', async () => {
      await registerUser({ email: 'dup@example.com' });
      const { res } = await registerUser({ email: 'dup@example.com' });

      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Email already registered');
    });

    it('returns 400 with errors array for short password', async () => {
      const { res } = await registerUser({ password: 'short' });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Validation failed');
      expect(Array.isArray(res.body.errors)).toBe(true);
      expect(res.body.errors.some((e) => e.field === 'password')).toBe(true);
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in successfully with valid credentials', async () => {
      const { credentials } = await registerUser({
        email: 'login@example.com',
        password: 'Password123!',
      });

      const res = await request(app).post('/api/auth/login').send({
        email: credentials.email,
        password: credentials.password,
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user.email).toBe('login@example.com');
      expect(res.body.user.password).toBeUndefined();
    });

    it('returns 401 with identical message for wrong password and unknown email', async () => {
      await registerUser({
        email: 'known@example.com',
        password: 'Password123!',
      });

      const wrongPassRes = await request(app).post('/api/auth/login').send({
        email: 'known@example.com',
        password: 'WrongPassword!',
      });

      const unknownEmailRes = await request(app).post('/api/auth/login').send({
        email: 'nobody@example.com',
        password: 'Password123!',
      });

      expect(wrongPassRes.status).toBe(401);
      expect(unknownEmailRes.status).toBe(401);
      expect(wrongPassRes.body.message).toBe(unknownEmailRes.body.message);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns current user with valid token', async () => {
      const { user, token } = await registerUser({ email: 'me@example.com' });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.user._id).toBe(user._id);
      expect(res.body.user.email).toBe('me@example.com');
    });

    it('returns 401 without token', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
    });

    it('returns 401 for tampered token', async () => {
      const { token } = await registerUser();
      const parts = token.split('.');
      const tampered = `${parts[0]}.${parts[1]}.invalidsignature`;

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${tampered}`);

      expect(res.status).toBe(401);
    });

    it('returns 401 for expired token', async () => {
      const { user } = await registerUser();
      const expiredToken = jwt.sign(
        { sub: user._id },
        process.env.JWT_SECRET,
        { algorithm: 'HS256', expiresIn: '-10s' }
      );

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(res.status).toBe(401);
    });
  });
});
