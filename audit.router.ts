import { Router } from 'express';
import { getUserAccessLogs } from './audit.controller';
import { authenticate } from '../../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/access-log/:userId', getUserAccessLogs);

export default router;
