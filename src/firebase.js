// src/firebase.js
// ⚠️  Remplacez ces valeurs par celles de votre projet Firebase
// (Firebase Console > Paramètres du projet > Vos applications > SDK)

import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc, onSnapshot } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDPrwl_qcI48HZ_yB3i77v2fNaGJFQs3Hc",
  authDomain: "planning-famille-1066d.firebaseapp.com",
  databaseURL: "https://planning-famille-1066d-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "planning-famille-1066d",
  storageBucket: "planning-famille-1066d.firebasestorage.app",
  messagingSenderId: "875781060235",
  appId: "1:875781060235:web:a82717de4dec912e22868e"
};
const app  = initializeApp(firebaseConfig);
const db   = getFirestore(app);

// ─── Helpers ───────────────────────────────────────────────────────────────
const DOC_REF = doc(db, "famille", "data");

/** Écoute les changements en temps réel et appelle callback(data) */
export function subscribeToData(callback) {
  return onSnapshot(DOC_REF, (snap) => {
    if (snap.exists()) callback(snap.data());
  });
}

/** Sauvegarde toutes les données */
export async function saveData(data) {
  await setDoc(DOC_REF, data);
}
