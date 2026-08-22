import { Router } from 'express';
import { issueCard, getCardById, blockCard, issueCardSchema } from './cards.controller';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

const router = Router();

router.use(authenticate);

router.post('/issue', validateBody(issueCardSchema), issueCard);
router.get('/:id', getCardById);
router.patch('/:id/block', blockCard);

export default router;
