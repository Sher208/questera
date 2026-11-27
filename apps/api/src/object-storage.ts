export type StoredObjectMetadata = {
  contentType?: string;
  size?: number;
  etag?: string;
};

export class ObjectMissingError extends Error {}

export abstract class ObjectStorage {
  abstract assertAvailable(): void;
  abstract put(key: string, bytes: Buffer, contentType: string): Promise<void>;
  abstract get(key: string): Promise<Buffer>;
  abstract delete(key: string): Promise<void>;
  abstract metadata(key: string): Promise<StoredObjectMetadata>;
}
