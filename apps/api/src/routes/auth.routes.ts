import { Router } from 'express';
import bcrypt from 'bcrypt';
import { loginSchema, registerSchema } from '@socialpilot/shared';
import { prisma } from '../lib/prisma';
import { wakeWorker } from '../lib/worker-wake';
import { asyncHandler, ConflictError, UnauthorizedError } from '../lib/errors';
import {
  authenticate,
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
} from '../middleware/auth';

const router = Router();

function makeUniqueSlug(baseName: string): string {
  const clean = baseName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${clean || 'workspace'}-${suffix}`;
}

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const workspaceName = input.workspaceName?.trim() || `${input.name.split(' ')[0]}'s Studio`;

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          timezone: input.timezone,
        },
      });

      const workspace = await tx.workspace.create({
        data: {
          name: workspaceName,
          slug: makeUniqueSlug(workspaceName),
          defaultTimezone: input.timezone,
        },
      });

      await tx.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: user.id,
          role: 'ADMIN',
        },
      });

      return { user, workspace };
    });

    const token = signAuthToken(result.user);
    setAuthCookie(res, token);

    return res.status(201).json({
      success: true,
      data: {
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          timezone: result.user.timezone,
        },
        workspaces: [
          {
            id: result.workspace.id,
            name: result.workspace.name,
            slug: result.workspace.slug,
            defaultTimezone: result.workspace.defaultTimezone,
            role: 'ADMIN',
          },
        ],
        activeWorkspaceId: result.workspace.id,
        token,
      },
    });
  }),
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      include: {
        memberships: {
          include: { workspace: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);
    wakeWorker();

    const workspaces = user.memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      defaultTimezone: m.workspace.defaultTimezone,
      role: m.role,
    }));

    return res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          timezone: user.timezone,
        },
        workspaces,
        activeWorkspaceId: workspaces[0]?.id ?? null,
        token,
      },
    });
  }),
);

router.post(
  '/logout',
  asyncHandler(async (_req, res) => {
    clearAuthCookie(res);
    return res.json({ success: true, data: { message: 'Logged out successfully' } });
  }),
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    wakeWorker();
    const memberships = await prisma.workspaceMember.findMany({
      where: { userId: req.auth!.userId },
      include: { workspace: true },
      orderBy: { createdAt: 'asc' },
    });

    return res.json({
      success: true,
      data: {
        user: {
          id: req.auth!.userId,
          email: req.auth!.email,
          name: req.auth!.name,
          timezone: req.auth!.timezone,
        },
        workspaces: memberships.map((m) => ({
          id: m.workspace.id,
          name: m.workspace.name,
          slug: m.workspace.slug,
          defaultTimezone: m.workspace.defaultTimezone,
          role: m.role,
        })),
        activeWorkspace: {
          id: req.auth!.workspaceId,
          name: req.auth!.workspaceName,
          role: req.auth!.role,
        },
      },
    });
  }),
);

export default router;
