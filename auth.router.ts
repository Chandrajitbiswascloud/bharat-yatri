import { Router } from 'express';
import { register, login, refreshToken, registerSchema, loginSchema } from './auth.controller';
import { validateBody } from '../../middleware/validate';
import { authLimiter } from '../../middleware/rateLimit';

const router = Router();

router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/refresh', authLimiter, refreshToken);

export default router;
