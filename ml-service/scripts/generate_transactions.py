"""
Realistic Indian bank-statement generator (HDFC-style CSV) with planted anomalies.

    python scripts/generate_transactions.py                  # 6 months, ~1000 rows
    python scripts/generate_transactions.py --months 3 --seed 7 --out data/my.csv

Writes:
  <out>                     the statement (Date, Narration, Chq./Ref.No., Value Dt,
                            Withdrawal Amt., Deposit Amt., Closing Balance, Time)
  <out minus .csv>_answers.csv   the planted anomalies, so you can check what the model catches

Everything is synthetic. Names, handles and merchants are made up or generic brands.
"""
import argparse
import csv
import random
from datetime import date, datetime, timedelta
from pathlib import Path

MERCHANTS = {
    # narration, (min, max) amount in ₹, chance per day
    "food": [("UPI-SWIGGY-swiggy@icici-ORDER", (140, 720), 0.35), ("UPI-ZOMATO-zomato@hdfcbank-ORDER", (160, 680), 0.3),
             ("UPI-CHAI POINT-chaipoint@ybl", (20, 90), 0.7)],
    "groceries": [("UPI-ZEPTO MARKETPLACE-zepto@ybl", (90, 950), 0.2), ("UPI-BLINKIT-blinkit@hdfcbank", (80, 800), 0.15),
                  ("UPI-SRI LAKSHMI STORES-q4419@paytm", (20, 180), 1.2), ("UPI-BIGBASKET-bigbasket@axis", (600, 2400), 0.04)],
    "transport": [("UPI-UBER INDIA-uber@axisbank", (90, 460), 0.15), ("UPI-OLA-olacabs@ybl", (80, 420), 0.1),
                  ("UPI-RAPIDO-rapido@icici", (40, 160), 0.6), ("UPI-NAMMA METRO-bmrcl@sbi", (30, 60), 0.45),
                  ("UPI-INDIAN OIL PETROL PUMP-iocl@sbi", (500, 1500), 0.06)],
    "shopping": [("UPI-AMAZON PAY-amazon@apl", (299, 3999), 0.06), ("UPI-FLIPKART-flipkart@axisbank", (349, 4499), 0.04),
                 ("UPI-MYNTRA-myntra@icici", (499, 2999), 0.03)],
    "health": [("UPI-APOLLO PHARMACY-apollo@hdfcbank", (120, 1100), 0.05)],
    "entertainment": [("UPI-BOOKMYSHOW-bms@icici", (250, 900), 0.04)],
}
FRIENDS = ["ARJUN S-arjun.s@oksbi", "PRIYA M-priyam@okaxis", "KARTHIK R-karthik99@ybl", "SNEHA P-sneha.p@okicici"]


def money(x):
    return round(float(x), 2)


def gen(months=6, seed=42, end=date(2026, 11, 30)):
    rnd = random.Random(seed)
    start = (end.replace(day=1) - timedelta(days=1)).replace(day=1)
    for _ in range(months - 2):
        start = (start - timedelta(days=1)).replace(day=1)
    rows, answers = [], []

    def add(d, narr, amt, t=None, planted=None):
        t = t or f"{rnd.randint(8, 22):02d}:{rnd.randint(0, 59):02d}"
        rows.append({"date": d, "time": t, "narr": narr, "amt": money(amt)})
        if planted:
            answers.append({"date": d.strftime("%d/%m/%y"), "time": t, "narration": narr, "amount": money(amt), "why": planted})

    d = start
    while d <= end:
        dom = d.day
        mon = d.strftime("%b").upper()
        # ── recurring ──
        if dom == 1: add(d, f"NEFT CR-BEAU ROI TECHNOLOGIES-SALARY {mon}", 85000, "09:12")
        if dom == 3: add(d, "UPI-RAMESH KUMAR-rameshk@okhdfcbank-RENT", -18000, "10:05")
        if dom == 5: add(d, "ACH D- BAJAJ FINANCE LTD-EMI 4417", -4850, "06:00")
        if dom == 8: add(d, "ACH D- ACT FIBERNET-BROADBAND", -1059, "06:00")
        if dom == 10: add(d, "ACH D- ZERODHA COIN-SIP NIFTY50", -5000, "06:00")
        if dom == 12: add(d, "UPI-AIRTEL POSTPAID-airtel@icici", -599)
        if dom == 15: add(d, "BILLPAY-BESCOM ELECTRICITY", -rnd.randint(1150, 2450))
        if dom == 18: add(d, "SI-NETFLIX.COM", -649, "07:30")
        if dom == 20: add(d, "SI-SPOTIFY INDIA", -119, "07:30")
        if dom in (7, 22) and rnd.random() < 0.85: add(d, "ATW-ATM WDL-SBI ATM KORAMANGALA", -rnd.choice([2000, 3000, 5000]))
        if dom in (11, 26) and rnd.random() < 0.7: add(d, "UPI-RAZORPAY PAYOUT-razorpay@icici-FREELANCE", rnd.randint(8000, 25000), "15:40")
        # ── everyday spending ──
        for cat, items in MERCHANTS.items():
            for narr, (lo, hi), w in items:
                weekend = d.weekday() >= 5
                k = w * (1.35 if weekend and cat in ("food", "entertainment") else 1)
                while k > 0:
                    if rnd.random() < min(k, 1):
                        add(d, narr, -rnd.randint(lo, hi))
                    k -= 1
        if rnd.random() < 0.12:
            f = rnd.choice(FRIENDS)
            amt = rnd.choice([150, 200, 250, 400, 500, 750, 1000])
            add(d, f"UPI-{f}-SPLIT", amt if rnd.random() < 0.45 else -amt)
        d += timedelta(days=1)

    # ── planted anomalies (what a fraud / anomaly model should catch) ──
    def on(y, m, dd): return date(y, m, dd)
    last = end
    add(last - timedelta(days=1), "UPI-0XA3F91 WALLET-xa3f91@ybl", -99000, "02:14", "Large transfer to a never-seen payee at 2 AM (~11x usual transfer)")
    mid = start + timedelta(days=int((end - start).days * 0.75))
    add(mid, "UPI-AMAZON PAY-amazon@apl", -4299, "13:02", "Duplicate charge (same merchant, same amount, 1 minute apart)")
    add(mid, "UPI-AMAZON PAY-amazon@apl", -4299, "13:03", "Duplicate charge (same merchant, same amount, 1 minute apart)")
    burst = start + timedelta(days=int((end - start).days * 0.5))
    for i, a in enumerate([1, 2, 1, 5, 10]):
        add(burst, "PG-UNKNOWN MERCHANT VERIFY-pgverify@ybl", -a, f"03:{10 + i * 2:02d}", "Card-testing pattern: tiny charges in quick succession at night")
    add(start + timedelta(days=int((end - start).days * 0.3)), "POS-INTL-ALIEXPRESS SINGAPORE", -18450, "23:48", "Foreign merchant, first international spend on this account")
    add(start + timedelta(days=int((end - start).days * 0.62)), "IMPS-KAVYA ENTERPRISES-REF 88213", -45000, "11:20", "Large first-time IMPS payee")

    rows.sort(key=lambda r: (r["date"], r["time"]))
    bal = 120000.0
    out = []
    for i, r in enumerate(rows):
        bal = money(bal + r["amt"])
        out.append({
            "Date": r["date"].strftime("%d/%m/%y"),
            "Narration": r["narr"],
            "Chq./Ref.No.": f"{rnd.randint(10**11, 10**12 - 1)}",
            "Value Dt": r["date"].strftime("%d/%m/%y"),
            "Withdrawal Amt.": f"{-r['amt']:.2f}" if r["amt"] < 0 else "",
            "Deposit Amt.": f"{r['amt']:.2f}" if r["amt"] > 0 else "",
            "Closing Balance": f"{bal:.2f}",
            "Time": r["time"],
        })
    return out, answers


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--months", type=int, default=6)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", default=str(Path(__file__).resolve().parent.parent / "data" / "sample_statement_hdfc.csv"))
    a = ap.parse_args()
    rows, answers = gen(a.months, a.seed)
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader(); w.writerows(rows)
    ans = out.with_name(out.stem + "_answers.csv")
    with ans.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(answers[0].keys()))
        w.writeheader(); w.writerows(answers)
    print(f"{len(rows)} rows -> {out}\n{len(answers)} planted anomalies -> {ans}")


if __name__ == "__main__":
    main()
