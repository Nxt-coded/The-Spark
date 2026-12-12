import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { CheckCircle2, LogOut, X } from 'lucide-react';
import { AdminAreaView } from './components/AdminAreaView';
import { AdminSignInModal } from './components/AdminSignInModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SchoolsView } from './components/SchoolsView';
import { ScoreSummaryView } from './components/ScoreSummaryView';
import { StudentDetailModal } from './components/StudentDetailModal';
import { StudentDirectory, type DirectoryScope } from './components/StudentDirectory';
import { StudentRegistration, type RegistrationMode } from './components/StudentRegistration';
import { TopBar, type AppView } from './components/TopBar';
import type { ParsedImportRow } from './lib/excelImport';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isAdminEmail,
  OperationType,
} from './lib/firebase';
import {
  DEFAULT_STUDENT_AVATAR,
  type ExamSheetUploadInput,
  type StudentFormInput,
  type StudentRecord,
  type StudentVisibility,
} from './types/student';

const ELIMINATING_SCORE_KEY = 'scholarledger_eliminating_score_v1';
const LOCAL_ADMIN_CREDENTIAL = 'futurelab@gmail.com';

function loadEliminatingScore(): number | null {
  try {
    const raw = localStorage.getItem(ELIMINATING_SCORE_KEY);
    if (raw === null || raw === '') return null;
    const parsed = Number(raw);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) return null;
    return parsed;
  } catch {
    return null;
  }
}

function createStudentDocId(): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `stu_${Date.now()}_${randomPart}`;
}

function StudentPlatform() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>('directory');
  const [registrationMode, setRegistrationMode] = useState<RegistrationMode>('single');
  const [scope, setScope] = useState<DirectoryScope>('directory');
  const [selectedSchool, setSelectedSchool] = useState<string>('all');
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [viewingStudentId, setViewingStudentId] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [eliminatingScore, setEliminatingScore] = useState<number | null>(() =>
    loadEliminatingScore(),
  );

  const handleEliminatingScoreChange = useCallback((nextScore: number | null) => {
    setEliminatingScore(nextScore);
    try {
      if (nextScore === null) {
        localStorage.removeItem(ELIMINATING_SCORE_KEY);
      } else {
        localStorage.setItem(ELIMINATING_SCORE_KEY, String(nextScore));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const [cloudStudents, setCloudStudents] = useState<StudentRecord[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [hasAdminDoc, setHasAdminDoc] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setHasAdminDoc(false);
        return;
      }
      void getDoc(doc(db, 'admins', nextUser.uid))
        .then((snap) => setHasAdminDoc(snap.exists()))
        .catch(() => setHasAdminDoc(false));
    });
    return unsubscribe;
  }, []);

  const isFirebaseAdmin = Boolean(
    user && ((isAdminEmail(user.email) && user.emailVerified) || hasAdminDoc),
  );
  const isAdmin = Boolean(adminToken || isFirebaseAdmin);

  useEffect(() => {
    if (!authReady) return;

    setLoadingStudents(true);
    setLoadError(null);

    const studentsRef = collection(db, 'students');
    const q =
      user && scope === 'mine'
        ? query(studentsRef, where('registeredBy', '==', user.uid), limit(500))
        : isFirebaseAdmin
          ? query(studentsRef, limit(500))
          : query(studentsRef, where('visibility', '==', 'directory'), limit(500));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const records: StudentRecord[] = snapshot.docs
          .filter((snap) => !snap.id.startsWith('stu_sample_'))
          .map((snap) => {
            const data = snap.data();
            return {
              id: snap.id,
              name: String(data.name ?? '').trim().toUpperCase(),
              schoolName: String(data.schoolName ?? '').trim().toUpperCase(),
              score: typeof data.score === 'number' ? data.score : 0,
              seatNumber:
                typeof data.seatNumber === 'number' &&
                Number.isInteger(data.seatNumber) &&
                data.seatNumber >= 1
                  ? data.seatNumber
                  : null,
              examSheetCount:
                typeof data.examSheetCount === 'number' &&
                Number.isInteger(data.examSheetCount) &&
                data.examSheetCount >= 0
                  ? data.examSheetCount
                  : 0,
              avatarId: String(data.avatarId ?? DEFAULT_STUDENT_AVATAR.id),
              profileImageUrl: String(data.profileImageUrl ?? DEFAULT_STUDENT_AVATAR.url),
              visibility: data.visibility === 'private' ? 'private' : 'directory',
              registeredBy: String(data.registeredBy ?? ''),
              createdAt: data.createdAt ?? null,
              updatedAt: data.updatedAt ?? null,
            };
          });
        setCloudStudents(records);
        setLoadingStudents(false);
        setLoadError(null);
      },
      (err) => {
        setLoadingStudents(false);
        setLoadError(
          err instanceof Error
            ? `Cloud Firestore connection error: ${err.message}`
            : 'Unable to connect to Cloud Firestore. Please retry.',
        );
      },
    );

    if (!isAdmin && scope === 'mine') {
      setScope('directory');
    }

    return () => unsubscribe();
  }, [authReady, user, isFirebaseAdmin, isAdmin, scope, refreshTick]);

  const activeEditingStudent = useMemo(() => {
    if (!editingStudent) return null;
    return cloudStudents.find((s) => s.id === editingStudent.id) ?? editingStudent;
  }, [editingStudent, cloudStudents]);

  const activeViewingStudent = useMemo(() => {
    if (!viewingStudentId) return null;
    return cloudStudents.find((s) => s.id === viewingStudentId) ?? null;
  }, [viewingStudentId, cloudStudents]);

  const requireCloudAdminUser = (): User => {
    if (!user) {
      throw new Error(
        `Please sign in with Google (${ADMIN_EMAIL}) to save changes to Cloud Firestore.`,
      );
    }
    if (!isFirebaseAdmin) {
      throw new Error(
        `Signed in as ${user.email || 'unknown account'}, which does not have Cloud Firestore admin access. Please sign in as ${ADMIN_EMAIL}.`,
      );
    }
    return user;
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      setShowAdminModal(false);
      if (isAdminEmail(result.user.email)) {
        setActiveView('admin');
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleAdminCredentialsSubmit = async (email: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();

    let response: Response | null = null;
    try {
      response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail, password }),
      });
    } catch {
      response = null;
    }

    if (response && (response.headers.get('content-type') || '').includes('application/json')) {
      const data = (await response.json().catch(() => ({}))) as {
        token?: string;
        email?: string;
        error?: string;
      };

      if (!response.ok || !data.token) {
        throw new Error(data.error || 'Invalid administrator email or password.');
      }

      setAdminToken(data.token);
      setAdminEmail(data.email || normalizedEmail);
      setAuthError(null);
      setShowAdminModal(false);
      setActiveView('admin');
      return;
    }

    // Fallback for static hosting (e.g. Firebase Hosting) where /api/admin/login is not served
    if (normalizedEmail !== LOCAL_ADMIN_CREDENTIAL || password !== LOCAL_ADMIN_CREDENTIAL) {
      throw new Error('Invalid administrator email or password.');
    }

    setAdminToken(`local_admin_${Date.now()}`);
    setAdminEmail(LOCAL_ADMIN_CREDENTIAL);
    setAuthError(null);
    setShowAdminModal(false);
    setActiveView('admin');
  };

  const handleSignOut = async () => {
    if (adminToken) {
      void fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
      setAdminToken(null);
      setAdminEmail(null);
    }
    if (user) {
      await signOut(auth);
    }
    setEditingStudent(null);
    setActiveView('directory');
  };

  const handleSaveStudent = async (data: StudentFormInput, editingId?: string) => {
    const cloudUser = requireCloudAdminUser();

    const normalizedData: StudentFormInput = {
      ...data,
      name: data.name.trim().toUpperCase(),
      schoolName: data.schoolName.trim().toUpperCase(),
    };

    if (editingId) {
      const targetPath = `students/${editingId}`;
      try {
        const updatePayload: Record<string, unknown> = {
          name: normalizedData.name,
          schoolName: normalizedData.schoolName,
          score: normalizedData.score,
          avatarId: normalizedData.avatarId,
          profileImageUrl: normalizedData.profileImageUrl,
          visibility: normalizedData.visibility,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(doc(db, 'students', editingId), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, targetPath);
      }
    } else {
      const newId = createStudentDocId();
      const targetPath = `students/${newId}`;
      try {
        await setDoc(doc(db, 'students', newId), {
          name: normalizedData.name,
          schoolName: normalizedData.schoolName,
          score: normalizedData.score,
          seatNumber: null,
          avatarId: normalizedData.avatarId,
          profileImageUrl: normalizedData.profileImageUrl,
          visibility: normalizedData.visibility,
          registeredBy: cloudUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, targetPath);
      }
    }

    setEditingStudent(null);
    setActiveView(editingId ? 'admin' : 'directory');
  };

  const handleAssignSeatNumber = async (studentId: string, seatNumber: number | null) => {
    if (seatNumber !== null && (!Number.isInteger(seatNumber) || seatNumber < 1)) {
      throw new Error('Seating number must be a valid positive whole number.');
    }
    requireCloudAdminUser();

    if (seatNumber !== null) {
      const latestSnap = await getDocs(query(collection(db, 'students'), limit(500)));
      const takenInCloud = latestSnap.docs.find(
        (snap) => snap.id !== studentId && snap.data().seatNumber === seatNumber,
      );
      if (takenInCloud) {
        throw new Error(
          `Seat #${seatNumber} was just claimed by another student. Please spin again from the updated pool.`,
        );
      }
    }

    const targetPath = `students/${studentId}`;
    try {
      await updateDoc(doc(db, 'students', studentId), {
        seatNumber,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, targetPath);
    }
  };

  const handleToggleVisibility = async (
    student: StudentRecord,
    nextVisibility: StudentVisibility,
  ) => {
    requireCloudAdminUser();
    const targetPath = `students/${student.id}`;
    try {
      await updateDoc(doc(db, 'students', student.id), {
        visibility: nextVisibility,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, targetPath);
    }
  };

  const handleUploadExamSheets = async (
    studentId: string,
    sheets: ExamSheetUploadInput[],
  ) => {
    const cloudUser = requireCloudAdminUser();
    if (sheets.length === 0) return;

    const sheetsRef = collection(db, 'students', studentId, 'examSheets');
    try {
      for (const sheet of sheets) {
        const sheetId = `sheet_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        await setDoc(doc(sheetsRef, sheetId), {
          title: sheet.title,
          fileName: sheet.fileName,
          mimeType: sheet.mimeType,
          dataUrl: sheet.dataUrl,
          uploadedBy: cloudUser.uid,
          createdAt: serverTimestamp(),
        });
      }
      const latestSheets = await getDocs(sheetsRef);
      await updateDoc(doc(db, 'students', studentId), {
        examSheetCount: latestSheets.size,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `students/${studentId}/examSheets`);
    }
  };

  const handleDeleteExamSheet = async (studentId: string, sheetId: string) => {
    requireCloudAdminUser();
    const sheetsRef = collection(db, 'students', studentId, 'examSheets');
    try {
      await deleteDoc(doc(sheetsRef, sheetId));
      const latestSheets = await getDocs(sheetsRef);
      await updateDoc(doc(db, 'students', studentId), {
        examSheetCount: latestSheets.size,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `students/${studentId}/examSheets/${sheetId}`);
    }
  };

  const handleDeleteStudent = async (student: StudentRecord) => {
    requireCloudAdminUser();
    const targetPath = `students/${student.id}`;
    try {
      const sheetDocs = await getDocs(collection(db, 'students', student.id, 'examSheets'));
      if (!sheetDocs.empty) {
        const batch = writeBatch(db);
        sheetDocs.docs.forEach((snap) => batch.delete(snap.ref));
        await batch.commit();
      }
      await deleteDoc(doc(db, 'students', student.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, targetPath);
    }
  };

  const handleDeleteAllStudents = async () => {
    requireCloudAdminUser();
    const latestSnap = await getDocs(query(collection(db, 'students'), limit(500)));
    const idsToDelete = latestSnap.docs.map((snap) => snap.id);
    if (idsToDelete.length === 0) return;

    const CHUNK_SIZE = 400;
    try {
      for (const studentId of idsToDelete) {
        const sheetDocs = await getDocs(collection(db, 'students', studentId, 'examSheets'));
        if (!sheetDocs.empty) {
          const sheetBatch = writeBatch(db);
          sheetDocs.docs.forEach((snap) => sheetBatch.delete(snap.ref));
          await sheetBatch.commit();
        }
      }
      for (let i = 0; i < idsToDelete.length; i += CHUNK_SIZE) {
        const chunk = idsToDelete.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const studentId of chunk) {
          batch.delete(doc(db, 'students', studentId));
        }
        await batch.commit();
      }
      setEditingStudent(null);
      setViewingStudentId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'students');
    }
  };

  const handleBulkImport = async (rows: ParsedImportRow[]) => {
    const cloudUser = requireCloudAdminUser();
    const validRows = rows.filter((r) => r.action === 'add' || r.action === 'update');
    if (validRows.length === 0) return;

    let added = 0;
    let updated = 0;

    const CHUNK_SIZE = 400;
    try {
      for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
        const chunk = validRows.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);

        for (const row of chunk) {
          if (row.action === 'update' && row.existingId) {
            batch.update(doc(db, 'students', row.existingId), {
              name: row.input.name,
              schoolName: row.input.schoolName,
              score: row.input.score,
              avatarId: row.input.avatarId,
              profileImageUrl: row.input.profileImageUrl,
              visibility: row.input.visibility,
              updatedAt: serverTimestamp(),
            });
            updated += 1;
          } else {
            const newId = createStudentDocId();
            batch.set(doc(db, 'students', newId), {
              name: row.input.name,
              schoolName: row.input.schoolName,
              score: row.input.score,
              seatNumber: null,
              avatarId: row.input.avatarId,
              profileImageUrl: row.input.profileImageUrl,
              visibility: row.input.visibility,
              registeredBy: cloudUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            added += 1;
          }
        }

        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }

    setRegistrationMode('single');
    setActiveView('directory');
    setImportNotice(
      `Cloud database updated: ${added} new ${added === 1 ? 'student' : 'students'} added and ${updated} ${updated === 1 ? 'student' : 'students'} updated.`,
    );
  };

  const handleBulkScoreUpdate = async (
    updates: Array<{ studentId: string; newScore: number }>,
  ) => {
    requireCloudAdminUser();
    if (updates.length === 0) return;

    const scoreById = new Map<string, number>();
    for (const item of updates) {
      const clamped = Math.min(100, Math.max(0, Math.round(item.newScore * 10) / 10));
      scoreById.set(item.studentId, clamped);
    }

    const entries = Array.from(scoreById.entries());
    const CHUNK_SIZE = 400;
    try {
      for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
        const chunk = entries.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const [studentId, nextScore] of chunk) {
          batch.update(doc(db, 'students', studentId), {
            score: nextScore,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }
  };

  const activeStudents = cloudStudents;

  const existingSchools = useMemo(() => {
    return Array.from(
      new Set(activeStudents.map((s) => s.schoolName).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));
  }, [activeStudents]);

  const handleNavigate = (view: AppView) => {
    if (!isAdmin && (view === 'admin' || view === 'register')) {
      setEditingStudent(null);
      setRegistrationMode('single');
      setActiveView('directory');
      return;
    }
    if (view !== 'register') {
      setEditingStudent(null);
      setRegistrationMode('single');
    }
    setActiveView(view);
  };

  const resolvedView: AppView =
    (activeView === 'admin' || activeView === 'register') && !isAdmin
      ? 'directory'
      : activeView;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 overflow-x-clip">
      <TopBar
        activeView={resolvedView}
        onNavigate={handleNavigate}
        isAdmin={isAdmin}
        isAuthenticated={Boolean(user || adminToken)}
        isEditing={Boolean(editingStudent)}
        signingIn={signingIn}
        onSignIn={() => setShowAdminModal(true)}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6">
        {authError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 rounded-xl px-5 py-3 flex items-center justify-between gap-4 text-sm text-red-800"
          >
            <span>{authError}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setAuthError(null)}
              className="p-1 text-red-700 hover:text-red-900 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {importNotice && resolvedView === 'directory' && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-3 flex items-center justify-between gap-4 text-sm text-emerald-900"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{importNotice}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setImportNotice(null)}
              className="p-1 text-emerald-700 hover:text-emerald-900 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {resolvedView === 'directory' && (
          <StudentDirectory
            students={activeStudents}
            loading={loadingStudents}
            error={loadError}
            currentUserId={user ? user.uid : 'guest'}
            isAuthenticated={Boolean(user)}
            isAdmin={isAdmin}
            scope={scope}
            onScopeChange={setScope}
            selectedSchool={selectedSchool}
            onSelectSchool={setSelectedSchool}
            eliminatingScore={eliminatingScore}
            onRegisterClick={() => {
              if (!isAdmin) return;
              setEditingStudent(null);
              setRegistrationMode('single');
              setActiveView('register');
            }}
            onImportExcelClick={() => {
              if (!isAdmin) return;
              setEditingStudent(null);
              setRegistrationMode('excel');
              setActiveView('register');
            }}
            onViewStudent={(student) => setViewingStudentId(student.id)}
            onEditStudent={(student) => {
              if (!isAdmin) return;
              setEditingStudent(student);
              setRegistrationMode('single');
              setActiveView('register');
            }}
            onDeleteStudent={handleDeleteStudent}
            onRetry={() => setRefreshTick((n) => n + 1)}
          />
        )}

        {resolvedView === 'register' && isAdmin && (
          <StudentRegistration
            existingStudents={activeStudents}
            existingSchools={existingSchools}
            currentUserId={user ? user.uid : 'guest'}
            isAdmin={isAdmin}
            editingStudent={activeEditingStudent}
            eliminatingScore={eliminatingScore}
            mode={registrationMode}
            onModeChange={setRegistrationMode}
            onSubmit={handleSaveStudent}
            onAssignSeatNumber={handleAssignSeatNumber}
            onUploadExamSheets={handleUploadExamSheets}
            onDeleteExamSheet={handleDeleteExamSheet}
            onBulkImport={handleBulkImport}
            onCancel={() => {
              setEditingStudent(null);
              setRegistrationMode('single');
              setActiveView(editingStudent ? 'admin' : 'directory');
            }}
          />
        )}

        {resolvedView === 'summary' && (
          <ScoreSummaryView
            students={activeStudents}
            eliminatingScore={eliminatingScore}
            isAdmin={isAdmin}
            onViewStudent={(student) => setViewingStudentId(student.id)}
            onRegisterClick={() => {
              if (!isAdmin) return;
              setEditingStudent(null);
              setActiveView('register');
            }}
          />
        )}

        {resolvedView === 'schools' && (
          <SchoolsView
            students={activeStudents}
            isAdmin={isAdmin}
            onFilterBySchool={(school) => {
              setSelectedSchool(school);
              setActiveView('directory');
            }}
            onRegisterClick={() => {
              if (!isAdmin) return;
              setEditingStudent(null);
              setActiveView('register');
            }}
          />
        )}

        {resolvedView === 'admin' && isAdmin && (
          <AdminAreaView
            students={activeStudents}
            adminEmail={user?.email || adminEmail || ADMIN_EMAIL}
            isCloudConnected={isFirebaseAdmin}
            onConnectCloud={handleGoogleSignIn}
            connectingCloud={signingIn}
            eliminatingScore={eliminatingScore}
            onEliminatingScoreChange={handleEliminatingScoreChange}
            onRegisterClick={() => {
              setEditingStudent(null);
              setRegistrationMode('single');
              setActiveView('register');
            }}
            onImportExcelClick={() => {
              setEditingStudent(null);
              setRegistrationMode('excel');
              setActiveView('register');
            }}
            onBulkScoreUpdate={handleBulkScoreUpdate}
            onViewStudent={(student) => setViewingStudentId(student.id)}
            onEditStudent={(student) => {
              if (!isAdmin) return;
              setEditingStudent(student);
              setRegistrationMode('single');
              setActiveView('register');
            }}
            onToggleVisibility={handleToggleVisibility}
            onDeleteStudent={handleDeleteStudent}
            onDeleteAllStudents={handleDeleteAllStudents}
          />
        )}
      </main>

      <StudentDetailModal
        student={activeViewingStudent}
        totalParticipants={activeStudents.length}
        eliminatingScore={eliminatingScore}
        isAdmin={isAdmin}
        onClose={() => setViewingStudentId(null)}
        onEditStudent={
          isAdmin
            ? (student) => {
                setEditingStudent(student);
                setRegistrationMode('single');
                setActiveView('register');
              }
            : undefined
        }
      />

      <AdminSignInModal
        isOpen={showAdminModal}
        onClose={() => setShowAdminModal(false)}
        onAdminCredentialsSubmit={handleAdminCredentialsSubmit}
        onGoogleSignIn={handleGoogleSignIn}
        googleSigningIn={signingIn}
      />

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            The Spark Scholarship Challenge · A STEM Competition Powered by NEXT &amp; FutureLab ·
            12th &amp; 19th of Dec. 2026 | 10:00AM Prompt · Cardoso Catholic School - St.
            Mary&apos;s, Orige
          </span>
          {(user || adminToken) && (
            <div className="flex items-center gap-4">
              <span className="truncate max-w-[280px]">
                Signed in as {adminEmail || user?.displayName || user?.email}
                {isAdmin ? ' (Admin)' : ' (Standard Access)'}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudentPlatform />
    </ErrorBoundary>
  );
}
