import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/db';
import { z } from 'zod';
import { createChainedAuditLog } from '../../utils/hashChain';

export const topupSchema = z.object({
  amount: z.number().positive('Topup amount must be positive')
});

export async function getWallet(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  let wallet = await prisma.wallet.findUnique({
    where: { userId },
    include: {
      transactions: {
        take: 20,
        orderBy: { createdAt: 'desc' }
      }
    }
  });

  if (!wallet) {
    wallet = await prisma.wallet.create({
      data: { userId, balance: 500.0 },
      include: { transactions: true }
    });
  }

  return res.json(wallet);
}

export async function topupWallet(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { amount } = req.body;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  let wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) {
    wallet = await prisma.wallet.create({ data: { userId, balance: 0.0 } });
  }

  const updatedWallet = await prisma.wallet.update({
    where: { id: wallet.id },
    data: {
      balance: { increment: amount }
    }
  });

  const transaction = await prisma.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type: 'credit',
      amount,
      referenceType: 'topup',
      description: `Wallet top-up via UPI / Payment Gateway`
    }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'WALLET_TOPUP',
    resourceType: 'Wallet',
    resourceId: wallet.id,
    reason: `Topup ₹${amount}`
  });

  return res.json({
    message: `Wallet topped up with ₹${amount} successfully`,
    balance: updatedWallet.balance,
    transaction
  });
}

export async function getWalletTransactions(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) return res.json([]);

  const transactions = await prisma.walletTransaction.findMany({
    where: { walletId: wallet.id },
    orderBy: { createdAt: 'desc' }
  });

  return res.json(transactions);
}
