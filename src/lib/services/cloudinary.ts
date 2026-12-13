const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "j2zahqqc";
const UPLOAD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || "fnf_uploads";

export interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
  bytes: number;
  format: string;
}

/**
 * 1. Compresses image on client side (max width 1200px, 75% JPEG quality)
 * to save mobile data and Cloudinary storage.
 */
export function compressImageFile(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1200;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else resolve(file);
          },
          "image/jpeg",
          0.75
        );
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * 2. Uploads compressed image directly to Cloudinary into the specific customer's folder
 * e.g. fnf_saiha_payments/003FNF001
 * and tags it with 90-day retention metadata.
 */
export async function uploadCustomerReceipt(file: File, customerId: string): Promise<string> {
  const compressedBlob = await compressImageFile(file);

  const cleanCustomerId = (customerId || "general").trim().toUpperCase();
  const targetFolder = `fnf_saiha_payments/${cleanCustomerId}`;

  // 90 days retention timestamp tag
  const expireDate = new Date();
  expireDate.setDate(expireDate.getDate() + 90);
  const expiryTag = `exp_${expireDate.toISOString().split("T")[0]}`;

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;
  const formData = new FormData();
  formData.append("file", compressedBlob, `${cleanCustomerId}_${Date.now()}.jpg`);
  formData.append("upload_preset", UPLOAD_PRESET);
  formData.append("folder", targetFolder);
  formData.append("tags", `receipt,retention_90d,${cleanCustomerId},${expiryTag}`);

  const response = await fetch(endpoint, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error("Cloudinary upload failed:", errText);
    throw new Error("Cloudinary upload failed. Check upload preset settings.");
  }

  const data: CloudinaryUploadResult = await response.json();
  return data.secure_url;
}