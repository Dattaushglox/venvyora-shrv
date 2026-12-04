"""
Venvyora ML service (FastAPI). Express proxies /api/ml/<endpoint> → here.

Run:  uvicorn app.main:app --reload --port 8000
Docs: http://localhost:8000/docs   (auto-generated Swagger, great for testing and demoing)

Ready-made fintech models below work out of the box on any transaction list;
replace / extend once the problem statement is known.
"""
import io
from typing import List, Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import LinearRegression

app = FastAPI(title="Venvyora ML", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# ── schemas ────────────────────────────────────────────────
class Txn(BaseModel):
    id: Optional[str | int] = None
    date: str
    amount: float
    category: Optional[str] = None
    merchant: Optional[str] = None
    time: Optional[str] = None          # "HH:MM", optional
    payee: Optional[str] = None         # normalised counterparty, optional


class TxnBatch(BaseModel):
    transactions: List[Txn]


class ForecastReq(BaseModel):
    series: List[float]          # e.g. monthly spend
    horizon: int = 3


class RiskReq(BaseModel):
    monthly_income: float
    monthly_expenses: float
    existing_emi: float = 0
    credit_utilization: float = 0.3   # 0..1
    missed_payments_12m: int = 0
    account_age_months: int = 12


# ── endpoints ──────────────────────────────────────────────
@app.get("/health")
def health():
    return {"ok": True, "service": "ml", "features": LOADED_FEATURES}


@app.post("/anomaly")
def anomaly(req: TxnBatch):
    """
    Two layers, both explainable:
      1. Rules for patterns fraud teams actually look for (duplicates, card testing,
         international spend, large first-time payee, night-time large transfer).
      2. IsolationForest on amount / hour / payee familiarity for everything else.
    Each flagged row comes back with plain-language reasons.
    """
    df = pd.DataFrame([t.model_dump() for t in req.transactions])
    if len(df) < 5:
        raise HTTPException(400, "Need at least 5 transactions")
    df["payee"] = df["payee"].fillna(df["merchant"].fillna("").map(payee_of))
    df["dt"] = pd.to_datetime(df["date"] + " " + df["time"].fillna("12:00"), errors="coerce")
    df["hour"] = df["dt"].dt.hour.fillna(12)
    df["abs_amt"] = df["amount"].abs()
    debits = df[df["amount"] < 0]
    typical = float(debits["abs_amt"].median() or 1)
    payee_n = df.groupby("payee")["payee"].transform("count")
    payee_med = df.groupby("payee")["abs_amt"].transform("median")
    reasons = {i: [] for i in df.index}

    # ── rules ──
    d = df.sort_values("dt")
    for (p, a), g in d[d["amount"] < 0].groupby(["payee", "abs_amt"]):
        if len(g) > 1 and a >= 200:
            gaps = g["dt"].diff().dt.total_seconds().fillna(1e9)
            for i, gap in zip(g.index, gaps):
                if gap <= 600 or (g["dt"].shift(-1) - g["dt"]).dt.total_seconds().get(i, 1e9) <= 600:
                    reasons[i].append(f"Possible duplicate: same payee and ₹{a:,.0f} within 10 minutes")
    small = df[(df["amount"] < 0) & (df["abs_amt"] <= 10)]
    for (p, day), g in small.groupby(["payee", df["dt"].dt.date]):
        if len(g) >= 3:
            for i in g.index:
                reasons[i].append(f"Card-testing pattern: {len(g)} tiny charges to the same merchant in one day")
    for i, r in df.iterrows():
        m = (r["merchant"] or "").upper()
        if r["amount"] < 0 and ("INTL" in m or "FOREIGN" in m):
            reasons[i].append("International merchant")
        if r["amount"] < 0 and payee_n[i] == 1 and r["abs_amt"] >= 10 * typical and r["abs_amt"] >= 10000:
            reasons[i].append(f"First payment to this payee, {r['abs_amt'] / typical:.0f}× your median payment of ₹{typical:,.0f}")
        if r["amount"] < 0 and (r["hour"] < 5) and r["abs_amt"] >= 5 * typical:
            reasons[i].append(f"Large debit at {int(r['hour']):02d}:{r['dt'].minute:02d}, outside normal hours")

    # ── model ──
    X = pd.DataFrame({
        "log_amt": np.log1p(df["abs_amt"]),
        "is_debit": (df["amount"] < 0).astype(int),
        "night": ((df["hour"] < 6) | (df["hour"] >= 23)).astype(int),
        "familiar": np.log1p(payee_n),
        "vs_usual": np.log1p(df["abs_amt"] / payee_med.replace(0, 1)),
    })
    model = IsolationForest(contamination=0.02, random_state=42).fit(X)
    df["score"] = (-model.score_samples(X)).round(3)
    for i in df.index[model.predict(X) == -1]:
        if not reasons[i] and df.at[i, "amount"] < 0 and df.at[i, "abs_amt"] >= 3 * typical:
            reasons[i].append("Unusual for this account (amount, timing and payee together)")

    df["reasons"] = pd.Series(reasons)
    flagged = df[df["reasons"].map(len) > 0].sort_values("score", ascending=False)
    return {
        "typical_debit": round(typical, 2),
        "flagged": [
            {"id": r["id"], "date": r["date"], "time": r["time"], "amount": r["amount"], "merchant": r["merchant"],
             "payee": r["payee"], "score": float(r["score"]), "reasons": r["reasons"]}
            for _, r in flagged.iterrows()
        ],
        "scores": df[["id", "score"]].to_dict("records"),
    }


# ── categorisation (offline, no LLM needed) ─────────────────
RULES = [
    ("Salary", ["SALARY", "PAYROLL"]),
    ("Income", ["RAZORPAY PAYOUT", "FREELANCE", "NEFT CR", "IMPS CR", "INTEREST CR", "REFUND"]),
    ("Rent", ["RENT"]),
    ("EMI & Loans", ["EMI", "BAJAJ FINANCE", "LOAN"]),
    ("Investments", ["SIP", "ZERODHA", "GROWW", "MUTUAL FUND", "COIN"]),
    ("Bills & Utilities", ["BESCOM", "ELECTRICITY", "AIRTEL", "JIO", "FIBERNET", "BROADBAND", "BILLPAY", "POSTPAID", "GAS"]),
    ("Subscriptions", ["NETFLIX", "SPOTIFY", "PRIME", "HOTSTAR", "YOUTUBE"]),
    ("Food & Dining", ["SWIGGY", "ZOMATO", "CHAI", "CAFE", "RESTAURANT", "DOMINOS"]),
    ("Groceries", ["ZEPTO", "BLINKIT", "BIGBASKET", "STORES", "KIRANA", "DMART", "INSTAMART"]),
    ("Transport", ["UBER", "OLA", "RAPIDO", "METRO", "PETROL", "IOCL", "HPCL", "FASTAG", "IRCTC"]),
    ("Shopping", ["AMAZON", "FLIPKART", "MYNTRA", "AJIO", "NYKAA", "ALIEXPRESS"]),
    ("Health", ["PHARMACY", "APOLLO", "HOSPITAL", "1MG", "PRACTO"]),
    ("Entertainment", ["BOOKMYSHOW", "PVR", "INOX"]),
    ("Cash", ["ATM", "ATW", "CASH WDL"]),
    ("Transfers", ["UPI-", "IMPS", "NEFT", "SPLIT", "WALLET"]),
]


def payee_of(narration: str) -> str:
    """'UPI-SWIGGY-swiggy@icici-ORDER' -> 'SWIGGY'; 'ACH D- BAJAJ FINANCE LTD-EMI' -> 'BAJAJ FINANCE LTD'."""
    n = (narration or "").upper().replace("ACH D- ", "ACH D-")
    parts = [p.strip() for p in n.split("-") if p.strip()]
    if len(parts) >= 2 and parts[0] in ("UPI", "ACH D", "NEFT CR", "IMPS", "POS", "SI", "BILLPAY", "ATW", "PG"):
        return parts[1] if parts[0] != "POS" else "-".join(parts[1:3])
    return parts[0] if parts else ""


def categorize_one(narration: str, amount: float):
    n = (narration or "").upper()
    for cat, keys in RULES:
        for k in keys:
            if k in n:
                if cat in ("Salary", "Income") and amount < 0:
                    continue
                generic = cat == "Transfers"
                return cat, (0.55 if generic else 0.9)
    return ("Income" if amount > 0 else "Other"), 0.3


@app.post("/categorize")
def categorize(req: TxnBatch):
    """Rule-based categories with a confidence. Low-confidence rows are the ones to send to the LLM."""
    out = []
    for t in req.transactions:
        cat, conf = categorize_one(t.merchant or "", t.amount)
        out.append({"id": t.id, "category": cat, "confidence": conf, "payee": payee_of(t.merchant or "")})
    return {"items": out, "low_confidence": [o["id"] for o in out if o["confidence"] < 0.6]}


@app.post("/forecast")
def forecast(req: ForecastReq):
    """Simple linear trend + seasonality-free forecast. Swap for Prophet/XGBoost if needed."""
    y = np.array(req.series, dtype=float)
    if len(y) < 3:
        raise HTTPException(400, "Need at least 3 points")
    X = np.arange(len(y)).reshape(-1, 1)
    m = LinearRegression().fit(X, y)
    fut = np.arange(len(y), len(y) + req.horizon).reshape(-1, 1)
    pred = m.predict(fut)
    resid = np.std(y - m.predict(X))
    return {
        "forecast": [round(float(p), 2) for p in pred],
        "lower": [round(float(p - 1.96 * resid), 2) for p in pred],
        "upper": [round(float(p + 1.96 * resid), 2) for p in pred],
        "trend_per_period": round(float(m.coef_[0]), 2),
    }


@app.post("/risk-score")
def risk_score(r: RiskReq):
    """Explainable rule-based credit/financial-health score (300–900). Judges like explainability."""
    factors = []
    score = 650.0
    dti = (r.existing_emi / r.monthly_income) if r.monthly_income else 1
    savings_rate = (r.monthly_income - r.monthly_expenses - r.existing_emi) / max(r.monthly_income, 1)

    def add(name, delta, why):
        nonlocal score
        score += delta
        factors.append({"factor": name, "impact": round(delta), "reason": why})

    add("Debt-to-income", -300 * max(dti - 0.3, 0) + 40 * (dti < 0.3), f"EMI is {dti:.0%} of income")
    add("Savings rate", 250 * savings_rate, f"Saving {savings_rate:.0%} of income")
    add("Credit utilization", -200 * max(r.credit_utilization - 0.3, 0) + 30 * (r.credit_utilization <= 0.3), f"{r.credit_utilization:.0%} utilised")
    add("Missed payments", -45 * r.missed_payments_12m, f"{r.missed_payments_12m} missed in 12 months")
    add("Account age", min(r.account_age_months, 60) * 0.8, f"{r.account_age_months} months history")

    score = int(np.clip(score, 300, 900))
    band = "Excellent" if score >= 750 else "Good" if score >= 680 else "Fair" if score >= 600 else "Poor"
    return {"score": score, "band": band, "factors": sorted(factors, key=lambda f: f["impact"])}


@app.post("/summary")
def summary(req: TxnBatch):
    """Category totals + month-over-month — feed this to the LLM as grounded context."""
    df = pd.DataFrame([t.model_dump() for t in req.transactions])
    df["month"] = pd.to_datetime(df["date"], errors="coerce").dt.to_period("M").astype(str)
    debits = df[df["amount"] < 0].assign(spend=lambda d: -d["amount"])
    return {
        "income": float(df[df["amount"] > 0]["amount"].sum()),
        "spend": float(debits["spend"].sum()),
        "by_category": debits.groupby(debits["category"].fillna("Other"))["spend"].sum().round(2).to_dict(),
        "by_month": debits.groupby("month")["spend"].sum().round(2).to_dict(),
    }


@app.post("/parse-csv")
async def parse_csv(file: UploadFile = File(...)):
    """Upload a bank-statement CSV → normalised transactions. Adjust column mapping per bank."""
    raw = await file.read()
    df = pd.read_csv(io.BytesIO(raw))
    cols = {c.lower().strip(): c for c in df.columns}
    pick = lambda *names: next((cols[n] for n in names if n in cols), None)  # noqa: E731
    date_c, amt_c = pick("date", "txn date", "transaction date", "value date"), pick("amount", "amt")
    desc_c = pick("description", "narration", "merchant", "particulars")
    debit_c, credit_c = pick("debit", "withdrawal amt.", "withdrawal"), pick("credit", "deposit amt.", "deposit")
    if not date_c:
        raise HTTPException(400, f"Couldn't find a date column in {list(df.columns)}")
    if amt_c:
        amount = pd.to_numeric(df[amt_c], errors="coerce")
    else:
        amount = pd.to_numeric(df.get(credit_c, 0), errors="coerce").fillna(0) - pd.to_numeric(df.get(debit_c, 0), errors="coerce").fillna(0)
    time_c = pick("time", "txn time")
    out = pd.DataFrame({
        "date": pd.to_datetime(df[date_c], errors="coerce", dayfirst=True).dt.strftime("%Y-%m-%d"),
        "time": df[time_c].astype(str) if time_c else None,
        "amount": amount,
        "merchant": df[desc_c] if desc_c else None,
    }).dropna(subset=["date", "amount"])
    out = out[out["amount"] != 0]
    out["payee"] = out["merchant"].fillna("").map(payee_of)
    out.insert(0, "id", range(1, len(out) + 1))
    out = out.astype(object).where(pd.notna(out), None)
    return {"count": len(out), "transactions": out.to_dict("records")}


# ── feature modules: app/features/<name>.py with `router` → mounted at /<name> ──
import importlib  # noqa: E402
import pkgutil  # noqa: E402

from . import features as _features  # noqa: E402

LOADED_FEATURES = []
for _m in pkgutil.iter_modules(_features.__path__):
    if _m.name.startswith("_"):
        continue
    _mod = importlib.import_module(f"app.features.{_m.name}")
    if hasattr(_mod, "router"):
        app.include_router(_mod.router, prefix=f"/{_m.name}", tags=[_m.name])
        LOADED_FEATURES.append(_m.name)
