import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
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
  OperationType,
} from './lib/firebase';
import {
  SAMPLE_STUDENTS,
  SYSTEM_AVATARS,
  type StudentFormInput,
  type StudentRecord,
  type StudentVisibility,
} from './types/student';

const GUEST_STORAGE_KEY = 'scholarledger_guest_students_v1';
const ELIMINATING_SCORE_KEY = 'scholarledger_eliminating_score_v1';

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

function buildInitialGuestStudents(): StudentRecord[] {
  const now = Timestamp.now();
  return SAMPLE_STUDENTS.map((s, idx) => ({
    id: `local_sample_${idx + 1}`,
    name: s.name,
    schoolName: s.schoolName,
    score: s.score,
    avatarId: s.avatarId,
    profileImageUrl: s.profileImageUrl,
    visibility: s.visibility,
    registeredBy: 'guest',
    createdAt: now,
    updatedAt: now,
  }));
}

function loadGuestStudents(): StudentRecord[] {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return buildInitialGuestStudents();
    const parsed = JSON.parse(raw) as Array<{
      id: string;
      name: string;
      schoolName: string;
      score: number;
      avatarId: string;
      profileImageUrl: string;
      visibility: 'directory' | 'private';
    }>;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return buildInitialGuestStudents();
    }
    const now = Timestamp.now();
    return parsed.map((item) => ({
      ...item,
      name: String(item.name ?? '').trim().toUpperCase(),
      schoolName: String(item.schoolName ?? '').trim().toUpperCase(),
      registeredBy: 'guest',
      createdAt: now,
      updatedAt: now,
    }));
  } catch {
    return buildInitialGuestStudents();
  }
}

function persistGuestStudents(records: StudentRecord[]): void {
  try {
    const serializable = records.map((r) => ({
      id: r.id,
      name: r.name,
      schoolName: r.schoolName,
      score: r.score,
      avatarId: r.avatarId,
      profileImageUrl: r.profileImageUrl,
      visibility: r.visibility,
    }));
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota issues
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

  const [guestStudents, setGuestStudents] = useState<StudentRecord[]>(() => loadGuestStudents());
  const [cloudStudents, setCloudStudents] = useState<StudentRecord[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [canSeedSample, setCanSeedSample] = useState(false);
  const [isSeedingSample, setIsSeedingSample] = useState(false);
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

  const isAdmin = Boolean(
    adminToken ||
      (user?.email && user.email === ADMIN_EMAIL && user.emailVerified) ||
      hasAdminDoc,
  );

  const loadStudents = useCallback(async () => {
    if (!authReady || !user) {
      setCloudStudents([]);
      return;
    }

    setLoadingStudents(true);
    setLoadError(null);

    try {
      const studentsRef = collection(db, 'students');
      const q =
        scope === 'mine'
          ? query(studentsRef, where('registeredBy', '==', user.uid), limit(100))
          : query(studentsRef, where('visibility', '==', 'directory'), limit(100));

      const snapshot = await getDocs(q);
      const records: StudentRecord[] = snapshot.docs.map((snap) => {
        const data = snap.data();
        return {
          id: snap.id,
          name: String(data.name ?? '').trim().toUpperCase(),
          schoolName: String(data.schoolName ?? '').trim().toUpperCase(),
          score: typeof data.score === 'number' ? data.score : 0,
          avatarId: String(data.avatarId ?? 'avatar-1'),
          profileImageUrl: String(data.profileImageUrl ?? SYSTEM_AVATARS[0].url),
          visibility: data.visibility === 'private' ? 'private' : 'directory',
          registeredBy: String(data.registeredBy ?? ''),
          createdAt: data.createdAt ?? null,
          updatedAt: data.updatedAt ?? null,
        };
      });

      setCloudStudents(records);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'students');
      } catch (wrapped) {
        setLoadError(
          wrapped instanceof Error ? wrapped.message : 'Failed to load student records.',
        );
      }
    } finally {
      setLoadingStudents(false);
    }
  }, [authReady, user, scope]);

  const checkSeedPreference = useCallback(async () => {
    if (!authReady || !user || !isAdmin) {
      setCanSeedSample(false);
      return;
    }

    const prefPath = `userPreferences/${user.uid}`;
    try {
      const prefSnap = await getDoc(doc(db, 'userPreferences', user.uid));
      if (!prefSnap.exists()) {
        setCanSeedSample(true);
      } else {
        setCanSeedSample(!Boolean(prefSnap.data().sampleSeeded));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, prefPath);
    }
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    if (!authReady || !user) return;
    void loadStudents();
    if (isAdmin) {
      void checkSeedPreference();
    } else {
      setCanSeedSample(false);
      if (scope === 'mine') {
        setScope('directory');
      }
    }
  }, [authReady, user, isAdmin, scope, loadStudents, checkSeedPreference]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setShowAdminModal(false);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleAdminCredentialsSubmit = async (email: string, password: string) => {
    const response = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      token?: string;
      email?: string;
      error?: string;
    };

    if (!response.ok || !data.token) {
      throw new Error(data.error || 'Invalid administrator email or password.');
    }

    setAdminToken(data.token);
    setAdminEmail(data.email || email.trim().toLowerCase());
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
      setCloudStudents([]);
    }
    setEditingStudent(null);
    setActiveView('directory');
  };

  const handleSaveStudent = async (data: StudentFormInput, editingId?: string) => {
    if (!editingId && !isAdmin) {
      throw new Error('Only administrators can register new students.');
    }

    const normalizedData: StudentFormInput = {
      ...data,
      name: data.name.trim().toUpperCase(),
      schoolName: data.schoolName.trim().toUpperCase(),
    };

    if (!user) {
      const now = Timestamp.now();
      let updated: StudentRecord[];
      if (editingId) {
        updated = guestStudents.map((s) =>
          s.id === editingId
            ? {
                ...s,
                name: normalizedData.name,
                schoolName: normalizedData.schoolName,
                score: normalizedData.score,
                avatarId: normalizedData.avatarId,
                profileImageUrl: normalizedData.profileImageUrl,
                visibility: isAdmin ? normalizedData.visibility : s.visibility,
                updatedAt: now,
              }
            : s,
        );
      } else {
        const newEntry: StudentRecord = {
          id: createStudentDocId(),
          name: normalizedData.name,
          schoolName: normalizedData.schoolName,
          score: normalizedData.score,
          avatarId: normalizedData.avatarId,
          profileImageUrl: normalizedData.profileImageUrl,
          visibility: normalizedData.visibility,
          registeredBy: 'admin',
          createdAt: now,
          updatedAt: now,
        };
        updated = [newEntry, ...guestStudents];
      }
      setGuestStudents(updated);
      persistGuestStudents(updated);
      setEditingStudent(null);
      setActiveView('directory');
      return;
    }

    if (editingId) {
      const targetPath = `students/${editingId}`;
      try {
        const updatePayload: Record<string, unknown> = {
          name: normalizedData.name,
          schoolName: normalizedData.schoolName,
          score: normalizedData.score,
          avatarId: normalizedData.avatarId,
          profileImageUrl: normalizedData.profileImageUrl,
          updatedAt: serverTimestamp(),
        };
        if (isAdmin) {
          updatePayload.visibility = normalizedData.visibility;
        }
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
          avatarId: normalizedData.avatarId,
          profileImageUrl: normalizedData.profileImageUrl,
          visibility: normalizedData.visibility,
          registeredBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, targetPath);
      }
    }

    setEditingStudent(null);
    setActiveView('directory');
    await loadStudents();
  };

  const handleToggleVisibility = async (
    student: StudentRecord,
    nextVisibility: StudentVisibility,
  ) => {
    if (!isAdmin) return;
    if (!user) {
      const now = Timestamp.now();
      const updated = guestStudents.map((s) =>
        s.id === student.id ? { ...s, visibility: nextVisibility, updatedAt: now } : s,
      );
      setGuestStudents(updated);
      persistGuestStudents(updated);
      return;
    }
    const targetPath = `students/${student.id}`;
    try {
      await updateDoc(doc(db, 'students', student.id), {
        visibility: nextVisibility,
        updatedAt: serverTimestamp(),
      });
      await loadStudents();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, targetPath);
    }
  };

  const handleDeleteStudent = async (student: StudentRecord) => {
    if (!isAdmin) return;
    if (!user) {
      const updated = guestStudents.filter((s) => s.id !== student.id);
      setGuestStudents(updated);
      persistGuestStudents(updated);
      return;
    }

    const targetPath = `students/${student.id}`;
    try {
      await deleteDoc(doc(db, 'students', student.id));
      setCloudStudents((prev) => prev.filter((s) => s.id !== student.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, targetPath);
    }
  };

  const handleSeedSampleRoster = async () => {
    if (!user || !isAdmin || !canSeedSample || isSeedingSample) return;
    setIsSeedingSample(true);

    try {
      const batch = writeBatch(db);
      for (let i = 0; i < SAMPLE_STUDENTS.length; i++) {
        const sample = SAMPLE_STUDENTS[i];
        const studentId = `stu_sample_${user.uid.slice(0, 8)}_${i + 1}`;
        batch.set(doc(db, 'students', studentId), {
          name: sample.name,
          schoolName: sample.schoolName,
          score: sample.score,
          avatarId: sample.avatarId,
          profileImageUrl: sample.profileImageUrl,
          visibility: sample.visibility,
          registeredBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'userPreferences', user.uid), {
        uid: user.uid,
        sampleSeeded: true,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setCanSeedSample(false);
      await loadStudents();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    } finally {
      setIsSeedingSample(false);
    }
  };

  const handleBulkImport = async (rows: ParsedImportRow[]) => {
    if (!isAdmin) return;
    const validRows = rows.filter((r) => r.action === 'add' || r.action === 'update');
    if (validRows.length === 0) return;

    let added = 0;
    let updated = 0;

    if (!user) {
      const now = Timestamp.now();
      const nextList = [...guestStudents];

      for (const row of validRows) {
        if (row.action === 'update' && row.existingId) {
          const idx = nextList.findIndex((s) => s.id === row.existingId);
          if (idx !== -1) {
            nextList[idx] = {
              ...nextList[idx],
              ...row.input,
              updatedAt: now,
            };
            updated += 1;
            continue;
          }
        }
        nextList.unshift({
          id: createStudentDocId(),
          name: row.input.name,
          schoolName: row.input.schoolName,
          score: row.input.score,
          avatarId: row.input.avatarId,
          profileImageUrl: row.input.profileImageUrl,
          visibility: row.input.visibility,
          registeredBy: 'guest',
          createdAt: now,
          updatedAt: now,
        });
        added += 1;
      }

      setGuestStudents(nextList);
      persistGuestStudents(nextList);
      setRegistrationMode('single');
      setActiveView('directory');
      setImportNotice(
        `Spreadsheet applied: ${added} new ${added === 1 ? 'student' : 'students'} added and ${updated} ${updated === 1 ? 'student' : 'students'} updated.`,
      );
      return;
    }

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
              avatarId: row.input.avatarId,
              profileImageUrl: row.input.profileImageUrl,
              visibility: row.input.visibility,
              registeredBy: user.uid,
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
      `Spreadsheet imported: ${added} new ${added === 1 ? 'student' : 'students'} added and ${updated} ${updated === 1 ? 'student' : 'students'} updated.`,
    );
    await loadStudents();
  };

  const handleBulkScoreUpdate = async (
    updates: Array<{ studentId: string; newScore: number }>,
  ) => {
    if (!isAdmin || updates.length === 0) return;

    const scoreById = new Map<string, number>();
    for (const item of updates) {
      const clamped = Math.min(100, Math.max(0, Math.round(item.newScore * 10) / 10));
      scoreById.set(item.studentId, clamped);
    }

    if (!user) {
      const now = Timestamp.now();
      const updatedList = guestStudents.map((s) => {
        const nextScore = scoreById.get(s.id);
        return nextScore !== undefined ? { ...s, score: nextScore, updatedAt: now } : s;
      });
      setGuestStudents(updatedList);
      persistGuestStudents(updatedList);
      return;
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

    await loadStudents();
  };

  const activeStudents = user ? cloudStudents : guestStudents;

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
    activeView === 'admin' && !isAdmin
      ? 'directory'
      : activeView === 'register' && !isAdmin && !editingStudent
        ? 'directory'
        : activeView;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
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

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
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
            loading={Boolean(user) && loadingStudents}
            error={user ? loadError : null}
            currentUserId={user ? user.uid : 'guest'}
            isAuthenticated={Boolean(user)}
            isAdmin={isAdmin}
            scope={scope}
            onScopeChange={setScope}
            selectedSchool={selectedSchool}
            onSelectSchool={setSelectedSchool}
            canSeedSample={Boolean(user) && isAdmin && canSeedSample}
            isSeedingSample={isSeedingSample}
            onSeedSample={handleSeedSampleRoster}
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
            onEditStudent={(student) => {
              setEditingStudent(student);
              setRegistrationMode('single');
              setActiveView('register');
            }}
            onDeleteStudent={handleDeleteStudent}
            onRetry={() => void loadStudents()}
          />
        )}

        {resolvedView === 'register' && (isAdmin || editingStudent !== null) && (
          <StudentRegistration
            existingStudents={activeStudents}
            existingSchools={existingSchools}
            currentUserId={user ? user.uid : 'guest'}
            isAdmin={isAdmin}
            editingStudent={editingStudent}
            eliminatingScore={eliminatingScore}
            mode={registrationMode}
            onModeChange={setRegistrationMode}
            onSubmit={handleSaveStudent}
            onBulkImport={handleBulkImport}
            onCancel={() => {
              setEditingStudent(null);
              setRegistrationMode('single');
              setActiveView('directory');
            }}
          />
        )}

        {resolvedView === 'summary' && (
          <ScoreSummaryView
            students={activeStudents}
            eliminatingScore={eliminatingScore}
            isAdmin={isAdmin}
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
            adminEmail={adminEmail || user?.email || ADMIN_EMAIL}
            eliminatingScore={eliminatingScore}
            onEliminatingScoreChange={handleEliminatingScoreChange}
            canSeedSample={Boolean(user) && canSeedSample}
            isSeedingSample={isSeedingSample}
            onSeedSample={handleSeedSampleRoster}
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
            onEditStudent={(student) => {
              setEditingStudent(student);
              setRegistrationMode('single');
              setActiveView('register');
            }}
            onToggleVisibility={handleToggleVisibility}
            onDeleteStudent={handleDeleteStudent}
          />
        )}
      </main>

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
