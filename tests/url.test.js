const mongoose = require('mongoose');
const request = require('supertest');

// In-memory store backing the mocked Mongoose Url model so tests run reliably in CI/CD
const mockStore = [];

jest.mock('../backend/models/Url', () => {
  const { Types } = require('mongoose');

  function makeQuery(resolver) {
    const queryState = {
      sortSpec: null,
      limitCount: null
    };

    const chain = {
      sort(spec) {
        queryState.sortSpec = spec;
        return chain;
      },
      limit(count) {
        queryState.limitCount = count;
        return chain;
      },
      async lean() {
        return resolver(queryState);
      },
      then(resolve, reject) {
        return Promise.resolve(resolver(queryState)).then(resolve, reject);
      }
    };

    return chain;
  }

  return {
    create: jest.fn(async (payload) => {
      const duplicate = mockStore.find((item) => item.shortCode === payload.shortCode);
      if (duplicate) {
        const dupErr = new Error('Duplicate key error');
        dupErr.code = 11000;
        throw dupErr;
      }

      const doc = {
        _id: new Types.ObjectId().toString(),
        originalUrl: payload.originalUrl,
        shortCode: payload.shortCode,
        shortUrl: payload.shortUrl,
        clicks: 0,
        createdAt: new Date(),
        lastAccessedAt: null
      };
      mockStore.push(doc);

      return {
        ...doc,
        toObject: () => ({ ...doc })
      };
    }),

    exists: jest.fn(async (filter) => {
      const found = mockStore.find((item) => item.shortCode === filter.shortCode);
      return found ? { _id: found._id } : null;
    }),

    findOne: jest.fn((filter) =>
      makeQuery(() => {
        const found = mockStore.find((item) => item.shortCode === filter.shortCode);
        return found ? { ...found } : null;
      })
    ),

    find: jest.fn(() =>
      makeQuery(({ sortSpec, limitCount }) => {
        const results = mockStore.map((item) => ({ ...item }));
        if (sortSpec) {
          results.sort((a, b) => {
            for (const [field, dir] of Object.entries(sortSpec)) {
              const valA = field === 'createdAt' ? new Date(a[field]).getTime() : a[field];
              const valB = field === 'createdAt' ? new Date(b[field]).getTime() : b[field];
              if (valA !== valB) {
                return dir < 0 ? valB - valA : valA - valB;
              }
            }
            return 0;
          });
        }
        if (typeof limitCount === 'number') {
          return results.slice(0, limitCount);
        }
        return results;
      })
    ),

    findById: jest.fn((id) =>
      makeQuery(() => {
        const found = mockStore.find((item) => item._id === String(id));
        return found ? { ...found } : null;
      })
    ),

    findByIdAndDelete: jest.fn((id) =>
      makeQuery(() => {
        const index = mockStore.findIndex((item) => item._id === String(id));
        if (index === -1) return null;
        const [removed] = mockStore.splice(index, 1);
        return { ...removed };
      })
    ),

    findOneAndUpdate: jest.fn((filter, update) =>
      makeQuery(() => {
        const found = mockStore.find((item) => item.shortCode === filter.shortCode);
        if (!found) return null;
        if (update.$inc && typeof update.$inc.clicks === 'number') {
          found.clicks += update.$inc.clicks;
        }
        if (update.$set && update.$set.lastAccessedAt) {
          found.lastAccessedAt = update.$set.lastAccessedAt;
        }
        return { ...found };
      })
    ),

    countDocuments: jest.fn(async (filter = {}) => {
      if (filter.clicks && filter.clicks.$gt !== undefined) {
        return mockStore.filter((item) => item.clicks > filter.clicks.$gt).length;
      }
      return mockStore.length;
    }),

    aggregate: jest.fn(async () => {
      if (mockStore.length === 0) return [];
      const totalUrls = mockStore.length;
      const totalClicks = mockStore.reduce((sum, item) => sum + item.clicks, 0);
      return [
        {
          _id: null,
          totalUrls,
          totalClicks,
          averageClicks: totalClicks / totalUrls
        }
      ];
    })
  };
});

const Url = require('../backend/models/Url');
const app = require('../backend/app');

describe('ShortLink REST API Automated Tests', () => {
  beforeEach(() => {
    mockStore.length = 0;
    jest.clearAllMocks();
  });

  describe('Health Check Endpoint', () => {
    it('GET /api/health returns 200 and service metadata', async () => {
      const res = await request(app).get('/api/health');

      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('ShortLink');
    });
  });

  describe('URL Generation & Validation', () => {
    it('POST /api/shorten creates a short URL and QR code for a valid long URL', async () => {
      const longUrl = 'https://www.example.com/products/electronics/mobile-phones';

      const res = await request(app)
        .post('/api/shorten')
        .send({ originalUrl: longUrl });

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.originalUrl).toBe(longUrl);
      expect(res.body.data.shortCode).toMatch(/^[a-zA-Z0-9]{6}$/);
      expect(res.body.data.shortUrl).toContain(`/${res.body.data.shortCode}`);
      expect(res.body.data.qrCode).toMatch(/^data:image\/png;base64,/);
      expect(res.body.data.clicks).toBe(0);
    });

    it('POST /api/shorten rejects missing, malformed, and unsupported protocol URLs', async () => {
      const invalidPayloads = [
        {},
        { originalUrl: '' },
        { originalUrl: 'not-a-valid-url' },
        { originalUrl: 'ftp://example.com/file.zip' },
        { originalUrl: 'javascript:alert(1)' }
      ];

      for (const payload of invalidPayloads) {
        const res = await request(app).post('/api/shorten').send(payload);
        expect(res.statusCode).toBe(400);
        expect(res.body.success).toBe(false);
        expect(res.body.error).toBeTruthy();
      }
    });
  });

  describe('Duplicate Short Code Handling', () => {
    it('returns 409 Conflict when customCode already exists', async () => {
      const first = await request(app)
        .post('/api/shorten')
        .send({ originalUrl: 'https://example.com/one', customCode: 'promo26' });
      expect(first.statusCode).toBe(201);

      const second = await request(app)
        .post('/api/shorten')
        .send({ originalUrl: 'https://example.com/two', customCode: 'promo26' });

      expect(second.statusCode).toBe(409);
      expect(second.body.success).toBe(false);
    });

    it('retries automatically if an auto-generated shortCode collides', async () => {
      Url.exists
        .mockResolvedValueOnce({ _id: 'existing-id' })
        .mockResolvedValueOnce(null);

      const res = await request(app)
        .post('/api/shorten')
        .send({ originalUrl: 'https://example.com/collision-safe' });

      expect(res.statusCode).toBe(201);
      expect(Url.exists).toHaveBeenCalledTimes(2);
      expect(res.body.data.shortCode).toBeDefined();
    });
  });

  describe('Short URL Redirection & Click Tracking', () => {
    it('GET /:shortCode redirects to original URL and increments click count', async () => {
      const createRes = await request(app)
        .post('/api/shorten')
        .send({ originalUrl: 'https://nodejs.org/en/docs' });

      const { _id, shortCode } = createRes.body.data;

      const redirectRes = await request(app).get(`/${shortCode}`);
      expect(redirectRes.statusCode).toBe(302);
      expect(redirectRes.headers.location).toBe('https://nodejs.org/en/docs');

      const detailRes = await request(app).get(`/api/urls/${_id}`);
      expect(detailRes.statusCode).toBe(200);
      expect(detailRes.body.data.clicks).toBe(1);
      expect(detailRes.body.data.lastAccessedAt).not.toBeNull();
    });

    it('GET /:shortCode returns 404 for unknown shortCode', async () => {
      const res = await request(app).get('/unknown99');
      expect(res.statusCode).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Listing, Details, Analytics & Deletion', () => {
    it('GET /api/urls and GET /api/analytics return stored URLs and totals', async () => {
      await request(app)
        .post('/api/shorten')
        .send({ originalUrl: 'https://example.com/a', customCode: 'link-a' });
      await request(app)
        .post('/api/shorten')
        .send({ originalUrl: 'https://example.com/b', customCode: 'link-b' });

      await request(app).get('/link-a');
      await request(app).get('/link-a');

      const listRes = await request(app).get('/api/urls');
      expect(listRes.statusCode).toBe(200);
      expect(listRes.body.count).toBe(2);

      const analyticsRes = await request(app).get('/api/analytics');
      expect(analyticsRes.statusCode).toBe(200);
      expect(analyticsRes.body.data.totalUrls).toBe(2);
      expect(analyticsRes.body.data.totalClicks).toBe(2);
      expect(analyticsRes.body.data.activeLinks).toBe(1);
    });

    it('GET /api/urls/:id validates ObjectId format and handles missing IDs', async () => {
      const invalidRes = await request(app).get('/api/urls/not-an-object-id');
      expect(invalidRes.statusCode).toBe(400);

      const missingId = new mongoose.Types.ObjectId().toString();
      const missingRes = await request(app).get(`/api/urls/${missingId}`);
      expect(missingRes.statusCode).toBe(404);
    });

    it('DELETE /api/urls/:id deletes a shortened URL and confirms removal', async () => {
      const createRes = await request(app)
        .post('/api/shorten')
        .send({ originalUrl: 'https://example.com/delete-me' });

      const { _id } = createRes.body.data;

      const deleteRes = await request(app).delete(`/api/urls/${_id}`);
      expect(deleteRes.statusCode).toBe(200);
      expect(deleteRes.body.success).toBe(true);

      const fetchAfterDelete = await request(app).get(`/api/urls/${_id}`);
      expect(fetchAfterDelete.statusCode).toBe(404);
    });
  });
});
