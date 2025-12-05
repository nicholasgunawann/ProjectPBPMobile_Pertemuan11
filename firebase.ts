import { initializeApp } from "firebase/app";
import {
  initializeAuth,
  getReactNativePersistence,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  onAuthStateChanged,
} from "firebase/auth";
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getFirestore,
  collection,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot,
  CollectionReference,
  DocumentData,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCr-X-SIHjXxxchWndG-SMrYOEEBNBJ6s4",
  authDomain: "chatapp-5c9b9.firebaseapp.com",
  projectId: "chatapp-5c9b9",
  storageBucket: "chatapp-5c9b9.firebasestorage.app",
  messagingSenderId: "939388146246",
  appId: "1:939388146246:web:957ec9c2e67b99eeed7047",
  measurementId: "G-K3FDW0GVRZ"
};

const app = initializeApp(firebaseConfig);

// ⬇️ PENTING: inisialisasi Auth dengan persistence AsyncStorage
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});

const db = getFirestore(app);

export const messagesCollection = collection(db, "messages") as CollectionReference<DocumentData>;

export {
  auth,
  db,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  onAuthStateChanged,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot,
};