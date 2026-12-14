import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  ChatTurn,
  ExplanationLang,
  FlashcardItem,
  PronunciationHistoryItem,
  TutorPersona,
} from '../types';
import { sanitizeCardId } from '../utils/srs';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export async function ensureUserProfile(
  user: User,
  preferredExplanationLang: ExplanationLang = 'vi',
): Promise<void> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const displayName = (user.displayName || 'Language Learner').trim().slice(0, 100) || 'Learner';
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        preferredExplanationLang,
        dailyGoal: 15,
        streakDays: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateExplanationLangPref(
  uid: string,
  preferredExplanationLang: ExplanationLang,
): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferredExplanationLang,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function fetchUserFlashcards(uid: string): Promise<FlashcardItem[]> {
  const path = `users/${uid}/flashcards`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        german: String(data.german || ''),
        english: String(data.english || ''),
        ipaDe: String(data.ipaDe || ''),
        ipaEn: String(data.ipaEn || ''),
        gender: data.gender || 'none',
        partOfSpeech: String(data.partOfSpeech || 'Phrase'),
        category: String(data.category || 'Everyday'),
        exampleDe: String(data.exampleDe || ''),
        exampleEn: String(data.exampleEn || ''),
        grammarNote: String(data.grammarNote || ''),
        easeFactor: Number(data.easeFactor || 2.5),
        intervalDays: Number(data.intervalDays || 0),
        repetitions: Number(data.repetitions || 0),
        nextReviewAt: Number(data.nextReviewAt || 0),
        status: data.status || 'new',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserFlashcard(uid: string, card: FlashcardItem): Promise<void> {
  const safeId = sanitizeCardId(card.id);
  const path = `users/${uid}/flashcards/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'flashcards', safeId), {
      ownerId: uid,
      german: card.german.trim().slice(0, 240),
      english: card.english.trim().slice(0, 240),
      ipaDe: card.ipaDe.trim().slice(0, 160),
      ipaEn: card.ipaEn.trim().slice(0, 160),
      gender: ['der', 'die', 'das', 'none'].includes(card.gender) ? card.gender : 'none',
      partOfSpeech: (card.partOfSpeech.trim() || 'Phrase').slice(0, 40),
      category: (card.category.trim() || 'Everyday').slice(0, 60),
      exampleDe: card.exampleDe.trim().slice(0, 360),
      exampleEn: card.exampleEn.trim().slice(0, 360),
      grammarNote: card.grammarNote.trim().slice(0, 600),
      easeFactor: Math.max(1.3, Math.min(5.0, Number(card.easeFactor) || 2.5)),
      intervalDays: Math.max(0, Math.min(3650, Math.round(card.intervalDays || 0))),
      repetitions: Math.max(0, Math.min(10000, Math.round(card.repetitions || 0))),
      nextReviewAt: Math.max(0, Math.round(card.nextReviewAt || 0)),
      status: ['new', 'learning', 'mastered'].includes(card.status) ? card.status : 'new',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserFlashcardSrs(
  uid: string,
  cardId: string,
  srs: Pick<FlashcardItem, 'easeFactor' | 'intervalDays' | 'repetitions' | 'nextReviewAt' | 'status'>,
): Promise<void> {
  const safeId = sanitizeCardId(cardId);
  const path = `users/${uid}/flashcards/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'flashcards', safeId), {
      easeFactor: Math.max(1.3, Math.min(5.0, Number(srs.easeFactor))),
      intervalDays: Math.max(0, Math.min(3650, Math.round(srs.intervalDays))),
      repetitions: Math.max(0, Math.min(10000, Math.round(srs.repetitions))),
      nextReviewAt: Math.max(0, Math.round(srs.nextReviewAt)),
      status: srs.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserFlashcard(uid: string, cardId: string): Promise<void> {
  const safeId = sanitizeCardId(cardId);
  const path = `users/${uid}/flashcards/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'flashcards', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserPronunciationLogs(uid: string): Promise<PronunciationHistoryItem[]> {
  const path = `users/${uid}/pronunciationLogs`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        id: d.id,
        language: data.language === 'de' ? 'de' : 'en',
        targetText: String(data.targetText || ''),
        spokenTranscript: String(data.spokenTranscript || ''),
        overallScore: Number(data.overallScore || 0),
        accuracyScore: Number(data.accuracyScore || 0),
        fluencyScore: Number(data.fluencyScore || 0),
        intonationScore: Number(data.intonationScore || 0),
        feedbackSummary: String(data.feedbackSummary || ''),
        createdAtMs: ts ? ts.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserPronunciationLog(
  uid: string,
  entry: PronunciationHistoryItem,
): Promise<void> {
  const safeId = sanitizeCardId(entry.id);
  const path = `users/${uid}/pronunciationLogs/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'pronunciationLogs', safeId), {
      ownerId: uid,
      language: entry.language === 'de' ? 'de' : 'en',
      targetText: entry.targetText.trim().slice(0, 300),
      spokenTranscript: entry.spokenTranscript.trim().slice(0, 300),
      overallScore: Math.max(0, Math.min(100, Math.round(entry.overallScore))),
      accuracyScore: Math.max(0, Math.min(100, Math.round(entry.accuracyScore))),
      fluencyScore: Math.max(0, Math.min(100, Math.round(entry.fluencyScore))),
      intonationScore: Math.max(0, Math.min(100, Math.round(entry.intonationScore))),
      feedbackSummary: entry.feedbackSummary.trim().slice(0, 800),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserChatMessages(
  uid: string,
  persona: TutorPersona,
): Promise<ChatTurn[]> {
  const path = `users/${uid}/chatMessages`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      where('persona', '==', persona),
      orderBy('createdAt', 'asc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        id: d.id,
        persona: data.persona as TutorPersona,
        role: data.role === 'assistant' ? 'assistant' : 'user',
        content: String(data.content || ''),
        createdAtMs: ts ? ts.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserChatMessage(uid: string, turn: ChatTurn): Promise<void> {
  const safeId = sanitizeCardId(turn.id);
  const path = `users/${uid}/chatMessages/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chatMessages', safeId), {
      ownerId: uid,
      persona: turn.persona,
      role: turn.role,
      content: turn.content.trim().slice(0, 4000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
