declare module 'firebase/app' {
  export interface FirebaseApp {
    name: string;
    options: Record<string, unknown>;
  }
  export function initializeApp(options: Record<string, unknown>, name?: string): FirebaseApp;
  export function getApps(): FirebaseApp[];
  export function getApp(name?: string): FirebaseApp;
}

declare module 'firebase/auth' {
  import type { FirebaseApp } from 'firebase/app';

  export interface UserInfo {
    displayName: string | null;
    email: string | null;
    phoneNumber: string | null;
    photoURL: string | null;
    providerId: string;
    uid: string;
  }

  export interface User extends UserInfo {
    emailVerified: boolean;
    isAnonymous: boolean;
    tenantId: string | null;
    providerData: UserInfo[];
    getIdToken(forceRefresh?: boolean): Promise<string>;
  }

  export interface UserCredential {
    user: User;
    providerId: string | null;
    operationType: string;
  }

  export interface Auth {
    app: FirebaseApp;
    currentUser: User | null;
  }

  export class GoogleAuthProvider {
    addScope(scope: string): GoogleAuthProvider;
    setCustomParameters(params: Record<string, string>): GoogleAuthProvider;
  }

  export type AuthUnsubscribe = () => void;

  export function getAuth(app?: FirebaseApp): Auth;
  export function signInWithPopup(auth: Auth, provider: GoogleAuthProvider): Promise<UserCredential>;
  export function signInWithEmailAndPassword(
    auth: Auth,
    email: string,
    password: string
  ): Promise<UserCredential>;
  export function createUserWithEmailAndPassword(
    auth: Auth,
    email: string,
    password: string
  ): Promise<UserCredential>;
  export function sendPasswordResetEmail(auth: Auth, email: string): Promise<void>;
  export function updateProfile(
    user: User,
    profile: { displayName?: string | null; photoURL?: string | null }
  ): Promise<void>;
  export function deleteUser(user: User): Promise<void>;
  export function signOut(auth: Auth): Promise<void>;
  export function onAuthStateChanged(
    auth: Auth,
    nextOrObserver: (user: User | null) => void,
    error?: (error: Error) => void
  ): AuthUnsubscribe;
}

declare module 'firebase/firestore' {
  import type { FirebaseApp } from 'firebase/app';

  export interface Firestore {
    app: FirebaseApp;
    type: string;
  }

  export interface Timestamp {
    seconds: number;
    nanoseconds: number;
    toDate(): Date;
    toMillis(): number;
  }

  export type Unsubscribe = () => void;
  export type DocumentData = Record<string, any>;
  export interface FieldValue {
    isEqual(other: FieldValue): boolean;
  }
  export interface SetOptions {
    merge?: boolean;
    mergeFields?: Array<string>;
  }

  export interface DocumentReference<T = DocumentData> {
    id: string;
    path: string;
    type: 'document';
    _type?: T;
  }

  export interface CollectionReference<T = DocumentData> {
    id: string;
    path: string;
    type: 'collection';
    _type?: T;
  }

  export interface Query<T = DocumentData> {
    type: 'query' | 'collection';
    _type?: T;
  }

  export interface QueryConstraint {
    type: string;
  }

  export interface DocumentSnapshot<T = DocumentData> {
    id: string;
    ref: DocumentReference<T>;
    exists(): boolean;
    data(): T | undefined;
  }

  export interface QueryDocumentSnapshot<T = DocumentData> extends DocumentSnapshot<T> {
    data(): T;
  }

  export interface QuerySnapshot<T = DocumentData> {
    docs: Array<QueryDocumentSnapshot<T>>;
    size: number;
    empty: boolean;
    forEach(callback: (result: QueryDocumentSnapshot<T>) => void): void;
  }

  export function getFirestore(app: FirebaseApp, databaseId?: string): Firestore;
  export function collection(
    firestore: Firestore | DocumentReference | CollectionReference,
    path: string,
    ...pathSegments: string[]
  ): CollectionReference;
  export function doc(
    firestore: Firestore | CollectionReference | DocumentReference,
    path?: string,
    ...pathSegments: string[]
  ): DocumentReference;
  export function getDoc<T = DocumentData>(
    reference: DocumentReference<T>
  ): Promise<DocumentSnapshot<T>>;
  export function getDocFromServer<T = DocumentData>(
    reference: DocumentReference<T>
  ): Promise<DocumentSnapshot<T>>;
  export function getDocs<T = DocumentData>(query: Query<T>): Promise<QuerySnapshot<T>>;
  export function setDoc<T = DocumentData>(
    reference: DocumentReference<T>,
    data: Partial<T> | Record<string, unknown>,
    options?: SetOptions
  ): Promise<void>;
  export function updateDoc<T = DocumentData>(
    reference: DocumentReference<T>,
    data: Record<string, unknown>
  ): Promise<void>;
  export function deleteDoc(reference: DocumentReference): Promise<void>;
  export function query<T = DocumentData>(
    query: Query<T>,
    ...queryConstraints: QueryConstraint[]
  ): Query<T>;
  export function where(fieldPath: string, opStr: string, value: unknown): QueryConstraint;
  export function orderBy(fieldPath: string, directionStr?: 'asc' | 'desc'): QueryConstraint;
  export function limit(limit: number): QueryConstraint;
  export function serverTimestamp(): FieldValue;
  export function onSnapshot<T = DocumentData>(
    reference: DocumentReference<T>,
    onNext: (snapshot: DocumentSnapshot<T>) => void,
    onError?: (error: Error) => void
  ): Unsubscribe;
  export function onSnapshot<T = DocumentData>(
    query: Query<T>,
    onNext: (snapshot: QuerySnapshot<T>) => void,
    onError?: (error: Error) => void
  ): Unsubscribe;
}
