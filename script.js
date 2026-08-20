const SUPABASE_URL = "https://vqxsciemzgybkkqjfuhe.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_3aTqMSp4ttoZmPWT84Oyzg_HBsIbXi5";
const supabaseClient = SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const storageKeys = { qrs: "qr-nexus-qrs", users: "qr-nexus-users", visits: "qr-nexus-visits" };
const roomId = "123";
let currentUrl = "";
let authMode = "login";
let realtimeChannel = null;

const $ = (id) => document.getElementById(id);
const readStore = (key) => { try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { localStorage.removeItem(key); return []; } };
const writeStore = (key, value) => localStorage.setItem(key, JSON.stringify(value));

function normaliseUrl(value) { const candidate = value.trim().match(/^https?:\/\//i) ? value.trim() : `https://${value.trim()}`; try { return new URL(candidate).toString(); } catch { return null; } }
async function updateStats() { const values = { totalQR: readStore(storageKeys.qrs).length, totalUsers: readStore(storageKeys.users).length, totalVisits: Number(localStorage.getItem(storageKeys.visits) || 0) }; if (supabaseClient) { const [{ data: userCount }, { count: qrCount }, { count: visitCount }] = await Promise.all([supabaseClient.rpc("get_user_count"), supabaseClient.from("qr_codes").select("id", { count: "exact", head: true }), supabaseClient.from("site_visits").select("id", { count: "exact", head: true })]); if (Number.isInteger(userCount)) values.totalUsers = userCount; if (Number.isInteger(qrCount)) values.totalQR = qrCount; if (Number.isInteger(visitCount)) values.totalVisits = visitCount; } Object.entries(values).forEach(([id, value]) => { if ($(id)) $(id).textContent = value; const large = $(`${id}Large`); if (large) large.textContent = value; }); }
function renderHistory() { const list = $("historyList"); const items = readStore(storageKeys.qrs); if (!items.length) { list.innerHTML = '<div class="empty-state">Ainda não há códigos salvos.<br><small>Gere seu primeiro QR Code para vê-lo aqui.</small></div>'; return; } list.innerHTML = items.slice().reverse().map((item) => `<div class="history-row"><span class="url-cell">◈ ${item.url.replace(/^https?:\/\//, "")}</span><span>${new Date(item.createdAt).toLocaleDateString("pt-BR")}</span><span class="status-tag">ATIVO</span></div>`).join(""); }
function gerarQRCode() { const value = normaliseUrl($("linkInput").value); $("fieldError").textContent = value ? "" : "Digite uma URL válida, como seusite.com"; if (!value) return; if (typeof QRCode === "undefined") { $("fieldError").textContent = "O gerador visual não carregou. Verifique sua conexão e tente novamente."; return; } currentUrl = value; $("qrcode").innerHTML = ""; $("qrPlaceholder").hidden = true; new QRCode($("qrcode"), { text: value, width: 210, height: 210, colorDark: "#101923", colorLight: "#ffffff" }); $("qrState").textContent = "PRONTO"; $("qrState").classList.add("ready"); $("downloadButton").disabled = false; $("copyButton").disabled = false; if ($("saveQr").checked) { const qrs = readStore(storageKeys.qrs); qrs.push({ url: value, createdAt: new Date().toISOString() }); writeStore(storageKeys.qrs, qrs); renderHistory(); } updateStats(); }
window.gerarQRCode = gerarQRCode;
function showView(view) { document.querySelectorAll(".view").forEach((item) => item.classList.toggle("active", item.id === `view-${view}`)); document.querySelectorAll(".nav-link").forEach((item) => item.classList.toggle("active", item.dataset.view === view)); }
function openAuth() { $("authModal").classList.add("open"); $("emailInput").focus(); }
function setAuthMode(mode) { authMode = mode; const signup = mode === "signup"; $("authTitle").textContent = signup ? "Crie seu workspace" : "Entre no seu workspace"; $("authSubtitle").textContent = signup ? "Comece a transformar links em conexões." : "Acesse seu histórico e crie sem limites."; $("nameInput").hidden = !signup; $("nameInput").required = signup; $("authSubmit").innerHTML = `${signup ? "CRIAR CONTA" : "ENTRAR"} <b>↗</b>`; $("authSwitch").textContent = signup ? "Já tenho uma conta →" : "Ainda não tenho uma conta →"; $("authMessage").textContent = ""; }
async function handleAuth(event) { event.preventDefault(); const email = $("emailInput").value.trim(); const password = $("passwordInput").value; $("authMessage").textContent = "Processando..."; try { if (supabaseClient) { const result = authMode === "signup" ? await supabaseClient.auth.signUp({ email, password, options: { data: { name: $("nameInput").value } } }) : await supabaseClient.auth.signInWithPassword({ email, password }); if (result.error) { $("authMessage").textContent = result.error.message; return; } if (authMode === "signup" && !result.data.session) { $("authMessage").textContent = "Cadastro realizado. Confirme seu e-mail antes de entrar."; return; } } else if (authMode === "signup") { const users = readStore(storageKeys.users); if (users.some((user) => user.email === email)) { $("authMessage").textContent = "Este e-mail já está cadastrado."; return; } users.push({ email, name: $("nameInput").value, createdAt: new Date().toISOString() }); writeStore(storageKeys.users, users); } localStorage.setItem("qr-nexus-session", email); $("authModal").classList.remove("open"); $("accountButton").textContent = email[0].toUpperCase(); await updateStats(); await setupRealtime(); } catch (error) { $("authMessage").textContent = error.message || "Não foi possível conectar ao Supabase."; } }
async function setupRealtime() {
	if (!supabaseClient) return;
	try {
		const { data: { user } } = await supabaseClient.auth.getUser();
		if (!user) return;
		realtimeChannel = supabaseClient.channel(`room:${roomId}`, { config: { private: true } });
		realtimeChannel
			.on("presence", { event: "sync" }, () => console.log("presence state", realtimeChannel.presenceState()))
			.on("presence", { event: "join" }, ({ key, newPresences }) => console.log("join", key, newPresences))
			.on("presence", { event: "leave" }, ({ key, leftPresences }) => console.log("leave", key, leftPresences))
			.on("postgres_changes", { event: "*", schema: "public", table: "messages" }, (payload) => console.log("db change", payload))
			.on("broadcast", { event: "message_created" }, ({ payload }) => console.log("message", payload));
		const status = await realtimeChannel.subscribe();
		if (status !== "SUBSCRIBED") { console.warn("Supabase Realtime não conectou:", status); return; }
		await realtimeChannel.track({ user_id: user.id, online_at: new Date().toISOString() });
	} catch (error) {
		console.warn("Supabase Realtime indisponível:", error);
	}
}
$("generateButton").addEventListener("click", gerarQRCode); $("downloadButton").addEventListener("click", () => { const canvas = $("qrcode").querySelector("canvas"); if (!canvas) return; const link = document.createElement("a"); link.download = "qr-nexus.png"; link.href = canvas.toDataURL("image/png"); link.click(); }); $("copyButton").addEventListener("click", async () => { try { if (navigator.clipboard) await navigator.clipboard.writeText(currentUrl); else { const helper = document.createElement("textarea"); helper.value = currentUrl; document.body.appendChild(helper); helper.select(); document.execCommand("copy"); helper.remove(); } $("copyButton").textContent = "✓ Copiado"; setTimeout(() => $("copyButton").textContent = "▣ Copiar link", 1600); } catch { $("copyButton").textContent = "Copie manualmente"; } }); document.querySelectorAll("[data-view]").forEach((item) => item.addEventListener("click", () => showView(item.dataset.view))); $("accountButton").addEventListener("click", openAuth); $("closeModal").addEventListener("click", () => $("authModal").classList.remove("open")); $("authSwitch").addEventListener("click", () => setAuthMode(authMode === "login" ? "signup" : "login")); $("authForm").addEventListener("submit", handleAuth); $("themeToggle").addEventListener("click", () => document.body.classList.toggle("light-theme")); $("linkInput").addEventListener("keydown", (event) => { if (event.key === "Enter") gerarQRCode(); });
document.addEventListener("DOMContentLoaded", async () => { localStorage.setItem(storageKeys.visits, Number(localStorage.getItem(storageKeys.visits) || 0) + 1); renderHistory(); await updateStats(); await setupRealtime(); });