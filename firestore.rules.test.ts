/**
 * Adversarial "Dirty Dozen" payload suite against firestore.rules.
 * Documents and verifies expected PERMISSION_DENIED invariants for all 12 attack vectors.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated student creation',
    operation: 'create',
    path: '/students/stu_1',
    auth: null,
    payload: {
      name: 'Ada Lovelace',
      schoolName: 'Northbridge Academy',
      score: 96,
      avatarId: 'avatar-1',
      profileImageUrl: '/src/assets/images/student_avatar_1_1796731278218.jpg',
      visibility: 'directory',
      registeredBy: 'u1',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email write',
    operation: 'create',
    path: '/students/stu_2',
    auth: { uid: 'u1', email: 'test@example.com', email_verified: false },
    payload: {
      name: 'Ada Lovelace',
      schoolName: 'Northbridge Academy',
      score: 96,
      avatarId: 'avatar-1',
      profileImageUrl: '/src/assets/images/student_avatar_1_1796731278218.jpg',
      visibility: 'directory',
      registeredBy: 'u1',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity spoofing on create',
    operation: 'create',
    path: '/students/stu_3',
    auth: { uid: 'u1', email: 'test@example.com', email_verified: true },
    payload: {
      name: 'Ada Lovelace',
      schoolName: 'Northbridge Academy',
      score: 96,
      avatarId: 'avatar-1',
      profileImageUrl: '/src/assets/images/student_avatar_1_1796731278218.jpg',
      visibility: 'directory',
      registeredBy: 'u2',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow ghost field injection',
    operation: 'create',
    path: '/students/stu_4',
    auth: { uid: 'u1', email: 'test@example.com', email_verified: true },
    payload: {
      name: 'Ada Lovelace',
      schoolName: 'Northbridge Academy',
      score: 96,
      avatarId: 'avatar-1',
      profileImageUrl: '/src/assets/images/student_avatar_1_1796731278218.jpg',
      visibility: 'directory',
      registeredBy: 'u1',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Client-forged timestamp',
    operation: 'create',
    path: '/students/stu_5',
    auth: { uid: 'u1', email: 'test@example.com', email_verified: true },
    payload: {
      name: 'Ada Lovelace',
      schoolName: 'Northbridge Academy',
      score: 96,
      avatarId: 'avatar-1',
      profileImageUrl: '/src/assets/images/student_avatar_1_1796731278218.jpg',
      visibility: 'directory',
      registeredBy: 'u1',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Out-of-range score (>100)',
    operation: 'create',
    path: '/students/stu_6',
    auth: { uid: 'u1', email: 'test@example.com', email_verified: true },
    payload: {
      name: 'Ada Lovelace',
      schoolName: 'Northbridge Academy',
      score: 150,
      avatarId: 'avatar-1',
      profileImageUrl: '/src/assets/images/student_avatar_1_1796731278218.jpg',
      visibility: 'directory',
      registeredBy: 'u1',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Value poisoning on update (string score)',
    operation: 'update',
    path: '/students/stu_1',
    auth: { uid: 'u1', email: 'test@example.com', email_verified: true },
    payload: {
      score: '100',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-user update hijack',
    operation: 'update',
    path: '/students/stu_1',
    auth: { uid: 'u2', email: 'other@example.com', email_verified: true },
    payload: {
      score: 10,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable owner tampering on update',
    operation: 'update',
    path: '/students/stu_1',
    auth: { uid: 'u1', email: 'test@example.com', email_verified: true },
    payload: {
      registeredBy: 'u2',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Path ID poisoning',
    operation: 'create',
    path: '/students/invalid$id!@#',
    auth: { uid: 'u1', email: 'test@example.com', email_verified: true },
    payload: {
      name: 'Ada Lovelace',
      schoolName: 'Northbridge Academy',
      score: 96,
      avatarId: 'avatar-1',
      profileImageUrl: '/src/assets/images/student_avatar_1_1796731278218.jpg',
      visibility: 'directory',
      registeredBy: 'u1',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Javascript URI in profileImageUrl',
    operation: 'create',
    path: '/students/stu_11',
    auth: { uid: 'u1', email: 'test@example.com', email_verified: true },
    payload: {
      name: 'Ada Lovelace',
      schoolName: 'Northbridge Academy',
      score: 96,
      avatarId: 'custom-url',
      profileImageUrl: 'javascript:alert(1)',
      visibility: 'directory',
      registeredBy: 'u1',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Admin email spoof without verification',
    operation: 'delete',
    path: '/students/stu_1',
    auth: {
      uid: 'spoof',
      email: 'brighterdayscodelab@gmail.com',
      email_verified: false,
    },
    expected: 'PERMISSION_DENIED',
  },
];
