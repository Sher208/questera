import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { CreateBucketCommand, HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { loadConfig } from '../dist/config.js';
import { ObjectMissingError } from '../dist/object-storage.js';
import { S3Storage } from '../dist/s3-storage.js';

test('S3 adapter works against a private local bucket', async () => {
  const values = loadConfig();
  const settings = values.storage;
  assert.ok(settings);
  const client = new S3Client({ ...settings, maxAttempts: 1 });
  const storage = new S3Storage({ values });
  const key = `test/${randomUUID()}`;
  const body = Buffer.from('Questera storage smoke test');
  try {
    try {
      await client.send(new HeadBucketCommand({ Bucket: settings.bucket }));
    } catch (error) {
      if (error.$metadata?.httpStatusCode !== 404) throw error;
      await client.send(new CreateBucketCommand({ Bucket: settings.bucket }));
    }
    await storage.put(key, body, 'application/octet-stream');
    assert.deepEqual(await storage.get(key), body);
    assert.equal((await storage.metadata(key)).size, body.length);
    const download = await storage.presignDownload(key);
    const unsigned = new URL(download);
    unsigned.search = '';
    assert.equal((await fetch(unsigned)).status, 403);
    assert.deepEqual(Buffer.from(await (await fetch(download)).arrayBuffer()), body);
    const upload = await storage.presignUpload(key, 'application/octet-stream', body.length);
    assert.ok((await fetch(upload, { method: 'PUT', body, headers: { 'content-type': 'application/octet-stream' } })).ok);
    await storage.delete(key);
    await assert.rejects(storage.get(key), ObjectMissingError);
  } finally {
    await storage.delete(key).catch(() => {});
    storage.onApplicationShutdown();
    client.destroy();
  }
});
