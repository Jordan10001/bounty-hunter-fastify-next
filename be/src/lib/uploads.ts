import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { FastifyRequest } from 'fastify';
import { asMoney } from './serializers.js';

const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? './uploads');

async function bountyInput(request: FastifyRequest, existing?: any) {
  let image = existing?.image;
  const fields: Record<string, any> = {};
  const parts = request.parts();
  for await (const part of parts) {
    if (part.type === 'file') {
      if (!part.filename) continue;
      const ext = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' } as Record<string, string>)[part.mimetype];
      if (!ext) throw new Error('Format foto harus JPEG, PNG, atau WebP');
      image = `bounties/${randomBytes(16).toString('hex')}${ext}`;
      const dest = path.join(uploadDir, image);
      await mkdir(path.dirname(dest), { recursive: true });
      await writeFile(dest, await part.toBuffer());
    } else fields[part.fieldname] = part.value;
  }
  const required = ['title', 'name', 'age', 'no_hp', 'email', 'address', 'reason', 'price'];
  if (required.some((key) => fields[key] === undefined && !existing) || (!image && !existing)) throw new Error('Semua data bounty dan foto wajib diisi');
  if (fields.price !== undefined && (!Number.isFinite(Number(fields.price)) || Number(fields.price) < 10000)) throw new Error('Harga minimum adalah Rp 10.000');
  if (fields.age !== undefined && (!Number.isInteger(Number(fields.age)) || Number(fields.age) < 1 || Number(fields.age) > 120)) throw new Error('Umur harus antara 1 dan 120 tahun');
  if (fields.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(fields.email))) throw new Error('Email target tidak valid');
  if (fields.title !== undefined && String(fields.title).length > 255) throw new Error('Judul maksimal 255 karakter');
  if (fields.no_hp !== undefined && String(fields.no_hp).length > 20) throw new Error('Nomor telepon maksimal 20 karakter');
  const data: any = { image };
  for (const key of ['title', 'name', 'no_hp', 'email', 'address', 'reason']) if (fields[key] !== undefined) data[key === 'no_hp' ? 'noHp' : key] = String(fields[key]);
  if (fields.age !== undefined) data.age = Number(fields.age);
  if (fields.price !== undefined) data.price = asMoney(fields.price);
  return data;
}

async function removeUpload(image: string | null | undefined) {
  if (!image) return;
  const target = path.resolve(uploadDir, image);
  if (!target.startsWith(`${uploadDir}${path.sep}`)) return;
  try { await unlink(target); } catch { /* file might already be missing */ }
}

export { uploadDir, bountyInput, removeUpload };
