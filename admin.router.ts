import { Router } from 'express';
import {
  createAccessGrant,
  getTransportDashboard,
  getTourismDashboard,
  createAccessGrantSchema
} from './admin.controller';
import { authenticate, authorizeRoles } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

const router = Router();

router.use(authenticate);

// Authority / Admin only routes
router.post('/access-grant', authorizeRoles('authority', 'admin'), validateBody(createAccessGrantSchema), createAccessGrant);
router.get('/dashboard/transport', authorizeRoles('authority', 'admin'), getTransportDashboard);
router.get('/dashboard/tourism', authorizeRoles('authority', 'admin'), getTourismDashboard);

export default router;
