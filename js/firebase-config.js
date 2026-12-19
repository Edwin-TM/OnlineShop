

const firebaseConfig = {
  apiKey: "AIzaSyDWLOClpRZi8h11hbfbEaxg1m1ccXhrr2M",
  authDomain: "onlineshop-c8c7a.firebaseapp.com",
  projectId: "onlineshop-c8c7a",
  storageBucket: "onlineshop-c8c7a.firebasestorage.app",
  messagingSenderId: "152417264057",
  appId: "1:152417264057:web:e06916994932a408d8d668",
  measurementId: "G-0ZXYTKK9SV"
};

export const isConfigured = !firebaseConfig.apiKey.startsWith("YOUR_");


let databaseState = null;
export async function firestoreState() {
  if (!isConfigured) return "missing";
  if (databaseState !== null) return databaseState;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
    `/databases/(default)/documents/products?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined });
    if (response.status === 404) databaseState = "missing";
    else if (response.ok) databaseState = "ready";
    else databaseState = "locked";
  } catch {
    databaseState = "missing";
  }
  return databaseState;
}

let cached = null;

export async function getFirebase() {
  if (!isConfigured) return null;
  if (cached) return cached;

  const [appSdk, authSdk, dbSdk] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js")
  ]);

  const app = appSdk.initializeApp(firebaseConfig);
  cached = {
    auth: authSdk.getAuth(app),
    db: dbSdk.getFirestore(app),
    authSdk,
    dbSdk
  };
  return cached;
}
