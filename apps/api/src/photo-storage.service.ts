import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { BadRequestException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { ObjectMissingError, ObjectStorage } from './object-storage.js';
import sharp from 'sharp';

const maxBytes = 8 * 1024 * 1024;
const jpegSignature = Buffer.from([0xff, 0xd8, 0xff]);
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function imageType(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(jpegSignature)) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(pngSignature)) return 'image/png';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

@Injectable()
export class PhotoStorageService {
  constructor(private readonly storage: ObjectStorage) {}

  async decode(request: IncomingMessage) {
    this.storage.assertAvailable();
    const type = request.headers['content-type'];
    if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') throw new BadRequestException('Choose a JPEG, PNG or WebP image.');
    if (Number(request.headers['content-length']) > maxBytes) throw new PayloadTooLargeException();
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > maxBytes) throw new PayloadTooLargeException();
      chunks.push(chunk);
    }
    const input = Buffer.concat(chunks);
    if (imageType(input) !== type) throw new BadRequestException('The file does not match its image type.');
    try {
      const bytes = await sharp(input, { limitInputPixels: 40_000_000, autoOrient: true, failOn: 'warning' })
        .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
      return { bytes, digest: createHash('sha256').update(input).digest('hex') };
    } catch {
      throw new BadRequestException('The image could not be decoded.');
    }
  }

  async save(bytes: Buffer) {
    const objectKey = `evidence/${randomUUID()}.jpg`;
    await this.storage.put(objectKey, bytes, 'image/jpeg');
    return objectKey;
  }

  async read(objectKey: string) {
    try {
      return await this.storage.get(objectKey);
    } catch (error) {
      if (error instanceof ObjectMissingError) throw new NotFoundException('The evidence has expired.');
      throw error;
    }
  }
}
