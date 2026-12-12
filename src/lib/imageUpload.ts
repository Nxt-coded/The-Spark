import {
  EXAM_SHEET_VALIDATION,
  STUDENT_VALIDATION,
  type ExamSheetUploadInput,
} from '../types/student';

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const TARGET_DATA_URL_MAX = STUDENT_VALIDATION.IMAGE_URL_MAX - 2000;
const TARGET_EXAM_SHEET_DATA_URL_MAX = EXAM_SHEET_VALIDATION.DATA_URL_MAX - 10000;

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

function deriveSheetTitle(fileName: string, customTitle?: string): string {
  const trimmedCustom = (customTitle ?? '').trim();
  if (trimmedCustom) {
    return trimmedCustom.slice(0, EXAM_SHEET_VALIDATION.TITLE_MAX);
  }
  const withoutExt = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const fallback = withoutExt || 'Examination Sheet';
  return fallback.slice(0, EXAM_SHEET_VALIDATION.TITLE_MAX);
}

export async function processUploadedExamSheet(
  file: File,
  customTitle?: string,
): Promise<ExamSheetUploadInput> {
  const safeFileName = (file.name || 'exam-sheet').trim().slice(0, EXAM_SHEET_VALIDATION.FILE_NAME_MAX);
  const title = deriveSheetTitle(safeFileName, customTitle);

  if (file.type === 'application/pdf') {
    if (file.size > EXAM_SHEET_VALIDATION.MAX_PDF_BYTES) {
      throw new Error(
        'PDF examination sheets must be 650 KB or smaller. For larger scripts, upload photos (JPG/PNG) of each page — photos are optimized automatically.',
      );
    }
    const pdfDataUrl = await readFileAsDataUrl(file);
    if (
      pdfDataUrl.length > EXAM_SHEET_VALIDATION.DATA_URL_MAX ||
      !pdfDataUrl.startsWith('data:application/pdf;base64,')
    ) {
      throw new Error('PDF file is too large to store. Please compress it under 650 KB or upload page photos.');
    }
    return {
      title,
      fileName: safeFileName,
      mimeType: 'application/pdf',
      dataUrl: pdfDataUrl,
    };
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload an image (JPG, PNG, WebP) or a PDF examination sheet.');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Examination sheet file must be 15 MB or smaller.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is unavailable in this browser.');
  }

  // Keep high legibility for handwriting/printed exam papers while fitting cleanly in Firestore
  const dimensionSteps = [1600, 1280, 1024, 840];
  const qualitySteps = [0.85, 0.76, 0.66, 0.56];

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
      if (compressed.length <= TARGET_EXAM_SHEET_DATA_URL_MAX) {
        return {
          title,
          fileName: safeFileName,
          mimeType: 'image/jpeg',
          dataUrl: compressed,
        };
      }
    }
  }

  throw new Error('Examination sheet image could not be compressed cleanly. Please try a smaller photo.');
}
