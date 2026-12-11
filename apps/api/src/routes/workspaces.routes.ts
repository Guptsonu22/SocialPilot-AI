import { Router } from 'express';
import bcrypt from 'bcrypt';
import {
  addWorkspaceMemberSchema,
  createWorkspaceSchema,
  updateWorkspaceMemberRoleSchema,
  updateWorkspaceSchema,
} from '@socialpilot/shared';
import { prisma } from '../lib/prisma';
import { asyncHandler, BadRequestError, ConflictError, NotFoundError } from '../lib/errors';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const memberships = await prisma.workspaceMember.findMany({
      where: { userId: req.auth!.userId },
      include: { workspace: true },
      orderBy: { createdAt: 'asc' },
    });

    return res.json({
      success: true,
      data: memberships.map((m) => ({
        id: m.workspace.id,
        name: m.workspace.name,
        slug: m.workspace.slug,
        defaultTimezone: m.workspace.defaultTimezone,
        role: m.role,
      })),
    });
  }),
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = createWorkspaceSchema.parse(req.body);
    const slugBase = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const slug = `${slugBase || 'workspace'}-${Math.random().toString(36).slice(2, 7)}`;

    const workspace = await prisma.$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: {
          name: input.name,
          slug,
          defaultTimezone: input.defaultTimezone,
        },
      });
      await tx.workspaceMember.create({
        data: {
          workspaceId: ws.id,
          userId: req.auth!.userId,
          role: 'ADMIN',
        },
      });
      return ws;
    });

    return res.status(201).json({
      success: true,
      data: { ...workspace, role: 'ADMIN' },
    });
  }),
);

router.patch(
  '/current',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const input = updateWorkspaceSchema.parse(req.body);
    const updated = await prisma.workspace.update({
      where: { id: req.auth!.workspaceId },
      data: input,
    });
    return res.json({ success: true, data: updated });
  }),
);

router.get(
  '/current/members',
  asyncHandler(async (req, res) => {
    const members = await prisma.workspaceMember.findMany({
      where: { workspaceId: req.auth!.workspaceId },
      include: {
        user: { select: { id: true, name: true, email: true, timezone: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return res.json({
      success: true,
      data: members.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        user: m.user,
        createdAt: m.createdAt,
      })),
    });
  }),
);

router.post(
  '/current/members',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const input = addWorkspaceMemberSchema.parse(req.body);
    let targetUser = await prisma.user.findUnique({ where: { email: input.email } });

    if (!targetUser) {
      if (!input.name || !input.password) {
        throw new BadRequestError(
          'User does not exist yet; provide name and password (8+ chars) to create their seat',
        );
      }
      const passwordHash = await bcrypt.hash(input.password, 10);
      targetUser = await prisma.user.create({
        data: {
          email: input.email,
          name: input.name,
          passwordHash,
        },
      });
    }

    const existingMember = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: req.auth!.workspaceId,
          userId: targetUser.id,
        },
      },
    });

    if (existingMember) {
      throw new ConflictError('User is already a member of this workspace');
    }

    const member = await prisma.workspaceMember.create({
      data: {
        workspaceId: req.auth!.workspaceId,
        userId: targetUser.id,
        role: input.role,
      },
      include: {
        user: { select: { id: true, name: true, email: true, timezone: true } },
      },
    });

    return res.status(201).json({ success: true, data: member });
  }),
);

router.patch(
  '/current/members/:memberId',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const input = updateWorkspaceMemberRoleSchema.parse(req.body);
    const member = await prisma.workspaceMember.findFirst({
      where: { id: req.params.memberId, workspaceId: req.auth!.workspaceId },
    });
    if (!member) {
      throw new NotFoundError('Workspace member not found');
    }
    if (member.userId === req.auth!.userId && input.role !== 'ADMIN') {
      throw new BadRequestError('You cannot downgrade your own ADMIN role');
    }
    const updated = await prisma.workspaceMember.update({
      where: { id: member.id },
      data: { role: input.role },
      include: { user: { select: { id: true, name: true, email: true, timezone: true } } },
    });
    return res.json({ success: true, data: updated });
  }),
);

router.delete(
  '/current/members/:memberId',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const member = await prisma.workspaceMember.findFirst({
      where: { id: req.params.memberId, workspaceId: req.auth!.workspaceId },
    });
    if (!member) {
      throw new NotFoundError('Workspace member not found');
    }
    if (member.userId === req.auth!.userId) {
      throw new BadRequestError('You cannot remove yourself from the workspace');
    }
    await prisma.workspaceMember.delete({ where: { id: member.id } });
    return res.json({ success: true, data: { deleted: true } });
  }),
);

export default router;
