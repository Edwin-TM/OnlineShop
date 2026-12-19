
import { loadProducts } from "./backend.js";
import { addToCart } from "./cart.js";
import { formatPrice, setMessage, el } from "./ui.js";

const grid = document.getElementById("product-grid");
const status = document.getElementById("shop-status");
const chips = document.querySelectorAll(".chip");
let products = [];

function createCard(product) {
  const button = el("button", { className: "btn", textContent: "Add to Cart" });
  button.addEventListener("click", async () => {
    button.disabled = true;
    await addToCart(product);
    button.disabled = false;
  });

  const card = el("article", { className: "card" },
    el("img", { src: product.imageURL, alt: product.name, loading: "lazy" }),
    el("div", { className: "card-body" },
      el("p", { className: "category", textContent: product.category }),
      el("h3", { textContent: product.name }),
      el("p", { textContent: product.description }),
      el("p", { className: "price", textContent: formatPrice(product.price) }),
      button));
  card.dataset.category = product.category;
  return card;
}

function render(category) {
  chips.forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.category === category)));
  const visible = products.filter((product) => category === "All" || product.category === category);
  grid.replaceChildren(...visible.map(createCard));
  setMessage(status, visible.length ? "" : "No products in this category yet.");
}

let generation = 0;


async function loadCategory(category) {
  const gen = ++generation;
  const source = document.getElementById("shop-source");
  setMessage(status, "Loading products…");
  try {
    const loaded = await loadProducts(category);
    if (gen !== generation) return;
    products = loaded.sort((a, b) => a.name.localeCompare(b.name));
    if (source) {
      source.textContent = products.source === "firestore"
        ? `Live ${category === "All" ? "products" : category.toLowerCase()} from Firebase Firestore`
        : "Showing built-in sample data — run npm run seed:firestore to store products in Firestore.";
      source.hidden = false;
    }
    render(category);
  } catch (error) {
    if (gen !== generation) return;
    console.error(error);
    setMessage(status, "Could not load products. Check your config, connection and Firestore rules.", "error");
  }
}

chips.forEach((chip) => chip.addEventListener("click", () => loadCategory(chip.dataset.category)));

function initShop() {
  const wanted = new URLSearchParams(location.search).get("category");
  const known = [...chips].some((chip) => chip.dataset.category === wanted);
  loadCategory(known ? wanted : "All");
}

initShop();
