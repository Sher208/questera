import { Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import {
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException,
} from '@aws-sdk/client-s3';
import { RuntimeConfig } from './config.js';
import { ObjectMissingError, ObjectStorage } from './object-storage.js';

@Injectable()
export class S3Storage extends ObjectStorage implements OnModuleDestroy {
  private readonly client;
  private readonly bucket;

  constructor(config: RuntimeConfig) {
    super();
    const settings = config.values.storage;
    this.bucket = settings?.bucket;
    this.client = settings && new S3Client({
      ...settings,
      maxAttempts: 2,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  onModuleDestroy() {
    this.client?.destroy();
  }

  assertAvailable() {
    if (!this.client) throw new ServiceUnavailableException('Private object storage is disabled.');
  }

  async put(key: string, bytes: Buffer, contentType: string) {
    await this.connection().send(new PutObjectCommand({
      Bucket: this.bucket, Key: key, Body: bytes, ContentType: contentType,
    }), { abortSignal: AbortSignal.timeout(4000) });
  }

  async get(key: string) {
    try {
      const result = await this.connection().send(new GetObjectCommand({
        Bucket: this.bucket, Key: key,
      }), { abortSignal: AbortSignal.timeout(5000) });
      if (!result.Body) throw new ObjectMissingError();
      return Buffer.from(await result.Body.transformToByteArray());
    } catch (error) {
      this.rethrow(error);
    }
  }

  async delete(key: string) {
    await this.connection().send(new DeleteObjectCommand({
      Bucket: this.bucket, Key: key,
    }), { abortSignal: AbortSignal.timeout(4000) });
  }

  async metadata(key: string) {
    try {
      const result = await this.connection().send(new HeadObjectCommand({
        Bucket: this.bucket, Key: key,
      }), { abortSignal: AbortSignal.timeout(4000) });
      return { contentType: result.ContentType, size: result.ContentLength, etag: result.ETag };
    } catch (error) {
      this.rethrow(error);
    }
  }

  private connection() {
    if (!this.client) throw new ServiceUnavailableException('Private object storage is disabled.');
    return this.client;
  }

  private rethrow(error: unknown): never {
    if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) throw new ObjectMissingError();
    throw error;
  }
}
