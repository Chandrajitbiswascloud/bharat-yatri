import { Router } from 'express';
import { getMe, submitKYC, kycSchema } from './users.controller';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

const router = Router();

router.use(authenticate);

router.get('/me', getMe);
router.post('/kyc', validateBody(kycSchema), submitKYC);

export default router;
