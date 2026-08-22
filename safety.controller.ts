import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/db';
import { z } from 'zod';
import { emitSosAlert } from '../../sockets/sosSocket';
import { createChainedAuditLog } from '../../utils/hashChain';

export const triggerSosSchema = z.object({
  lat: z.number(),
  lng: z.number()
});

export const createFamilyGroupSchema = z.object({
  name: z.string().min(2)
});

export const addFamilyMemberSchema = z.object({
  memberUserId: z.string(),
  permissionLevel: z.enum(['view_location', 'full']).default('view_location')
});

export async function triggerSos(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { lat, lng } = req.body;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  // 1. Create SosEvent
  const sosEvent = await prisma.sosEvent.create({
    data: {
      userId,
      lat,
      lng,
      status: 'open'
    },
    include: {
      user: { select: { id: true, name: true, phone: true } }
    }
  });

  // 2. Emit Socket.io event to 'authorities' room
  emitSosAlert({
    sosId: sosEvent.id,
    userId: sosEvent.userId,
    userName: sosEvent.user.name,
    userPhone: sosEvent.user.phone,
    lat,
    lng,
    triggeredAt: sosEvent.triggeredAt
  });

  // 3. Auto-create short-lived AccessGrant for Emergency Authorities (expires in 2 hours)
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + 2);

  const grant = await prisma.accessGrant.create({
    data: {
      authorityId: 'EMERGENCY-RESPONSE-AUTHORITY-01',
      userId,
      caseId: `SOS-CASE-${sosEvent.id}`,
      legalBasis: 'sos',
      grantedBy: 'SYSTEM_AUTOMATIC_SOS_TRIGGER',
      expiresAt
    }
  });

  // 4. Write AuditLog entry
  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'SOS_TRIGGERED',
    resourceType: 'SosEvent',
    resourceId: sosEvent.id,
    reason: `Emergency SOS triggered at coordinates [${lat}, ${lng}]. Emergency AccessGrant created: ${grant.id}`
  });

  return res.status(201).json({
    message: 'Emergency SOS Alert triggered! Authorities and emergency contacts have been notified.',
    sosEvent,
    accessGrantExpiry: expiresAt
  });
}

export async function resolveSos(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { id } = req.params;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const sosEvent = await prisma.sosEvent.findUnique({ where: { id } });
  if (!sosEvent) return res.status(404).json({ error: 'SOS Event not found' });

  const updatedSos = await prisma.sosEvent.update({
    where: { id },
    data: {
      status: 'resolved',
      resolvedAt: new Date()
    }
  });

  await createChainedAuditLog(prisma, {
    actorType: req.user?.role === 'authority' ? 'authority' : 'user',
    actorId: userId,
    action: 'SOS_RESOLVED',
    resourceType: 'SosEvent',
    resourceId: sosEvent.id,
    reason: 'Emergency SOS event resolved'
  });

  return res.json({
    message: 'SOS Event resolved',
    sosEvent: updatedSos
  });
}

export async function getGeoZones(req: AuthRequest, res: Response) {
  const geoZones = await prisma.geoZone.findMany({
    orderBy: { name: 'asc' }
  });
  return res.json(geoZones);
}

export async function createFamilyGroup(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { name } = req.body;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const group = await prisma.familyGroup.create({
    data: {
      ownerUserId: userId,
      name
    }
  });

  // Owner is auto-added as full member
  await prisma.familyMember.create({
    data: {
      groupId: group.id,
      userId,
      permissionLevel: 'full'
    }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'FAMILY_GROUP_CREATED',
    resourceType: 'FamilyGroup',
    resourceId: group.id,
    reason: `Created opt-in family safety group '${name}'`
  });

  return res.status(201).json(group);
}

export async function addFamilyMember(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { id } = req.params; // Group ID
  const { memberUserId, permissionLevel } = req.body;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const group = await prisma.familyGroup.findUnique({ where: { id } });
  if (!group || group.ownerUserId !== userId) {
    return res.status(403).json({ error: 'Forbidden: only group owner can add members' });
  }

  const member = await prisma.familyMember.create({
    data: {
      groupId: id,
      userId: memberUserId,
      permissionLevel: permissionLevel || 'view_location'
    }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'FAMILY_MEMBER_ADDED',
    resourceType: 'FamilyMember',
    resourceId: member.id,
    reason: `Added user ${memberUserId} to family safety group`
  });

  return res.status(201).json(member);
}
