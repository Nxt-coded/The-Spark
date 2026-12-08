import { STUDENT_VALIDATION } from '../types/student';

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const TARGET_DATA_URL_MAX = STUDENT_VALIDATION.IMAGE_URL_MAX - 2000;

export interface ProcessedImageResult {
  dataUrl: string;
  fileName: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
    img.src = src;
  });
}

export async function processUploadedProfileImage(file: File): Promise<ProcessedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP).');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Image file must be 15 MB or smaller.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is unavailable in this browser.');
  }

  const dimensionSteps = [400, 320, 240, 180];
  const qualitySteps = [0.82, 0.72, 0.6, 0.48];

  for (const maxDim of dimensionSteps) {
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || maxDim) * scale));
    const height = Math.max(1, Math.round((img.height || maxDim) * scale));

    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of qualitySteps) {
      const compressed = canvas.toDataURL('image/jpeg', quality);
      if (
        compressed.length <= TARGET_DATA_URL_MAX &&
        STUDENT_VALIDATION.IMAGE_URL_PATTERN.test(compressed)
      ) {
        return {
          dataUrl: compressed,
          fileName: file.name,
        };
      }
    }
  }

  throw new Error('Image could not be compressed cleanly. Please try a smaller photo.');
}
