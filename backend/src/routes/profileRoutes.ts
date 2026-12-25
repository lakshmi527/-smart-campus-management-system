import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/database.js';
import { requireAuth, requireCsrfToken } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';
import { getCurrentUserProfile } from '../services/authService.js';

const profileRouter = Router();
profileRouter.use(requireAuth);

/**
 * Only safe personal fields can be edited by the logged-in user.
 * `.strict()` blocks role, cgpa, account_status, or eligibility tampering!
 */
const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(20).optional().nullable(),
    notificationPreferences: z
      .object({
        timetable: z.boolean().optional(),
        elective: z.boolean().optional(),
        event: z.boolean().optional(),
        club: z.boolean().optional(),
        announcement: z.boolean().optional(),
      })
      .optional(),
  })
  .strict();

profileRouter.get('/', async (req, res) => {
  const [user, prefsRes] = await Promise.all([
    getCurrentUserProfile(req.authUser!.id),
    query<{ notification_preferences: Record<string, boolean> }>(
      `SELECT notification_preferences FROM users WHERE id = $1`,
      [req.authUser!.id],
    ),
  ]);
  res.json({
    success: true,
    message: 'Profile loaded.',
    data: { user, notificationPreferences: prefsRes.rows[0]?.notification_preferences ?? {} },
  });
});

profileRouter.patch('/', requireCsrfToken, validateBody(updateProfileSchema), async (req, res) => {
  const b = req.body as z.infer<typeof updateProfileSchema>;
  await query(
    `UPDATE users
     SET full_name = COALESCE($1, full_name),
         phone = COALESCE($2, phone),
         notification_preferences = CASE
           WHEN $3::jsonb IS NOT NULL THEN notification_preferences || $3::jsonb
           ELSE notification_preferences
         END
     WHERE id = $4`,
    [
      b.fullName ?? null,
      b.phone === undefined ? null : b.phone,
      b.notificationPreferences ? JSON.stringify(b.notificationPreferences) : null,
      req.authUser!.id,
    ],
  );
  const user = await getCurrentUserProfile(req.authUser!.id);
  res.json({ success: true, message: 'Profile updated successfully.', data: { user } });
});

export default profileRouter;
