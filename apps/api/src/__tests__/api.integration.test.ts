import 'dotenv/config';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';

// Point tests at isolated TEST_DATABASE_URL before loading app/prisma
process.env.NODE_ENV = 'test';
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}
process.env.AI_PROVIDER = 'gemini';
process.env.GEMINI_API_KEY = '';
process.env.OPENAI_API_KEY = '';

import { createApp } from '../app';
import { prisma } from '../lib/prisma';
import { closeQueueConnections, getPublishingQueue } from '../lib/redis';

const app = createApp();

describe('SocialPilot AI REST API Integration', () => {
  let adminCookie: string;
  let editorCookie: string;
  let viewerCookie: string;
  let isolatedCookie: string;

  let primaryWorkspaceId: string;
  let isolatedWorkspaceId: string;
  let businessProfileId: string;
  let createdPostId: string;
  let flaggedPostId: string;

  beforeAll(async () => {
    // Clean test DB deterministically
    await prisma.publishingAttempt.deleteMany();
    await prisma.publishingJob.deleteMany();
    await prisma.approvalHistory.deleteMany();
    await prisma.postVersion.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.post.deleteMany();
    await prisma.aIContentGeneration.deleteMany();
    await prisma.businessProfile.deleteMany();
    await prisma.workspaceMember.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.user.deleteMany();

    const queue = getPublishingQueue();
    await queue.obliterate({ force: true }).catch(() => undefined);

    // Seed an Editor, Viewer, and Isolated user directly for RBAC & isolation tests
    const passHash = await bcrypt.hash('TestPass123!', 10);
    const adminReg = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Test Admin',
        email: 'admin@test.local',
        password: 'TestPass123!',
        workspaceName: 'Primary Test Workspace',
      })
      .expect(201);

    adminCookie = adminReg.headers['set-cookie'][0];
    primaryWorkspaceId = adminReg.body.data.activeWorkspaceId;

    const editorUser = await prisma.user.create({
      data: { name: 'Test Editor', email: 'editor@test.local', passwordHash: passHash },
    });
    const viewerUser = await prisma.user.create({
      data: { name: 'Test Viewer', email: 'viewer@test.local', passwordHash: passHash },
    });

    await prisma.workspaceMember.createMany({
      data: [
        { workspaceId: primaryWorkspaceId, userId: editorUser.id, role: 'EDITOR' },
        { workspaceId: primaryWorkspaceId, userId: viewerUser.id, role: 'VIEWER' },
      ],
    });

    const editorLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'editor@test.local', password: 'TestPass123!' })
      .expect(200);
    editorCookie = editorLogin.headers['set-cookie'][0];

    const viewerLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'viewer@test.local', password: 'TestPass123!' })
      .expect(200);
    viewerCookie = viewerLogin.headers['set-cookie'][0];

    const isolatedReg = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Isolated User',
        email: 'isolated@test.local',
        password: 'TestPass123!',
        workspaceName: 'Isolated Workspace',
      })
      .expect(201);
    isolatedCookie = isolatedReg.headers['set-cookie'][0];
    isolatedWorkspaceId = isolatedReg.body.data.activeWorkspaceId;
  });

  afterAll(async () => {
    const queue = getPublishingQueue();
    await queue.obliterate({ force: true }).catch(() => undefined);
    await closeQueueConnections();
    await prisma.$disconnect();
  });

  describe('Authentication & Authorization', () => {
    it('rejects unauthenticated access to protected routes', async () => {
      await request(app).get('/api/v1/auth/me').expect(401);
      await request(app).get('/api/v1/posts').expect(401);
    });

    it('rejects invalid login credentials', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'admin@test.local', password: 'WrongPassword!' })
        .expect(401);
      expect(res.body.success).toBe(false);
    });

    it('returns authenticated user and workspace membership on /auth/me', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Cookie', adminCookie)
        .expect(200);
      expect(res.body.data.user.email).toBe('admin@test.local');
      expect(res.body.data.activeWorkspace.id).toBe(primaryWorkspaceId);
    });
  });

  describe('Business Profiles & AI Content Generation', () => {
    it('allows ADMIN to create a business profile and blocks EDITOR/VIEWER', async () => {
      await request(app)
        .post('/api/v1/business-profiles')
        .set('Cookie', editorCookie)
        .send({
          businessName: 'Forbidden Brand',
          industry: 'SaaS',
          description: 'Should be blocked for editor',
          productsAndServices: 'Software',
          targetAudience: 'Managers',
          brandVoice: 'Clear',
        })
        .expect(403);

      const res = await request(app)
        .post('/api/v1/business-profiles')
        .set('Cookie', adminCookie)
        .send({
          businessName: 'Rudra Test Co',
          industry: 'Workflow Software',
          description: 'Builds structured approval automation tools for remote teams.',
          website: 'https://rudratest.example.com',
          productsAndServices: 'Approval Engine, Audit Trail',
          targetAudience: 'Operations directors and team leads',
          brandVoice: 'Direct, transparent, factual',
          preferredTone: 'PROFESSIONAL',
          approvedFacts: ['Maintains immutable approval audit logs'],
          prohibitedClaims: ['100% uptime guarantee', 'SOC 2 certified'],
        })
        .expect(201);

      businessProfileId = res.body.data.id;
      expect(businessProfileId).toBeTruthy();
    });

    it('reports Demo Mode when AI API keys are absent and generates validated structured output', async () => {
      const statusRes = await request(app)
        .get('/api/v1/ai/status')
        .set('Cookie', adminCookie)
        .expect(200);
      expect(statusRes.body.data.isDemoMode).toBe(true);
      expect(statusRes.body.data.activeProvider).toBe('demo');

      const genRes = await request(app)
        .post('/api/v1/ai/generate')
        .set('Cookie', editorCookie)
        .send({
          businessProfileId,
          topic: 'Consistent team approvals without spreadsheets',
          objective: 'EDUCATIONAL',
          targetAudience: 'Operations directors',
          platform: 'FACEBOOK',
          tone: 'PROFESSIONAL',
          language: 'English',
          keywords: ['approvals', 'operations'],
          desiredLength: 'MEDIUM',
        })
        .expect(201);

      expect(genRes.body.data.generation.isDemoMode).toBe(true);
      expect(genRes.body.data.generation.caption).toContain('Rudra Test Co');
      expect(genRes.body.data.generation.hashtags.length).toBeGreaterThan(0);

      const regenRes = await request(app)
        .post('/api/v1/ai/regenerate')
        .set('Cookie', editorCookie)
        .send({
          generationId: genRes.body.data.generation.id,
          feedback: 'Emphasize clarity',
        })
        .expect(201);

      expect(regenRes.body.data.generation.parentGenerationId).toBe(
        genRes.body.data.generation.id,
      );
    });
  });

  describe('Posts CRUD, Workspace Isolation & Approval Workflow', () => {
    it('creates, updates, and duplicates drafts while enforcing workspace isolation', async () => {
      const createRes = await request(app)
        .post('/api/v1/posts')
        .set('Cookie', editorCookie)
        .send({
          businessProfileId,
          headline: 'Operational Clarity Weekly',
          caption: 'Rudra Test Co maintains immutable approval audit logs for remote teams.',
          hashtags: ['Operations', 'Governance'],
          cta: 'Review our workflow template.',
          targetPlatforms: ['FACEBOOK', 'INSTAGRAM'],
        })
        .expect(201);

      createdPostId = createRes.body.data.post.id;
      expect(createRes.body.data.post.status).toBe('DRAFT');

      // Isolated user cannot access primary workspace post via direct ID or header spoofing
      await request(app)
        .get(`/api/v1/posts/${createdPostId}`)
        .set('Cookie', isolatedCookie)
        .expect(404);

      await request(app)
        .get('/api/v1/posts')
        .set('Cookie', isolatedCookie)
        .set('X-Workspace-Id', primaryWorkspaceId)
        .expect(403);

      expect(isolatedWorkspaceId).not.toBe(primaryWorkspaceId);

      // Viewer cannot mutate posts
      await request(app)
        .post(`/api/v1/posts/${createdPostId}/submit-approval`)
        .set('Cookie', viewerCookie)
        .expect(403);

      // Duplicate draft and delete duplicate
      const dupRes = await request(app)
        .post(`/api/v1/posts/${createdPostId}/duplicate`)
        .set('Cookie', editorCookie)
        .expect(201);

      await request(app)
        .delete(`/api/v1/posts/${dupRes.body.data.id}`)
        .set('Cookie', editorCookie)
        .expect(200);
    });

    it('cannot schedule or publish unapproved posts', async () => {
      await request(app)
        .post(`/api/v1/posts/${createdPostId}/publish-now`)
        .set('Cookie', adminCookie)
        .expect(409);

      const futureIso = new Date(Date.now() + 3600_000).toISOString();
      await request(app)
        .post(`/api/v1/posts/${createdPostId}/schedule`)
        .set('Cookie', adminCookie)
        .send({ scheduledAt: futureIso })
        .expect(409);
    });

    it('enforces approval permissions, claim review, audit history, and edit invalidation', async () => {
      // Editor submits clean post for approval
      await request(app)
        .post(`/api/v1/posts/${createdPostId}/submit-approval`)
        .set('Cookie', editorCookie)
        .expect(200);

      // Editor cannot approve their own or anyone else's post
      await request(app)
        .post(`/api/v1/posts/${createdPostId}/approve`)
        .set('Cookie', editorCookie)
        .send({ confirmClaimsReviewed: true })
        .expect(403);

      // Viewer cannot approve
      await request(app)
        .post(`/api/v1/posts/${createdPostId}/approve`)
        .set('Cookie', viewerCookie)
        .send({ confirmClaimsReviewed: true })
        .expect(403);

      // Admin approves clean post
      const approveRes = await request(app)
        .post(`/api/v1/posts/${createdPostId}/approve`)
        .set('Cookie', adminCookie)
        .send({ note: 'Verified against approved facts', confirmClaimsReviewed: true })
        .expect(200);

      expect(approveRes.body.data.status).toBe('APPROVED');
      expect(approveRes.body.data.approvedContentHash).toBeTruthy();

      // Editing an approved post invalidates approval and writes APPROVAL_INVALIDATED audit entry
      const editRes = await request(app)
        .patch(`/api/v1/posts/${createdPostId}`)
        .set('Cookie', editorCookie)
        .send({ caption: 'Updated caption text after approval.' })
        .expect(200);

      expect(editRes.body.data.approvalInvalidated).toBe(true);
      expect(editRes.body.data.post.status).toBe('DRAFT');
      expect(editRes.body.data.post.approvedContentHash).toBeNull();

      const detailRes = await request(app)
        .get(`/api/v1/posts/${createdPostId}`)
        .set('Cookie', adminCookie)
        .expect(200);

      expect(
        detailRes.body.data.post.approvalHistory.some(
          (h: { action: string }) => h.action === 'APPROVAL_INVALIDATED',
        ),
      ).toBe(true);
    });

    it('flags unsupported claims and requires explicit review acknowledgement before approval, plus supports rejection', async () => {
      const flaggedRes = await request(app)
        .post('/api/v1/posts')
        .set('Cookie', editorCookie)
        .send({
          businessProfileId,
          headline: 'Guaranteed $99 offer',
          caption: 'Our SOC 2 certified service includes a 100% uptime guarantee.',
          hashtags: ['Offer'],
          cta: 'Buy risk-free',
          targetPlatforms: ['FACEBOOK'],
          submitForApproval: true,
        })
        .expect(201);

      flaggedPostId = flaggedRes.body.data.post.id;
      expect(flaggedRes.body.data.post.claimWarnings.length).toBeGreaterThan(0);

      // Cannot approve without explicit confirmClaimsReviewed: true
      await request(app)
        .post(`/api/v1/posts/${flaggedPostId}/approve`)
        .set('Cookie', adminCookie)
        .send({ confirmClaimsReviewed: false })
        .expect(400);

      // Reject with reason
      const rejectRes = await request(app)
        .post(`/api/v1/posts/${flaggedPostId}/reject`)
        .set('Cookie', adminCookie)
        .send({ reason: 'Remove prohibited SOC 2 and uptime guarantee claims' })
        .expect(200);

      expect(rejectRes.body.data.status).toBe('REJECTED');
    });
  });

  describe('Scheduling, Immediate Publishing & Duplicate Prevention', () => {
    it('rejects past schedule dates, schedules future approved posts, cancels, and prevents duplicate publish-now jobs', async () => {
      // Re-submit & approve createdPostId
      await request(app)
        .post(`/api/v1/posts/${createdPostId}/submit-approval`)
        .set('Cookie', editorCookie)
        .expect(200);

      await request(app)
        .post(`/api/v1/posts/${createdPostId}/approve`)
        .set('Cookie', adminCookie)
        .send({ confirmClaimsReviewed: true })
        .expect(200);

      // Reject past timestamp
      await request(app)
        .post(`/api/v1/posts/${createdPostId}/schedule`)
        .set('Cookie', adminCookie)
        .send({ scheduledAt: new Date(Date.now() - 60_000).toISOString() })
        .expect(400);

      // Schedule valid future UTC timestamp
      const futureIso = new Date(Date.now() + 7200_000).toISOString();
      const schedRes = await request(app)
        .post(`/api/v1/posts/${createdPostId}/schedule`)
        .set('Cookie', adminCookie)
        .send({ scheduledAt: futureIso })
        .expect(200);

      expect(schedRes.body.data.status).toBe('SCHEDULED');
      expect(schedRes.body.data.jobs).toHaveLength(2); // FACEBOOK & INSTAGRAM

      // Cancel schedule and re-open/approve for publish-now test
      const cancelRes = await request(app)
        .post(`/api/v1/posts/${createdPostId}/cancel-schedule`)
        .set('Cookie', adminCookie)
        .expect(200);
      expect(cancelRes.body.data.status).toBe('CANCELLED');

      await request(app)
        .post(`/api/v1/posts/${createdPostId}/reopen-draft`)
        .set('Cookie', adminCookie)
        .expect(200);
      await request(app)
        .post(`/api/v1/posts/${createdPostId}/submit-approval`)
        .set('Cookie', adminCookie)
        .expect(200);
      await request(app)
        .post(`/api/v1/posts/${createdPostId}/approve`)
        .set('Cookie', adminCookie)
        .send({ confirmClaimsReviewed: true })
        .expect(200);

      // Immediate publishing + duplicate prevention
      const [firstPub, secondPub] = await Promise.all([
        request(app)
          .post(`/api/v1/posts/${createdPostId}/publish-now`)
          .set('Cookie', adminCookie),
        request(app)
          .post(`/api/v1/posts/${createdPostId}/publish-now`)
          .set('Cookie', adminCookie),
      ]);

      expect(firstPub.status).toBe(200);
      expect(secondPub.status).toBe(200);

      const jobCount = await prisma.publishingJob.count({
        where: { postId: createdPostId },
      });
      // Exactly 2 jobs (1 per target platform), zero duplicates!
      expect(jobCount).toBe(2);
    });
  });
});
