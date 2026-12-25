import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import {
  getAuthOptions,
  handleChangePassword,
  handleLogin,
  handleLogout,
  handleMe,
  handleRegister,
} from '../controllers/authController.js';
import { requireAuth, requireCsrfToken } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';
import {
  changePasswordSchema,
  loginSchema,
  studentRegisterSchema,
} from '../validators/authValidators.js';

const authRouter = Router();

// Stricter rate limit on login & registration to mitigate brute-force attacks.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please wait 15 minutes and try again.',
  },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many registration attempts from this device. Please try again later.',
  },
});

authRouter.get('/options', getAuthOptions);
authRouter.post('/register', registerLimiter, validateBody(studentRegisterSchema), handleRegister);
authRouter.post('/login', loginLimiter, validateBody(loginSchema), handleLogin);
authRouter.post('/logout', requireCsrfToken, handleLogout);
authRouter.get('/me', requireAuth, handleMe);
authRouter.post(
  '/change-password',
  requireAuth,
  requireCsrfToken,
  validateBody(changePasswordSchema),
  handleChangePassword,
);

export default authRouter;
