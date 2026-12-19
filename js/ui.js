

const money = new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR" });
export const formatPrice = (value) => money.format(value);

let timer;
export function showToast(text, type = "success") {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = text;
  toast.className = `toast show ${type}`;
  clearTimeout(timer);
  timer = setTimeout(() => toast.classList.remove("show"), 3500);
}

export function setMessage(element, text, type = "") {
  if (!element) return;
  element.textContent = text;
  element.className = `message ${type}`;
}


export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
