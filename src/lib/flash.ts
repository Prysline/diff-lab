export function flash(msg: string, ms = 1200) {
  const b = document.createElement("div");
  b.textContent = msg;
  b.style.position = "fixed";
  b.style.bottom = "12px";
  b.style.left = "50%";
  b.style.transform = "translateX(-50%)";
  b.style.background = "#17222e";
  b.style.border = "1px solid #2a3342";
  b.style.padding = "8px 12px";
  b.style.borderRadius = "10px";
  b.style.color = "var(--text)";
  b.style.zIndex = "9999";
  document.body.appendChild(b);
  setTimeout(() => b.remove(), ms);
}
