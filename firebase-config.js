/* ============================================================
   Firebase ініціалізація (єдина точка для всього проєкту)
   ============================================================
   Якщо потрібно підключити власний Firebase-проєкт — змініть
   firebaseConfig нижче (Firebase Console → Project Settings).
============================================================ */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-app.js';
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  doc,
  deleteDoc,
  getDoc,
  updateDoc,
  setDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCWl4L8z4MVh4NmvfHSrkt_x8_r5eACH2E',
  authDomain: 'ultratv-project.firebaseapp.com',
  projectId: 'ultratv-project',
  storageBucket: 'ultratv-project.firebasestorage.app',
  messagingSenderId: '849582479231',
  appId: '1:849582479231:web:a2004097e44fdf0286ec4a',
  measurementId: 'G-YNK4S9QSJP',
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Експортуємо все, що потрібно сторінкам, у глобальний window
// (щоб класичний script.js міг безпечно цим користуватися)
Object.assign(window, {
  firebase: { app, db, auth },
  db,
  auth,
  firebaseAuth: auth,
  collection,
  addDoc,
  getDocs,
  doc,
  deleteDoc,
  getDoc,
  updateDoc,
  setDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
});

window.dispatchEvent(new CustomEvent('firebase-ready'));
console.info('[firebase] ready · project:', firebaseConfig.projectId);
