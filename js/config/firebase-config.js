
// Firebase SDK imports
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBsx6Ey1m3klHI0x8FCIaJR3gHgXoLDw7k",
  authDomain: "xerox-scanner-b41d7.firebaseapp.com",
  projectId: "xerox-scanner-b41d7",
  storageBucket: "xerox-scanner-b41d7.firebasestorage.app",
  messagingSenderId: "1044698342721",
  appId: "1:1044698342721:web:fe4959f2190c6db5e32dc0",
  measurementId: "G-7T7FM90PDX"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase services
const db = getFirestore(app);
const storage = getStorage(app);
const auth = getAuth(app);

// Export services
export { app, db, storage, auth };
