import 'dotenv/config';
import mysql from 'mysql2/promise';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client';
import { cp, mkdir, access } from 'node:fs/promises';
import path from 'node:path';

const legacyUrl = process.env.LEGACY_DATABASE_URL;
const storage = process.env.LEGACY_STORAGE_PATH ? path.resolve(process.env.LEGACY_STORAGE_PATH) : null;
if (!legacyUrl) throw new Error('LEGACY_DATABASE_URL must point to the Laravel MySQL database');
const source = await mysql.createConnection(legacyUrl);
const destinationUrl = new URL(process.env.DATABASE_URL ?? 'mysql://root:root@localhost:3306/bounty_hunter');
const prisma = new PrismaClient({ adapter: new PrismaMariaDb({ host: destinationUrl.hostname, port: Number(destinationUrl.port || 3306),
  user: decodeURIComponent(destinationUrl.username), password: decodeURIComponent(destinationUrl.password), database: destinationUrl.pathname.slice(1) }) });
const rows = async (table: string) => (await source.query(`SELECT * FROM \`${table}\``))[0] as any[];
const asDate = (value: any) => value ? new Date(value) : new Date();
const asNullableDate = (value: any) => value ? new Date(value) : null;

async function main() {
  for (const row of await rows('roles')) {
    await prisma.role.upsert({ where: { id: Number(row.id) }, create: { id: Number(row.id), name: row.name, createdAt: asDate(row.created_at), updatedAt: asDate(row.updated_at) }, update: { name: row.name, updatedAt: asDate(row.updated_at) } });
  }
  for (const row of await rows('users')) {
    const data = { roleId: Number(row.role_id), name: row.name, email: row.email, emailVerifiedAt: asNullableDate(row.email_verified_at), password: row.password, reward: String(row.reward ?? 0), createdAt: asDate(row.created_at), updatedAt: asDate(row.updated_at) };
    await prisma.user.upsert({ where: { id: Number(row.id) }, create: { id: Number(row.id), ...data }, update: data });
  }
  for (const row of await rows('bounties')) {
    const image = String(row.image ?? '');
    if (storage && image) {
      const sourcePath = path.resolve(storage, image);
      if (sourcePath.startsWith(`${storage}${path.sep}`)) {
        try {
          await access(sourcePath);
          const destination = path.resolve(process.env.UPLOAD_DIR ?? './uploads', image);
          await mkdir(path.dirname(destination), { recursive: true });
          await cp(sourcePath, destination, { force: true });
        } catch { /* keep the stored path; missing legacy images render as a placeholder */ }
      }
    }
    const data = { userId: Number(row.user_id), title: row.title, image, name: row.name, age: Number(row.age), noHp: row.no_hp,
      email: row.email, address: row.address, reason: row.reason, price: String(row.price), isClaimed: Boolean(row.is_claimed),
      createdAt: asDate(row.created_at), updatedAt: asDate(row.updated_at), deletedAt: asNullableDate(row.deleted_at) };
    await prisma.bounty.upsert({ where: { id: Number(row.id) }, create: { id: Number(row.id), ...data }, update: data });
  }
  for (const row of await rows('claims')) {
    const data = { bountyId: Number(row.bounty_id), hunterId: Number(row.hunter_id), status: row.status as any, createdAt: asDate(row.created_at), updatedAt: asDate(row.updated_at) };
    await prisma.claim.upsert({ where: { id: Number(row.id) }, create: { id: Number(row.id), ...data }, update: data });
  }
  for (const row of await rows('withdrawals')) {
    const data = { userId: Number(row.user_id), amount: String(row.amount), tax: String(row.tax), netAmount: String(row.net_amount), status: row.status as any, createdAt: asDate(row.created_at), updatedAt: asDate(row.updated_at) };
    await prisma.withdrawal.upsert({ where: { id: Number(row.id) }, create: { id: Number(row.id), ...data }, update: data });
  }
  try {
    for (const row of await rows('personal_access_tokens')) {
      const data = { tokenableType: row.tokenable_type, tokenableId: Number(row.tokenable_id), name: row.name, token: row.token,
        abilities: row.abilities, lastUsedAt: asNullableDate(row.last_used_at), expiresAt: asNullableDate(row.expires_at),
        createdAt: asDate(row.created_at), updatedAt: asDate(row.updated_at) };
      await prisma.personalAccessToken.upsert({ where: { id: Number(row.id) }, create: { id: Number(row.id), ...data }, update: data });
    }
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes('personal_access_tokens')) throw error;
  }
  console.log('Legacy rows and available bounty images imported.');
}

try { await main(); }
finally { await source.end(); await prisma.$disconnect(); }
