import json
import os
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import jwt
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from passlib.context import CryptContext
from PIL import Image
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "kasir.db"
SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

JWT_SECRET = os.getenv("JWT_SECRET", "ganti-secret-ini-di-file-env-minimal-32-karakter")
JWT_ALG = "HS256"
pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")

app = FastAPI(title="Kasir Simpel API (UMKM)")
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_conn() as conn:
        conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if count == 0:
            admin_email = os.getenv("ADMIN_EMAIL", "kasir@cafe.local").strip().lower()
            admin_pass = os.getenv("ADMIN_PASSWORD", "kasir123")
            conn.execute(
                "INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)",
                (admin_email, pwd_ctx.hash(admin_pass), "admin"),
            )
        # Pastikan akun admin utama tersedia jika belum ada
        primary_email = "iqbalarbani7676@gmail.com"
        existing_primary = conn.execute(
            "SELECT id FROM users WHERE email = ?",
            (primary_email,),
        ).fetchone()
        if not existing_primary:
            conn.execute(
                "INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)",
                (primary_email, pwd_ctx.hash("Kasir1234"), "admin"),
            )


init_db()


def create_token(user_id: int, email: str) -> str:
    payload = {
        "sub": str(user_id),
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=12),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def get_current_user(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Belum login")
    token = authorization.split(" ", 1)[1].strip()
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Sesi tidak valid atau kadaluwarsa")


class LoginBody(BaseModel):
    email: str
    password: str


class OrderItem(BaseModel):
    nama: str = Field(..., min_length=1, max_length=100)
    harga: int = Field(..., ge=0)
    qty: int = Field(..., ge=1)
    catatan: str = Field(default="", max_length=120)


class OrderBody(BaseModel):
    items: list[OrderItem]
    bayar: int = Field(..., ge=0)


MAX_UPLOAD_BYTES = 5 * 1024 * 1024


def save_resized_image(upload: UploadFile) -> str:
    allowed = {"image/jpeg", "image/png", "image/webp"}
    if upload.content_type not in allowed:
        raise HTTPException(status_code=400, detail="Format foto harus JPG, PNG, atau WebP")

    raw = upload.file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Ukuran foto maksimal 5 MB")

    from io import BytesIO

    img = Image.open(BytesIO(raw)).convert("RGB")
    if img.width > 600:
        ratio = 600 / img.width
        img = img.resize((600, int(img.height * ratio)))

    filename = f"{uuid.uuid4().hex}.jpg"
    dest = UPLOAD_DIR / filename
    img.save(dest, format="JPEG", quality=82, optimize=True)
    return f"/uploads/{filename}"


@app.post("/api/login")
def login(body: LoginBody):
    email = body.email.strip().lower()
    with get_conn() as conn:
        user = conn.execute(
            "SELECT id, email, password_hash FROM users WHERE email = ?",
            (email,),
        ).fetchone()
    if not user or not pwd_ctx.verify(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Email atau password salah")
    return {
        "token": create_token(user["id"], user["email"]),
        "user": {"id": user["id"], "email": user["email"]},
    }


@app.get("/api/menus")
def list_menus(user=Depends(get_current_user)):
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, nama, harga, kategori, foto_url FROM menus WHERE aktif = 1 ORDER BY id DESC"
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/menus")
def create_menu(
    nama: str = Form(...),
    harga: int = Form(..., ge=0),
    kategori: str = Form("Minuman"),
    foto: Optional[UploadFile] = File(default=None),
    user=Depends(get_current_user),
):
    foto_url = save_resized_image(foto) if foto and foto.filename else None
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO menus (nama, harga, kategori, foto_url, aktif) VALUES (?, ?, ?, ?, 1)",
            (nama.strip()[:100], harga, kategori.strip()[:50] or "Minuman", foto_url),
        )
        new_id = cur.lastrowid
    return {"id": new_id, "nama": nama.strip(), "harga": harga, "kategori": kategori.strip(), "foto_url": foto_url}


@app.put("/api/menus/{menu_id}")
def update_menu(
    menu_id: int,
    nama: str = Form(...),
    harga: int = Form(..., ge=0),
    kategori: str = Form("Minuman"),
    foto: Optional[UploadFile] = File(default=None),
    user=Depends(get_current_user),
):
    with get_conn() as conn:
        existing = conn.execute("SELECT foto_url FROM menus WHERE id = ? AND aktif = 1", (menu_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Menu tidak ditemukan")
        foto_url = save_resized_image(foto) if foto and foto.filename else existing["foto_url"]
        conn.execute(
            "UPDATE menus SET nama = ?, harga = ?, kategori = ?, foto_url = ? WHERE id = ?",
            (nama.strip()[:100], harga, kategori.strip()[:50] or "Minuman", foto_url, menu_id),
        )
    return {"id": menu_id, "foto_url": foto_url}


@app.delete("/api/menus/{menu_id}")
def delete_menu(menu_id: int, user=Depends(get_current_user)):
    with get_conn() as conn:
        conn.execute("UPDATE menus SET aktif = 0 WHERE id = ?", (menu_id,))
    return {"ok": True}


@app.post("/api/orders")
def create_order(body: OrderBody, user=Depends(get_current_user)):
    if not body.items:
        raise HTTPException(status_code=400, detail="Keranjang masih kosong")

    total = sum(i.harga * i.qty for i in body.items)
    if body.bayar < total:
        raise HTTPException(status_code=400, detail="Uang diterima kurang dari total")

    kembalian = body.bayar - total
    items_list = [i.model_dump() for i in body.items]
    created_at = datetime.now(timezone.utc).isoformat()

    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO orders (items_json, total, bayar, kembalian, created_at) VALUES (?, ?, ?, ?, ?)",
            (json.dumps(items_list), total, body.bayar, kembalian, created_at),
        )
        order_id = cur.lastrowid

    return {
        "id": order_id,
        "items": items_list,
        "total": total,
        "bayar": body.bayar,
        "kembalian": kembalian,
        "created_at": created_at,
    }


@app.get("/api/orders/today")
def orders_today(user=Depends(get_current_user)):
    wib = timezone(timedelta(hours=7))
    now_wib = datetime.now(wib)
    start_wib = now_wib.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc).isoformat()
    end_wib = now_wib.replace(hour=23, minute=59, second=59, microsecond=999999).astimezone(timezone.utc).isoformat()

    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, items_json, total, bayar, kembalian, created_at FROM orders WHERE created_at >= ? AND created_at <= ? ORDER BY id DESC",
            (start_wib, end_wib),
        ).fetchall()

    return [
        {
            "id": r["id"],
            "items": json.loads(r["items_json"]),
            "total": r["total"],
            "bayar": r["bayar"],
            "kembalian": r["kembalian"],
            "created_at": r["created_at"],
        }
        for r in rows
    ]


@app.get("/")
def serve_index():
    return FileResponse(BASE_DIR / "index.html")


app.mount("/", StaticFiles(directory=str(BASE_DIR), html=True), name="static")
