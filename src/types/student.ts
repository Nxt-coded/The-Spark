import { Timestamp } from 'firebase/firestore';

export const STUDENT_VALIDATION = {
  NAME_MIN: 2,
  NAME_MAX: 80,
  SCHOOL_MIN: 2,
  SCHOOL_MAX: 120,
  SCORE_MIN: 0,
  SCORE_MAX: 100,
  AVATAR_ID_MAX: 32,
  AVATAR_ID_PATTERN: /^(logo|avatar-[1-6]|custom-url|uploaded-image)$/,
  IMAGE_URL_MAX: 80000,
  IMAGE_URL_PATTERN:
    /^(\/favicon\.svg|\/src\/assets\/images\/student_avatar_[1-6]_[0-9]+\.jpg|https:\/\/[^\s]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/,
  VISIBILITIES: ['directory', 'private'] as const,
} as const;

export const DEFAULT_STUDENT_AVATAR = {
  id: 'logo',
  label: 'The Spark Logo',
  url: '/favicon.svg',
} as const;

export const STOCK_HUMAN_AVATAR_PATTERN =
  /^\/src\/assets\/images\/student_avatar_[1-6]_[0-9]+\.jpg$/;

export function isDefaultLogoAvatar(src: string | null | undefined): boolean {
  if (!src) return true;
  const trimmed = src.trim();
  return trimmed === DEFAULT_STUDENT_AVATAR.url || STOCK_HUMAN_AVATAR_PATTERN.test(trimmed);
}

export type StudentVisibility = (typeof STUDENT_VALIDATION.VISIBILITIES)[number];

export interface SystemAvatarOption {
  id: 'avatar-1' | 'avatar-2' | 'avatar-3' | 'avatar-4' | 'avatar-5' | 'avatar-6';
  label: string;
  url: string;
}

export const SYSTEM_AVATARS: SystemAvatarOption[] = [
  {
    id: 'avatar-1',
    label: 'Portrait 01',
    url: '/src/assets/images/student_avatar_1_1796731278218.jpg',
  },
  {
    id: 'avatar-2',
    label: 'Portrait 02',
    url: '/src/assets/images/student_avatar_2_1796731278263.jpg',
  },
  {
    id: 'avatar-3',
    label: 'Portrait 03',
    url: '/src/assets/images/student_avatar_3_1796731278039.jpg',
  },
  {
    id: 'avatar-4',
    label: 'Portrait 04',
    url: '/src/assets/images/student_avatar_4_1796731278246.jpg',
  },
  {
    id: 'avatar-5',
    label: 'Portrait 05',
    url: '/src/assets/images/student_avatar_5_1796731279010.jpg',
  },
  {
    id: 'avatar-6',
    label: 'Portrait 06',
    url: '/src/assets/images/student_avatar_6_1796731279286.jpg',
  },
];

export const EXAM_SHEET_VALIDATION = {
  TITLE_MIN: 1,
  TITLE_MAX: 120,
  FILE_NAME_MAX: 160,
  DATA_URL_MAX: 900000,
  MAX_PDF_BYTES: 650 * 1024,
  ALLOWED_MIME_TYPES: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ] as const,
} as const;

export type ExamSheetMimeType = (typeof EXAM_SHEET_VALIDATION.ALLOWED_MIME_TYPES)[number];

export interface ExamSheetRecord {
  id: string;
  title: string;
  fileName: string;
  mimeType: ExamSheetMimeType;
  dataUrl: string;
  uploadedBy: string;
  createdAt: Timestamp | null;
}

export interface ExamSheetUploadInput {
  title: string;
  fileName: string;
  mimeType: ExamSheetMimeType;
  dataUrl: string;
}

export interface StudentRecord {
  id: string;
  name: string;
  schoolName: string;
  score: number;
  seatNumber: number | null;
  examSheetCount?: number;
  avatarId: string;
  profileImageUrl: string;
  visibility: StudentVisibility;
  registeredBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StudentFormInput {
  name: string;
  schoolName: string;
  score: number;
  seatNumber?: number | null;
  avatarId: string;
  profileImageUrl: string;
  visibility: StudentVisibility;
}

export interface StudentValidationErrors {
  name?: string;
  schoolName?: string;
  score?: string;
  profileImageUrl?: string;
}

export function validateStudentInput(input: StudentFormInput): StudentValidationErrors {
  const errors: StudentValidationErrors = {};
  const trimmedName = input.name.trim();
  const trimmedSchool = input.schoolName.trim();
  const trimmedUrl = input.profileImageUrl.trim();

  if (trimmedName.length < STUDENT_VALIDATION.NAME_MIN) {
    errors.name = `Student name must be at least ${STUDENT_VALIDATION.NAME_MIN} characters.`;
  } else if (trimmedName.length > STUDENT_VALIDATION.NAME_MAX) {
    errors.name = `Student name must be ${STUDENT_VALIDATION.NAME_MAX} characters or fewer.`;
  }

  if (trimmedSchool.length < STUDENT_VALIDATION.SCHOOL_MIN) {
    errors.schoolName = `School name must be at least ${STUDENT_VALIDATION.SCHOOL_MIN} characters.`;
  } else if (trimmedSchool.length > STUDENT_VALIDATION.SCHOOL_MAX) {
    errors.schoolName = `School name must be ${STUDENT_VALIDATION.SCHOOL_MAX} characters or fewer.`;
  }

  if (
    typeof input.score !== 'number' ||
    Number.isNaN(input.score) ||
    input.score < STUDENT_VALIDATION.SCORE_MIN ||
    input.score > STUDENT_VALIDATION.SCORE_MAX
  ) {
    errors.score = `Score must be between ${STUDENT_VALIDATION.SCORE_MIN} and ${STUDENT_VALIDATION.SCORE_MAX}.`;
  }

  if (!STUDENT_VALIDATION.AVATAR_ID_PATTERN.test(input.avatarId)) {
    errors.profileImageUrl = 'Please upload an image, use The Spark logo, or enter an HTTPS URL.';
  } else if (
    trimmedUrl.length === 0 ||
    trimmedUrl.length > STUDENT_VALIDATION.IMAGE_URL_MAX ||
    !STUDENT_VALIDATION.IMAGE_URL_PATTERN.test(trimmedUrl)
  ) {
    errors.profileImageUrl =
      'Profile image must be an uploaded photo, The Spark logo, or a valid https:// image URL.';
  }

  return errors;
}

export function hasValidSeatNumber(seatNumber: unknown): seatNumber is number {
  return typeof seatNumber === 'number' && Number.isInteger(seatNumber) && seatNumber >= 1;
}

export function formatSeatNumber(seatNumber: number, totalParticipants = 1): string {
  const padLength = Math.max(2, String(Math.max(1, totalParticipants)).length);
  return String(seatNumber).padStart(padLength, '0');
}

export type StandingStatus = 'Neutral' | 'Eliminated' | 'Pass';

export interface ScoreTier {
  label: StandingStatus;
  textClass: string;
  barClass: string;
  cardBorderClass: string;
  overlayClass: string;
  rowBgClass: string;
}

export function getScoreTier(
  score: number,
  eliminatingScore: number | null = null,
): ScoreTier {
  if (score === 0 || eliminatingScore === null) {
    return {
      label: 'Neutral',
      textClass: 'text-slate-600',
      barClass: 'bg-slate-500',
      cardBorderClass: 'border-slate-200 hover:border-slate-300',
      overlayClass: '',
      rowBgClass: 'hover:bg-slate-50/80',
    };
  }
  if (score < eliminatingScore) {
    return {
      label: 'Eliminated',
      textClass: 'text-red-700',
      barClass: 'bg-red-600',
      cardBorderClass: 'border-red-300 hover:border-red-400',
      overlayClass: 'bg-gradient-to-b from-red-500/20 via-red-500/12 to-red-500/20',
      rowBgClass: 'bg-red-50/60 hover:bg-red-50/90',
    };
  }
  return {
    label: 'Pass',
    textClass: 'text-emerald-700',
    barClass: 'bg-emerald-600',
    cardBorderClass: 'border-emerald-300 hover:border-emerald-400',
    overlayClass: 'bg-gradient-to-b from-emerald-500/20 via-emerald-500/12 to-emerald-500/20',
    rowBgClass: 'bg-emerald-50/60 hover:bg-emerald-50/90',
  };
}
