import { telemetry } from './observability.js';
import { Injectable, OnApplicationShutdown, ServiceUnavailableException } from '@nestjs/common';
import {
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { RuntimeConfig } from './config.js';
import { ObjectMissingError, ObjectStorage } from './object-storage.js';

@Injectable()
export class S3Storage extends ObjectStorage implements OnApplicationShutdown {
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

  onApplicationShutdown() {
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
      telemetry.log('warn', 'Private storage operation failed', { operation: 'storage.read', outcome: 'failed' });
      this.rethrow(error);
    }
  }

  async delete(key: string) {
    await this.connection().send(new DeleteObjectCommand({
      Bucket: this.bucket, Key: key,
    }), { abortSignal: AbortSignal.timeout(4000) });
  }

  presignUpload(key: string, contentType: string, size: number) {
    return getSignedUrl(this.connection(), new PutObjectCommand({
      Bucket: this.bucket, Key: key, ContentType: contentType, ContentLength: size,
    }), { expiresIn: 60, signableHeaders: new Set(['content-type', 'content-length']) });
  }

  presignDownload(key: string) {
    return getSignedUrl(this.connection(), new GetObjectCommand({
      Bucket: this.bucket, Key: key,
    }), { expiresIn: 60 });
  }

  async metadata(key: string) {
    try {
      const result = await this.connection().send(new HeadObjectCommand({
        Bucket: this.bucket, Key: key,
      }), { abortSignal: AbortSignal.timeout(4000) });
      return { contentType: result.ContentType, size: result.ContentLength, etag: result.ETag };
    } catch (error) {
      telemetry.log('warn', 'Private storage operation failed', { operation: 'storage.read', outcome: 'failed' });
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
