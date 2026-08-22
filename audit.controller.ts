import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/db';

export async function getUserAccessLogs(req: AuthRequest, res: Response) {
  const currentUserId = req.user?.userId;
  const { userId } = req.params;

  if (currentUserId !== userId && req.user?.role !== 'admin' && req.user?.role !== 'authority') {
    return res.status(403).json({ error: 'Forbidden: You can only view your own transparency access log' });
  }

  // Retrieve all audit logs related to this user (direct actions, grants, or authority accesses)
  const logs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { actorId: userId },
        { resourceId: userId }
      ]
    },
    orderBy: { createdAt: 'desc' }
  });

  return res.json({
    userId,
    transparencyNotice: 'This is an immutable, hash-chained audit ledger recording all system and authority accesses to your private travel data.',
    logCount: logs.length,
    logs
  });
}
