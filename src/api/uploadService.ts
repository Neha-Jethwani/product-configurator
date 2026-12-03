export interface UploadService {
  upload(blob: Blob, filename: string): Promise<{ url: string }>;
}
/** Mock: keeps files as blob: URLs. A real one would PUT to a pre-signed S3/Shopify Files URL and return the https URL. */
export const uploadService: UploadService = {
  async upload(blob, filename) {
    await new Promise((r) => setTimeout(r, 150));
    return { url: URL.createObjectURL(new File([blob], filename, { type: blob.type })) };
  },
};
