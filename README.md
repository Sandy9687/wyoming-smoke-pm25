# Wildfire smoke and PM2.5 in Wyoming, 2006 to 2025

Every daily PM2.5 reading from Wyoming's air monitors since 2006, matched with NOAA's daily satellite smoke maps, to show how often the air turns unhealthy, when, and how much of it is wildfire smoke. A Leaflet explorer shows the monitors by year, a day-by-day calendar for each monitor, and statewide yearly counts.

## Main results

| Result | Value |
|---|---|
| Monitor-days measured | 85,618 at 49 monitors |
| Monitor-days at or above 35.5 µg/m³ (unhealthy for sensitive groups) | 221 |
| Of those with a smoke map, share with medium or heavy smoke overhead | 80% (92% with any smoke) |
| Bad days with clear skies | 17, spread across the year |
| Days with medium or heavy smoke over 10% or more of Wyoming | 12 a year in 2006 to 2015, 40 a year in 2016 to 2025 |
| Trend in those days | +2.3 days per year (95% range 1.2 to 3.7), Kendall p < 0.001 |
| Average extra PM2.5 from smoke days in a monitor's yearly average | about 0.4 µg/m³ (about 10%); 2.4 µg/m³ in 2021 |
| Monitor-years above the 9.0 annual standard | 4 of 396 |
| Highest daily value | 143.7 µg/m³, Big Piney, 30 June 2012 (Fontenelle Fire) |

## Data

| Data | Source | Access |
|---|---|---|
| Daily PM2.5 | EPA AirData pre-generated daily files, parameters 88101 and 88502 | Public download |
| Smoke plumes | NOAA Hazard Mapping System smoke polygons, daily shapefiles | Public download |
| State boundary | Census cartographic boundary file 2023 | Public download |

No account is needed. The cache in `data/raw/` (about 160 MB: the Wyoming rows of the EPA files and the daily smoke files) is not in the repository.

## Run it

1. `pip install -r requirements.txt`
2. Run `smoke_pm25.ipynb` (the first run downloads 40 EPA files and 7,305 smoke files).
3. Open `index.html`; its data is in `data/data.js`.

## Method notes

- 24-hour values with at least 75% of hours; rows EPA marks "Excluded" for exceptional events are dropped so the smoke days stay in. Instruments at one site are averaged per day.
- Smoke over a monitor is the densest HMS plume touching it (light, medium, heavy). A smoke day means medium or heavy. HMS shows smoke anywhere in the air column, not only at the ground.
- Statewide smoke cover is the share of Wyoming under medium or heavy plumes, measured in EPSG:5070.
- Smoke part of the yearly average: each smoke day's value minus the monitor's median for that month on smoke-free days, never below zero, summed and divided by days measured. Monitor-years need 100 or more days, 25 of them June to September.
- These are monitor data, not regulatory design values or attainment decisions.
