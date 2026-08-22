import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/db';
import { z } from 'zod';
import { createChainedAuditLog } from '../../utils/hashChain';

export const applyCreditSchema = z.object({
  lenderName: z.string().default('SBI Travel Yatri Credit'),
  creditLimit: z.number().positive().default(25000),
  principal: z.number().positive(),
  tenureMonths: z.number().int().min(1).max(36).default(6),
  interestRate: z.number().default(8.5)
});

export async function applyCredit(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { lenderName, creditLimit, principal, tenureMonths, interestRate } = req.body;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  // Get or create CreditAccount
  let creditAccount = await prisma.creditAccount.findFirst({
    where: { userId, status: 'active' }
  });

  if (!creditAccount) {
    creditAccount = await prisma.creditAccount.create({
      data: {
        userId,
        lenderName,
        creditLimit,
        outstanding: 0.0,
        status: 'active'
      }
    });
  }

  const currentOutstanding = Number(creditAccount.outstanding);
  const maxLimit = Number(creditAccount.creditLimit);

  if (currentOutstanding + principal > maxLimit) {
    return res.status(400).json({
      error: `Credit limit exceeded. Limit: ₹${maxLimit}, Outstanding: ₹${currentOutstanding}, Requested: ₹${principal}`
    });
  }

  // Create EmiLoan
  const loan = await prisma.emiLoan.create({
    data: {
      creditAccountId: creditAccount.id,
      principal,
      tenureMonths,
      interestRate,
      status: 'active'
    }
  });

  // Calculate monthly installment amount
  const totalInterest = (principal * interestRate * tenureMonths) / (100 * 12);
  const totalRepayable = principal + totalInterest;
  const installmentAmount = totalRepayable / tenureMonths;

  // Generate EmiInstallment rows spaced 30 days apart
  const installments = [];
  const now = new Date();
  for (let i = 1; i <= tenureMonths; i++) {
    const dueDate = new Date();
    dueDate.setDate(now.getDate() + i * 30);

    installments.push({
      loanId: loan.id,
      dueDate,
      amount: Math.round(installmentAmount * 100) / 100,
      status: 'pending'
    });
  }

  await prisma.emiInstallment.createMany({ data: installments });

  // Update CreditAccount outstanding
  await prisma.creditAccount.update({
    where: { id: creditAccount.id },
    data: { outstanding: { increment: principal } }
  });

  // Credit the loan principal into User Wallet
  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (wallet) {
    await prisma.wallet.update({
      where: { id: wallet.id },
      data: { balance: { increment: principal } }
    });
    await prisma.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: 'credit',
        amount: principal,
        referenceType: 'loan_disbursement',
        referenceId: loan.id,
        description: `Travel EMI Loan Disbursement (${tenureMonths} Months @ ${interestRate}%)`
      }
    });
  }

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'CREDIT_EMI_DISBURSED',
    resourceType: 'EmiLoan',
    resourceId: loan.id,
    reason: `Disbursed ₹${principal} EMI loan over ${tenureMonths} months`
  });

  return res.status(201).json({
    message: 'EMI Travel Credit approved and disbursed into your Wallet!',
    loanId: loan.id,
    principal,
    monthlyInstallment: Math.round(installmentAmount * 100) / 100,
    tenureMonths
  });
}

export async function getEmiSchedule(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const creditAccount = await prisma.creditAccount.findFirst({
    where: { userId },
    include: {
      loans: {
        include: {
          installments: { orderBy: { dueDate: 'asc' } }
        }
      }
    }
  });

  if (!creditAccount) {
    return res.json({ message: 'No active credit account found', loans: [] });
  }

  return res.json(creditAccount);
}

export async function payEmiInstallment(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { id } = req.params; // Installment ID
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const installment = await prisma.emiInstallment.findUnique({
    where: { id },
    include: { loan: { include: { creditAccount: true } } }
  });

  if (!installment || installment.status === 'paid') {
    return res.status(400).json({ error: 'Installment not found or already paid' });
  }

  const amount = Number(installment.amount);
  const wallet = await prisma.wallet.findUnique({ where: { userId } });

  if (!wallet || Number(wallet.balance) < amount) {
    return res.status(402).json({
      error: `Insufficient wallet balance to pay EMI. Amount: ₹${amount}, Wallet Balance: ₹${wallet?.balance || 0}`
    });
  }

  // Deduct from Wallet
  await prisma.wallet.update({
    where: { id: wallet.id },
    data: { balance: { decrement: amount } }
  });

  await prisma.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type: 'debit',
      amount,
      referenceType: 'emi',
      referenceId: installment.id,
      description: `EMI Payment for Loan #${installment.loanId}`
    }
  });

  // Mark Installment Paid
  const updatedInstallment = await prisma.emiInstallment.update({
    where: { id },
    data: { status: 'paid', paidAt: new Date() }
  });

  // Reduce Outstanding in CreditAccount
  await prisma.creditAccount.update({
    where: { id: installment.loan.creditAccountId },
    data: { outstanding: { decrement: amount } }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'EMI_INSTALLMENT_PAID',
    resourceType: 'EmiInstallment',
    resourceId: installment.id,
    reason: `Paid EMI installment of ₹${amount}`
  });

  return res.json({
    message: 'EMI installment paid successfully!',
    installment: updatedInstallment
  });
}
