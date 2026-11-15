import 'dotenv/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';
import bcrypt from 'bcryptjs';

const databaseUrl = new URL(process.env.DATABASE_URL ?? 'mysql://root:root@localhost:3306/bounty_hunter');
const prisma = new PrismaClient({ adapter: new PrismaMariaDb({ host: databaseUrl.hostname, port: Number(databaseUrl.port || 3306),
  user: decodeURIComponent(databaseUrl.username), password: decodeURIComponent(databaseUrl.password), database: databaseUrl.pathname.slice(1) }) });
async function main() {
  const adminRole = await prisma.role.upsert({ where: { name: 'admin' }, update: {}, create: { name: 'admin' } });
  const userRole = await prisma.role.upsert({ where: { name: 'user' }, update: {}, create: { name: 'user' } });
  const accounts = [
    { name: 'admin1', email: 'admin1@bounty.com', roleId: adminRole.id, password: 'admin123', reward: '0' },
    { name: 'admin2', email: 'admin2@bounty.com', roleId: adminRole.id, password: 'admin123', reward: '0' },
    { name: 'admin3', email: 'admin3@bounty.com', roleId: adminRole.id, password: 'admin123', reward: '0' },
    { name: 'alice', email: 'alice@bounty.com', roleId: userRole.id, password: 'user123', reward: '10000000' },
    { name: 'bob', email: 'bob@bounty.com', roleId: userRole.id, password: 'user123', reward: '0' },
    { name: 'charlie', email: 'charlie@bounty.com', roleId: userRole.id, password: 'user123', reward: '0' },
  ];
  const users: Record<string, number> = {};
  for (const item of accounts) {
    const password = await bcrypt.hash(item.password, 12);
    const user = await prisma.user.upsert({ where: { email: item.email }, update: {}, create: { ...item, password } });
    users[item.name] = user.id;
  }
  const examples = [
    { owner: 'alice', title: 'Buronan Kasus Penipuan Online', name: 'John Doe', age: 35, noHp: '081234567890', email: 'john@example.com', address: 'Jl. Sudirman No. 10, Jakarta', reason: 'Pelaku penipuan jual beli online senilai 50 juta', price: '5000000' },
    { owner: 'alice', title: 'Tersangka Kasus Penggelapan', name: 'Jane Smith', age: 28, noHp: '082345678901', email: 'jane@example.com', address: 'Jl. Thamrin No. 5, Jakarta', reason: 'Penggelapan dana perusahaan sebesar 200 juta', price: '10000000' },
    { owner: 'alice', title: 'Buron Kasus Narkoba', name: 'Ahmad Fauzi', age: 42, noHp: '083456789012', email: 'ahmad@example.com', address: 'Jl. Gatot Subroto No. 20, Bandung', reason: 'Pengedar narkoba jaringan internasional', price: '25000000' },
    { owner: 'bob', title: 'Pencuri Kendaraan Bermotor', name: 'Rudi Santoso', age: 30, noHp: '084567890123', email: 'rudi@example.com', address: 'Jl. Asia Afrika No. 15, Bandung', reason: 'Pencurian 10 unit motor dalam sebulan terakhir', price: '3000000' },
  ];
  for (const item of examples) {
    const existing = await prisma.bounty.findFirst({ where: { title: item.title, userId: users[item.owner] } });
    if (!existing) await prisma.bounty.create({ data: { userId: users[item.owner], title: item.title, name: item.name, age: item.age,
      noHp: item.noHp, email: item.email, address: item.address, reason: item.reason, price: item.price, image: 'bounties/placeholder.jpg' } });
  }
}
main().finally(() => prisma.$disconnect());
