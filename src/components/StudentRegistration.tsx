import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { ArrowLeft, Hash, Link2, RotateCcw, Upload, UserPlus } from 'lucide-react';
import type { ParsedImportRow } from '../lib/excelImport';
import { processUploadedProfileImage } from '../lib/imageUpload';
import {
  DEFAULT_STUDENT_AVATAR,
  formatSeatNumber,
  getScoreTier,
  hasValidSeatNumber,
  isDefaultLogoAvatar,
  STUDENT_VALIDATION,
  validateStudentInput,
  type ExamSheetUploadInput,
  type StudentFormInput,
  type StudentRecord,
  type StudentValidationErrors,
  type StudentVisibility,
} from '../types/student';
import { ExcelStudentImport } from './ExcelStudentImport';
import { ExamSheetsUploader } from './ExamSheetsUploader';
import { SeatingNumberSpinner } from './SeatingNumberSpinner';
import { StudentAvatar } from './StudentAvatar';

export type RegistrationMode = 'single' | 'excel';

interface StudentRegistrationProps {
  existingStudents: StudentRecord[];
  existingSchools: string[];
  currentUserId: string;
  isAdmin: boolean;
  editingStudent: StudentRecord | null;
  eliminatingScore: number | null;
  mode: RegistrationMode;
  onModeChange: (mode: RegistrationMode) => void;
  onSubmit: (data: StudentFormInput, editingId?: string) => Promise<void>;
  onAssignSeatNumber: (studentId: string, seatNumber: number | null) => Promise<void>;
  onUploadExamSheets: (studentId: string, sheets: ExamSheetUploadInput[]) => Promise<void>;
  onDeleteExamSheet: (studentId: string, sheetId: string) => Promise<void>;
  onBulkImport: (rows: ParsedImportRow[]) => Promise<void>;
  onCancel: () => void;
}

const DEFAULT_FORM: StudentFormInput = {
  name: '',
  schoolName: '',
  score: 85,
  avatarId: DEFAULT_STUDENT_AVATAR.id,
  profileImageUrl: DEFAULT_STUDENT_AVATAR.url,
  visibility: 'directory',
};

export function StudentRegistration({
  existingStudents,
  existingSchools,
  currentUserId,
  isAdmin,
  editingStudent,
  eliminatingScore,
  mode,
  onModeChange,
  onSubmit,
  onAssignSeatNumber,
  onUploadExamSheets,
  onDeleteExamSheet,
  onBulkImport,
  onCancel,
}: StudentRegistrationProps) {
  const [form, setForm] = useState<StudentFormInput>(DEFAULT_FORM);
  const [useCustomUrl, setUseCustomUrl] = useState(false);
  const [customUrlDraft, setCustomUrlDraft] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [errors, setErrors] = useState<StudentValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const editingStudentId = editingStudent?.id ?? null;

  useEffect(() => {
    if (editingStudent) {
      const isCustom = editingStudent.avatarId === 'custom-url';
      const useLogoFallback = isDefaultLogoAvatar(editingStudent.profileImageUrl);
      setForm({
        name: editingStudent.name.toUpperCase(),
        schoolName: editingStudent.schoolName.toUpperCase(),
        score: editingStudent.score,
        avatarId: useLogoFallback ? DEFAULT_STUDENT_AVATAR.id : editingStudent.avatarId,
        profileImageUrl: useLogoFallback
          ? DEFAULT_STUDENT_AVATAR.url
          : editingStudent.profileImageUrl,
        visibility: editingStudent.visibility,
      });
      setUseCustomUrl(isCustom);
      setCustomUrlDraft(isCustom ? editingStudent.profileImageUrl : '');
      setUploadedFileName(
        editingStudent.avatarId === 'uploaded-image' ? 'Uploaded photo' : null,
      );
    } else {
      setForm(DEFAULT_FORM);
      setUseCustomUrl(false);
      setCustomUrlDraft('');
      setUploadedFileName(null);
    }
    setIsProcessingImage(false);
    setIsDraggingImage(false);
    setErrors({});
    setSubmitError(null);
    // Only reset form fields when switching which student is being edited (not when seatNumber updates)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingStudentId]);

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return;
    setIsProcessingImage(true);
    setErrors((prev) => ({ ...prev, profileImageUrl: undefined }));
    try {
      const result = await processUploadedProfileImage(file);
      setUseCustomUrl(false);
      setUploadedFileName(result.fileName);
      setForm((prev) => ({
        ...prev,
        avatarId: 'uploaded-image',
        profileImageUrl: result.dataUrl,
      }));
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        profileImageUrl:
          err instanceof Error ? err.message : 'Unable to load the selected image.',
      }));
    } finally {
      setIsProcessingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void handleImageFile(file);
  };

  const handleDropImage = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingImage(false);
    const file = e.dataTransfer.files?.[0];
    void handleImageFile(file);
  };

  const handleRevertToOriginalImage = () => {
    if (!editingStudent) return;
    const isCustom = editingStudent.avatarId === 'custom-url';
    setUseCustomUrl(isCustom);
    setCustomUrlDraft(isCustom ? editingStudent.profileImageUrl : '');
    setUploadedFileName(
      editingStudent.avatarId === 'uploaded-image' ? 'Uploaded photo' : null,
    );
    setForm((prev) => ({
      ...prev,
      avatarId: editingStudent.avatarId,
      profileImageUrl: editingStudent.profileImageUrl,
    }));
    setErrors((prev) => ({ ...prev, profileImageUrl: undefined }));
  };

  const handleUseDefaultLogo = () => {
    setUseCustomUrl(false);
    setUploadedFileName(null);
    setForm((prev) => ({
      ...prev,
      avatarId: DEFAULT_STUDENT_AVATAR.id,
      profileImageUrl: DEFAULT_STUDENT_AVATAR.url,
    }));
    setErrors((prev) => ({ ...prev, profileImageUrl: undefined }));
  };

  const handleEnableCustomUrl = () => {
    setUseCustomUrl(true);
    setUploadedFileName(null);
    setForm((prev) => ({
      ...prev,
      avatarId: 'custom-url',
      profileImageUrl: customUrlDraft.trim(),
    }));
    setErrors((prev) => ({ ...prev, profileImageUrl: undefined }));
  };

  const handleCustomUrlChange = (value: string) => {
    setCustomUrlDraft(value);
    setUploadedFileName(null);
    setForm((prev) => ({
      ...prev,
      avatarId: 'custom-url',
      profileImageUrl: value.trim(),
    }));
    if (errors.profileImageUrl) {
      setErrors((prev) => ({ ...prev, profileImageUrl: undefined }));
    }
  };

  const handleScoreChange = (raw: string) => {
    const parsed = raw === '' ? 0 : Number(raw);
    const clamped = Number.isNaN(parsed)
      ? 0
      : Math.min(STUDENT_VALIDATION.SCORE_MAX, Math.max(STUDENT_VALIDATION.SCORE_MIN, parsed));
    setForm((prev) => ({ ...prev, score: clamped }));
    if (errors.score) {
      setErrors((prev) => ({ ...prev, score: undefined }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const normalized: StudentFormInput = {
      name: form.name.trim().toUpperCase(),
      schoolName: form.schoolName.trim().toUpperCase(),
      score: Math.round(form.score * 10) / 10,
      avatarId: form.avatarId,
      profileImageUrl: form.profileImageUrl.trim(),
      visibility: form.visibility,
    };

    const validationErrors = validateStudentInput(normalized);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(normalized, editingStudent?.id);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to save student record. Please try again.';
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const previewTier = getScoreTier(form.score, eliminatingScore);
  const previewName = form.name.trim().toUpperCase() || 'STUDENT NAME';
  const previewSchool = form.schoolName.trim().toUpperCase() || 'SCHOOL NAME';

  const takenSeatNumbers = useMemo(() => {
    return existingStudents
      .filter((s) => s.id !== editingStudent?.id && hasValidSeatNumber(s.seatNumber))
      .map((s) => s.seatNumber as number);
  }, [existingStudents, editingStudent?.id]);

  const totalParticipants = Math.max(1, existingStudents.length);
  const assignedSeat = hasValidSeatNumber(editingStudent?.seatNumber)
    ? editingStudent.seatNumber
    : null;

  return (
    <section aria-labelledby="registration-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {editingStudent ? 'Back to Admin Area' : 'Back to Directory'}
          </button>
          <h1
            id="registration-heading"
            className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 text-balance"
          >
            {editingStudent
              ? 'Edit Competitor Record'
              : mode === 'excel'
                ? 'Import Competitors via Excel'
                : 'Register Challenge Competitor'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {editingStudent
              ? 'Spin for a unique seating number, upload examination sheets, or update competitor profile and score details.'
              : mode === 'excel'
                ? 'Upload an Excel or CSV roster for The Spark Scholarship Challenge to add or update competitors.'
                : 'The stage is set, the problem is waiting, and the future needs your solution.'}
          </p>
        </div>

        {!editingStudent && (
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
            <button
              type="button"
              onClick={() => onModeChange('single')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'single'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Single Entry
            </button>
            <button
              type="button"
              onClick={() => onModeChange('excel')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'excel'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Import Excel Sheet
            </button>
          </div>
        )}
      </div>

      {!editingStudent && mode === 'excel' ? (
        <ExcelStudentImport
          existingStudents={existingStudents}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
          eliminatingScore={eliminatingScore}
          onImport={onBulkImport}
          onCancel={onCancel}
        />
      ) : (
        <>
          {submitError && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-800"
            >
              {submitError}
            </div>
          )}

          {editingStudent && (
            <SeatingNumberSpinner
              studentName={previewName}
              assignedSeatNumber={assignedSeat}
              totalParticipants={totalParticipants}
              takenNumbers={takenSeatNumbers}
              isAdmin={isAdmin}
              onAssignSeatNumber={(seatNumber) => onAssignSeatNumber(editingStudent.id, seatNumber)}
            />
          )}

          {editingStudent && (
            <ExamSheetsUploader
              studentId={editingStudent.id}
              studentName={previewName}
              onUploadExamSheets={onUploadExamSheets}
              onDeleteExamSheet={onDeleteExamSheet}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Registration Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 md:p-8 space-y-6"
        >
          {/* Student Full Name */}
          <div>
            <label htmlFor="student-name" className="block text-sm font-medium text-slate-900 mb-1.5">
              Student Full Name
            </label>
            <input
              id="student-name"
              type="text"
              required
              maxLength={STUDENT_VALIDATION.NAME_MAX}
              value={form.name}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, name: e.target.value.toUpperCase() }));
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g. MAYA CHEN"
              className={`w-full px-3.5 py-2.5 text-sm uppercase bg-white border rounded-lg text-slate-900 placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 transition-colors ${
                errors.name ? 'border-red-500' : 'border-slate-300'
              }`}
            />
            {errors.name ? (
              <p className="mt-1.5 text-xs text-red-700">{errors.name}</p>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">
                Between {STUDENT_VALIDATION.NAME_MIN} and {STUDENT_VALIDATION.NAME_MAX} characters.
              </p>
            )}
          </div>

          {/* School Name */}
          <div>
            <label htmlFor="school-name" className="block text-sm font-medium text-slate-900 mb-1.5">
              School Name
            </label>
            <input
              id="school-name"
              type="text"
              list="known-schools-list"
              required
              maxLength={STUDENT_VALIDATION.SCHOOL_MAX}
              value={form.schoolName}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, schoolName: e.target.value.toUpperCase() }));
                if (errors.schoolName) setErrors((prev) => ({ ...prev, schoolName: undefined }));
              }}
              placeholder="e.g. CEDAR VALLEY ACADEMY"
              className={`w-full px-3.5 py-2.5 text-sm uppercase bg-white border rounded-lg text-slate-900 placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 transition-colors ${
                errors.schoolName ? 'border-red-500' : 'border-slate-300'
              }`}
            />
            <datalist id="known-schools-list">
              {existingSchools.map((school) => (
                <option key={school} value={school} />
              ))}
            </datalist>
            {errors.schoolName && (
              <p className="mt-1.5 text-xs text-red-700">{errors.schoolName}</p>
            )}
          </div>

          {/* Score Input & Slider */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="student-score" className="text-sm font-medium text-slate-900">
                Assessment Score
              </label>
              <span className={`text-xs font-medium ${previewTier.textClass}`}>
                {previewTier.label} ({form.score} / 100)
              </span>
            </div>
            <div className="flex items-center gap-4">
              <input
                type="range"
                aria-label="Score slider"
                min={STUDENT_VALIDATION.SCORE_MIN}
                max={STUDENT_VALIDATION.SCORE_MAX}
                step={0.5}
                value={form.score}
                onChange={(e) => handleScoreChange(e.target.value)}
                className="flex-1 accent-blue-700 cursor-pointer"
              />
              <input
                id="student-score"
                type="number"
                min={STUDENT_VALIDATION.SCORE_MIN}
                max={STUDENT_VALIDATION.SCORE_MAX}
                step={0.5}
                value={form.score}
                onChange={(e) => handleScoreChange(e.target.value)}
                className={`w-24 px-3 py-2 text-sm font-mono tabular-nums text-right bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 ${
                  errors.score ? 'border-red-500' : 'border-slate-300'
                }`}
              />
            </div>
            {errors.score && <p className="mt-1.5 text-xs text-red-700">{errors.score}</p>}
          </div>

          {/* Profile Image Upload & Selection */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-sm font-medium text-slate-900">
                {editingStudent ? 'Profile Image' : 'Student Profile Image'}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                {form.avatarId !== DEFAULT_STUDENT_AVATAR.id && (
                  <button
                    type="button"
                    onClick={handleUseDefaultLogo}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    Use Spark logo
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleEnableCustomUrl}
                  className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    useCustomUrl ? 'text-blue-700' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Use custom HTTPS URL
                </button>
              </div>
            </div>

            {/* System File Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingImage(true);
              }}
              onDragLeave={() => setIsDraggingImage(false)}
              onDrop={handleDropImage}
              className={`rounded-xl border border-dashed p-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                isDraggingImage
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-300 bg-slate-50/60'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <StudentAvatar src={form.profileImageUrl} name={previewName} size="lg" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {isProcessingImage
                      ? 'Optimizing image...'
                      : uploadedFileName
                        ? uploadedFileName
                        : editingStudent
                          ? 'Current student portrait'
                          : 'Upload portrait from your computer'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {editingStudent
                      ? 'Drop an image here or upload a new photo from your device (JPG, PNG, WebP).'
                      : 'Drag and drop a photo or choose a file from your system.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  id="student-image-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleFileInputChange}
                  className="sr-only"
                />
                {editingStudent &&
                  form.profileImageUrl !== editingStudent.profileImageUrl && (
                    <button
                      type="button"
                      onClick={handleRevertToOriginalImage}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Revert
                    </button>
                  )}
                <label
                  htmlFor="student-image-upload"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isProcessingImage ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  {editingStudent ? 'Upload New Image' : 'Upload from System'}
                </label>
              </div>
            </div>

            {useCustomUrl && (
              <div className="mt-3">
                <label htmlFor="custom-avatar-url" className="sr-only">
                  Custom profile image URL
                </label>
                <input
                  id="custom-avatar-url"
                  type="url"
                  maxLength={500}
                  value={customUrlDraft}
                  onChange={(e) => handleCustomUrlChange(e.target.value)}
                  placeholder="https://example.com/student-portrait.jpg"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
            )}

            {errors.profileImageUrl && (
              <p className="mt-1.5 text-xs text-red-700">{errors.profileImageUrl}</p>
            )}
          </div>

          {/* Directory Visibility (Admin Only) */}
          {isAdmin && (
            <div>
              <span className="block text-sm font-medium text-slate-900 mb-2">
                Directory Visibility
              </span>
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                {(['directory', 'private'] as StudentVisibility[]).map((vis) => {
                  const active = form.visibility === vis;
                  return (
                    <button
                      key={vis}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, visibility: vis }))}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {vis === 'directory' ? 'Shared Directory' : 'Private Entry'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Submit Row */}
          <div className="pt-4 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="w-full sm:w-auto px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isProcessingImage}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4" />
              {isSubmitting
                ? 'Saving...'
                : editingStudent
                  ? 'Save Changes'
                  : 'Register Student'}
            </button>
          </div>
        </form>

        {/* Live Directory Card Preview */}
        <aside className="lg:col-span-5 space-y-4">
          <div className={`relative overflow-hidden bg-white border ${previewTier.cardBorderClass} rounded-xl p-6`}>
            {previewTier.overlayClass && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-10 ${previewTier.overlayClass}`}
              />
            )}
            <div className="relative z-20">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-xs font-medium text-slate-500">Directory Preview</h2>
                {assignedSeat !== null && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200 text-xs font-mono font-semibold text-blue-800">
                    <Hash className="w-3 h-3" />
                    Seat {formatSeatNumber(assignedSeat, totalParticipants)}
                  </span>
                )}
              </div>
              <div className="flex items-start gap-4">
                <StudentAvatar src={form.profileImageUrl} name={previewName} size="lg" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-lg font-display font-semibold text-slate-900 truncate">
                    {previewName}
                  </h3>
                  <p className="text-sm text-slate-600 truncate mt-0.5">{previewSchool}</p>
                  <div className="mt-4 pt-4 border-t border-slate-200/70 flex items-baseline justify-between gap-4">
                    <div>
                      <span className="text-xs text-slate-500 block">Score</span>
                      <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                        {form.score}
                      </span>
                      <span className="text-xs font-mono text-slate-400 ml-1">/ 100</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-slate-500 block">Standing</span>
                      <span className={`text-sm font-semibold ${previewTier.textClass}`}>
                        {previewTier.label}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-5 text-xs text-slate-600 space-y-2 leading-relaxed">
            <p className="font-medium text-slate-800">The Spark Challenge Guidelines</p>
            <p className="italic text-slate-700">
              &ldquo;Every great discovery began as a question someone was brave enough to chase.
              Enter the competition and chase yours.&rdquo;
            </p>
            <p>
              Registered competitors in Shared Directory appear immediately across The Spark
              Scholarship Challenge roster and school standings (12th &amp; 19th of Dec. 2026 |
              10:00AM Prompt · Cardoso Catholic School - St. Mary&apos;s, Orige).
            </p>
          </div>
        </aside>
      </div>
        </>
      )}
    </section>
  );
}
