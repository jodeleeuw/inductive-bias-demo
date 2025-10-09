import { initializeApp } from 'firebase/app';
import { getDatabase, connectDatabaseEmulator } from 'firebase/database';

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyD9hWdDNDajCAbQBSiUjVf4S0PVFeV928Q",
  authDomain: "inductive-bias-db62a.firebaseapp.com",
  databaseURL: "https://inductive-bias-db62a-default-rtdb.firebaseio.com",
  projectId: "inductive-bias-db62a",
  storageBucket: "inductive-bias-db62a.firebasestorage.app",
  messagingSenderId: "361847655",
  appId: "1:361847655:web:87703fabb03ef73f1c2dc2"
};

const app = initializeApp(firebaseConfig);
export const database = getDatabase(app);

// Connect to emulators in development
if (import.meta.env.DEV) {
  connectDatabaseEmulator(database, 'localhost', 9000);
  console.log('Connected to Firebase Realtime Database Emulator');
}
