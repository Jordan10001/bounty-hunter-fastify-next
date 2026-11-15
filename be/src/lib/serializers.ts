import { Prisma } from '../../generated/prisma/client.js';

const toUser = (user: any) => {
  if (!user) return user;
  const { password: _password, rememberToken: _remember, role, ...data } = user;
  const roleData = role && { id: role.id, name: role.name, created_at: role.createdAt, updated_at: role.updatedAt };
  return { id: data.id, role_id: data.roleId, name: data.name, email: data.email,
    email_verified_at: data.emailVerifiedAt, reward: Number(data.reward), created_at: data.createdAt,
    updated_at: data.updatedAt, role: roleData };
};

const toBounty = (row: any) => row && ({ id: row.id, user_id: row.userId, title: row.title,
  image: row.image, name: row.name, age: row.age, no_hp: row.noHp, email: row.email,
  address: row.address, reason: row.reason, price: Number(row.price), is_claimed: row.isClaimed,
  created_at: row.createdAt, updated_at: row.updatedAt, deleted_at: row.deletedAt,
  ...(row.user ? { user: row.user } : {}) });

const toClaim = (row: any) => row && ({ id: row.id, bounty_id: row.bountyId, hunter_id: row.hunterId,
  status: row.status, created_at: row.createdAt, updated_at: row.updatedAt,
  ...(row.hunter ? { hunter: row.hunter } : {}), ...(row.bounty ? { bounty: toBounty(row.bounty) } : {}) });

const toWithdrawal = (row: any) => row && ({ id: row.id, user_id: row.userId, amount: row.amount,
  tax: Number(row.tax), net_amount: Number(row.netAmount), status: row.status, created_at: row.createdAt, updated_at: row.updatedAt });

const roleOf = (user: any) => user?.role?.name ?? user?.role;
const asMoney = (value: unknown) => new Prisma.Decimal(String(value ?? '0'));
const bountyInclude = { user: { select: { id: true, name: true } } };

export { toUser, toBounty, toClaim, toWithdrawal, roleOf, asMoney, bountyInclude };
