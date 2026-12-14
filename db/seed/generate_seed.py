"""Generate db/initdb/02_seed.sql.

The seed is synthetic. The core rows come from the IT214 coursework data set;
the script extends it with eight quarters of company results and fifteen
trading sessions of prices, so the running-total and price-change analytics
have a real series to work on. A fixed RNG seed keeps the output identical on
every run, so the generated SQL can be committed and reviewed like code.

Usage:  python3 db/seed/generate_seed.py > db/initdb/02_seed.sql
"""

from __future__ import annotations

import random
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

RNG = random.Random(214)

# bcrypt hash of the shared demo password "demo123" (cost 10).
DEMO_PASSWORD_HASH = "$2b$10$cGVWzx3Y3KbD7dABbc8/4u9FJwyyuuC61eEewCLQ87g5UVd9HLKf6"


def money(value: Decimal | float) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def sql(value: object) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, Decimal)):
        return str(value)
    if isinstance(value, date):
        return f"'{value.isoformat()}'"
    return "'" + str(value).replace("'", "''") + "'"


def insert(table: str, columns: list[str], rows: list[tuple]) -> str:
    values = ",\n".join("    (" + ", ".join(sql(v) for v in row) + ")" for row in rows)
    return f"INSERT INTO {table} ({', '.join(columns)}) VALUES\n{values};\n"


# --------------------------------------------------------------------------
# People
# --------------------------------------------------------------------------
USERS = [
    ("U001", "Rahul", "Sharma", "Client"),
    ("U002", "Priya", "Desai", "Client"),
    ("U003", "Vikram", "Singh", "Client"),
    ("U004", "Neha", "Gupta", "Client"),
    ("U005", "Rohan", "Joshi", "Client"),
    ("U006", "Kavita", "Menon", "Client"),
    ("U007", "Siddharth", "Rao", "Client"),
    ("U008", "Ananya", "Verma", "Client"),
    ("U009", "Aditya", "Chopra", "Client"),
    ("U010", "Meera", "Reddy", "Client"),
    ("U011", "Amit", "Patel", "Advisor"),
    ("U012", "Sneha", "Iyer", "Advisor"),
    ("U013", "Arjun", "Nair", "Advisor"),
    ("U014", "Kiran", "Shah", "Advisor"),
    ("U015", "Nisha", "Kapoor", "Advisor"),
]
SECOND_EMAIL = {"U001": "rahul.work@finfolio.example", "U004": "neha.personal@finfolio.example"}
SECOND_PHONE = {"U003": "+1-202-555-0199"}

COMPANIES = [
    ("C001", "Tata Consultancy Services", "Banyan Park", "Mumbai", "400060", ["IT"]),
    ("C002", "Reliance Industries", "Maker Chambers", "Mumbai", "400021", ["Energy", "Retail"]),
    ("C003", "HDFC Bank", "Senapati Bapat Marg", "Mumbai", "400013", ["Banking"]),
    ("C004", "Infosys Limited", "Electronics City", "Bengaluru", "560100", ["IT"]),
    ("C005", "ITC Limited", "Virginia House", "Kolkata", "700071", ["FMCG"]),
    ("C006", "Larsen & Toubro", "L&T House", "Mumbai", "400001", ["Construction"]),
    ("C007", "State Bank of India", "Madame Cama Road", "Mumbai", "400021", ["Banking"]),
    ("C008", "Bharti Airtel", "Nelson Mandela Road", "New Delhi", "110070", ["Telecom"]),
    ("C009", "Wipro Limited", "Doddakannelli", "Bengaluru", "560035", ["IT"]),
    ("C010", "Asian Paints", "Santacruz East", "Mumbai", "400055", ["Consumer Goods"]),
    ("C011", "Maruti Suzuki", "Nelson Mandela Road", "New Delhi", "110070", ["Automotive"]),
    ("C012", "Sun Pharma", "Goregaon East", "Mumbai", "400063", ["Pharmaceuticals"]),
    ("C013", "Titan Company", "Integrity Campus", "Bengaluru", "560100", ["Consumer Goods"]),
    ("C014", "Bajaj Finance", "Akurdi", "Pune", "411035", ["Financial Services"]),
    ("C015", "Adani Ports", "Navrangpura", "Ahmedabad", "380009", ["Infrastructure"]),
]

# Latest quarter (Q4 FY26), as in the coursework data. Figures in INR crore.
LATEST_RESULTS = {
    "C001": ("60000.50", "12000.75", "32.40"), "C002": ("230000.00", "19000.00", "28.50"),
    "C003": ("45000.00", "11000.25", "19.80"), "C004": ("38000.00", "6500.50", "15.60"),
    "C005": ("17000.25", "5000.00", "12.10"), "C006": ("50000.00", "4000.50", "22.30"),
    "C007": ("85000.00", "14000.00", "16.50"), "C008": ("35000.50", "3000.25", "8.40"),
    "C009": ("22000.00", "2800.00", "5.20"), "C010": ("8500.75", "1200.50", "14.10"),
    "C011": ("32000.00", "3100.00", "10.50"), "C012": ("11500.00", "2200.00", "9.20"),
    "C013": ("9500.00", "1050.00", "11.80"), "C014": ("12500.00", "3400.00", "55.40"),
    "C015": ("6500.00", "1800.00", "8.90"),
}
QUARTERS = [date(2024, 6, 30), date(2024, 9, 30), date(2024, 12, 31), date(2025, 3, 31),
            date(2025, 6, 30), date(2025, 9, 30), date(2025, 12, 31), date(2026, 3, 31)]

SECURITIES = [  # security_id, company_id, ticker, name, exchange, first close-day OHLCV
    ("SEC01", "C001", "TCS", "TCS Equity", "NSE", ("3900.00", "3950.50", "3880.00", "3925.00", 1500400)),
    ("SEC02", "C002", "RELIANCE", "Reliance Equity", "NSE", ("2850.00", "2890.00", "2830.00", "2875.50", 4500000)),
    ("SEC03", "C003", "HDFCBANK", "HDFC Bank Equity", "NSE", ("1450.00", "1465.00", "1440.00", "1460.00", 8500000)),
    ("SEC04", "C004", "INFY", "Infosys Equity", "BSE", ("1600.00", "1620.00", "1590.00", "1610.50", 3200000)),
    ("SEC05", "C005", "ITC", "ITC Equity", "NSE", ("420.00", "430.00", "418.00", "428.50", 12000000)),
    ("SEC06", "C006", "LT", "L&T Equity", "BSE", ("3400.00", "3450.00", "3380.00", "3420.00", 2100000)),
    ("SEC07", "C007", "SBIN", "SBI Equity", "NSE", ("740.00", "755.00", "735.00", "750.00", 15000000)),
    ("SEC08", "C008", "BHARTIARTL", "Airtel Equity", "NSE", ("1050.00", "1080.00", "1045.00", "1075.00", 6000000)),
    ("SEC09", "C009", "WIPRO", "Wipro Equity", "BSE", ("450.00", "460.00", "445.00", "455.00", 3100000)),
    ("SEC10", "C010", "ASIANPAINT", "Asian Paints Equity", "NSE", ("2800.00", "2850.00", "2780.00", "2820.00", 1800000)),
    ("SEC11", "C011", "MARUTI", "Maruti Suzuki Equity", "NSE", ("9800.00", "9950.00", "9750.00", "9900.00", 500000)),
    ("SEC12", "C012", "SUNPHARMA", "Sun Pharma Equity", "NSE", ("1250.00", "1270.00", "1240.00", "1260.00", 4200000)),
    ("SEC13", "C013", "TITAN", "Titan Equity", "BSE", ("3600.00", "3650.00", "3580.00", "3630.00", 1100000)),
    ("SEC14", "C014", "BAJFINANCE", "Bajaj Finance Equity", "NSE", ("7100.00", "7200.00", "7050.00", "7150.00", 800000)),
    ("SEC15", "C015", "ADANIPORTS", "Adani Ports Equity", "NSE", ("1150.00", "1180.00", "1140.00", "1170.00", 5500000)),
]


def trading_days(start: date, count: int) -> list[date]:
    days, current = [], start
    while len(days) < count:
        if current.weekday() < 5:
            days.append(current)
        current += timedelta(days=1)
    return days


SESSIONS = trading_days(date(2026, 4, 1), 15)

# Fictional analysts and firms (the coursework used real fund managers' names;
# attributing made-up ratings to real people is not acceptable in a public repo).
ANALYSTS = [
    ("A001", "Aarav Nair", "Northbridge Research"), ("A002", "Isha Kulkarni", "Northbridge Research"),
    ("A003", "Dev Malhotra", "Harbourline Capital"), ("A004", "Tara Bose", "Harbourline Capital"),
    ("A005", "Kabir Sethi", "Meridian Equity"), ("A006", "Leela Pillai", "Meridian Equity"),
    ("A007", "Omar Siddiqui", "Sandstone Advisors"), ("A008", "Riya Chatterjee", "Sandstone Advisors"),
    ("A009", "Vivek Ranganathan", "Kestrel Securities"), ("A010", "Zoya Mirza", "Kestrel Securities"),
    ("A011", "Harsh Vardhan", "Lotus Street Partners"), ("A012", "Mira Fernandes", "Lotus Street Partners"),
    ("A013", "Nikhil Bajaj", "Bluewater Analytics"), ("A014", "Pooja Hegde", "Bluewater Analytics"),
    ("A015", "Sameer Kohli", "Indus Valley Research"),
]
REPORTS = [
    ("A001", "SEC01", 0, "Buy", "4200.00"), ("A002", "SEC02", 0, "Hold", "2950.00"),
    ("A003", "SEC03", 1, "Buy", "1650.00"), ("A004", "SEC04", 1, "Sell", "1450.00"),
    ("A005", "SEC05", 2, "Buy", "500.00"), ("A006", "SEC06", 2, "Hold", "3600.00"),
    ("A007", "SEC07", 3, "Buy", "850.00"), ("A008", "SEC08", 3, "Hold", "1250.00"),
    ("A009", "SEC09", 4, "Sell", "420.00"), ("A010", "SEC10", 4, "Buy", "3200.00"),
    ("A011", "SEC11", 5, "Buy", "10500.00"), ("A012", "SEC12", 5, "Hold", "1300.00"),
    ("A013", "SEC13", 6, "Buy", "4000.00"), ("A014", "SEC14", 6, "Buy", "8000.00"),
    ("A015", "SEC15", 7, "Hold", "1200.00"),
]

ACCOUNTS = [
    ("ACC01", "U001", "Trading", "150000.00", "2025-01-10"), ("ACC02", "U001", "Savings", "500000.00", "2025-01-15"),
    ("ACC03", "U002", "Investment", "850000.00", "2024-06-22"), ("ACC04", "U003", "Trading", "75000.00", "2025-11-05"),
    ("ACC05", "U004", "Savings", "1200000.00", "2023-03-12"), ("ACC06", "U004", "Trading", "400000.00", "2023-04-01"),
    ("ACC07", "U005", "Investment", "95000.00", "2026-01-20"), ("ACC08", "U006", "Trading", "320000.00", "2025-08-18"),
    ("ACC09", "U007", "Trading", "60000.00", "2022-12-10"), ("ACC10", "U008", "Investment", "1500000.00", "2021-09-09"),
    ("ACC11", "U009", "Trading", "450000.00", "2025-05-05"), ("ACC12", "U010", "Savings", "800000.00", "2024-08-14"),
    ("ACC13", "U002", "Trading", "120000.00", "2026-02-11"), ("ACC14", "U005", "Trading", "300000.00", "2026-03-01"),
    ("ACC15", "U007", "Investment", "250000.00", "2024-11-20"),
]
FIXED_DEPOSITS = [
    ("FD01", "U001", "100000.00", "6.50", "2025-01-10", "2026-01-10", "Matured"),
    ("FD02", "U002", "250000.00", "7.00", "2026-02-15", "2028-02-15", "Active"),
    ("FD03", "U003", "50000.00", "5.50", "2024-06-01", "2025-06-01", "Matured"),
    ("FD04", "U004", "500000.00", "7.25", "2025-10-20", "2030-10-20", "Active"),
    ("FD05", "U005", "75000.00", "6.00", "2026-01-05", "2027-01-05", "Active"),
    ("FD06", "U006", "150000.00", "6.75", "2023-12-01", "2026-12-01", "Active"),
    ("FD07", "U007", "300000.00", "7.50", "2025-05-15", "2028-05-15", "Active"),
    ("FD08", "U008", "200000.00", "6.25", "2024-08-10", "2025-08-10", "Matured"),
    ("FD09", "U009", "1000000.00", "8.00", "2026-03-01", "2031-03-01", "Active"),
    ("FD10", "U010", "400000.00", "6.80", "2025-11-11", "2026-11-11", "Active"),
    ("FD11", "U011", "80000.00", "5.75", "2024-02-20", "2025-02-20", "Matured"),
    ("FD12", "U012", "600000.00", "7.10", "2025-09-05", "2027-09-05", "Active"),
    ("FD13", "U013", "120000.00", "6.00", "2026-04-01", "2027-04-01", "Active"),
    ("FD14", "U014", "95000.00", "6.40", "2025-07-22", "2028-07-22", "Active"),
    ("FD15", "U015", "350000.00", "7.00", "2026-02-18", "2029-02-18", "Active"),
]
# Inserted in time order; the ledger trigger applies each one to the opening
# balance above. Timestamps are India Standard Time.
TRANSACTIONS = [
    ("TXN11", "ACC08", "FD06", "Withdrawal", "150000.00", "2023-12-01 14:00:00", "Fund fixed deposit FD06"),
    ("TXN08", "ACC04", "FD03", "Withdrawal", "50000.00", "2024-06-01 09:50:00", "Fund fixed deposit FD03"),
    ("TXN12", "ACC10", "FD08", "Withdrawal", "200000.00", "2024-08-10 09:30:00", "Fund fixed deposit FD08"),
    ("TXN06", "ACC01", "FD01", "Withdrawal", "100000.00", "2025-01-10 10:00:00", "Fund fixed deposit FD01"),
    ("TXN14", "ACC04", "FD03", "Deposit", "52750.00", "2025-06-01 09:50:00", "FD03 maturity payout"),
    ("TXN15", "ACC10", "FD08", "Deposit", "212500.00", "2025-08-10 09:30:00", "FD08 maturity payout"),
    ("TXN09", "ACC05", "FD04", "Withdrawal", "500000.00", "2025-10-20 15:55:00", "Fund fixed deposit FD04"),
    ("TXN10", "ACC07", "FD05", "Withdrawal", "75000.00", "2026-01-05 12:00:00", "Fund fixed deposit FD05"),
    ("TXN13", "ACC01", "FD01", "Deposit", "106500.00", "2026-01-10 10:00:00", "FD01 maturity payout"),
    ("TXN07", "ACC03", "FD02", "Withdrawal", "250000.00", "2026-02-15 14:30:00", "Fund fixed deposit FD02"),
    ("TXN01", "ACC01", None, "Deposit", "50000.00", "2026-04-01 09:15:00", "Salary credit"),
    ("TXN02", "ACC03", None, "Deposit", "200000.00", "2026-04-03 11:00:00", "Bonus credit"),
    ("TXN03", "ACC07", None, "Deposit", "30000.00", "2026-04-09 10:05:00", "Transfer in"),
    ("TXN05", "ACC09", None, "Deposit", "45000.00", "2026-04-12 09:30:00", "Transfer in"),
    ("TXN04", "ACC12", None, "Withdrawal", "12000.00", "2026-04-14 10:20:00", "Card bill payment"),
]
LOANS = [
    ("L001", "U001", "500000.00", "10.50", "Active"), ("L002", "U002", "1200000.00", "9.75", "Active"),
    ("L003", "U003", "300000.00", "11.00", "Closed"), ("L004", "U004", "2500000.00", "8.50", "Active"),
    ("L005", "U005", "150000.00", "12.00", "Active"), ("L006", "U006", "800000.00", "10.00", "Defaulted"),
    ("L007", "U007", "400000.00", "9.50", "Active"), ("L008", "U008", "650000.00", "11.25", "Closed"),
    ("L009", "U009", "1000000.00", "8.75", "Active"), ("L010", "U010", "250000.00", "10.25", "Active"),
    ("L011", "U001", "150000.00", "12.50", "Active"), ("L012", "U004", "50000.00", "13.00", "Closed"),
    ("L013", "U005", "900000.00", "9.00", "Active"), ("L014", "U008", "350000.00", "10.75", "Active"),
    ("L015", "U002", "750000.00", "9.50", "Defaulted"),
]
PORTFOLIOS = [
    ("PORT01", "U001", "Rahul Tech Holdings", "2025-01-12"), ("PORT02", "U001", "Rahul Bluechip", "2025-02-01"),
    ("PORT03", "U002", "Priya Long Term", "2024-06-25"), ("PORT04", "U003", "Vikram Swing Trades", "2025-11-10"),
    ("PORT05", "U004", "Neha Retirement", "2023-03-15"), ("PORT06", "U005", "Rohan High Risk", "2026-01-25"),
    ("PORT07", "U006", "Kavita Value Fund", "2025-08-20"), ("PORT08", "U007", "Siddharth Growth", "2023-01-10"),
    ("PORT09", "U008", "Ananya Secure Bonds", "2021-10-01"), ("PORT10", "U009", "Aditya Auto Sector", "2025-06-15"),
    ("PORT11", "U010", "Meera Pharma Focus", "2024-09-10"), ("PORT12", "U002", "Priya Div Yield", "2026-02-15"),
    ("PORT13", "U004", "Neha Trading", "2023-05-18"), ("PORT14", "U006", "Kavita Tech", "2025-10-22"),
    ("PORT15", "U008", "Ananya Aggressive", "2022-01-11"),
]
HOLDINGS = [
    ("PORT01", "SEC01", 50, "3800.00"), ("PORT01", "SEC04", 100, "1550.00"), ("PORT01", "SEC10", 100, "2750.00"),
    ("PORT02", "SEC02", 200, "2700.50"), ("PORT03", "SEC03", 500, "1400.00"), ("PORT03", "SEC05", 1000, "400.00"),
    ("PORT04", "SEC06", 40, "3450.00"), ("PORT05", "SEC07", 300, "720.50"), ("PORT06", "SEC08", 150, "1150.00"),
    ("PORT07", "SEC01", 40, "3900.00"), ("PORT08", "SEC04", 80, "1600.00"), ("PORT09", "SEC09", 500, "1000.00"),
    ("PORT10", "SEC11", 25, "9500.00"), ("PORT11", "SEC12", 400, "1200.00"), ("PORT12", "SEC13", 60, "3500.00"),
    ("PORT13", "SEC14", 15, "6800.00"), ("PORT14", "SEC15", 800, "1100.00"), ("PORT15", "SEC02", 120, "2600.00"),
]
# order_id, account, security, side, type, quantity, limit_price, status, placed_at
ORDERS = [
    ("ORD01", "ACC01", "SEC01", "Buy", "Market", 10, None, "Executed", "2026-04-01 10:15:00"),
    ("ORD02", "ACC01", "SEC02", "Buy", "Limit", 25, "2800.00", "Pending", "2026-04-01 12:00:00"),
    ("ORD03", "ACC03", "SEC03", "Buy", "Market", 100, None, "Executed", "2026-04-01 11:30:00"),
    ("ORD04", "ACC04", "SEC04", "Buy", "Limit", 40, "1500.00", "Pending", "2026-04-02 09:20:00"),
    ("ORD05", "ACC06", "SEC05", "Buy", "Market", 500, None, "Executed", "2026-04-02 09:45:00"),
    ("ORD06", "ACC08", "SEC06", "Buy", "Limit", 10, "3500.00", "Pending", "2026-04-02 10:05:00"),
    ("ORD07", "ACC09", "SEC07", "Buy", "Market", 50, None, "Executed", "2026-04-02 13:20:00"),
    ("ORD08", "ACC10", "SEC08", "Buy", "Limit", 30, "1100.00", "Pending", "2026-04-03 10:40:00"),
    ("ORD09", "ACC11", "SEC09", "Buy", "Market", 200, None, "Executed", "2026-04-03 14:10:00"),
    ("ORD10", "ACC13", "SEC10", "Buy", "Limit", 15, "2800.00", "Pending", "2026-04-06 09:30:00"),
    ("ORD11", "ACC14", "SEC11", "Buy", "Market", 5, None, "Executed", "2026-04-06 10:00:00"),
    ("ORD12", "ACC15", "SEC12", "Buy", "Limit", 50, "1200.00", "Pending", "2026-04-06 10:30:00"),
    ("ORD13", "ACC01", "SEC13", "Buy", "Market", 20, None, "Executed", "2026-04-06 11:15:00"),
    ("ORD14", "ACC03", "SEC14", "Buy", "Limit", 5, "7000.00", "Pending", "2026-04-07 09:15:00"),
    ("ORD15", "ACC04", "SEC15", "Buy", "Market", 300, None, "Executed", "2026-04-07 09:30:00"),
    ("ORD16", "ACC06", "SEC01", "Sell", "Limit", 20, "3800.00", "Pending", "2026-04-07 11:00:00"),
    ("ORD17", "ACC08", "SEC02", "Buy", "Market", 150, None, "Executed", "2026-04-07 14:45:00"),
]
EXECUTIONS = [
    ("TRD01", "ORD01", "3927.50", 10, "2026-04-01 10:15:22"), ("TRD02", "ORD03", "1462.00", 100, "2026-04-01 11:30:45"),
    ("TRD03", "ORD05", "429.00", 500, "2026-04-02 09:45:10"), ("TRD04", "ORD07", "751.25", 50, "2026-04-02 13:20:05"),
    ("TRD05", "ORD09", "456.00", 200, "2026-04-03 14:10:30"), ("TRD06", "ORD11", "9915.00", 5, "2026-04-06 10:00:00"),
    ("TRD07", "ORD13", "3635.00", 20, "2026-04-06 11:15:00"), ("TRD08", "ORD15", "1172.50", 300, "2026-04-07 09:30:00"),
    ("TRD09", "ORD17", "2878.00", 150, "2026-04-07 14:45:00"),
]
WATCHLIST = [
    ("U001", "SEC08", "2026-03-01"), ("U001", "SEC09", "2026-03-15"), ("U002", "SEC01", "2025-11-20"),
    ("U003", "SEC02", "2026-01-10"), ("U004", "SEC05", "2024-05-18"), ("U005", "SEC06", "2026-02-28"),
    ("U006", "SEC03", "2025-09-09"), ("U007", "SEC10", "2026-03-25"), ("U008", "SEC04", "2025-12-12"),
    ("U009", "SEC11", "2026-04-01"), ("U010", "SEC12", "2026-04-02"), ("U001", "SEC13", "2026-04-05"),
    ("U002", "SEC14", "2026-04-06"), ("U003", "SEC15", "2026-04-07"), ("U004", "SEC07", "2026-04-08"),
    ("U005", "SEC01", "2026-04-09"),
]
ASSIGNMENTS = [
    ("U011", "U001", "2025-01-05"), ("U011", "U002", "2024-06-15"), ("U011", "U003", "2025-10-20"),
    ("U012", "U004", "2023-03-01"), ("U012", "U005", "2026-01-10"), ("U013", "U006", "2025-08-05"),
    ("U013", "U007", "2025-12-01"), ("U014", "U008", "2026-02-15"), ("U014", "U009", "2026-04-01"),
    ("U015", "U010", "2026-03-15"), ("U011", "U004", "2026-01-20"), ("U012", "U001", "2025-11-11"),
    ("U013", "U008", "2024-05-22"), ("U014", "U002", "2025-09-30"), ("U015", "U005", "2026-02-28"),
]
REVIEWS = [
    ("REV01", "U011", "U001", 5), ("REV02", "U011", "U002", 4), ("REV03", "U011", "U003", 5),
    ("REV04", "U012", "U004", 3), ("REV05", "U012", "U005", 4), ("REV06", "U013", "U006", 5),
    ("REV07", "U013", "U007", 4), ("REV08", "U014", "U008", 5), ("REV09", "U014", "U009", 4),
    ("REV10", "U015", "U010", 3), ("REV11", "U011", "U004", 5), ("REV12", "U012", "U001", 4),
    ("REV13", "U013", "U008", 2), ("REV14", "U014", "U002", 5), ("REV15", "U015", "U005", 4),
]


def financial_results() -> list[tuple]:
    rows = []
    for company_id, (rev, profit, eps) in LATEST_RESULTS.items():
        revenue, net_profit, eps_value = Decimal(rev), Decimal(profit), Decimal(eps)
        series = [(QUARTERS[-1], revenue, net_profit, eps_value)]
        # Walk backwards: each earlier quarter is 1-6% smaller, margins wobble.
        for quarter in reversed(QUARTERS[:-1]):
            growth = Decimal(str(1 + RNG.uniform(0.01, 0.06)))
            margin_noise = Decimal(str(RNG.uniform(0.93, 1.06)))
            revenue = money(revenue / growth)
            new_profit = money(net_profit / growth * margin_noise)
            eps_value = money(eps_value * new_profit / net_profit)
            net_profit = new_profit
            series.append((quarter, revenue, net_profit, eps_value))
        rows.extend((company_id, q, r, p, e) for q, r, p, e in reversed(series))
    return rows


def market_prices() -> list[tuple]:
    rows = []
    for security_id, *_rest, (o, h, low, c, volume) in SECURITIES:
        rows.append((security_id, SESSIONS[0], Decimal(o), Decimal(h), Decimal(low), Decimal(c), volume))
        previous_close = Decimal(c)
        for session in SESSIONS[1:]:
            open_price = money(previous_close * Decimal(str(1 + RNG.uniform(-0.006, 0.006))))
            close_price = money(open_price * Decimal(str(1 + RNG.gauss(0.0008, 0.012))))
            high = money(max(open_price, close_price) * Decimal(str(1 + RNG.uniform(0.001, 0.009))))
            low_price = money(min(open_price, close_price) * Decimal(str(1 - RNG.uniform(0.001, 0.009))))
            traded = int(volume * RNG.uniform(0.7, 1.3))
            rows.append((security_id, session, open_price, high, low_price, close_price, traded))
            previous_close = close_price
    return rows


def main() -> None:
    out = [
        "-- GENERATED by db/seed/generate_seed.py. Do not edit by hand.\n",
        "-- Synthetic demo data. Every demo login uses the password: demo123\n\n",
        "BEGIN;\n",
        "SET LOCAL TIME ZONE 'Asia/Kolkata';\n\n",
    ]
    out.append(insert("app_user", ["user_id", "first_name", "last_name", "role", "password_hash"],
                      [(uid, f, l, role, DEMO_PASSWORD_HASH) for uid, f, l, role in USERS]))
    emails = []
    for uid, first, last, _ in USERS:
        emails.append((uid, f"{first}.{last}@finfolio.example".lower()))
        if uid in SECOND_EMAIL:
            emails.append((uid, SECOND_EMAIL[uid]))
    out.append(insert("user_email", ["user_id", "email"], emails))
    phones = []
    for index, (uid, *_rest) in enumerate(USERS):
        phones.append((uid, f"+1-202-555-01{index:02d}"))
        if uid in SECOND_PHONE:
            phones.append((uid, SECOND_PHONE[uid]))
    out.append(insert("user_phone", ["user_id", "phone_number"], phones))
    out.append(insert("advisory_assignment", ["advisor_id", "client_id", "assigned_on"],
                      [(a, c, date.fromisoformat(d)) for a, c, d in ASSIGNMENTS]))
    out.append(insert("advisor_review", ["review_id", "advisor_id", "client_id", "rating", "reviewed_at"],
                      [(r, a, c, rating, f"2026-04-{10 + i:02d} 18:00:00") for i, (r, a, c, rating) in enumerate(REVIEWS)]))
    out.append(insert("company", ["company_id", "company_name", "street", "city", "zip"],
                      [row[:5] for row in COMPANIES]))
    out.append(insert("company_sector", ["company_id", "sector", "is_primary"],
                      [(cid, sector, i == 0) for cid, *_r, sectors in COMPANIES for i, sector in enumerate(sectors)]))
    out.append(insert("security", ["security_id", "company_id", "ticker_symbol", "name", "security_type", "exchange"],
                      [(sid, cid, t, n, "Stock", ex) for sid, cid, t, n, ex, _ in SECURITIES]))
    out.append(insert("market_price", ["security_id", "trade_date", "open_price", "high_price", "low_price",
                                       "close_price", "volume"], market_prices()))
    out.append(insert("financial_result", ["company_id", "quarter_end_date", "revenue", "net_profit", "eps"],
                      financial_results()))
    out.append(insert("analyst", ["analyst_id", "analyst_name", "firm_name"], ANALYSTS))
    out.append(insert("analyst_report", ["analyst_id", "security_id", "report_date", "rating", "target_price"],
                      [(a, s, SESSIONS[d], r, Decimal(t)) for a, s, d, r, t in REPORTS]))
    out.append(insert("account", ["account_id", "user_id", "account_type", "balance", "opened_on"],
                      [(a, u, t, Decimal(b), date.fromisoformat(d)) for a, u, t, b, d in ACCOUNTS]))
    out.append(insert("fixed_deposit", ["fd_id", "user_id", "principal", "interest_rate", "start_date",
                                        "maturity_date", "status"],
                      [(f, u, Decimal(p), Decimal(r), date.fromisoformat(s), date.fromisoformat(m), st)
                       for f, u, p, r, s, m, st in FIXED_DEPOSITS]))
    out.append("-- Opening balances above; the ledger trigger applies each entry below.\n")
    out.append(insert("cash_transaction", ["transaction_id", "account_id", "fd_id", "txn_type", "amount",
                                           "created_at", "description"],
                      [(t, a, f, ty, Decimal(am), ts, d) for t, a, f, ty, am, ts, d in TRANSACTIONS]))
    out.append(insert("loan", ["loan_id", "user_id", "principal", "interest_rate", "status"],
                      [(l, u, Decimal(p), Decimal(r), s) for l, u, p, r, s in LOANS]))
    out.append(insert("portfolio", ["portfolio_id", "user_id", "portfolio_name", "created_on"],
                      [(p, u, n, date.fromisoformat(d)) for p, u, n, d in PORTFOLIOS]))
    out.append(insert("portfolio_holding", ["portfolio_id", "security_id", "quantity_owned", "average_buy_price"],
                      [(p, s, q, Decimal(a)) for p, s, q, a in HOLDINGS]))
    out.append(insert("trade_order", ["order_id", "account_id", "security_id", "side", "order_type", "quantity",
                                      "limit_price", "status", "placed_at"],
                      [(o, a, s, sd, ty, q, Decimal(lp) if lp else None, st, ts)
                       for o, a, s, sd, ty, q, lp, st, ts in ORDERS]))
    out.append(insert("trade_execution", ["execution_id", "order_id", "executed_price", "quantity", "executed_at"],
                      [(e, o, Decimal(p), q, ts) for e, o, p, q, ts in EXECUTIONS]))
    out.append(insert("watchlist", ["user_id", "security_id", "added_on"],
                      [(u, s, date.fromisoformat(d)) for u, s, d in WATCHLIST]))
    out.append("\nCOMMIT;\n")
    print("\n".join(out), end="")


if __name__ == "__main__":
    main()
