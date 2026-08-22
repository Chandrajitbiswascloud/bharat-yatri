import { Router } from 'express';
import { getMonuments, bookMonumentTicket } from './tourism.controller';
import { authenticate } from '../../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/monuments', getMonuments);
router.post('/monuments/:id/book', bookMonumentTicket);

export default router;
