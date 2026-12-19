
import { watchAuth, currentUser, signUp, logIn, logOut, resetPassword, authMode } from "./backend.js";
import { isConfigured } from "./firebase-config.js";
import { showToast, setMessage } from "./ui.js";

const $ = (id) => document.getElementById(id);


$("menu-toggle")?.addEventListener("click", () => {
  const open = $("nav").classList.toggle("open");
  $("menu-toggle").setAttribute("aria-expanded", String(open));
});
document.querySelectorAll(".nav a").forEach((link) => link.addEventListener("click", () => {
  $("nav")?.classList.remove("open");
  $("menu-toggle")?.setAttribute("aria-expanded", "false");
}));

if (sessionStorage.getItem("ut_auth_fallback")) {
  showToast("Firebase sign-in isn't enabled yet — using a browser-only account.", "error");
  sessionStorage.removeItem("ut_auth_fallback");
} else if (!isConfigured && !sessionStorage.getItem("ut_demo_notice")) {
  showToast("Demo mode: the shop and cart work locally. Add Firebase config when you're ready.");
  sessionStorage.setItem("ut_demo_notice", "1");
}

const message = $("auth-message");  
let busy = false;                    

function showUser(user) {
  const name = user ? user.displayName || user.email : "";
  $("nav-user").textContent = name ? `Hi, ${name}` : "";
  $("nav-user").hidden = !user;
  $("nav-logout").hidden = !user;
  $("nav-login").textContent = user ? "Account" : "Login";

  if ($("account-panel")) {
    $("account-panel").hidden = !user;
    $("auth-forms").hidden = Boolean(user);
    $("account-name").textContent = name;
  }
}

watchAuth((user) => { if (!busy) showUser(user); });

async function doLogOut() {
  try {
    await logOut();
    showToast("You have been logged out.");
    setMessage(message, "You have been logged out.", "success");
  } catch {
    showToast("Could not log out. Please try again.", "error");
  }
}
$("nav-logout")?.addEventListener("click", doLogOut);
$("logout-btn")?.addEventListener("click", doLogOut);

function friendlyError(error) {
  const messages = {
    "auth/email-already-in-use": "That email already has an account. Try logging in.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/weak-password": "Your password must be at least 6 characters.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/user-not-found": "Incorrect email or password.",
    "auth/wrong-password": "Incorrect email or password.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/network-request-failed": "Network problem. Check your internet connection.",
    "auth/operation-not-allowed": "Enable Email/Password sign-in in the Firebase console.",
    "auth/configuration-not-found": "Firebase sign-in is not enabled yet. A browser-only account was used instead.",
    "auth/local-demo": "Demo mode: password reset works once Firebase is connected."
  };
  return messages[error.code] || "Something went wrong. Please try again.";
}

function nextPage() {
  const next = new URLSearchParams(location.search).get("next");
  return ["cart.html", "shop.html"].includes(next) ? next : null;
}

const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

function handleForm(form, validate, action, successText) {
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.email = data.email.trim();

    const problem = validate(data);
    if (problem) return setMessage(message, problem, "error");

    const button = form.querySelector("[type=submit]");
    button.disabled = true;
    busy = true;
    setMessage(message, "Please wait…");
    try {
      await action(data);
      busy = false;
      const user = await currentUser();
      showUser(user);
      form.reset();
      if (isConfigured && authMode() === "local") {
        sessionStorage.setItem("ut_auth_fallback", "1");
        setMessage(message, `${successText} Firebase sign-in is not enabled yet, so this account is saved in this browser only.`, "success");
      } else {
        setMessage(message, successText, "success");
      }
      if (nextPage()) location.href = nextPage();
    } catch (error) {
      setMessage(message, friendlyError(error), "error");
    } finally {
      busy = false;
      button.disabled = false;
    }
  });
}

handleForm($("login-form"),
  ({ email, password }) => {
    if (!validEmail(email)) return "Please enter a valid email address.";
    if (!password) return "Please enter your password.";
  },
  ({ email, password }) => logIn({ email, password }),
  "Welcome back! You are now logged in.");

handleForm($("register-form"),
  ({ name, email, password, confirm }) => {
    if (!name.trim()) return "Please enter your name.";
    if (!validEmail(email)) return "Please enter a valid email address.";
    if (password.length < 6) return "Your password must be at least 6 characters.";
    if (password !== confirm) return "The passwords do not match.";
  },
  (data) => signUp(data),
  "Account created. Welcome to Urban Threads!");

$("reset-password")?.addEventListener("click", async () => {
  const email = $("login-form").email.value.trim();
  if (!validEmail(email)) return setMessage(message, "Type your email in the login form first.", "error");
  try {
    await resetPassword(email);
    setMessage(message, "If that email has an account, a reset link is on its way.", "success");
  } catch (error) {
    setMessage(message, friendlyError(error), "error");
  }
});

if (nextPage() === "cart.html" && message) {
  setMessage(message, "Please log in to view your cart.", "error");
}
