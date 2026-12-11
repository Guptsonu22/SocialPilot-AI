import { Router } from 'express';

const router = Router();

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'SocialPilot AI REST API',
    version: '1.0.0',
    description:
      'REST API for SocialPilot AI: Auth, Workspaces, Business Profiles, AI Content Generation, Post Workflows, Approvals, BullMQ Scheduling, Mock Publishing, Analytics, and Notifications.',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/health': { get: { summary: 'Database and Redis health check' } },
    '/auth/register': { post: { summary: 'Register user and create workspace' } },
    '/auth/login': { post: { summary: 'Login and issue HttpOnly JWT cookie' } },
    '/auth/logout': { post: { summary: 'Clear session cookie' } },
    '/auth/me': { get: { summary: 'Get authenticated user and workspaces' } },
    '/business-profiles': {
      get: { summary: 'List workspace business profiles' },
      post: { summary: 'Create business profile (ADMIN)' },
    },
    '/business-profiles/{id}': {
      get: { summary: 'Get business profile details' },
      patch: { summary: 'Update business profile (ADMIN)' },
      delete: { summary: 'Delete unused business profile (ADMIN)' },
    },
    '/ai/status': { get: { summary: 'Inspect active AI provider or Demo Mode status' } },
    '/ai/generate': { post: { summary: 'Generate structured social content grounded in profile' } },
    '/ai/regenerate': { post: { summary: 'Regenerate content with refinement feedback' } },
    '/ai/history': { get: { summary: 'List workspace AI generation history' } },
    '/posts': {
      get: { summary: 'List/search/filter/paginate posts' },
      post: { summary: 'Create draft or submit post for approval' },
    },
    '/posts/{id}': {
      get: { summary: 'Get post with versions, approval history, and jobs' },
      patch: { summary: 'Update post (invalidates approval if already approved)' },
      delete: { summary: 'Delete draft/rejected/cancelled post' },
    },
    '/posts/{id}/duplicate': { post: { summary: 'Duplicate post into a new draft' } },
    '/posts/{id}/submit-approval': { post: { summary: 'Submit draft/rejected post for approval' } },
    '/approvals': { get: { summary: 'Get pending/approved/rejected posts and audit history' } },
    '/posts/{id}/approve': { post: { summary: 'Approve post (ADMIN, enforces claim review)' } },
    '/posts/{id}/reject': { post: { summary: 'Reject or request changes with reason (ADMIN)' } },
    '/posts/{id}/schedule': { post: { summary: 'Schedule approved post via BullMQ (ADMIN)' } },
    '/posts/{id}/publish-now': { post: { summary: 'Queue immediate mock publishing via BullMQ (ADMIN)' } },
    '/posts/{id}/cancel-schedule': { post: { summary: 'Cancel scheduled/queued post (ADMIN)' } },
    '/publishing/jobs': { get: { summary: 'List publishing jobs with attempt logs' } },
    '/publishing/jobs/{id}': { get: { summary: 'Get publishing job details' } },
    '/publishing/jobs/{id}/retry': { post: { summary: 'Retry failed publishing job (ADMIN)' } },
    '/publishing/jobs/{id}/cancel': { post: { summary: 'Cancel queued/scheduled job (ADMIN)' } },
    '/publishing/history': { get: { summary: 'List completed/failed/cancelled publishing history' } },
    '/analytics/overview': { get: { summary: 'Workspace KPI overview & recent activity' } },
    '/analytics/publishing': { get: { summary: 'Daily publishing timeline & status counts' } },
    '/analytics/platforms': { get: { summary: 'Platform distribution & success rates' } },
    '/notifications': { get: { summary: 'List workspace notifications' } },
    '/notifications/{id}/read': { patch: { summary: 'Mark notification read' } },
  },
};

router.get('/', (_req, res) => {
  res.json(openApiSpec);
});

export default router;
