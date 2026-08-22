import { Router } from 'express';
import {
  triggerSos,
  resolveSos,
  getGeoZones,
  createFamilyGroup,
  addFamilyMember,
  triggerSosSchema,
  createFamilyGroupSchema,
  addFamilyMemberSchema
} from './safety.controller';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

const router = Router();

router.use(authenticate);

router.post('/sos/trigger', validateBody(triggerSosSchema), triggerSos);
router.post('/sos/:id/resolve', resolveSos);
router.get('/geo-zones', getGeoZones);
router.post('/family-groups', validateBody(createFamilyGroupSchema), createFamilyGroup);
router.post('/family-groups/:id/members', validateBody(addFamilyMemberSchema), addFamilyMember);

export default router;
