import { Router } from 'express';
import { tapIn, tapOut, getTravelHistory, tapInSchema, tapOutSchema } from './travel.controller';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

const router = Router();

router.use(authenticate);

router.post('/tap-in', validateBody(tapInSchema), tapIn);
router.post('/tap-out', validateBody(tapOutSchema), tapOut);
router.get('/history', getTravelHistory);

export default router;
