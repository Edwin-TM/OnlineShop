

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const CONFIG_FILE = path.join(ROOT, "js", "firebase-config.js");
const PRODUCTS_FILE = path.join(ROOT, "products.json");

function setting(name) {
  const text = fs.readFileSync(CONFIG_FILE, "utf8");
  const match = text.match(new RegExp(`${name}\\s*:\\s*["']([^"']+)["']`));
  if (!match) throw new Error(`Could not find ${name} in js/firebase-config.js`);
  return match[1];
}

const apiKey = setting("apiKey");
const projectId = setting("projectId");
const collectionUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}` +
  `/databases/(default)/documents/products`;
const keyParam = `key=${encodeURIComponent(apiKey)}`;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function value(field) {
  if (typeof field === "number") return { doubleValue: field };
  if (typeof field === "boolean") return { booleanValue: field };
  return { stringValue: String(field) };
}

function fieldsFor(product) {
  const { id, ...data } = product;
  return Object.fromEntries(Object.entries(data).map(([name, field]) => [name, value(field)]));
}

function explain(status, body) {
  if (status === 404) return "Firestore database '(default)' was not found. Create it in the Firebase Console first.";
  if (status === 403) return "Write denied. Paste firestore.seed.rules into Firestore → Rules, Publish, then run this again.";
  if (status === 401) return "Firebase rejected the API key. Check js/firebase-config.js.";
  if (status === 400) return `Bad request: ${body.slice(0, 300)}`;
  return `${status}: ${body.slice(0, 300)}`;
}

async function writeProduct(product) {
  const response = await fetch(`${collectionUrl}/${encodeURIComponent(product.id)}?${keyParam}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: fieldsFor(product) })
  });
  const body = await response.text();
  if (!response.ok) {
    const error = new Error(explain(response.status, body));
    error.status = response.status;
    throw error;
  }
}

async function countDocuments() {
  const response = await fetch(`${collectionUrl}?${keyParam}`);
  if (!response.ok) return null;
  const data = await response.json();
  return (data.documents || []).length;
}

(async () => {
  try {
    if (typeof fetch === "undefined") throw new Error("Node 18 or newer is required (built-in fetch).");
    const products = JSON.parse(fs.readFileSync(PRODUCTS_FILE, "utf8"));
    console.log(`Uploading ${products.length} products to project ${projectId}...`);

    for (const product of products) {
      await writeProduct(product);
      console.log(`  ✓ ${product.name}`);
      await delay(120);
    }

    const count = await countDocuments();
    console.log(count === null
      ? "\nUpload finished. Reopen seed.html to confirm, then restore firestore.rules."
      : `\nDone — ${count} products are now in Firestore.`);
    console.log("Now paste your original firestore.rules back into the Rules tab and Publish.");
  } catch (error) {
    console.error(`\nCould not upload: ${error.message}`);
    if (!error.status) console.error(error.stack);
    process.exitCode = 1;
  }
})();
