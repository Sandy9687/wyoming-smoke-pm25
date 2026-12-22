"""Fetch the latest hourly PM2.5 for Wyoming from the AirNow API and write live/latest.json.

The API key comes from the AIRNOW_KEY environment variable (a GitHub Actions secret), never from a file in the repo.
AirNow data are preliminary and not fully verified.
"""
import datetime as dt
import json
import os
from pathlib import Path

import requests

KEY = os.environ['AIRNOW_KEY']
OUT = Path(__file__).with_name('latest.json')
now = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
params = {
    'startDate': (now - dt.timedelta(hours=3)).strftime('%Y-%m-%dT%H'),
    'endDate': now.strftime('%Y-%m-%dT%H'),
    'parameters': 'PM25', 'BBOX': '-111.1,40.95,-104.0,45.05', 'dataType': 'B', 'format': 'application/json',
    'verbose': 1, 'monitorType': 2, 'includerawconcentrations': 0, 'API_KEY': KEY,
}
r = requests.get('https://www.airnowapi.org/aq/data/', params=params, timeout=60)
r.raise_for_status()
rows = r.json()
latest = {}
for x in rows:
    if x.get('Value') is None or x['Value'] < 0:
        continue
    k = x.get('FullAQSCode') or x.get('IntlAQSCode') or f"{x['Latitude']},{x['Longitude']}"
    if k not in latest or x['UTC'] > latest[k]['utc']:
        latest[k] = {'site': x.get('SiteName'), 'agency': x.get('AgencyName'), 'lat': x['Latitude'], 'lon': x['Longitude'],
                     'pm25': x['Value'], 'aqi': x.get('AQI'), 'category': x.get('Category'), 'utc': x['UTC']}
out = {'fetched_utc': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
       'note': 'Hourly PM2.5 from AirNow (U.S. EPA and partners). Preliminary data, not fully verified.',
       'sites': sorted(latest.values(), key=lambda s: s['site'] or '')}
OUT.write_text(json.dumps(out, indent=1), encoding='utf-8')
print(len(out['sites']), 'sites written')
