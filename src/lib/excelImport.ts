import * as XLSX from 'xlsx';
import {
  getScoreTier,
  SYSTEM_AVATARS,
  validateStudentInput,
  type StudentFormInput,
  type StudentRecord,
} from '../types/student';

export interface ParsedImportRow {
  rowNumber: number;
  input: StudentFormInput;
  action: 'add' | 'update' | 'invalid';
  existingId?: string;
  errors: string[];
}

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function getField(row: Record<string, unknown>, candidates: string[]): string {
  const entries = Object.entries(row);
  for (const candidate of candidates) {
    for (const [key, value] of entries) {
      if (normalizeHeader(key) === candidate) {
        return value === null || value === undefined ? '' : String(value).trim();
      }
    }
  }
  return '';
}

function resolveAvatar(rawAvatar: string, rowIndex: number): {
  avatarId: string;
  profileImageUrl: string;
} {
  const trimmed = rawAvatar.trim();
  if (!trimmed) {
    const fallback = SYSTEM_AVATARS[rowIndex % SYSTEM_AVATARS.length];
    return { avatarId: fallback.id, profileImageUrl: fallback.url };
  }

  const lower = trimmed.toLowerCase();
  const numMatch = lower.match(/^(?:avatar[\s_-]*|portrait[\s_-]*0?)?([1-6])$/);
  if (numMatch) {
    const idx = Number(numMatch[1]) - 1;
    const chosen = SYSTEM_AVATARS[idx];
    return { avatarId: chosen.id, profileImageUrl: chosen.url };
  }

  if (trimmed.startsWith('https://')) {
    return { avatarId: 'custom-url', profileImageUrl: trimmed };
  }

  const matchedByUrl = SYSTEM_AVATARS.find((a) => a.url === trimmed);
  if (matchedByUrl) {
    return { avatarId: matchedByUrl.id, profileImageUrl: matchedByUrl.url };
  }

  const fallback = SYSTEM_AVATARS[rowIndex % SYSTEM_AVATARS.length];
  return { avatarId: fallback.id, profileImageUrl: fallback.url };
}

function makeMatchKey(name: string, schoolName: string): string {
  return `${name.trim().toLowerCase()}::${schoolName.trim().toLowerCase()}`;
}

export async function parseStudentSpreadsheet(
  file: File,
  existingStudents: StudentRecord[],
  currentUserId: string,
  isAdmin: boolean,
): Promise<ParsedImportRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    throw new Error('The uploaded workbook does not contain any sheets.');
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: '',
  });

  if (rawRows.length === 0) {
    throw new Error('The uploaded spreadsheet is empty. Add at least one student row.');
  }

  const editableMap = new Map<string, StudentRecord>();
  for (const student of existingStudents) {
    if (isAdmin || student.registeredBy === currentUserId) {
      editableMap.set(makeMatchKey(student.name, student.schoolName), student);
    }
  }

  const parsedRows: ParsedImportRow[] = [];

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // Account for header row
    const name = getField(raw, ['name', 'student name', 'full name', 'student']).toUpperCase();
    const schoolName = getField(raw, [
      'school name',
      'school',
      'institution',
      'academy',
      'college',
    ]).toUpperCase();
    const rawScore = getField(raw, ['score', 'marks', 'grade', 'points', 'assessment score', 'result']);
    const rawAvatar = getField(raw, [
      'profile image',
      'profile image url',
      'image',
      'image url',
      'avatar',
      'portrait',
      'photo',
    ]);
    const rawVisibility = getField(raw, ['visibility', 'directory visibility']).toLowerCase();

    const parsedScore = rawScore === '' ? Number.NaN : Number(rawScore);
    const roundedScore = Number.isNaN(parsedScore)
      ? Number.NaN
      : Math.round(parsedScore * 10) / 10;

    const { avatarId, profileImageUrl } = resolveAvatar(rawAvatar, idx);
    const visibility = rawVisibility === 'private' ? 'private' : 'directory';

    const input: StudentFormInput = {
      name,
      schoolName,
      score: roundedScore,
      avatarId,
      profileImageUrl,
      visibility,
    };

    const validationErrors = validateStudentInput(input);
    const errors = Object.values(validationErrors).filter(Boolean) as string[];

    if (errors.length > 0) {
      parsedRows.push({
        rowNumber,
        input,
        action: 'invalid',
        errors,
      });
      return;
    }

    const match = editableMap.get(makeMatchKey(input.name, input.schoolName));
    if (match) {
      parsedRows.push({
        rowNumber,
        input: {
          ...input,
          // Keep existing portrait if the spreadsheet omitted an explicit avatar/image column
          avatarId: rawAvatar ? input.avatarId : match.avatarId,
          profileImageUrl: rawAvatar ? input.profileImageUrl : match.profileImageUrl,
        },
        action: 'update',
        existingId: match.id,
        errors: [],
      });
    } else {
      parsedRows.push({
        rowNumber,
        input,
        action: 'add',
        errors: [],
      });
    }
  });

  return parsedRows;
}

export function downloadStudentExcelTemplate(): void {
  const sampleRows = [
    {
      Name: 'MAYA CHEN',
      'School Name': 'CEDAR VALLEY ACADEMY',
      Score: 98,
      Avatar: 'avatar-1',
    },
    {
      Name: 'LIAM BROOKS',
      'School Name': 'OAKRIDGE PREP SCHOOL',
      Score: 89,
      Avatar: 'avatar-2',
    },
    {
      Name: 'PRIYA NAIR',
      'School Name': 'LAKEVIEW TECHNICAL HIGH',
      Score: 92,
      Avatar: 'avatar-3',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  worksheet['!cols'] = [{ wch: 24 }, { wch: 30 }, { wch: 10 }, { wch: 16 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
  XLSX.writeFile(workbook, 'student_directory_template.xlsx');
}

export function exportStudentsToExcel(
  students: StudentRecord[],
  eliminatingScore: number | null,
): void {
  const rows = students.map((s) => {
    const standing = getScoreTier(s.score, eliminatingScore).label;
    return {
      Name: s.name.toUpperCase(),
      'School Name': s.schoolName.toUpperCase(),
      Score: s.score,
      Standing: standing,
      Visibility: s.visibility,
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [{ wch: 24 }, { wch: 32 }, { wch: 10 }, { wch: 14 }, { wch: 12 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Student Directory');
  XLSX.writeFile(workbook, 'scholarledger_students_export.xlsx');
}

