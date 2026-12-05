"""
EV data extraction script.
Reads:  ../analysis/IEA_Global_EV_Data_2025.csv
Writes: ../public/data/ev_sales.csv
        ../public/data/ev_data.json

Run from eda/:  python ev_extract.py
"""
import pandas as pd
import numpy as np
import json
from scipy.optimize import curve_fit

# ── Load source data ──────────────────────────────────────────────────────────
ev_raw = pd.read_csv("../analysis/IEA_Global_EV_Data_2025.csv")
# Columns: region_country, category, parameter, mode, powertrain, year, unit, value, Aggregate group
# category values:  "Historical", "Projection-STEPS"
# powertrain values: "BEV" (battery-only), "PHEV", "EV" (BEV+PHEV combined)

# ── Filter to historical car-level EV sales only ──────────────────────────────
# Decision: BEV-only ("BEV") vs total EV sales ("EV"). See HANDOFF.md Decision 2.
POWERTRAIN = "BEV"  # Decision 2 Option A: BEV-only. Change to "EV" for BEV+PHEV total (Option B).

ev_hist = ev_raw[
    (ev_raw["parameter"] == "EV sales") &
    (ev_raw["mode"] == "Cars") &
    (ev_raw["powertrain"] == POWERTRAIN) &
    (ev_raw["category"] == "Historical")
].copy()

# ── Rename and remap columns ──────────────────────────────────────────────────
ev_hist = ev_hist.rename(columns={"value": "ev_sales"})
ev_hist["type"] = "Actual"  # frontend depends on "Actual" exactly — do not rename
ev_hist = ev_hist[["region_country", "year", "ev_sales", "type"]]

# ── Remove rogue "Actual" rows for future years ───────────────────────────────
# Some IEA regions have a 2030 "Historical" row that is actually a policy target.
ev_hist = ev_hist[ev_hist["year"] <= 2025]

# ── Exclude aggregate/regional groupings ─────────────────────────────────────
# "Central and South America" (renamed "Latin America" in the 2026 edition) was
# never in this set despite being an aggregate, not a country — it was leaking
# into the per-country chart/S-curve fit. Fixed as part of the 2026 edition refresh.
EXCLUDE_REGIONS = {
    "Africa", "Asia Pacific", "Europe",
    "Middle East and Caspian", "Latin America",
    "Advanced Economies", "Developing Economies excl. China",
    "Southeast Asia",
}

# Aggregates kept in the output but not fitted with an S-curve.
SKIP_FORECAST: set[str] = set()
ev_hist = ev_hist[~ev_hist["region_country"].isin(EXCLUDE_REGIONS)]

ev_hist = ev_hist.sort_values(["region_country", "year"]).reset_index(drop=True)

# ── Logistic S-curve projections through 2035 ─────────────────────────────────
def logistic_model(t, K, r, t0):
    return K / (1 + np.exp(-r * (t - t0)))

# setup years for projection
# Starts the year after the last historical year above (2025) — if these drift apart,
# forecast rows duplicate the final historical year's x-value instead of picking up after it.
future_years = np.arange(2026, 2036)
forecast_rows = []

# iterate through each country to fit and forecast
for country in ev_hist["region_country"].unique():
    temp = ev_hist[ev_hist["region_country"] == country].sort_values("year")
    xdata = temp["year"].values
    ydata = temp["ev_sales"].values

    if len(ydata) < 3: # need at least 3 points to fit a curve
        continue
    if country in SKIP_FORECAST:
        continue

    current_max = ydata.max()
    lower_k = current_max * 1.2 # ensure K is at least 1.2x the current max to prevent "Flatlines"
    upper_k = current_max * 10  # cap K at 10x the current max to prevent "Explosions"
    p0 = [lower_k * 2, 0.3, 2030]

    try:
        params, _ = curve_fit(
            logistic_model,
            xdata,
            ydata,
            p0=p0,
            bounds=([lower_k, 0.01, 2010], [upper_k, 1.0, 2050]),
            maxfev=5000
        )
        K, r, t0 = params

        for year in future_years:
            forecast_rows.append({
                "region_country": country,
                "year": int(year),
                "ev_sales": float(logistic_model(year, K, r, t0)),
                "type": "Forecast",
            })
    except Exception as e:
        print(f"Skipping {country}: {e}")

forecast_df = pd.DataFrame(forecast_rows)

# ── Combine historical + S-curve forecasts ────────────────────────────────────
ev_out = pd.concat([ev_hist, forecast_df], ignore_index=True)
ev_out = ev_out.sort_values(["region_country", "year"]).reset_index(drop=True)

# ── Write outputs ─────────────────────────────────────────────────────────────
ev_out.to_csv("../public/data/ev_sales.csv", index=False)
print(f"ev_sales.csv written — {len(ev_out)} rows")

ev_out["year"] = ev_out["year"].astype(int)
records = ev_out.to_dict("records")
with open("../public/data/ev_data.json", "w") as f:
    json.dump(records, f, indent=2)
print(f"ev_data.json written — {len(records)} records")

# ── Sanity checks ─────────────────────────────────────────────────────────────
n_regions = ev_out["region_country"].nunique()
n_forecast = ev_out[ev_out["type"] == "Forecast"]["region_country"].nunique()
print(f"Distinct regions: {n_regions}  (expected: 63 — 61 countries + World + EU27 aggregates)")
print(f"Regions with S-curve forecast: {n_forecast}  (expected: ~63 — World/EU27 are fitted too since SKIP_FORECAST is empty; some new, data-sparse countries may have <3 points)")
if n_regions < 61:
    print("WARNING: fewer regions than expected — some may have LDV data only, not Cars.")
    print("Consider changing mode filter to 'LDV' or checking IEA data structure.")

china_2023 = ev_out[(ev_out["region_country"] == "China") & (ev_out["year"] == 2023)]
if not china_2023.empty:
    val = china_2023.iloc[0]["ev_sales"]
    note = "BEV-only" if abs(val - 5_400_000) < 500_000 else "BEV+PHEV" if abs(val - 8_100_000) < 500_000 else "UNEXPECTED"
    print(f"China 2023 ev_sales: {val:,.0f}  ({note})")