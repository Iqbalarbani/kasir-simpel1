// print.js - Logika cetak struk thermal 58mm (32 karakter per baris)
const LINE_WIDTH = 32;

function formatRupiahPlain(value) {
  return "Rp" + new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function centerText(text, width = LINE_WIDTH) {
  const s = String(text ?? "").slice(0, width);
  const pad = Math.max(0, Math.floor((width - s.length) / 2));
  return " ".repeat(pad) + s;
}

function rowLeftRight(left, right, width = LINE_WIDTH) {
  const l = String(left ?? "");
  const r = String(right ?? "");
  const space = width - l.length - r.length;
  if (space >= 1) {
    return l + " ".repeat(space) + r;
  }
  const maxLeft = Math.max(0, width - r.length - 1);
  return l.slice(0, maxLeft) + " " + r;
}

function wrapText(text, width = LINE_WIDTH) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w.slice(0, width);
    } else if ((current + " " + w).length <= width) {
      current += " " + w;
    } else {
      lines.push(current);
      current = w.slice(0, width);
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatTanggalJakarta(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function buildReceiptText(order, config = {}) {
  const namaCafe = config.namaCafe || "Kasir Simpel";
  const alamatCafe = config.alamatCafe || "";
  const sep = "-".repeat(LINE_WIDTH);
  const lines = [];

  lines.push(centerText(namaCafe));
  if (alamatCafe) {
    for (const l of wrapText(alamatCafe)) {
      lines.push(centerText(l));
    }
  }
  lines.push(sep);
  lines.push(`No   : #${order.id ?? "-"}`);
  lines.push(`Tgl  : ${formatTanggalJakarta(order.created_at)}`);
  lines.push(sep);

  const items = Array.isArray(order.items) ? order.items : [];
  for (const item of items) {
    const nama = String(item.nama || "Item");
    const qty = Number(item.qty) || 1;
    const harga = Number(item.harga) || 0;
    const subtotal = qty * harga;

    lines.push(nama.slice(0, LINE_WIDTH));
    lines.push(rowLeftRight(`${qty} x ${formatRupiahPlain(harga)}`, formatRupiahPlain(subtotal)));
    if (item.catatan && String(item.catatan).trim()) {
      for (const noteLine of wrapText(`  (${String(item.catatan).trim()})`)) {
        lines.push(noteLine);
      }
    }
  }

  lines.push(sep);
  lines.push(rowLeftRight("TOTAL", formatRupiahPlain(order.total)));
  lines.push(rowLeftRight("BAYAR", formatRupiahPlain(order.bayar)));
  lines.push(rowLeftRight("KEMBALIAN", formatRupiahPlain(order.kembalian)));
  lines.push(sep);
  lines.push(centerText("Terima kasih!"));
  lines.push("");
  lines.push("");

  return lines.join("\n");
}

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function isAndroid() {
  return /Android/i.test(navigator.userAgent || "");
}

export function printReceipt(order, config = {}) {
  const text = buildReceiptText(order, config);

  if (isAndroid()) {
    // ESC/POS init + text + feed + cut
    const escPos = "\x1B@" + text + "\n\n\x1D\x56\x41\x03";
    const base64 = toBase64Utf8(escPos);
    window.location.href = `rawbt:base64,${base64}`;
    return;
  }

  let printEl = document.getElementById("receipt-print");
  if (!printEl) {
    printEl = document.createElement("pre");
    printEl.id = "receipt-print";
    printEl.className = "receipt-print";
    document.body.appendChild(printEl);
  }
  printEl.textContent = text;
  window.print();
}

export function testPrint(config = {}) {
  const sampleOrder = {
    id: "TES",
    created_at: new Date().toISOString(),
    items: [
      { nama: "Kopi Susu", harga: 18000, qty: 2, catatan: "Less sugar" },
      { nama: "Roti Bakar", harga: 15000, qty: 1, catatan: "" },
    ],
    total: 51000,
    bayar: 100000,
    kembalian: 49000,
  };
  printReceipt(sampleOrder, config);
}
