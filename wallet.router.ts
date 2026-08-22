import { Router } from 'express';
import { getWallet, topupWallet, getWalletTransactions, topupSchema } from './wallet.controller';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

const router = Router();

router.use(authenticate);

router.get('/', getWallet);
router.post('/topup', validateBody(topupSchema), topupWallet);
router.get('/transactions', getWalletTransactions);

export default router;
