

import { getFirebase, firestoreState, isConfigured } from "./firebase-config.js";

const USER_KEY = "ut_user";
const LOCAL_AUTH_KEY = "ut_auth_local";
const ACCOUNTS_KEY = "ut_accounts";
const cartKey = (uid) => `ut_cart_${uid}`;
const ordersKey = (uid) => `ut_orders_${uid}`;

const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
};
function write(key, value) {
  const json = JSON.stringify(value);
  localStorage.setItem(key, json);
  
  window.dispatchEvent(new StorageEvent("storage", { key, newValue: json }));
}

function fail(code) {
  const error = new Error(code);
  error.code = code;
  throw error;
}


function hash(text) {
  let value = 5381;
  for (let i = 0; i < text.length; i += 1) {
    value = ((value * 33) ^ text.charCodeAt(i)) >>> 0;
  }
  return value.toString(36);
}

const cartDoc = (fb, uid, id) => fb.dbSdk.doc(fb.db, "users", uid, "cart", id);


async function dataBackend(needsAuth = false) {
  if (needsAuth && authMode() !== "firebase") return null;
  if ((await firestoreState()) === "missing") return null;
  return getFirebase();
}

/* ---------------- Auth ---------------- */

let authUsable = localStorage.getItem(LOCAL_AUTH_KEY) !== "1";
let authStop = null;
const authListeners = new Set();


const fallbackCodes = new Set([
  "auth/configuration-not-found",
  "auth/operation-not-allowed",
  "auth/network-request-failed",
  "auth/unauthorized-domain",
  "auth/invalid-api-key"
]);

function localUser() {
  return read(USER_KEY, null);
}

function emitAuth() {
  authListeners.forEach((listener) => listener(localUser()));
}

function useLocalAuth() {
  localStorage.setItem(LOCAL_AUTH_KEY, "1");
  if (authUsable) {
    authUsable = false;
    authStop?.();
    authStop = null;
  }
  emitAuth();
}

export function authMode() {
  return authUsable && isConfigured ? "firebase" : "local";
}

export async function watchAuth(callback, onError) {
  authListeners.add(callback);
  const fb = await getFirebase();
  if (fb && authUsable) {
    authStop = fb.authSdk.onAuthStateChanged(fb.auth, (user) => {
      if (authUsable) callback(user);
    }, () => {
      if (authUsable) useLocalAuth();
    });
  } else {
    callback(localUser());
  }
  window.addEventListener("storage", (event) => {
    if (event.key === USER_KEY && !authUsable) callback(localUser());
  });
}

export async function currentUser() {
  const fb = await getFirebase();
  if (!fb || !authUsable) return localUser();
  await fb.auth.authStateReady();
  return fb.auth.currentUser;
}

function localSignUp({ name, email, password }) {
  const accounts = read(ACCOUNTS_KEY, []);
  if (accounts.some((account) => account.email.toLowerCase() === email.toLowerCase())) {
    fail("auth/email-already-in-use");
  }
  const account = { email, name: name.trim(), password: hash(password) };
  accounts.push(account);
  write(ACCOUNTS_KEY, accounts);

  const user = { uid: `local:${email.toLowerCase()}`, email, displayName: account.name };
  write(USER_KEY, user);
  useLocalAuth();
  return user;
}

function localSignIn({ email, password }) {
  const account = read(ACCOUNTS_KEY, []).find(
    (item) => item.email.toLowerCase() === email.toLowerCase() && item.password === hash(password)
  );
  if (!account) fail("auth/invalid-credential");

  const user = { uid: `local:${email.toLowerCase()}`, email, displayName: account.name };
  write(USER_KEY, user);
  useLocalAuth();
  return user;
}

export async function signUp(data) {
  const fb = await getFirebase();
  if (fb && authUsable) {
    try {
      const { user } = await fb.authSdk.createUserWithEmailAndPassword(fb.auth, data.email, data.password);
      await fb.authSdk.updateProfile(user, { displayName: data.name.trim() });
      localStorage.removeItem(LOCAL_AUTH_KEY);
      return user;
    } catch (error) {
      if (!fallbackCodes.has(error.code)) throw error;
      useLocalAuth();
    }
  }
  return localSignUp(data);
}

export async function logIn(data) {
  const fb = await getFirebase();
  if (fb && authUsable) {
    try {
      const { user } = await fb.authSdk.signInWithEmailAndPassword(fb.auth, data.email, data.password);
      localStorage.removeItem(LOCAL_AUTH_KEY);
      return user;
    } catch (error) {
      if (!fallbackCodes.has(error.code)) throw error;
      useLocalAuth();
    }
  }
  return localSignIn(data);
}

export async function logOut() {
  const fb = await getFirebase();
  if (fb && authUsable) return fb.authSdk.signOut(fb.auth);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(LOCAL_AUTH_KEY);
  window.dispatchEvent(new StorageEvent("storage", { key: USER_KEY, newValue: null }));
  emitAuth();
}

export async function resetPassword(email) {
  const fb = await getFirebase();
  if (!fb || !authUsable) fail("auth/local-demo");
  return fb.authSdk.sendPasswordResetEmail(fb.auth, email);
}



export async function loadProducts(category = "All") {
  if ((await firestoreState()) === "ready") {
    const fb = await dataBackend();
    try {
      let productsQuery = fb.dbSdk.collection(fb.db, "products");
      if (category !== "All") {
        productsQuery = fb.dbSdk.query(productsQuery, fb.dbSdk.where("category", "==", category));
      }
      const snapshot = await fb.dbSdk.getDocs(productsQuery);
      const products = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      
      if (products.length) {
        products.source = "firestore";
        return products;
      }
    } catch (error) {
      console.warn("Firestore products unavailable; using products.json", error);
    }
  }
  const response = await fetch("products.json");
  if (!response.ok) throw new Error("products.json could not be loaded");
  let products = await response.json();
  if (category !== "All") products = products.filter((product) => product.category === category);
  products.source = "local";
  return products;
}

export async function seedProducts() {
  if ((await firestoreState()) !== "ready") {
    return { local: true, count: (await loadProducts()).length };
  }
  const fb = await dataBackend();

  const products = await (await fetch("products.json")).json();
  const batch = fb.dbSdk.writeBatch(fb.db);
  products.forEach(({ id, ...product }) => batch.set(fb.dbSdk.doc(fb.db, "products", id), product));
  await batch.commit();
  return { local: false, count: products.length };
}


export async function watchCart(uid, callback, onError) {
  const fb = await dataBackend(true);
  if (fb) {
    return fb.dbSdk.onSnapshot(
      fb.dbSdk.collection(fb.db, "users", uid, "cart"),
      (snapshot) => callback(snapshot.docs.map((doc) => doc.data())),
      onError
    );
  }

  const emit = () => callback(read(cartKey(uid), []));
  emit();
  const handler = (event) => {
    if (event.key === cartKey(uid)) emit();
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}

export async function addItem(uid, product) {
  const fb = await dataBackend(true);
  if (fb) {
    return fb.dbSdk.setDoc(cartDoc(fb, uid, product.id), {
      productId: product.id,
      name: product.name,
      price: product.price,
      imageURL: product.imageURL,
      category: product.category,
      quantity: fb.dbSdk.increment(1)
    }, { merge: true });
  }

  const items = read(cartKey(uid), []);
  const existing = items.find((item) => item.productId === product.id);
  if (existing) {
    existing.quantity = Math.min(99, existing.quantity + 1);
  } else {
    items.push({
      productId: product.id,
      name: product.name,
      price: product.price,
      imageURL: product.imageURL,
      category: product.category,
      quantity: 1
    });
  }
  write(cartKey(uid), items);
}

export async function changeQuantity(uid, productId, amount, quantity) {
  if (quantity + amount <= 0) return removeItem(uid, productId);

  const fb = await dataBackend(true);
  if (fb) {
    return fb.dbSdk.updateDoc(cartDoc(fb, uid, productId), { quantity: fb.dbSdk.increment(amount) });
  }

  const items = read(cartKey(uid), []);
  const item = items.find((entry) => entry.productId === productId);
  if (item) {
    item.quantity = Math.min(99, item.quantity + amount);
    write(cartKey(uid), items);
  }
}

export async function removeItem(uid, productId) {
  const fb = await dataBackend(true);
  if (fb) return fb.dbSdk.deleteDoc(cartDoc(fb, uid, productId));

  write(cartKey(uid), read(cartKey(uid), []).filter((item) => item.productId !== productId));
}

export async function checkout(uid, items, total) {
  const fb = await dataBackend(true);
  if (fb) {
    const batch = fb.dbSdk.writeBatch(fb.db);
    batch.set(fb.dbSdk.doc(fb.dbSdk.collection(fb.db, "users", uid, "orders")), {
      items,
      total,
      createdAt: fb.dbSdk.serverTimestamp()
    });
    items.forEach((item) => batch.delete(cartDoc(fb, uid, item.productId)));
    return batch.commit();
  }

  const orders = read(ordersKey(uid), []);
  orders.push({ items, total, createdAt: new Date().toISOString() });
  write(ordersKey(uid), orders);
  write(cartKey(uid), []);
}
