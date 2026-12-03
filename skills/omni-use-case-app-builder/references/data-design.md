# Synthetic data design

Goal: a small star schema that looks like a real business, answers the use case's questions with interesting (not flat) results, and uploads cleanly into Omni.

## Contents
- Shape and size
- Column and file conventions
- Making the data look real
- Names and privacy
- Generator skeleton
- Example schema

## Shape and size

| Thing | Default | Range |
| --- | --- | --- |
| Fact tables per use case | 1 | 1 (add a second only if the questions truly need a different grain) |
| Dimension tables | 3 | 2 to 5 |
| Fact rows | ~10,000 | 3,000 to 25,000 |
| Dimension rows | 10 to 300 | whatever the entity naturally has |
| Time span | trailing 18 months ending today | 12 to 24 months |

Omni truncates uploads above 500,000 rows. Staying around 10k keeps uploads fast and queries snappy.

Every fact needs: one date or timestamp, at least two numeric measures, one categorical status or stage, and a foreign key to each dimension. Every dimension needs at least three attributes people would filter or group by (region, segment, tier, category, owner team).

## Column and file conventions

- File names: `fact_<thing>.csv`, `dim_<thing>.csv`, lowercase snake_case. The view name Omni creates comes from the file name, so these become `fact_<thing>` and `dim_<thing>`. If an existing view in the model has the same name, prefix with the use-case slug (`churn_fact_subscriptions.csv`).
- Headers: lowercase snake_case, unique, no spaces or punctuation.
- Keys: integer surrogate keys named `<entity>_id` (`account_id`). The foreign key in the fact has the **same name** as the key in the dimension, so relationships are obvious.
- Dates: ISO `YYYY-MM-DD`; timestamps `YYYY-MM-DD HH:MM:SS`. No other formats.
- Numbers: plain digits, no currency symbols, no thousands separators. Round money to 2 decimals.
- Booleans: `true` / `false`.
- Encoding: UTF-8, comma-delimited, quote any field containing commas or quotes.
- Nulls: empty cell. Only in nullable attribute columns (for example a close date on open deals). Never in keys.
- Referential integrity: every fact foreign key exists in its dimension. `validate_csvs.py` checks this.

## Making the data look real

Flat uniform random data makes dull demos. Layer in structure:

- **Skew.** Use a Pareto-like distribution for amounts and activity (a few big accounts, many small). Example: `amount = round(random.lognormvariate(8, 1.0), 2)`.
- **Seasonality and trend.** Weight months so volume grows 2 to 4% a month, with a Q4 bump or a summer dip where the domain suggests it.
- **Weighted categories.** `random.choices(statuses, weights=[...])`. A funnel narrows (60% / 25% / 10% / 5%). Statuses should match dates (a closed record has a closed date; an open one doesn't).
- **Correlations.** Larger accounts get higher amounts. Premium tier has lower churn. Expedited shipping costs more.
- **A story.** Plant one or two findings a demo can surface, such as one region underperforming for the last 3 months or one segment with a spike in tickets. The numbers should invite a follow-up question.
- **Logical dates.** `closed_date >= created_date`, no future dates beyond today, event times within business hours when the domain implies it.
- **Fixed seed.** `random.seed(42)` so reruns produce identical files.

## Names and privacy

Nothing in the data may identify a real company or person.

- Entity labels: codes plus a generic descriptor: `Account A-0042`, `Region West`, `Warehouse 07`, `Product P-114`.
- Categories: generic business vocabulary (`Enterprise`, `Mid-Market`, `Standard shipping`).
- If a person field is needed (owner, agent), use role plus number: `Rep 014`, `Agent 031`. Don't generate human names from name lists.
- No customer names, domains, or distinctive terminology; the website is for colors only. Run `validate_csvs.py --forbid` before upload.

## Generator skeleton

```python
#!/usr/bin/env python3
import csv, random, datetime as dt
from pathlib import Path

random.seed(42)
OUT = Path(__file__).parent
TODAY = dt.date.today()
START = TODAY - dt.timedelta(days=548)   # ~18 months

def write(name, rows, header):
    with open(OUT / name, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)

# --- dimensions ---
regions = ["West", "East", "Central", "South"]
dim_regions = [(i + 1, f"Region {r}", random.choice(["Direct", "Partner"])) for i, r in enumerate(regions)]
write("dim_regions.csv", dim_regions, ["region_id", "region_name", "sales_model"])

# --- fact ---
rows = []
for i in range(1, 10001):
    day = START + dt.timedelta(days=int(random.betavariate(2.2, 1.6) * (TODAY - START).days))
    region_id = random.choice(dim_regions)[0]
    amount = round(random.lognormvariate(8, 1.0), 2)
    status = random.choices(["won", "lost", "open"], weights=[25, 35, 40])[0]
    rows.append((i, day.isoformat(), region_id, amount, status))
write("fact_deals.csv", rows, ["deal_id", "created_date", "region_id", "amount", "status"])
```

Expand this with the correlations and planted story for the real use case. Keep each generator under ~150 lines.

## Example schema

Subscription churn: fact `fact_subscription_months` (subscription_month_id, month_start, account_id, plan_id, mrr, seats, churned); dims `dim_accounts` (segment, region, signup_date), `dim_plans` (plan_name, tier, list_price). Other use cases follow the same shape: one fact at the natural event grain, 2 to 5 dimensions.
