import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { asyncHandler, NotFoundError } from '../lib/errors';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const notifications = await prisma.notification.findMany({
      where: {
        workspaceId: req.auth!.workspaceId,
        OR: [{ userId: null }, { userId: req.auth!.userId }],
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    return res.json({
      success: true,
      data: { items: notifications, unreadCount },
    });
  }),
);

router.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const notification = await prisma.notification.findFirst({
      where: {
        id: req.params.id,
        workspaceId: req.auth!.workspaceId,
        OR: [{ userId: null }, { userId: req.auth!.userId }],
      },
    });

    if (!notification) {
      throw new NotFoundError('Notification not found');
    }

    const updated = await prisma.notification.update({
      where: { id: notification.id },
      data: { isRead: true, readAt: new Date() },
    });

    return res.json({ success: true, data: updated });
  }),
);

router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({
      where: {
        workspaceId: req.auth!.workspaceId,
        isRead: false,
        OR: [{ userId: null }, { userId: req.auth!.userId }],
      },
      data: { isRead: true, readAt: new Date() },
    });
    return res.json({ success: true, data: { updated: true } });
  }),
);

export default router;
