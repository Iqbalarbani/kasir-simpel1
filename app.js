import { printReceipt, testPrint } from "./print.js";

const cfg = window.KASIR_CONFIG || {};
const appEl = document.getElementById("app");
const TOKEN_KEY = "kasir_simpel_token";

const state = {
  token: localStorage.getItem(TOKEN_KEY) || "",
  userEmail: "",
  menus: [],
  ordersToday: [],
  cart: [],
  category: "Semua",
  cashInput: "",
  lastOrder: null,
  editingId: null,
  tab: "kasir",
  loading: false,
  saving: false,
  error: "",
  message: "",
};

function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function formatWaktuJakarta(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function getTodayJakartaYmd() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.token) {
    headers.set("Authorization", `Bearer ${state.token}`);
  }
  const res = await fetch(path, { ...options, headers });
  if (res.status === 401) {
    state.token = "";
    localStorage.removeItem(TOKEN_KEY);
    throw new Error("Sesi habis, silakan login ulang.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || "Permintaan gagal.");
  }
  return data;
}

function renderLogin() {
  appEl.innerHTML = `
    <div class="wrap" style="max-width:420px;margin-top:48px;">
      <div class="card">
        <h2 style="margin-top:0;">${escapeHtml(cfg.namaCafe || "Kasir Simpel")}</h2>
        <p class="muted">${escapeHtml(cfg.alamatCafe || "")}</p>
        <p class="muted">Masuk kasir (email &amp; password).</p>
        ${state.error ? `<p class="err">${escapeHtml(state.error)}</p>` : ""}
        <form id="login-form" style="display:grid;gap:10px;">
          <input type="email" id="email" placeholder="Email kasir" required autocomplete="username" />
          <input type="password" id="password" placeholder="Password" required autocomplete="current-password" />
          <button type="submit" class="primary">Masuk</button>
        </form>
      </div>
    </div>
  `;

  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    state.error = "";
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    try {
      const data = await apiFetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      state.token = data.token;
      state.userEmail = data.user?.email || email;
      localStorage.setItem(TOKEN_KEY, state.token);
      await loadMenus();
      await loadOrdersToday();
      renderApp();
    } catch (err) {
      state.error = err.message || "Gagal login.";
      renderLogin();
    }
  });
}

async function loadMenus() {
  state.loading = true;
  state.error = "";
  try {
    state.menus = await apiFetch("/api/menus");
  } catch (err) {
    state.error = err.message;
  } finally {
    state.loading = false;
  }
}

async function loadOrdersToday() {
  state.loading = true;
  state.error = "";
  try {
    state.ordersToday = await apiFetch("/api/orders/today");
  } catch (err) {
    state.error = err.message;
  } finally {
    state.loading = false;
  }
}

function cartTotal() {
  return state.cart.reduce((sum, item) => sum + item.harga * item.qty, 0);
}

function addToCart(menuId) {
  const menu = state.menus.find((m) => String(m.id) === String(menuId));
  if (!menu) return;
  const existing = state.cart.find((item) => item.id === menu.id);
  if (existing) {
    existing.qty += 1;
  } else {
    state.cart.push({
      id: menu.id,
      nama: menu.nama,
      harga: Number(menu.harga) || 0,
      qty: 1,
      catatan: "",
    });
  }
  state.error = "";
  renderApp();
}

function changeQty(index, delta) {
  const item = state.cart[index];
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    state.cart.splice(index, 1);
  }
  renderApp();
}

function renderKasirTab() {
  const categories = ["Semua", ...new Set(state.menus.map((m) => m.kategori).filter(Boolean))];
  const filteredMenus =
    state.category === "Semua"
      ? state.menus
      : state.menus.filter((m) => m.kategori === state.category);

  const total = cartTotal();
  const bayar = parseInt(state.cashInput || "0", 10) || 0;
  const kembalian = Math.max(0, bayar - total);

  return `
    <div class="grid-pos">
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:10px;">
          <strong>Menu</strong>
          <button type="button" id="refresh-btn" class="ghost">Muat Ulang</button>
        </div>
        <div class="row" style="margin-bottom:12px;">
          ${categories
            .map(
              (cat) => `
            <button type="button" class="${state.category === cat ? "primary" : "ghost"}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>
          `
            )
            .join("")}
        </div>
        ${
          state.loading
            ? `<p class="muted">Memuat menu...</p>`
            : filteredMenus.length === 0
              ? `<p class="muted">Belum ada menu pada kategori ini.</p>`
              : `<div class="menu-grid">${filteredMenus
                  .map(
                    (m) => `
                <button type="button" class="menu-item" data-add="${escapeHtml(m.id)}">
                  ${m.foto_url ? `<img src="${escapeHtml(m.foto_url)}" alt="${escapeHtml(m.nama)}" />` : `<div style="height:92px;border-radius:6px;background:var(--bg);"></div>`}
                  <strong>${escapeHtml(m.nama)}</strong>
                  <span class="muted">${escapeHtml(m.kategori)}</span>
                  <span>${formatRupiah(m.harga)}</span>
                </button>
              `
                  )
                  .join("")}</div>`
        }
      </div>

      <div class="card">
        <h3 style="margin-top:0;">Keranjang</h3>
        ${
          state.cart.length === 0
            ? `<p class="muted">Keranjang masih kosong.</p>`
            : `<div style="display:grid;gap:10px;">${state.cart
                .map(
                  (item, idx) => `
              <div style="border:1px solid var(--border);border-radius:8px;padding:10px;display:grid;gap:6px;">
                <div class="row" style="justify-content:space-between;">
                  <strong>${escapeHtml(item.nama)}</strong>
                  <span>${formatRupiah(item.harga * item.qty)}</span>
                </div>
                <div class="row">
                  <button type="button" class="ghost" data-qty="${idx}" data-delta="-1">-</button>
                  <span>${item.qty}</span>
                  <button type="button" class="ghost" data-qty="${idx}" data-delta="1">+</button>
                  <span class="muted">@ ${formatRupiah(item.harga)}</span>
                </div>
                <input type="text" placeholder="Catatan item (opsional)" data-note="${idx}" value="${escapeHtml(item.catatan)}" />
              </div>
            `
                )
                .join("")}</div>`
        }

        <hr style="border:0;border-top:1px solid var(--border);margin:14px 0;" />
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <strong>Total</strong>
          <strong>${formatRupiah(total)}</strong>
        </div>
        <label class="muted" style="display:grid;gap:6px;margin-bottom:8px;">
          Uang diterima (Rupiah)
          <input type="number" id="bayar-input" min="0" step="100" value="${escapeHtml(state.cashInput)}" placeholder="0" />
        </label>
        <div class="row" style="justify-content:space-between;margin-bottom:12px;">
          <span class="muted">Kembalian</span>
          <strong>${formatRupiah(bayar >= total ? kembalian : 0)}</strong>
        </div>
        <div style="display:grid;gap:8px;">
          <button type="button" id="pay-btn" class="primary" style="width:100%;" ${state.saving ? "disabled" : ""}>
            ${state.saving ? "Menyimpan..." : "Simpan Transaksi"}
          </button>
          <div class="row">
            <button type="button" id="test-print-btn" class="ghost" style="flex:1;">Tes Cetak</button>
            ${state.lastOrder ? `<button type="button" id="reprint-last-btn" class="ghost" style="flex:1;">Cetak Ulang #${escapeHtml(state.lastOrder.id)}</button>` : ""}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderMenuTab() {
  const editing = state.menus.find((m) => String(m.id) === String(state.editingId)) || null;
  return `
    <div class="card" style="margin-bottom:16px;">
      <h3 style="margin-top:0;">${editing ? "Ubah Menu" : "Tambah Menu"}</h3>
      <form id="menu-form" style="display:grid;gap:10px;max-width:480px;">
        <input type="text" id="nama" placeholder="Nama menu" required value="${escapeHtml(editing?.nama || "")}" />
        <input type="number" id="harga" placeholder="Harga (Rupiah)" min="0" required value="${editing ? editing.harga : ""}" />
        <input type="text" id="kategori" placeholder="Kategori (cth: Minuman, Makanan)" required value="${escapeHtml(editing?.kategori || "Minuman")}" />
        <label class="muted">
          Foto (kamera atau galeri, maks lebar 600px)
          <input type="file" id="foto" accept="image/*" capture="environment" style="display:block;margin-top:6px;" />
        </label>
        <div class="row">
          <button type="submit" class="primary" ${state.saving ? "disabled" : ""}>${state.saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Tambah Menu"}</button>
          ${editing ? `<button type="button" id="cancel-edit" class="ghost">Batal</button>` : ""}
        </div>
      </form>
    </div>

    <div class="card">
      <div class="row" style="justify-content:space-between;margin-bottom:10px;">
        <strong>Daftar Menu Aktif (${state.menus.length})</strong>
        <button type="button" id="refresh-btn" class="ghost">Muat Ulang</button>
      </div>
      ${
        state.loading
          ? `<p class="muted">Memuat menu...</p>`
          : state.menus.length === 0
            ? `<p class="muted">Belum ada menu aktif.</p>`
            : `<div class="menu-grid">${state.menus
                .map(
                  (m) => `
              <div class="menu-item">
                ${m.foto_url ? `<img src="${escapeHtml(m.foto_url)}" alt="${escapeHtml(m.nama)}" />` : `<div style="height:92px;border-radius:6px;background:var(--bg);"></div>`}
                <strong>${escapeHtml(m.nama)}</strong>
                <span class="muted">${escapeHtml(m.kategori)}</span>
                <span>${formatRupiah(m.harga)}</span>
                <div class="row" style="margin-top:auto;">
                  <button type="button" class="ghost" data-edit="${escapeHtml(m.id)}">Ubah</button>
                  <button type="button" class="ghost" data-del="${escapeHtml(m.id)}">Hapus</button>
                </div>
              </div>
            `
                )
                .join("")}</div>`
      }
    </div>
  `;
}

function renderRiwayatTab() {
  const ymd = getTodayJakartaYmd();
  const totalPenjualan = state.ordersToday.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  return `
    <div class="card" style="margin-bottom:16px;">
      <div class="row" style="justify-content:space-between;">
        <div>
          <h3 style="margin:0;">Riwayat Hari Ini (${escapeHtml(ymd)} WIB)</h3>
          <div class="muted">Total transaksi: ${state.ordersToday.length}</div>
        </div>
        <div class="row">
          <strong>${formatRupiah(totalPenjualan)}</strong>
          <button type="button" id="refresh-history-btn" class="ghost">Muat Ulang</button>
        </div>
      </div>
    </div>

    <div class="card">
      ${
        state.loading
          ? `<p class="muted">Memuat riwayat...</p>`
          : state.ordersToday.length === 0
            ? `<p class="muted">Belum ada transaksi hari ini.</p>`
            : `<div style="display:grid;gap:10px;">${state.ordersToday
                .map(
                  (o) => `
              <div style="border:1px solid var(--border);border-radius:8px;padding:12px;display:grid;gap:6px;">
                <div class="row" style="justify-content:space-between;">
                  <strong>Order #${escapeHtml(o.id)} Â· ${escapeHtml(formatWaktuJakarta(o.created_at))} WIB</strong>
                  <strong>${formatRupiah(o.total)}</strong>
                </div>
                <div class="muted">
                  ${(Array.isArray(o.items) ? o.items : [])
                    .map((i) => `${escapeHtml(i.qty)}x ${escapeHtml(i.nama)}${i.catatan ? ` (${escapeHtml(i.catatan)})` : ""}`)
                    .join(", ")}
                </div>
                <div class="row" style="justify-content:space-between;">
                  <span class="muted">Bayar: ${formatRupiah(o.bayar)} Â· Kembali: ${formatRupiah(o.kembalian)}</span>
                  <button type="button" class="ghost" data-reprint="${escapeHtml(o.id)}">Cetak Ulang</button>
                </div>
              </div>
            `
                )
                .join("")}</div>`
      }
    </div>
  `;
}

function renderApp() {
  appEl.innerHTML = `
    <div class="wrap">
      <div class="row" style="justify-content:space-between;margin-bottom:14px;">
        <div>
          <h2 style="margin:0;">${escapeHtml(cfg.namaCafe || "Kasir Simpel")}</h2>
          <div class="muted">${escapeHtml(cfg.alamatCafe || "")}${state.userEmail ? ` Â· ${escapeHtml(state.userEmail)}` : ""}</div>
        </div>
        <div class="row">
          <button type="button" id="tab-kasir" class="${state.tab === "kasir" ? "primary" : "ghost"}">Kasir</button>
          <button type="button" id="tab-menu" class="${state.tab === "menu" ? "primary" : "ghost"}">Kelola Menu</button>
          <button type="button" id="tab-riwayat" class="${state.tab === "riwayat" ? "primary" : "ghost"}">Riwayat Hari Ini</button>
          <button type="button" id="logout-btn" class="ghost">Keluar</button>
        </div>
      </div>

      ${state.error ? `<p class="err">${escapeHtml(state.error)}</p>` : ""}
      ${state.message ? `<p class="ok">${escapeHtml(state.message)}</p>` : ""}

      ${
        state.tab === "kasir"
          ? renderKasirTab()
          : state.tab === "menu"
            ? renderMenuTab()
            : renderRiwayatTab()
      }
    </div>
  `;

  document.getElementById("tab-kasir").addEventListener("click", () => {
    state.tab = "kasir";
    state.error = "";
    renderApp();
  });

  document.getElementById("tab-menu").addEventListener("click", () => {
    state.tab = "menu";
    state.error = "";
    renderApp();
  });

  document.getElementById("tab-riwayat").addEventListener("click", async () => {
    state.tab = "riwayat";
    state.error = "";
    await loadOrdersToday();
    renderApp();
  });

  document.getElementById("logout-btn").addEventListener("click", () => {
    state.token = "";
    state.userEmail = "";
    state.cart = [];
    state.ordersToday = [];
    localStorage.removeItem(TOKEN_KEY);
    renderLogin();
  });

  document.getElementById("refresh-btn")?.addEventListener("click", async () => {
    await loadMenus();
    renderApp();
  });

  document.getElementById("refresh-history-btn")?.addEventListener("click", async () => {
    await loadOrdersToday();
    renderApp();
  });

  appEl.querySelectorAll("[data-reprint]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const order = state.ordersToday.find((o) => String(o.id) === String(btn.dataset.reprint));
      if (order) printReceipt(order, cfg);
    });
  });

  appEl.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.category = btn.dataset.cat;
      renderApp();
    });
  });

  appEl.querySelectorAll("[data-add]").forEach((btn) => {
    btn.addEventListener("click", () => addToCart(btn.dataset.add));
  });

  appEl.querySelectorAll("[data-qty]").forEach((btn) => {
    btn.addEventListener("click", () => {
      changeQty(Number(btn.dataset.qty), Number(btn.dataset.delta));
    });
  });

  appEl.querySelectorAll("[data-note]").forEach((input) => {
    input.addEventListener("input", () => {
      const idx = Number(input.dataset.note);
      if (state.cart[idx]) state.cart[idx].catatan = input.value;
    });
  });

  document.getElementById("bayar-input")?.addEventListener("input", (e) => {
    state.cashInput = e.target.value;
    const total = cartTotal();
    const bayar = parseInt(state.cashInput || "0", 10) || 0;
    const kembalianEl = appEl.querySelector("#pay-btn")?.parentElement?.previousElementSibling?.querySelector("strong");
    if (kembalianEl) {
      kembalianEl.textContent = formatRupiah(bayar >= total ? bayar - total : 0);
    }
  });

  document.getElementById("test-print-btn")?.addEventListener("click", () => {
    testPrint(cfg);
  });

  document.getElementById("reprint-last-btn")?.addEventListener("click", () => {
    if (state.lastOrder) printReceipt(state.lastOrder, cfg);
  });

  document.getElementById("pay-btn")?.addEventListener("click", async () => {
    if (state.saving) return;
    state.error = "";
    state.message = "";

    if (state.cart.length === 0) {
      state.error = "Keranjang masih kosong.";
      renderApp();
      return;
    }

    const total = cartTotal();
    const bayar = parseInt(state.cashInput || "0", 10) || 0;
    if (bayar < total) {
      state.error = "Uang diterima kurang dari total.";
      renderApp();
      return;
    }

    state.saving = true;
    renderApp();

    try {
      const order = await apiFetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: state.cart.map((item) => ({
            nama: item.nama,
            harga: item.harga,
            qty: item.qty,
            catatan: item.catatan || "",
          })),
          bayar,
        }),
      });

      state.lastOrder = order;
      state.cart = [];
      state.cashInput = "";
      state.message = `Transaksi #${order.id} tersimpan. Kembalian: ${formatRupiah(order.kembalian)}`;
      await loadOrdersToday();
      printReceipt(order, cfg);
    } catch (err) {
      state.error = err.message || "Gagal menyimpan transaksi.";
    } finally {
      state.saving = false;
      renderApp();
    }
  });

  document.getElementById("cancel-edit")?.addEventListener("click", () => {
    state.editingId = null;
    state.error = "";
    renderApp();
  });

  document.getElementById("menu-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (state.saving) return;
    state.saving = true;
    state.error = "";
    state.message = "";
    renderApp();

    try {
      const editing = state.menus.find((m) => String(m.id) === String(state.editingId)) || null;
      const formData = new FormData();
      formData.append("nama", document.getElementById("nama").value.trim());
      formData.append("harga", String(parseInt(document.getElementById("harga").value, 10)));
      formData.append("kategori", document.getElementById("kategori").value.trim() || "Minuman");
      const file = document.getElementById("foto")?.files?.[0];
      if (file) formData.append("foto", file);

      if (editing) {
        await apiFetch(`/api/menus/${encodeURIComponent(editing.id)}`, {
          method: "PUT",
          body: formData,
        });
        state.message = "Menu diperbarui.";
      } else {
        await apiFetch("/api/menus", {
          method: "POST",
          body: formData,
        });
        state.message = "Menu ditambahkan.";
      }

      state.editingId = null;
      await loadMenus();
    } catch (err) {
      state.error = err.message || "Gagal menyimpan menu.";
    } finally {
      state.saving = false;
      renderApp();
    }
  });

  appEl.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.editingId = btn.dataset.edit;
      state.error = "";
      state.message = "";
      renderApp();
    });
  });

  appEl.querySelectorAll("[data-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.del;
      state.error = "";
      state.message = "";
      try {
        await apiFetch(`/api/menus/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (String(state.editingId) === String(id)) state.editingId = null;
        state.message = "Menu dinonaktifkan.";
        await loadMenus();
      } catch (err) {
        state.error = err.message;
      }
      renderApp();
    });
  });
}

async function init() {
  if (!state.token) {
    renderLogin();
    return;
  }
  await loadMenus();
  if (!state.token) {
    renderLogin();
    return;
  }
  await loadOrdersToday();
  renderApp();
}

init();
