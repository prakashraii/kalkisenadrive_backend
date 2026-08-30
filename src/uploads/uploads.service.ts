import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { extname, join } from 'path';

export type MemoryFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
};

const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
const FOLDERS = new Set(['images', 'books', 'videos', 'payments', 'avatars']);

@Injectable()
export class UploadsService {
  async saveImage(file?: MemoryFile, folder = 'images') {
    if (!file?.buffer?.length) throw new BadRequestException('Image is required');
    const dest = FOLDERS.has(folder) ? folder : 'images';
    const ext = fileExt(file);
    if (!IMAGE_EXTS.includes(ext)) {
      throw new BadRequestException('Image must be a JPG, PNG, WebP or GIF file');
    }
    const id = randomUUID();
    const storedName = `image${ext}`;
    const dir = join(process.cwd(), 'uploads', dest, id);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, storedName), file.buffer);
    return { url: `/uploads/${dest}/${id}/${storedName}` };
  }
}

function fileExt(file: MemoryFile) {
  const ext = extname(file.originalname).toLowerCase();
  if (ext) return ext;
  if (file.mimetype === 'image/png') return '.png';
  if (file.mimetype === 'image/webp') return '.webp';
  if (file.mimetype === 'image/gif') return '.gif';
  if (file.mimetype === 'image/jpeg') return '.jpg';
  return '.jpg';
}
