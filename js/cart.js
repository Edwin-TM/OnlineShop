import {
  watchAuth, currentUser, watchCart, addItem, changeQuantity, removeItem, checkout
} from "./backend.js";
import { formatPrice, showToast, setMessage, el } from "./ui.js";

export async function addToCart(product) {
  const user = await currentUser();
  if (!user) {
    showToast("Please log in to add items to your cart.", "error");
    setTimeout(() => (location.href = "login.html?next=shop.html"), 1500);
    return false;
  }
  try {
    await addItem(user.uid, product);
    showToast(`${product.name} added to your cart.`);
    return true;
  } catch (error) {
    console.error(error);
    showToast("Could not add that item. Please try again.", "error");
    return false;
  }
}

const list = document.getElementById("cart-list");
const status = document.getElementById("cart-status");
const checkoutButton = document.getElementById("checkout-btn");
const cartContent = document.getElementById("cart-content");
const cartShopLink = document.getElementById("cart-shop-link");
const badge = document.getElementById("cart-count");

let items = [];
let orderPlaced = false;

async function save(action, successText) {
  try {
    await action();
    showToast(successText);
  } catch (error) {
    console.error(error);
    showToast("Could not update your cart. Please try again.", "error");
  }
}

function createRow(uid, item) {
  const change = (amount) => save(
    () => changeQuantity(uid, item.productId, amount, item.quantity),
    "Quantity updated."
  );

  const minus = el("button", {
    textContent: "−",
    ariaLabel: `Decrease quantity of ${item.name}`,
    disabled: item.quantity <= 1
  });
  const plus = el("button", {
    textContent: "+",
    ariaLabel: `Increase quantity of ${item.name}`,
    disabled: item.quantity >= 99
  });
  const remove = el("button", { className: "link-btn", textContent: "Remove" });

  minus.addEventListener("click", () => change(-1));
  plus.addEventListener("click", () => change(1));
  remove.addEventListener("click", () => save(
    () => removeItem(uid, item.productId),
    `${item.name} removed.`
  ));

  const row = el("li", { className: "cart-item" },
    el("img", { src: item.imageURL, alt: item.name }),
    el("div", {},
      el("h3", { textContent: item.name }),
      el("p", { textContent: `${item.category} · ${formatPrice(item.price)} each` }),
      remove),
    el("div", { className: "qty" }, minus, el("span", { textContent: item.quantity }), plus),
    el("div", { className: "line-total" },
      el("p", { textContent: "Subtotal" }),
      el("strong", { textContent: formatPrice(item.price * item.quantity) })));
  row.dataset.category = item.category;
  return row;
}

const totalPrice = () =>
  items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0) / 100;

function renderCart(uid) {
  list.replaceChildren(...items.map((item) => createRow(uid, item)));
  document.getElementById("cart-items").textContent = items.reduce((sum, i) => sum + i.quantity, 0);
  document.getElementById("cart-total").textContent = formatPrice(totalPrice());
  checkoutButton.disabled = items.length === 0;
  cartShopLink.hidden = items.length > 0;
  if (!orderPlaced || items.length) {
    setMessage(status, items.length ? "" : "Your cart is empty. Find something you like.");
  }
}

checkoutButton?.addEventListener("click", async () => {
  const user = await currentUser();
  if (!user || !items.length) return;
  checkoutButton.disabled = true;
  orderPlaced = true;
  try {
    await checkout(user.uid, items, totalPrice());
    setMessage(status, "Order placed! Thanks for shopping with Urban Threads.", "success");
    showToast("Order placed!");
  } catch (error) {
    console.error(error);
    orderPlaced = false;
    checkoutButton.disabled = false;
    showToast("Checkout failed. Please try again.", "error");
  }
});

let stopListening = null;
let generation = 0;

watchAuth(async (user) => {
  const gen = ++generation;
  stopListening?.();
  stopListening = null;
  items = [];
  if (badge) badge.textContent = "0";

  if (!user) {
    if (list) {
      cartContent.hidden = true;
      location.replace("login.html?next=cart.html");
    }
    return;
  }

  if (list) cartContent.hidden = false;

  const stop = await watchCart(user.uid, (cartItems) => {
    items = cartItems;
    if (badge) badge.textContent = items.reduce((sum, i) => sum + i.quantity, 0);
    if (list) renderCart(user.uid);
  }, (error) => {
    console.error(error);
    setMessage(status, "Could not load your cart. Check your Firestore rules.", "error");
  });

  if (gen !== generation) stop?.();
  else stopListening = stop;
});
