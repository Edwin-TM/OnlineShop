
import { seedProducts } from "./backend.js";
import { setMessage } from "./ui.js";

const button = document.getElementById("seed-btn");
const status = document.getElementById("seed-status");

button?.addEventListener("click", async () => {
  button.disabled = true;
  setMessage(status, "Uploading…");
  try {
    const result = await seedProducts();
    setMessage(status, result.local
      ? `${result.count} sample products are already built in — no upload needed in demo mode.`
      : `Done: ${result.count} products uploaded. Now restore your Firestore rules.`, "success");
  } catch (error) {
    console.error(error);
    setMessage(status, `Upload failed (${error.code || error.message}). Did you temporarily allow product writes?`, "error");
    button.disabled = false;
  }
});
