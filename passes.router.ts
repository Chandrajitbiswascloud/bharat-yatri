import { Router } from 'express';
import { purchasePass, getActivePasses, purchasePassSchema } from './passes.controller';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

const router = Router();

router.use(authenticate);

router.post('/purchase', validateBody(purchasePassSchema), purchasePass);
router.get('/active', getActivePasses);

export default router;
