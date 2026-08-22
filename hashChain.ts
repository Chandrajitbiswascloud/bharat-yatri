import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';

const GENESIS_HASH = 'GENESIS_HASH_00000000000000000000000000000000000000000000000000000000';

export function calculateAuditHash(
  prevHash: string,
  actorId: string,
  action: string,
  resourceId: string,
  timestamp: string
): string {
  const payload = `${prevHash}|${actorId}|${action}|${resourceId}|${timestamp}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export async function createChainedAuditLog(
  prisma: PrismaClient,
  params: {
    actorType: string;
    actorId: string;
    action: string;
    resourceType: string;
    resourceId: string;
    reason?: string;
  }
) {
  // Fetch latest row to get prevHash
  const latestLog = await prisma.auditLog.findFirst({
    orderBy: { createdAt: 'desc' }
  });

  const prevHash = latestLog ? latestLog.hash : GENESIS_HASH;
  const nowIso = new Date().toISOString();
  const newHash = calculateAuditHash(
    prevHash,
    params.actorId,
    params.action,
    params.resourceId,
    nowIso
  );

  return await prisma.auditLog.create({
    data: {
      actorType: params.actorType,
      actorId: params.actorId,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      reason: params.reason || null,
      prevHash,
      hash: newHash
    }
  });
}
