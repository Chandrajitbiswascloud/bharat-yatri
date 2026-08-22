import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/db';
import { z } from 'zod';
import { createChainedAuditLog } from '../../utils/hashChain';

export const purchasePassSchema = z.object({
  type: z.enum(['city_1day', 'city_3day', 'circuit']),
  price: z.number().positive().optional()
});

const PASS_PRICES: Record<string, { price: number; days: number }> = {
  city_1day: { price: 150, days: 1 },
  city_3day: { price: 350, days: 3 },
  circuit: { price: 750, days: 7 }
};

export async function purchasePass(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { type } = req.body;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const config = PASS_PRICES[type] || { price: 150, days: 1 };
  const price = config.price;

  // Check wallet balance
  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet || Number(wallet.balance) < price) {
    return res.status(402).json({
      error: `Insufficient wallet balance to purchase ${type} pass. Price: ₹${price}, Current Balance: ₹${wallet?.balance || 0}`
    });
  }

  // Deduct balance
  await prisma.wallet.update({
    where: { id: wallet.id },
    data: { balance: { decrement: price } }
  });

  await prisma.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type: 'debit',
      amount: price,
      referenceType: 'pass_purchase',
      description: `Purchased Unlimited Travel Pass: ${type.toUpperCase()}`
    }
  });

  const validFrom = new Date();
  const validTo = new Date();
  validTo.setDate(validTo.getDate() + config.days);

  const pass = await prisma.pass.create({
    data: {
      userId,
      type,
      validFrom,
      validTo,
      price,
      status: 'active'
    }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'PASS_PURCHASED',
    resourceType: 'Pass',
    resourceId: pass.id,
    reason: `Purchased ${type} pass for ₹${price}`
  });

  return res.status(201).json({
    message: `${type.toUpperCase()} pass activated successfully! Valid until ${validTo.toISOString()}`,
    pass
  });
}

export async function getActivePasses(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const now = new Date();
  const activePasses = await prisma.pass.findMany({
    where: {
      userId,
      status: 'active',
      validFrom: { lte: now },
      validTo: { gte: now }
    },
    orderBy: { validTo: 'desc' }
  });

  return res.json(activePasses);
}
