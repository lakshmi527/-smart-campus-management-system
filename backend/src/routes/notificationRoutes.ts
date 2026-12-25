import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/database.js';
import { requireAuth, requireCsrfToken, requireRole } from '../middleware/authMiddleware.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { notifyUsers } from '../services/notificationHelper.js';

const notificationRouter = Router();
notificationRouter.use(requireAuth);

const broadcastSchema = z.object({
  title: z.string().trim().min(3).max(150),
  message: z.string().trim().min(5).max(1000),
  targetRole: z.enum(['ALL', 'STUDENT', 'FACULTY']).default('ALL'),
  relatedUrl: z.string().trim().max(255).optional(),
});

notificationRouter.get('/', async (req, res) => {
  const [items, unread] = await Promise.all([
    query(
      `SELECT id, title, message, notification_type, related_url, is_read, read_at, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.authUser!.id],
    ),
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
      [req.authUser!.id],
    ),
  ]);

  res.json({
    success: true,
    message: 'Notifications loaded.',
    data: {
      items: items.rows,
      unreadCount: Number(unread.rows[0]?.total ?? 0),
    },
  });
});

notificationRouter.patch('/:id/read', requireCsrfToken, async (req, res, next) => {
  const r = await query(
    `UPDATE notifications
     SET is_read = TRUE, read_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [String(req.params.id), req.authUser!.id],
  );
  if (r.rows.length === 0) {
    next(new AppError(404, 'Notification not found.'));
    return;
  }
  res.json({ success: true, message: 'Marked as read.', data: null });
});

notificationRouter.post('/read-all', requireCsrfToken, async (req, res) => {
  await query(
    `UPDATE notifications SET is_read = TRUE, read_at = NOW() WHERE user_id = $1 AND is_read = FALSE`,
    [req.authUser!.id],
  );
  res.json({ success: true, message: 'All notifications marked as read.', data: null });
});

notificationRouter.post(
  '/broadcast',
  requireRole('ADMIN'),
  requireCsrfToken,
  validateBody(broadcastSchema),
  async (req, res) => {
    const b = req.body as z.infer<typeof broadcastSchema>;
    const usersRes =
      b.targetRole === 'ALL'
        ? await query<{ id: string }>(`SELECT id FROM users WHERE is_active = TRUE AND account_status = 'APPROVED'`)
        : await query<{ id: string }>(
            `SELECT id FROM users WHERE role = $1 AND is_active = TRUE AND account_status = 'APPROVED'`,
            [b.targetRole],
          );

    await notifyUsers(
      usersRes.rows.map((u) => u.id),
      {
        title: b.title,
        message: b.message,
        type: 'ANNOUNCEMENT',
        relatedUrl: b.relatedUrl,
      },
    );
    res.status(201).json({
      success: true,
      message: `Announcement sent to ${usersRes.rows.length} user(s).`,
      data: { recipients: usersRes.rows.length },
    });
  },
);

export default notificationRouter;
