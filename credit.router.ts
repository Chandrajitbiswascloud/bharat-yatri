import { Router } from 'express';
import { applyCredit, getEmiSchedule, payEmiInstallment, applyCreditSchema } from './credit.controller';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

const router = Router();

router.use(authenticate);

router.post('/apply', validateBody(applyCreditSchema), applyCredit);
router.get('/emi-schedule', getEmiSchedule);
router.post('/emi/:id/pay', payEmiInstallment);

export default router;
