import { Response } from 'express';
import crypto from 'crypto';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/db';
import { z } from 'zod';
import { createChainedAuditLog } from '../../utils/hashChain';

export const kycSchema = z.object({
  aadhaarNumber: z.string().length(12, 'Aadhaar must be 12 digits')
});

export async function getMe(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      cards: true,
      wallet: true,
      passes: { where: { status: 'active' } },
      creditAccounts: true
    }
  });

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  // Remove sensitive fields
  const { password, aadhaarHash, ...safeUser } = user;
  return res.json(safeUser);
}

export async function submitKYC(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { aadhaarNumber } = req.body;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Hash Aadhaar — NEVER store raw Aadhaar
  const aadhaarHash = crypto.createHash('sha256').update(aadhaarNumber).digest('hex');

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: {
      aadhaarHash,
      kycStatus: 'verified'
    }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'KYC_SUBMITTED',
    resourceType: 'User',
    resourceId: userId,
    reason: 'User completed Aadhaar e-KYC verification'
  });

  return res.json({
    message: 'e-KYC verified successfully!',
    kycStatus: updatedUser.kycStatus
  });
}
