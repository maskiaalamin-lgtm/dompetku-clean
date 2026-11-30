import os
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

import bcrypt
import jwt
import mysql.connector
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field

load_dotenv()

app = FastAPI(title="DompetKu Backend API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

STORAGE_MODE = os.getenv("STORAGE_MODE", "api").strip().lower()
JWT_SECRET = os.getenv("JWT_SECRET", "dompetku-secret-key-ganti-di-env")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = 72


class RegisterPayload(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class LoginPayload(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class TransactionCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    amount: float = Field(..., gt=0)
    type: Literal["income", "expense"]
    category: str = Field(..., min_length=1, max_length=60)
    transaction_date: str = Field(..., min_length=8, max_length=20)
    note: Optional[str] = Field(default="", max_length=255)

def get_db_connection():
    try:
        use_ssl = os.getenv("DB_SSL", "false").strip().lower() in ("1", "true", "yes", "required")
        ssl_ca = os.getenv("DB_SSL_CA", "").strip()

        connect_kwargs = dict(
            host=os.getenv("DB_HOST", "localhost"),
            port=int(os.getenv("DB_PORT", "3306")),
            user=os.getenv("DB_USER", "root"),
            password=os.getenv("DB_PASSWORD", ""),
            database=os.getenv("DB_NAME", "dompetku_user_db"),
        )

        if use_ssl:
            connect_kwargs["ssl_disabled"] = False
            if ssl_ca:
                connect_kwargs["ssl_ca"] = ssl_ca

        return mysql.connector.connect(**connect_kwargs)
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Koneksi database gagal: {err}")


def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"), password_hash.encode("utf-8")
        )
    except ValueError:
        return False


def create_access_token(user_id: int, name: str, email: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRE_HOURS)
    payload = {
        "sub": str(user_id),
        "name": name,
        "email": email,
        "exp": exp,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def get_current_user(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Token autentikasi diperlukan")

    token = authorization.split(" ", 1)[1].strip()
    try:
        decoded = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = int(decoded["sub"])
        return {
            "id": user_id,
            "name": decoded.get("name", "Pengguna"),
            "email": decoded.get("email", ""),
        }
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Sesi login berakhir, silakan login ulang")
    except (jwt.InvalidTokenError, ValueError):
        raise HTTPException(status_code=401, detail="Token tidak valid")


@app.get("/")
def health_check():
    return {"status": "ok", "message": "DompetKu Backend aktif"}


@app.get("/config")
def get_app_config():
    mode = STORAGE_MODE if STORAGE_MODE in ("api", "local") else "api"
    return {"storage_mode": mode, "requires_auth": mode == "api"}


@app.post("/auth/register", status_code=201)
def register_user(payload: RegisterPayload):
    conn = get_db_connection()
    try:
        cursor = conn.cursor(dictionary=True)
        email_clean = payload.email.strip().lower()
        name_clean = payload.name.strip()

        cursor.execute("SELECT id FROM users WHERE email = %s", (email_clean,))
        if cursor.fetchone():
            raise HTTPException(status_code=409, detail="Email sudah terdaftar")

        pw_hash = hash_password(payload.password)
        cursor.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (%s, %s, %s)",
            (name_clean, email_clean, pw_hash),
        )
        conn.commit()
        user_id = cursor.lastrowid
        token = create_access_token(user_id, name_clean, email_clean)

        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {"id": user_id, "name": name_clean, "email": email_clean},
        }
    finally:
        cursor.close()
        conn.close()


@app.post("/auth/login")
def login_user(payload: LoginPayload):
    conn = get_db_connection()
    try:
        cursor = conn.cursor(dictionary=True)
        email_clean = payload.email.strip().lower()
        cursor.execute(
            "SELECT id, name, email, password_hash FROM users WHERE email = %s",
            (email_clean,),
        )
        user = cursor.fetchone()
        if not user or not verify_password(payload.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Email atau password salah")

        token = create_access_token(user["id"], user["name"], user["email"])
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": user["id"],
                "name": user["name"],
                "email": user["email"],
            },
        }
    finally:
        cursor.close()
        conn.close()


@app.get("/auth/me")
def get_me(current_user=Depends(get_current_user)):
    return {"user": current_user}


@app.get("/transactions")
def list_transactions(current_user=Depends(get_current_user)):
    conn = get_db_connection()
    try:
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            """
            SELECT id, title, amount, type, category,
                   DATE_FORMAT(transaction_date, '%Y-%m-%d') AS transaction_date,
                   COALESCE(note, '') AS note
            FROM transactions
            WHERE user_id = %s
            ORDER BY transaction_date DESC, id DESC
            """,
            (current_user["id"],),
        )
        rows = cursor.fetchall()
        for row in rows:
            row["amount"] = float(row["amount"])
        return rows
    finally:
        cursor.close()
        conn.close()


@app.post("/transactions", status_code=201)
def create_transaction(payload: TransactionCreate, current_user=Depends(get_current_user)):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO transactions (user_id, title, amount, type, category, transaction_date, note)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                current_user["id"],
                payload.title.strip(),
                payload.amount,
                payload.type,
                payload.category.strip(),
                payload.transaction_date.strip(),
                (payload.note or "").strip(),
            ),
        )
        conn.commit()
        new_id = cursor.lastrowid
        return {"id": new_id, "message": "Transaksi tersimpan"}
    finally:
        cursor.close()
        conn.close()


@app.delete("/transactions/{transaction_id}")
def delete_transaction(transaction_id: int, current_user=Depends(get_current_user)):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "DELETE FROM transactions WHERE id = %s AND user_id = %s",
            (transaction_id, current_user["id"]),
        )
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan")
        return {"message": "Transaksi berhasil dihapus"}
    finally:
        cursor.close()
        conn.close()


@app.delete("/transactions")
def clear_transactions(current_user=Depends(get_current_user)):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM transactions WHERE user_id = %s", (current_user["id"],))
        conn.commit()
        return {"message": "Semua transaksi user berhasil dihapus"}
    finally:
        cursor.close()
        conn.close()