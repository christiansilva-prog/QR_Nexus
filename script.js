const form = document.querySelector("#generatorForm");
const input = document.querySelector("#linkInput");
const error = document.querySelector("#formError");
const output = document.querySelector("#qrcode");
const preview = document.querySelector("#preview");
const state = document.querySelector("#resultState");
const downloadButton = document.querySelector("#downloadButton");
const copyButton = document.querySelector("#copyButton");
let generatedUrl = "";

function normaliseUrl(value) {
  const candidate = value.trim();
  if (!candidate) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(candidate) ? candidate : `https://${candidate}`);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const url = normaliseUrl(input.value);
  if (!url) {
    error.textContent = "Digite um link válido, como seusite.com ou https://seusite.com.";
    input.setAttribute("aria-invalid", "true");
    return;
  }
  if (typeof QRCode === "undefined") {
    error.textContent = "O gerador não carregou. Confira sua conexão e tente novamente.";
    return;
  }

  error.textContent = "";
  input.removeAttribute("aria-invalid");
  generatedUrl = url;
  output.replaceChildren();
  output.hidden = false;
  preview.hidden = true;
  new QRCode(output, { text: url, width: 220, height: 220, colorDark: "#101923", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.H });
  state.textContent = "PRONTO PARA BAIXAR";
  state.classList.add("ready");
  downloadButton.disabled = false;
  copyButton.disabled = false;
});

downloadButton.addEventListener("click", () => {
  const canvas = output.querySelector("canvas");
  if (!canvas) return;
  const link = document.createElement("a");
  link.download = "qr-nexus.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
});

copyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(generatedUrl);
    copyButton.textContent = "✓ Link copiado";
    window.setTimeout(() => { copyButton.textContent = "▣ Copiar link"; }, 1600);
  } catch {
    copyButton.textContent = "Copie o link do campo";
    input.focus();
    input.select();
  }
});

