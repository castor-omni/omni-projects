# Omni modeling patterns for uploaded CSVs

These are templates based on Omni's documented YAML. Always validate the branch after writing, and check https://docs.omni.co/modeling when something is rejected. If Omni's `omni-model-builder` skill is installed, prefer its detail over this file.

## Contents
- How uploads become views
- Writing YAML safely
- View file pattern
- Relationships pattern
- Topic pattern
- Testing queries
- Pitfalls

## How uploads become views

`omni uploads create` parses a CSV, stores it as a table in the connection's scratch (table upload) schema, and creates a view for it in the model, or in the branch if you pass one. The view name is the sanitized file name, with `_2`, `_3` appended if the model already has that name. The response includes the real view name, the table name, row count, and whether it was truncated. Use those values and never assume them.

Requirements: the **Upload data** setting must be on (Organization Admin), the user needs at least Restricted Querier on the model, CSV only, 500,000 row cap.

The view that comes back has auto-generated dimensions only. Measures, primary keys, labels, and formats are your job.

## Writing YAML safely

`omni models yaml-create` **creates or overwrites** a whole file (`fileName` is `model`, `relationships`, `<name>.view`, `<name>.topic`, or `<name>.composite_topic`). It does not patch.

So for every write:

1. Read the current file from the branch.
2. Modify it in memory. Keep every key you didn't mean to change.
3. Write the complete file back.
4. Validate.

Run `omni models yaml-create --schema` to see the exact request body and a filled example before the first call.

Write to the **branch** (pass the branch ID), never to the shared model.

## View file pattern

Read the uploaded view first and keep its `schema` / `table_name` and generated dimensions. Add to them:

```yaml
dimensions:
  deal_id:
    primary_key: true
    hidden: true
  created_date:
    label: Created
    timeframes: [raw, date, week, month, quarter, year]
  region_id:
    hidden: true
  amount:
    label: Deal Amount
    format: usdcurrency_0
  status:
    label: Status

measures:
  count:
    aggregate_type: count
    label: Deals
  total_amount:
    sql: ${amount}
    aggregate_type: sum
    label: Total Amount
    format: usdcurrency_0
  avg_amount:
    sql: ${amount}
    aggregate_type: average
    label: Average Deal Size
    format: usdcurrency_0
  won_deals:
    sql: ${deal_id}
    aggregate_type: count
    filters:
      status:
        is: won
    label: Won Deals
```

Guidelines:
- Primary key on the key dimension of every table. Hide keys and foreign keys from the field picker.
- Business-friendly `label` and a one-line `description` on anything a user will see.
- Rates (win rate, churn rate, on-time %) as measures built from other measures, not as pre-computed CSV columns, so Omni's semantic layer does the work.
- If a date column came in as text, fix the CSV (ISO format) and re-upload with `omni uploads replace-data`, rather than casting in SQL.

## Relationships pattern

Read the existing `relationships` file, then append. Many-to-one from the fact to each dimension:

```yaml
- join_from_view: fact_deals
  join_to_view: dim_regions
  join_type: always_left
  on_sql: ${fact_deals.region_id} = ${dim_regions.region_id}
  relationship_type: many_to_one

- join_from_view: fact_deals
  join_to_view: dim_accounts
  join_type: always_left
  on_sql: ${fact_deals.account_id} = ${dim_accounts.account_id}
  relationship_type: many_to_one
```

One entry per dimension. `always_left` keeps fact rows even when a dimension row is missing. The data design guarantees there are none, but this protects the demo from surprises.

## Topic pattern

File name `<topic_name>.topic`:

```yaml
base_view: fact_deals
label: Sales Pipeline
description: Opportunities with owning rep, account, and product. One row per opportunity.
ai_context: |
  Synthetic demo data. Amounts are in USD. A deal is won when status = won.
  Win rate = won deals divided by closed deals.
joins:
  dim_regions: {}
  dim_accounts: {}
  dim_reps: {}
  dim_products: {}
```

Use a topic name that is generic and descriptive (`sales_pipeline`), with no customer references. Check that it doesn't collide with an existing topic.

## Testing queries

```bash
omni query run --body '{
  "query": {
    "modelId": "<BRANCH_MODEL_ID>",
    "table": "fact_deals",
    "join_paths_from_topic_name": "sales_pipeline",
    "fields": ["fact_deals.total_amount", "dim_regions.region_name"],
    "limit": 20
  },
  "resultType": "json"
}'
```

- `modelId` belongs **inside** `query`.
- Field references are `view.field`.
- Without `resultType`, the CLI returns a newline-delimited stream, not a single JSON document.

Run one query per use-case question. If the numbers are all identical, zero, or null, the join or the data is wrong.

## Pitfalls

- **Quote every `description` you generate** (`json.dumps` the string). A description that starts with a quote character, or contains a colon, breaks the YAML parse and the whole file write fails.
- **Number formats**: use `number_0`, `number_1`, `number_2`, `percent_1`, `usdcurrency_0`. `decimal_*` is rejected as an invalid format string.
- **Boolean and empty CSV columns**: `true/false` columns upload as real booleans (use `CASE WHEN ${flag} THEN ${id} END` for conditional counts); empty cells in text columns come through as empty strings, not NULL (test with `<> ''`).
- **Query filters in `omni query run` JSON**: a guessed filter shape returns "Unable to parse data stream". Group by the field and filter client-side or in the app with `setFilter` instead.
- **New facts should join to existing shared dimensions** (same `advisor_id`, `agency_id`, `supplier_id`) so regions and categories match across apps. Read the earlier CSVs in the generator to keep keys valid.

- **Overwriting instead of merging** a view or `relationships` file wipes other people's work. Always read first.
- **Name collisions**: a new view or topic with the same name as an existing one. Check before uploading.
- **Branch model IDs differ from the shared model ID**: queries, uploads, and validation against the branch use the branch model's ID. Workbook model IDs rotate on every publish; read them fresh.
