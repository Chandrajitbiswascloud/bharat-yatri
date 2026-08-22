import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/db';
import { z } from 'zod';
import { createChainedAuditLog } from '../../utils/hashChain';

export const issueCardSchema = z.object({
  cardType: z.enum(['virtual', 'physical']).optional().default('virtual')
});

export async function issueCard(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  // Generate unique 16-digit NCMC card number
  const randomSuffix = Math.floor(100000000000 + Math.random() * 900000000000);
  const cardNumber = `2048${randomSuffix}`;
  const ncmcId = `NCMC-IND-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  const card = await prisma.card.create({
    data: {
      userId,
      ncmcId,
      cardNumber,
      status: 'active'
    }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'CARD_ISSUED',
    resourceType: 'Card',
    resourceId: card.id,
    reason: 'NCMC Card issued to user'
  });

  return res.status(201).json({
    message: 'NCMC Yatri Card issued successfully',
    card
  });
}

export async function getCardById(req: AuthRequest, res: Response) {
  const { id } = req.params;

  const card = await prisma.card.findFirst({
    where: {
      OR: [{ id }, { cardNumber: id }, { ncmcId: id }]
    },
    include: { user: { select: { id: true, name: true, phone: true } } }
  });

  if (!card) {
    return res.status(404).json({ error: 'Card not found' });
  }

  return res.json(card);
}

export async function blockCard(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { id } = req.params;

  const card = await prisma.card.findUnique({ where: { id } });
  if (!card) {
    return res.status(404).json({ error: 'Card not found' });
  }

  if (card.userId !== userId && req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const updatedCard = await prisma.card.update({
    where: { id },
    data: { status: 'blocked' }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId || 'system',
    action: 'CARD_BLOCKED',
    resourceType: 'Card',
    resourceId: card.id,
    reason: 'Card status updated to blocked'
  });

  return res.json({
    message: 'Card blocked successfully',
    card: updatedCard
  });
}
