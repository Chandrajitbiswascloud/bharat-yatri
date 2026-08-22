import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/db';
import { z } from 'zod';
import { createChainedAuditLog } from '../../utils/hashChain';

export const createAccessGrantSchema = z.object({
  userId: z.string(),
  caseId: z.string().min(3),
  legalBasis: z.enum(['sos', 'warrant', 'missing_person', 'anomaly']),
  expiresHours: z.number().int().positive().default(24)
});

export async function createAccessGrant(req: AuthRequest, res: Response) {
  const authorityId = req.user?.userId;
  const { userId, caseId, legalBasis, expiresHours } = req.body;

  if (!authorityId) return res.status(401).json({ error: 'Unauthorized' });

  // Verify target user exists
  const targetUser = await prisma.user.findUnique({ where: { id: userId } });
  if (!targetUser) {
    return res.status(404).json({ error: 'Target user not found' });
  }

  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + (expiresHours || 24));

  const grant = await prisma.accessGrant.create({
    data: {
      authorityId,
      userId,
      caseId,
      legalBasis,
      grantedBy: req.user?.phone || 'AUTHORITY_OFFICER',
      expiresAt
    }
  });

  // Write tamper-evident AuditLog entry
  await createChainedAuditLog(prisma, {
    actorType: 'authority',
    actorId: authorityId,
    action: 'AUTHORITY_ACCESS_GRANTED',
    resourceType: 'AccessGrant',
    resourceId: grant.id,
    reason: `Authority granted access to user ${userId} data under legal basis '${legalBasis}'. Case ID: ${caseId}`
  });

  return res.status(201).json({
    message: 'Access grant issued and logged to immutable tamper-evident audit ledger',
    grant
  });
}

export async function getTransportDashboard(req: AuthRequest, res: Response) {
  // Anonymized/Aggregated stats ONLY - Privacy Preserving
  const totalTravelEvents = await prisma.travelEvent.count();
  const totalCardsIssued = await prisma.card.count();
  const activePasses = await prisma.pass.count({ where: { status: 'active' } });

  const eventsByMode = await prisma.travelEvent.groupBy({
    by: ['mode'],
    _count: { id: true },
    _sum: { fare: true }
  });

  return res.json({
    dashboard: 'National Transport Analytics (Anonymized)',
    totalTravelEvents,
    totalCardsIssued,
    activePasses,
    modeBreakdown: eventsByMode.map(m => ({
      mode: m.mode,
      count: m._count.id,
      totalFareCollected: m._sum.fare || 0
    }))
  });
}

export async function getTourismDashboard(req: AuthRequest, res: Response) {
  // Anonymized/Aggregated stats ONLY - Privacy Preserving
  const totalMonuments = await prisma.monument.count();
  
  const monumentEvents = await prisma.travelEvent.findMany({
    where: { mode: 'monument' }
  });

  const totalTicketsBooked = monumentEvents.length;
  const totalRevenue = monumentEvents.reduce((acc, curr) => acc + Number(curr.fare), 0);

  return res.json({
    dashboard: 'National Smart Tourism Analytics (Anonymized)',
    totalMonuments,
    totalTicketsBooked,
    totalRevenueCollected: totalRevenue
  });
}
