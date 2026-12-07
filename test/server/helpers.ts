import type { StoragePort } from '../../src/server/lib/storage';

/** In-memory storage adapter for tests. */
export function memoryStorage(): StoragePort & { objects: Map<string, Buffer> } {
  const objects = new Map<string, Buffer>();
  return {
    objects,
    publicUrl: (key) => `https://media.example.test/${key}`,
    putPublic(key, body) {
      objects.set(`public/${key}`, body);
      return Promise.resolve(`https://media.example.test/${key}`);
    },
    putPrivate(key, body) {
      objects.set(`private/${key}`, body);
      return Promise.resolve();
    },
    signedPrivateUrl(key, seconds) {
      return Promise.resolve(`https://private.example.test/${key}?expires=${seconds}`);
    },
    deletePublic(key) {
      objects.delete(`public/${key}`);
      return Promise.resolve();
    },
    deletePrivate(key) {
      objects.delete(`private/${key}`);
      return Promise.resolve();
    },
  };
}

export const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
