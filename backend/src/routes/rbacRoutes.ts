import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { getAdminOverviewSummary } from '../repositories/authRepository.js';
import { getCurrentUserProfile } from '../services/authService.js';

const rbacRouter = Router();

/**
 * Minimal role-protected endpoints used in Phase 3 to verify backend RBAC.
 * Full dashboard endpoints will be implemented in Phase 4.
 */
rbacRouter.get('/student/profile', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const user = await getCurrentUserProfile(req.authUser!.id);
  res.json({
    success: true,
    message: 'Student portal access granted.',
    data: { user },
  });
});

rbacRouter.get('/faculty/profile', requireAuth, requireRole('FACULTY'), async (req, res) => {
  const user = await getCurrentUserProfile(req.authUser!.id);
  res.json({
    success: true,
    message: 'Faculty portal access granted.',
    data: { user },
  });
});

rbacRouter.get('/admin/overview', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const [user, summary] = await Promise.all([
    getCurrentUserProfile(req.authUser!.id),
    getAdminOverviewSummary(),
  ]);
  res.json({
    success: true,
    message: 'Administrator portal access granted.',
    data: { user, summary },
  });
});

export default rbacRouter;
