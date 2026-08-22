from datetime import datetime, timedelta
import secrets
import sqlite3
import hashlib
from pathlib import Path

from fastapi import FastAPI, Header, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE = Path(__file__).parent
DB = BASE / "bharat_yatri.db"

app = FastAPI(title="Bharat Yatri Enterprise Portal API Gateway", version="3.0.0")

def db():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    return conn

GENESIS_HASH = "GENESIS_HASH_000000000000000000000000000000000000000000000000"

def create_hash_log(actor_id: str, action: str, resource_id: str, reason: str = ""):
    conn = db()
    cur = conn.cursor()
    cur.execute("SELECT hash FROM audit_logs ORDER BY id DESC LIMIT 1")
    row = cur.fetchone()
    prev_hash = row["hash"] if row else GENESIS_HASH

    now_iso = datetime.utcnow().isoformat()
    payload = f"{prev_hash}|{actor_id}|{action}|{resource_id}|{now_iso}"
    new_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()

    cur.execute(
        """INSERT INTO audit_logs (actor_id, action, resource_id, reason, prev_hash, hash, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (actor_id, action, resource_id, reason, prev_hash, new_hash, now_iso)
    )
    conn.commit()
    conn.close()
    return new_hash

def init_db():
    conn = db()
    conn.executescript("""
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mobile TEXT UNIQUE NOT NULL,
        name TEXT DEFAULT 'Yatri Citizen',
        aadhaar_hash TEXT,
        pan_hash TEXT,
        kyc_status TEXT DEFAULT 'pending',
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp (
        mobile TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        card_type TEXT NOT NULL,
        card_number TEXT UNIQUE NOT NULL,
        status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallets (
        user_id INTEGER PRIMARY KEY,
        balance REAL NOT NULL DEFAULT 2500.0,
        updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        category TEXT DEFAULT 'Transit',
        description TEXT NOT NULL,
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        from_location TEXT NOT NULL,
        to_location TEXT NOT NULL,
        mode TEXT NOT NULL,
        operator TEXT,
        fare TEXT,
        status TEXT NOT NULL,
        pnr TEXT,
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS travel_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        mode TEXT NOT NULL,
        route TEXT NOT NULL,
        fare REAL NOT NULL,
        entry_time TEXT NOT NULL,
        exit_time TEXT,
        status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS passes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        pass_type TEXT NOT NULL,
        price REAL NOT NULL,
        valid_until TEXT NOT NULL,
        status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS credit_accounts (
        user_id INTEGER PRIMARY KEY,
        credit_limit REAL DEFAULT 30000.0,
        outstanding REAL DEFAULT 0.0,
        status TEXT DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS emi_loans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        principal REAL NOT NULL,
        tenure_months INTEGER NOT NULL,
        monthly_emi REAL NOT NULL,
        status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS emi_installments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        loan_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        due_date TEXT NOT NULL,
        amount REAL NOT NULL,
        status TEXT NOT NULL,
        paid_at TEXT
    );

    CREATE TABLE IF NOT EXISTS monuments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        city TEXT NOT NULL,
        state TEXT NOT NULL,
        entry_fee REAL NOT NULL,
        image_symbol TEXT DEFAULT 'castle'
    );

    CREATE TABLE IF NOT EXISTS sos_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        status TEXT NOT NULL,
        triggered_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        bank_name TEXT NOT NULL,
        card_type TEXT NOT NULL,
        network TEXT NOT NULL,
        card_number_masked TEXT NOT NULL,
        expiry TEXT NOT NULL,
        holder_name TEXT NOT NULL,
        is_default INTEGER DEFAULT 0,
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_id TEXT NOT NULL,
        action TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        reason TEXT,
        prev_hash TEXT NOT NULL,
        hash TEXT NOT NULL,
        created_at TEXT NOT NULL
    );
    """)

    # Seed Monuments if empty
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) as count FROM monuments")
    if cur.fetchone()["count"] == 0:
        cur.executemany("""
            INSERT INTO monuments (name, city, state, entry_fee, image_symbol)
            VALUES (?, ?, ?, ?, ?)
        """, [
            ("Victoria Memorial Hall", "Kolkata", "West Bengal", 50.0, "castle"),
            ("Dakshineswar Kali Temple Complex", "Kolkata", "West Bengal", 10.0, "temple_hindu"),
            ("Indian Museum Kolkata", "Kolkata", "West Bengal", 50.0, "museum"),
            ("Hazarduari Palace Museum", "Murshidabad", "West Bengal", 25.0, "fort"),
            ("Sundarbans National Park Eco-Center", "Sundarbans", "West Bengal", 100.0, "forest"),
            ("Bishnupur Terracotta Temples", "Bankura", "West Bengal", 25.0, "temple_buddhist"),
            ("Howrah Bridge Cultural Museum", "Kolkata", "West Bengal", 20.0, "bridge"),
            ("Darjeeling Himalayan Railway Museum", "Darjeeling", "West Bengal", 40.0, "train")
        ])
        conn.commit()

    conn.close()

@app.on_event("startup")
def startup():
    init_db()

# Serve static frontend
app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")

@app.get("/")
def read_root():
    return FileResponse(BASE / "static" / "index.html")

class MobileRequest(BaseModel):
    mobile: str = Field(min_length=10, max_length=10)

class OTPRequest(BaseModel):
    mobile: str
    otp: str

class KYCRequest(BaseModel):
    aadhaar_number: str
    pan_number: str | None = "ABCDE1234F"

class CardRequest(BaseModel):
    card_type: str

class PaymentCardRequest(BaseModel):
    bank_name: str
    card_type: str # 'Credit' or 'Debit'
    card_number: str
    expiry: str
    holder_name: str

class PhysicalCardOrderRequest(BaseModel):
    delivery_address: str
    card_holder_name: str
    pin_code: str

class EMICalculateRequest(BaseModel):
    amount: float
    tenure_months: int
    interest_rate: float = 0.0

class TicketRequest(BaseModel):
    from_location: str
    to_location: str
    mode: str
    operator: str | None = "Bharat Express"
    departure_time: str | None = "08:00 AM"
    fare: str | None = "₹350"

class TopupRequest(BaseModel):
    amount: float
    payment_method_id: int | None = None

class TapInRequest(BaseModel):
    mode: str
    route: str
    method: str | None = "QR" # "QR" or "PhysicalCard"

class TapOutRequest(BaseModel):
    travel_event_id: int
    method: str | None = "QR"

class PassRequest(BaseModel):
    pass_type: str

class CreditApplyRequest(BaseModel):
    principal: float
    tenure_months: int = 6

class SOSRequest(BaseModel):
    lat: float
    lng: float

def current_user(authorization: str | None):
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ", 1)[1]
    conn = db()
    row = conn.execute("SELECT user_id, expires_at FROM sessions WHERE token=?", (token,)).fetchone()
    conn.close()
    if not row:
        return None
    if datetime.fromisoformat(row["expires_at"]) < datetime.utcnow():
        return None
    return row["user_id"]

# --- AUTH & ONBOARDING ENDPOINTS ---
@app.post("/api/auth/send-otp")
def send_otp(data: MobileRequest):
    otp_code = "123456"
    expires_at = (datetime.utcnow() + timedelta(minutes=10)).isoformat()
    conn = db()
    conn.execute(
        "INSERT OR REPLACE INTO otp(mobile, code, expires_at) VALUES(?,?,?)",
        (data.mobile, otp_code, expires_at)
    )
    conn.commit()
    conn.close()
    return {"message": "OTP sent successfully to +91 " + data.mobile, "demo_otp": otp_code}

@app.post("/api/verify-otp")
@app.post("/api/auth/verify-otp")
def verify_otp(data: OTPRequest):
    conn = db()
    row = conn.execute("SELECT code, expires_at FROM otp WHERE mobile=?", (data.mobile,)).fetchone()
    if not row or row["code"] != data.otp:
        conn.close()
        return {"error": "Invalid or expired OTP code."}
    
    now_str = datetime.utcnow().isoformat()
    user = conn.execute("SELECT id FROM users WHERE mobile=?", (data.mobile,)).fetchone()
    if not user:
        cur = conn.execute("INSERT INTO users(mobile, created_at) VALUES(?,?)", (data.mobile, now_str))
        user_id = cur.lastrowid
        conn.execute("INSERT INTO wallets(user_id, balance, updated_at) VALUES(?,?,?)", (user_id, 2500.0, now_str))
        card_num = f"2048 {secrets.randbelow(8999)+1000} {secrets.randbelow(8999)+1000} {secrets.randbelow(8999)+1000}"
        conn.execute("INSERT INTO cards(user_id, card_type, card_number, status) VALUES(?,?,?,?)",
                     (user_id, "Virtual", card_num, "Active"))
        
        # Pre-seed default payment cards (Credit & Debit Cards)
        conn.executemany("""
            INSERT INTO payment_cards(user_id, bank_name, card_type, network, card_number_masked, expiry, holder_name, is_default, created_at)
            VALUES(?,?,?,?,?,?,?,?,?)
        """, [
            (user_id, "State Bank of India", "Credit", "RuPay", "•••• •••• •••• 4892", "08/28", "Yatri Citizen", 1, now_str),
            (user_id, "HDFC Bank", "Debit", "Visa", "•••• •••• •••• 1049", "12/27", "Yatri Citizen", 0, now_str),
            (user_id, "ICICI Bank", "Credit", "Mastercard", "•••• •••• •••• 8821", "05/29", "Yatri Citizen", 0, now_str)
        ])

        # Pre-seed initial sample transactions and tickets for realistic testing
        conn.executemany("""
            INSERT INTO wallet_transactions(user_id, type, amount, category, description, created_at)
            VALUES(?,?,?,?,?,?)
        """, [
            (user_id, "debit", 160.0, "Cab", "Yatri Sathi Auto: Howrah → Sealdah Station", (datetime.utcnow() - timedelta(hours=3)).isoformat()),
            (user_id, "debit", 40.0, "Metro", "Kolkata Metro Line 1 Transit (KMRCL)", (datetime.utcnow() - timedelta(hours=6)).isoformat()),
            (user_id, "debit", 750.0, "Bus", "KSRTC Volvo AC Sleeper Pass (Karnataka)", (datetime.utcnow() - timedelta(days=1)).isoformat()),
            (user_id, "debit", 50.0, "Monument", "ASI Victoria Memorial Hall Ticket", (datetime.utcnow() - timedelta(days=2)).isoformat())
        ])

        conn.executemany("""
            INSERT INTO tickets(user_id, from_location, to_location, mode, operator, fare, status, pnr, created_at)
            VALUES(?,?,?,?,?,?,?,?,?)
        """, [
            (user_id, "Howrah Station", "Sealdah Junction", "Cab", "Yatri Sathi Auto (Govt. App)", "₹160", "Completed", f"PNR-{secrets.randbelow(899999)+100000}", (datetime.utcnow() - timedelta(hours=3)).isoformat()),
            (user_id, "Esplanade", "Park Street", "Metro", "KMRCL Green Line Metro", "₹40", "Completed", f"PNR-{secrets.randbelow(899999)+100000}", (datetime.utcnow() - timedelta(hours=6)).isoformat()),
            (user_id, "Bengaluru Majestic", "Mysuru Central", "Bus", "KSRTC Airavat Club Class", "₹380", "Confirmed", f"PNR-{secrets.randbelow(899999)+100000}", (datetime.utcnow() - timedelta(days=1)).isoformat()),
            (user_id, "Kolkata City", "Victoria Memorial", "Monument", "ASI Heritage Pass", "₹50", "Completed", f"PNR-{secrets.randbelow(899999)+100000}", (datetime.utcnow() - timedelta(days=2)).isoformat())
        ])

        conn.commit()
    else:
        user_id = user["id"]

    token = secrets.token_hex(32)
    expires_at = (datetime.utcnow() + timedelta(days=30)).isoformat()
    conn.execute("INSERT INTO sessions(token, user_id, expires_at) VALUES(?,?,?)", (token, user_id, expires_at))
    conn.commit()
    conn.close()

    create_hash_log(str(user_id), "USER_AUTHENTICATED", str(user_id), "Mobile OTP verified")
    return {"message": "Account Verification Successful!", "token": token, "user_id": user_id}

@app.get("/api/me")
def me(authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    user = conn.execute("SELECT id, mobile, name, aadhaar_hash, pan_hash, kyc_status, created_at FROM users WHERE id=?", (user_id,)).fetchone()
    wallet = conn.execute("SELECT balance FROM wallets WHERE user_id=?", (user_id,)).fetchone()
    cards = conn.execute("SELECT id, card_type, card_number, status FROM cards WHERE user_id=?", (user_id,)).fetchall()
    payment_cards = conn.execute("SELECT id, bank_name, card_type, network, card_number_masked, expiry, holder_name, is_default FROM payment_cards WHERE user_id=?", (user_id,)).fetchall()
    conn.close()
    
    res = dict(user)
    res["wallet_balance"] = wallet["balance"] if wallet else 0.0
    res["cards"] = [dict(c) for c in cards]
    res["payment_cards"] = [dict(p) for p in payment_cards]
    res["aadhaar_verified"] = bool(user["aadhaar_hash"])
    res["pan_verified"] = bool(user["pan_hash"])
    return res

# --- SAVED CREDIT & DEBIT CARDS ENDPOINTS ---
@app.get("/api/payment-cards")
def get_payment_cards(authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    rows = conn.execute("SELECT id, bank_name, card_type, network, card_number_masked, expiry, holder_name, is_default FROM payment_cards WHERE user_id=? ORDER BY id DESC", (user_id,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.post("/api/payment-cards")
def add_payment_card(data: PaymentCardRequest, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    
    clean_num = data.card_number.replace(" ", "").replace("-", "")
    if len(clean_num) < 12 or len(clean_num) > 19:
        return {"error": "Invalid card number length. Must be 12-19 digits."}

    network = "RuPay"
    if clean_num.startswith("4"):
        network = "Visa"
    elif clean_num.startswith(("51", "52", "53", "54", "55")):
        network = "Mastercard"
    elif clean_num.startswith(("34", "37")):
        network = "Amex"

    masked = f"•••• •••• •••• {clean_num[-4:]}"
    now_str = datetime.utcnow().isoformat()

    conn = db()
    cur = conn.execute(
        """INSERT INTO payment_cards (user_id, bank_name, card_type, network, card_number_masked, expiry, holder_name, is_default, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)""",
        (user_id, data.bank_name, data.card_type, network, masked, data.expiry, data.holder_name, now_str)
    )
    conn.commit()
    card_id = cur.lastrowid
    conn.close()

    create_hash_log(str(user_id), "PAYMENT_CARD_ADDED", str(card_id), f"Added saved {data.card_type} card ({network})")
    return {"message": f"{data.bank_name} {data.card_type} Card ({network}) added successfully!", "card_id": card_id, "network": network, "masked": masked}

@app.delete("/api/payment-cards/{card_id}")
def delete_payment_card(card_id: int, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    conn.execute("DELETE FROM payment_cards WHERE id=? AND user_id=?", (card_id, user_id))
    conn.commit()
    conn.close()
    return {"message": "Payment card removed successfully."}

# --- PHYSICAL NCMC CARD ORDERING ---
@app.post("/api/cards/physical/order")
def order_physical_card(data: PhysicalCardOrderRequest, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    
    fee = 150.0 # Nominal NCMC card issuance fee
    conn = db()
    wallet = conn.execute("SELECT balance FROM wallets WHERE user_id=?", (user_id,)).fetchone()
    if not wallet or wallet["balance"] < fee:
        conn.close()
        return {"error": f"Insufficient wallet balance for Physical NCMC Card issuance fee (₹{fee}). Please top-up."}

    card_num = f"5084 {secrets.randbelow(8999)+1000} {secrets.randbelow(8999)+1000} {secrets.randbelow(8999)+1000}"
    conn.execute("UPDATE wallets SET balance = balance - ?, updated_at=? WHERE user_id=?", (fee, datetime.utcnow().isoformat(), user_id))
    conn.execute("INSERT INTO wallet_transactions(user_id, type, amount, category, description, created_at) VALUES(?,?,?,?,?,?)",
                 (user_id, "debit", fee, "CardIssuance", "Physical NCMC Smart Card Issuance Fee", datetime.utcnow().isoformat()))
    
    cur = conn.execute("INSERT INTO cards(user_id, card_type, card_number, status) VALUES(?,?,?,?)",
                       (user_id, "Physical NCMC Smart Card (Chip Enabled)", card_num, "In-Transit (Dispatched)"))
    conn.commit()
    card_id = cur.lastrowid
    conn.close()

    tracking_num = f"IND-NCMC-{secrets.randbelow(899999)+100000}"
    create_hash_log(str(user_id), "PHYSICAL_CARD_ORDERED", str(card_id), f"Physical NCMC card ordered. Tracking: {tracking_num}")
    return {
        "message": "Physical NCMC Chip Smart Card ordered successfully!",
        "card_number": card_num,
        "status": "Dispatched via Speed Post",
        "tracking_number": tracking_num,
        "delivery_est": "3-5 Business Days"
    }

# --- DYNAMIC QR CODE GENERATOR FOR CHECK-IN/OUT ---
@app.get("/api/travel/generate-qr")
def generate_travel_qr(mode: str = "Metro", route: str = "Central Station", authorization: str | None = Header(default=None)):
    user_id = current_user(authorization) or 101
    qr_payload = f"BHARAT_YATRI_QR|UID:{user_id}|MODE:{mode}|ROUTE:{route}|TIMESTAMP:{datetime.utcnow().isoformat()}|SECURITY_HASH:{secrets.token_hex(8)}"
    return {
        "qr_payload": qr_payload,
        "valid_seconds": 120,
        "mode": mode,
        "route": route,
        "instructions": "Scan this dynamic encrypted QR at turnstile NFC reader or bus validator."
    }

# --- EMI CALCULATOR ENDPOINT ---
@app.post("/api/credit/calculate-emi")
def calculate_emi(data: EMICalculateRequest):
    r = (data.interest_rate / 100) / 12 if data.interest_rate > 0 else 0.0
    n = data.tenure_months
    if r == 0:
        monthly = round(data.amount / n, 2)
        total_interest = 0.0
    else:
        monthly = round((data.amount * r * ((1 + r)**n)) / (((1 + r)**n) - 1), 2)
        total_interest = round((monthly * n) - data.amount, 2)

    return {
        "principal": data.amount,
        "tenure_months": n,
        "monthly_emi": monthly,
        "total_interest": total_interest,
        "total_payable": round(data.amount + total_interest, 2),
        "zero_cost_promo": data.interest_rate == 0.0
    }

@app.post("/api/kyc")
def submit_kyc(data: KYCRequest, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    
    aadhaar_clean = data.aadhaar_number.replace(" ", "")
    if len(aadhaar_clean) != 12:
        return {"error": "Invalid Aadhaar Number. Must be 12 digits."}

    pan_clean = (data.pan_number or "ABCDE1234F").strip().upper()
    if len(pan_clean) != 10:
        return {"error": "Invalid PAN Number. Must be 10 characters (e.g. ABCDE1234F)."}

    aadhaar_hash = hashlib.sha256(aadhaar_clean.encode()).hexdigest()
    pan_hash = hashlib.sha256(pan_clean.encode()).hexdigest()

    conn = db()
    conn.execute("UPDATE users SET aadhaar_hash=?, pan_hash=?, kyc_status='verified' WHERE id=?", (aadhaar_hash, pan_hash, user_id))
    conn.commit()
    conn.close()

    create_hash_log(str(user_id), "KYC_AADHAAR_PAN_VERIFIED", str(user_id), "Verified Aadhaar & PAN e-KYC credentials")
    return {
        "message": "Aadhaar & PAN e-KYC Verified Successfully!",
        "kyc_status": "verified",
        "aadhaar_masked": f"XXXX-XXXX-{aadhaar_clean[-4:]}",
        "pan_masked": f"{pan_clean[:2]}XXXXX{pan_clean[-2:]}"
    }

# --- EXPENSE TRACKER & ANALYTICS ---
@app.get("/api/analytics/expense")
def get_expense_analytics(authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    
    conn = db()
    txs = conn.execute(
        "SELECT amount, category, description, created_at FROM wallet_transactions WHERE user_id=? AND type='debit' ORDER BY id DESC",
        (user_id,)
    ).fetchall()

    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    week_ago = datetime.utcnow() - timedelta(days=7)
    month_ago = datetime.utcnow() - timedelta(days=30)

    today_spend = 0.0
    week_spend = 0.0
    month_spend = 0.0
    categories = {"Cab": 0.0, "Train": 0.0, "Metro": 0.0, "Bus": 0.0, "Monument": 0.0, "Other": 0.0}

    logs = []
    for row in txs:
        amt = row["amount"]
        cat = row["category"] or "Transit"
        created = datetime.fromisoformat(row["created_at"])

        if created.strftime("%Y-%m-%d") == today_str:
            today_spend += amt
        if created >= week_ago:
            week_spend += amt
        if created >= month_ago:
            month_spend += amt

        c_key = cat if cat in categories else "Other"
        categories[c_key] += amt

        logs.append({
            "amount": amt,
            "category": cat,
            "description": row["description"],
            "date": created.strftime("%d %b %Y, %I:%M %p")
        })

    conn.close()
    return {
        "today_spend": round(today_spend, 2),
        "week_spend": round(week_spend, 2),
        "month_spend": round(month_spend, 2),
        "categories": categories,
        "logs": logs[:15]
    }

# --- WALLET ENDPOINTS ---
@app.get("/api/wallet")
def get_wallet(authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    wallet = conn.execute("SELECT balance FROM wallets WHERE user_id=?", (user_id,)).fetchone()
    txs = conn.execute("SELECT id, type, amount, category, description, created_at FROM wallet_transactions WHERE user_id=? ORDER BY id DESC LIMIT 15", (user_id,)).fetchall()
    conn.close()
    return {
        "balance": wallet["balance"] if wallet else 0.0,
        "transactions": [dict(t) for t in txs]
    }

@app.post("/api/wallet/topup")
def topup_wallet(data: TopupRequest, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    conn.execute("UPDATE wallets SET balance = balance + ?, updated_at=? WHERE user_id=?", (data.amount, datetime.utcnow().isoformat(), user_id))
    conn.execute("INSERT INTO wallet_transactions(user_id, type, amount, category, description, created_at) VALUES(?,?,?,?,?,?)",
                 (user_id, "credit", data.amount, "Topup", "Wallet Top-up via Credit/Debit/UPI Card", datetime.utcnow().isoformat()))
    conn.commit()
    updated = conn.execute("SELECT balance FROM wallets WHERE user_id=?", (user_id,)).fetchone()
    conn.close()

    create_hash_log(str(user_id), "WALLET_TOPUP", str(user_id), f"Added ₹{data.amount} via Card/UPI")
    return {"message": f"Successfully added ₹{data.amount} to your wallet!", "new_balance": updated["balance"]}

# --- CARDS & TICKETS WITH CATEGORY FILTER ---
@app.get("/api/cards")
def cards(authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    rows = conn.execute("SELECT id, card_type, card_number, status FROM cards WHERE user_id=? ORDER BY id DESC", (user_id,)).fetchall()
    conn.close()
    return [dict(x) for x in rows]

@app.get("/api/tickets")
def tickets(mode: str | None = Query(default=None), authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    if mode and mode.lower() != 'all':
        rows = conn.execute(
            "SELECT id, from_location, to_location, mode, operator, fare, status, pnr, created_at FROM tickets WHERE user_id=? AND LOWER(mode)=LOWER(?) ORDER BY id DESC",
            (user_id, mode)
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT id, from_location, to_location, mode, operator, fare, status, pnr, created_at FROM tickets WHERE user_id=? ORDER BY id DESC",
            (user_id,)
        ).fetchall()
    conn.close()
    return [dict(x) for x in rows]

@app.post("/api/tickets")
def create_ticket(data: TicketRequest, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}

    fare_num = float(data.fare.replace("₹", "").replace(",", "").strip()) if data.fare else 160.0
    conn = db()
    wallet = conn.execute("SELECT balance FROM wallets WHERE user_id=?", (user_id,)).fetchone()
    if not wallet or wallet["balance"] < fare_num:
        conn.close()
        return {"error": f"Insufficient wallet balance! Required: ₹{fare_num}, Balance: ₹{wallet['balance'] if wallet else 0}"}

    pnr = f"PNR-{secrets.randbelow(899999)+100000}"
    conn.execute("UPDATE wallets SET balance = balance - ?, updated_at=? WHERE user_id=?", (fare_num, datetime.utcnow().isoformat(), user_id))
    conn.execute("INSERT INTO wallet_transactions(user_id, type, amount, category, description, created_at) VALUES(?,?,?,?,?,?)",
                 (user_id, "debit", fare_num, data.mode, f"Booked {data.mode}: {data.from_location} → {data.to_location}", datetime.utcnow().isoformat()))
    
    cur = conn.execute(
        "INSERT INTO tickets (user_id, from_location, to_location, mode, operator, fare, status, pnr, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        (user_id, data.from_location, data.to_location, data.mode, data.operator, data.fare, "Confirmed", pnr, datetime.utcnow().isoformat())
    )
    conn.commit()
    ticket_id = cur.lastrowid
    conn.close()

    create_hash_log(str(user_id), "TICKET_BOOKED", str(ticket_id), f"Booked {data.mode} ({data.operator}) PNR: {pnr}")
    return {"message": f"Booking Confirmed! Ticket PNR: {pnr}", "ticket_id": ticket_id, "pnr": pnr}

@app.get("/api/journeys/search")
def search_journeys(from_location: str, to_location: str, mode: str = "Train", srtc_filter: str | None = None, metro_filter: str | None = None):
    sample_operators = {
        "Train": [
            {"operator": "Vande Bharat Express (Train #22436)", "dep": "06:00 AM", "arr": "11:30 AM", "duration": "5h 30m", "fare": "₹1,250", "badge": "Superfast AC"},
            {"operator": "Rajdhani Express (Train #12301)", "dep": "04:15 PM", "arr": "10:45 PM", "duration": "6h 30m", "fare": "₹1,680", "badge": "Premium First Class"},
            {"operator": "Jan Shatabdi Express (Train #12024)", "dep": "02:00 PM", "arr": "08:15 PM", "duration": "6h 15m", "fare": "₹480", "badge": "Budget Express"}
        ],
        "Bus": [
            # South India SRTCs
            {"operator": "KSRTC Airavat Club Class (Karnataka)", "dep": "06:30 AM", "arr": "11:00 AM", "duration": "4h 30m", "fare": "₹380", "badge": "South - KSRTC Volvo AC", "region": "South"},
            {"operator": "BMTC Vayu Vajra Airport Line (Bengaluru)", "dep": "Every 15 mins", "arr": "Express", "duration": "1h 10m", "fare": "₹150", "badge": "South - BMTC Volvo", "region": "South"},
            {"operator": "APSRTC Amaravati AC Multi-Axle (Andhra Pradesh)", "dep": "08:00 AM", "arr": "02:30 PM", "duration": "6h 30m", "fare": "₹650", "badge": "South - APSRTC AC", "region": "South"},
            {"operator": "TGSRTC Rajdhani AC Sleeper (Telangana)", "dep": "09:15 PM", "arr": "05:00 AM", "duration": "7h 45m", "fare": "₹480", "badge": "South - TGSRTC Sleeper", "region": "South"},
            {"operator": "Kerala SRTC Swift Garuda AC (Kerala)", "dep": "07:00 AM", "arr": "01:30 PM", "duration": "6h 30m", "fare": "₹420", "badge": "South - Kerala Swift", "region": "South"},
            {"operator": "SETC / TNSTC Ultra Deluxe (Tamil Nadu)", "dep": "10:00 PM", "arr": "06:00 AM", "duration": "8h 00m", "fare": "₹580", "badge": "South - SETC/TNSTC", "region": "South"},
            
            # North India SRTCs
            {"operator": "UPSRTC Janrath AC Express (Uttar Pradesh)", "dep": "08:30 AM", "arr": "01:30 PM", "duration": "5h 00m", "fare": "₹450", "badge": "North - UPSRTC Janrath", "region": "North"},
            {"operator": "HRTC Him Mani AC Volvo (Himachal)", "dep": "09:00 PM", "arr": "07:00 AM", "duration": "10h 00m", "fare": "₹980", "badge": "North - HRTC Volvo", "region": "North"},
            {"operator": "PRTC AC Highway Express (Punjab)", "dep": "11:00 AM", "arr": "03:30 PM", "duration": "4h 30m", "fare": "₹340", "badge": "North - PRTC Punjab", "region": "North"},
            {"operator": "J&K SRTC Super Deluxe Shuttle (Jammu & Kashmir)", "dep": "07:30 AM", "arr": "03:00 PM", "duration": "7h 30m", "fare": "₹650", "badge": "North - JKSRTC", "region": "North"},

            # West & Central India SRTCs
            {"operator": "MSRTC Shivneri AC Bus (Maharashtra ST)", "dep": "Every 30 mins", "arr": "Express", "duration": "3h 30m", "fare": "₹530", "badge": "West - MSRTC Shivneri", "region": "WestCentral"},
            {"operator": "GSRTC Gurjarnagri AC Sleeper (Gujarat)", "dep": "08:15 AM", "arr": "02:45 PM", "duration": "6h 30m", "fare": "₹380", "badge": "West - GSRTC Gujarat", "region": "WestCentral"},

            # East & North-East SRTCs
            {"operator": "WBTC / SBSTC / NBSTC AC Express (West Bengal)", "dep": "07:30 AM", "arr": "02:00 PM", "duration": "6h 30m", "fare": "₹750", "badge": "East - WBTC/SBSTC/NBSTC", "region": "EastNorthEast"},
            {"operator": "OSRTC Rajdhani AC Express (Odisha)", "dep": "09:00 AM", "arr": "02:30 PM", "duration": "5h 30m", "fare": "₹460", "badge": "East - OSRTC Odisha", "region": "EastNorthEast"},
            {"operator": "BSRTC Superfast AC Bus (Bihar)", "dep": "10:30 AM", "arr": "02:30 PM", "duration": "4h 00m", "fare": "₹190", "badge": "East - BSRTC Bihar", "region": "EastNorthEast"},
            {"operator": "ASTC Intercity AC Express (Assam)", "dep": "08:00 AM", "arr": "12:30 PM", "duration": "4h 30m", "fare": "₹280", "badge": "NorthEast - ASTC Assam", "region": "EastNorthEast"},
            {"operator": "MTC Airport Deluxe Shuttle (Meghalaya)", "dep": "09:30 AM", "arr": "12:00 PM", "duration": "2h 30m", "fare": "₹250", "badge": "NorthEast - MTC Meghalaya", "region": "EastNorthEast"}
        ],
        "Metro": [
            {"operator": "DMRC Yellow & Airport Express (Delhi Metro)", "dep": "Every 3 mins", "arr": "Direct", "duration": "24m", "fare": "₹50", "badge": "DMRC Delhi", "agency": "DMRC"},
            {"operator": "Maha-Metro Aqua & Purple Line (Nagpur & Pune)", "dep": "Every 5 mins", "arr": "Direct", "duration": "18m", "fare": "₹30", "badge": "Maha-Metro Pune/Nagpur", "agency": "MAHA"},
            {"operator": "UPMRC Lucknow & Kanpur Line 1 (Uttar Pradesh)", "dep": "Every 6 mins", "arr": "Direct", "duration": "15m", "fare": "₹35", "badge": "UPMRC UP Metro", "agency": "UPMRC"},
            {"operator": "KMRCL Green & Blue Line (Kolkata Metro)", "dep": "Every 4 mins", "arr": "Direct", "duration": "18m", "fare": "₹30", "badge": "KMRCL Kolkata", "agency": "KMRCL"},
            {"operator": "BMRCL Namma Metro Purple Line (Bengaluru)", "dep": "Every 4 mins", "arr": "Direct", "duration": "25m", "fare": "₹60", "badge": "BMRCL Namma Metro", "agency": "BMRCL"},
            {"operator": "CMRL Blue & Green Line (Chennai Metro)", "dep": "Every 5 mins", "arr": "Direct", "duration": "20m", "fare": "₹40", "badge": "CMRL Chennai", "agency": "CMRL"},
            {"operator": "KMRL Kochi Metro & Water Metro (Kochi)", "dep": "Every 7 mins", "arr": "Direct", "duration": "16m", "fare": "₹30", "badge": "KMRL Kochi", "agency": "KMRL"},
            {"operator": "GMRC East-West & North-South (Gujarat Metro)", "dep": "Every 6 mins", "arr": "Direct", "duration": "22m", "fare": "₹25", "badge": "GMRC Gujarat", "agency": "GMRC"}
        ],
        "Cab": [
            {"operator": "Bharat Cab EV Sedan (Govt. Zero Surge)", "dep": "Instant Pickup (2 mins)", "arr": "Doorstep", "duration": "Est. 25-40m", "fare": "₹320", "badge": "Zero Surge / Electric"},
            {"operator": "Yatri Sathi Auto & Transit (Govt. App)", "dep": "Instant Pickup (1 min)", "arr": "Doorstep", "duration": "Est. 15-30m", "fare": "₹160", "badge": "Public App / Fixed Fare"},
            {"operator": "Bharat Cab SUV XL Comfort", "dep": "Instant Pickup (3 mins)", "arr": "Outstation Drop", "duration": "Est. 45-60m", "fare": "₹550", "badge": "Spacious SUV"},
            {"operator": "Yatri Sathi Airport Express Cab", "dep": "Instant Pickup (2 mins)", "arr": "Airport Drop", "duration": "Est. 35m", "fare": "₹420", "badge": "Fixed Airport Fare"}
        ]
    }
    results = sample_operators.get(mode, sample_operators["Train"])
    
    if mode == "Bus" and srtc_filter and srtc_filter != "All":
        results = [r for r in results if srtc_filter.lower() in r.get("region", "").lower() or srtc_filter.lower() in r.get("operator", "").lower()]
    elif mode == "Metro" and metro_filter and metro_filter != "All":
        results = [r for r in results if metro_filter.lower() in r.get("agency", "").lower() or metro_filter.lower() in r.get("operator", "").lower()]

    for r in results:
        r["mode"] = mode
        r["from"] = from_location
        r["to"] = to_location
    return {
        "message": f"Found {len(results)} {mode} options for {from_location} → {to_location}",
        "results": results
    }

# --- TRAVEL TAP-IN / TAP-OUT ---
@app.post("/api/travel/tap-in")
def tap_in(data: TapInRequest, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    cur = conn.execute(
        "INSERT INTO travel_events(user_id, mode, route, fare, entry_time, status) VALUES(?,?,?,?,?,?)",
        (user_id, data.mode, data.route, 0.0, datetime.utcnow().isoformat(), "active")
    )
    conn.commit()
    event_id = cur.lastrowid
    conn.close()

    create_hash_log(str(user_id), "TRAVEL_TAP_IN", str(event_id), f"Tap-in at {data.route} ({data.mode})")
    return {"message": f"Tap-in successful for {data.mode} at {data.route}!", "travel_event_id": event_id}

@app.post("/api/travel/tap-out")
def tap_out(data: TapOutRequest, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    
    fare_map = {"Metro": 30.0, "Bus": 25.0, "Rail": 60.0, "Toll": 120.0, "Cab": 160.0}
    conn = db()
    event = conn.execute("SELECT id, mode, route, status FROM travel_events WHERE id=? AND user_id=?", (data.travel_event_id, user_id)).fetchone()
    if not event or event["status"] == "completed":
        conn.close()
        return {"error": "Invalid or already completed travel event"}

    fare = fare_map.get(event["mode"], 35.0)
    wallet = conn.execute("SELECT balance FROM wallets WHERE user_id=?", (user_id,)).fetchone()
    if not wallet or wallet["balance"] < fare:
        conn.close()
        return {"error": f"Insufficient wallet balance! Fare: ₹{fare}, Balance: ₹{wallet['balance'] if wallet else 0}"}

    conn.execute("UPDATE wallets SET balance = balance - ?, updated_at=? WHERE user_id=?", (fare, datetime.utcnow().isoformat(), user_id))
    conn.execute("INSERT INTO wallet_transactions(user_id, type, amount, category, description, created_at) VALUES(?,?,?,?,?,?)",
                 (user_id, "debit", fare, event["mode"], f"{event['mode'].upper()} Fare: {event['route']}", datetime.utcnow().isoformat()))
    conn.execute("UPDATE travel_events SET fare=?, exit_time=?, status='completed' WHERE id=?", (fare, datetime.utcnow().isoformat(), data.travel_event_id))
    conn.commit()
    new_bal = conn.execute("SELECT balance FROM wallets WHERE user_id=?", (user_id,)).fetchone()["balance"]
    conn.close()

    create_hash_log(str(user_id), "TRAVEL_TAP_OUT", str(data.travel_event_id), f"Tap-out completed. Debited ₹{fare}")
    return {"message": f"Tap-out completed! Fare: ₹{fare} debited.", "new_balance": new_bal, "fare_debited": fare}

# --- PASSES, TOURISM, CREDIT, SOS & AUDIT LOGS ---
@app.get("/api/passes")
def get_passes(authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    rows = conn.execute("SELECT id, pass_type, price, valid_until, status FROM passes WHERE user_id=? ORDER BY id DESC", (user_id,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.get("/api/tourism/monuments")
def get_monuments():
    conn = db()
    rows = conn.execute("SELECT id, name, city, state, entry_fee, image_symbol FROM monuments").fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.post("/api/tourism/monuments/{monument_id}/book")
def book_monument(monument_id: int, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    m = conn.execute("SELECT id, name, city, entry_fee FROM monuments WHERE id=?", (monument_id,)).fetchone()
    if not m:
        conn.close()
        return {"error": "Monument not found"}

    fee = m["entry_fee"]
    wallet = conn.execute("SELECT balance FROM wallets WHERE user_id=?", (user_id,)).fetchone()
    if not wallet or wallet["balance"] < fee:
        conn.close()
        return {"error": f"Insufficient wallet balance! Ticket fee: ₹{fee}"}

    pnr = f"ASI-QR-{secrets.randbelow(899999)+100000}"
    conn.execute("UPDATE wallets SET balance = balance - ?, updated_at=? WHERE user_id=?", (fee, datetime.utcnow().isoformat(), user_id))
    conn.execute("INSERT INTO wallet_transactions(user_id, type, amount, category, description, created_at) VALUES(?,?,?,?,?,?)",
                 (user_id, "debit", fee, "Monument", f"ASI Entry Pass: {m['name']}", datetime.utcnow().isoformat()))
    cur = conn.execute(
        "INSERT INTO tickets (user_id, from_location, to_location, mode, operator, fare, status, pnr, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        (user_id, m["city"], m["name"], "Monument", "ASI Heritage", f"₹{fee}", "Confirmed", pnr, datetime.utcnow().isoformat())
    )
    conn.commit()
    ticket_id = cur.lastrowid
    conn.close()

    create_hash_log(str(user_id), "MONUMENT_BOOKED", str(ticket_id), f"Booked entry pass for {m['name']} (PNR: {pnr})")
    return {"message": f"Digital Heritage Pass Booked for {m['name']}!", "ticket_id": ticket_id, "pnr": pnr}

@app.post("/api/credit/apply")
def apply_credit(data: CreditApplyRequest, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}

    monthly_emi = round((data.principal * 1.085) / data.tenure_months, 2)
    conn = db()
    cur = conn.execute("INSERT INTO emi_loans(user_id, principal, tenure_months, monthly_emi, status) VALUES(?,?,?,?,?)",
                       (user_id, data.principal, data.tenure_months, monthly_emi, "active"))
    loan_id = cur.lastrowid

    now = datetime.utcnow()
    for i in range(1, data.tenure_months + 1):
        due = (now + timedelta(days=i*30)).isoformat()
        conn.execute("INSERT INTO emi_installments(loan_id, user_id, due_date, amount, status) VALUES(?,?,?,?,?)",
                     (loan_id, user_id, due, monthly_emi, "pending"))

    conn.execute("UPDATE wallets SET balance = balance + ?, updated_at=? WHERE user_id=?", (data.principal, datetime.utcnow().isoformat(), user_id))
    conn.execute("INSERT INTO wallet_transactions(user_id, type, amount, category, description, created_at) VALUES(?,?,?,?,?,?)",
                 (user_id, "credit", data.principal, "CreditDisbursal", f"Travel Credit Loan Disbursed", datetime.utcnow().isoformat()))
    conn.commit()
    conn.close()

    create_hash_log(str(user_id), "CREDIT_DISBURSED", str(loan_id), f"Disbursed ₹{data.principal} travel credit")
    return {"message": f"Travel Credit of ₹{data.principal} disbursed to your wallet!", "monthly_emi": monthly_emi}

@app.get("/api/credit/installments")
def get_installments(authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    rows = conn.execute("SELECT id, loan_id, due_date, amount, status FROM emi_installments WHERE user_id=? ORDER BY id ASC", (user_id,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.post("/api/credit/installments/{inst_id}/pay")
def pay_installment(inst_id: int, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization)
    if not user_id:
        return {"error": "Unauthorized"}
    conn = db()
    inst = conn.execute("SELECT id, amount, status FROM emi_installments WHERE id=? AND user_id=?", (inst_id, user_id)).fetchone()
    if not inst or inst["status"] == "paid":
        conn.close()
        return {"error": "Installment not found or already paid"}

    amount = inst["amount"]
    wallet = conn.execute("SELECT balance FROM wallets WHERE user_id=?", (user_id,)).fetchone()
    if not wallet or wallet["balance"] < amount:
        conn.close()
        return {"error": f"Insufficient wallet balance! Required: ₹{amount}"}

    conn.execute("UPDATE wallets SET balance = balance - ?, updated_at=? WHERE user_id=?", (amount, datetime.utcnow().isoformat(), user_id))
    conn.execute("INSERT INTO wallet_transactions(user_id, type, amount, category, description, created_at) VALUES(?,?,?,?,?,?)",
                 (user_id, "debit", amount, "EMI", f"Paid Travel EMI Installment #{inst_id}", datetime.utcnow().isoformat()))
    conn.execute("UPDATE emi_installments SET status='paid', paid_at=? WHERE id=?", (datetime.utcnow().isoformat(), inst_id))
    conn.commit()
    conn.close()

    create_hash_log(str(user_id), "EMI_PAID", str(inst_id), f"Paid EMI installment of ₹{amount}")
    return {"message": "EMI Installment paid successfully!"}

@app.post("/api/safety/sos")
def trigger_sos(data: SOSRequest, authorization: str | None = Header(default=None)):
    user_id = current_user(authorization) or 1
    conn = db()
    cur = conn.execute("INSERT INTO sos_events(user_id, lat, lng, status, triggered_at) VALUES(?,?,?,?,?)",
                       (user_id, data.lat, data.lng, "open", datetime.utcnow().isoformat()))
    conn.commit()
    sos_id = cur.lastrowid
    conn.close()

    create_hash_log(str(user_id), "SOS_TRIGGERED", str(sos_id), f"Emergency SOS triggered at [{data.lat}, {data.lng}]. AccessGrant created.")
    return {
        "message": "🚨 EMERGENCY SOS BROADCAST SENT! Local PCR & Emergency Response Team Notified.",
        "sos_id": sos_id,
        "coordinates": [data.lat, data.lng],
        "access_grant": f"GRANT-SOS-2026-{sos_id}"
    }

@app.get("/api/audit/logs")
def get_audit_logs(authorization: str | None = Header(default=None)):
    conn = db()
    rows = conn.execute("SELECT id, actor_id, action, resource_id, reason, prev_hash, hash, created_at FROM audit_logs ORDER BY id DESC LIMIT 25").fetchall()
    conn.close()
    return {
        "transparency_notice": "Immutable SHA-256 Hash-Chained Audit Ledger",
        "logs": [dict(r) for r in rows]
    }
