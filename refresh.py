"""Refresh the selected US RxNorm concepts. Abort on any missing record."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import json
from pathlib import Path
import time
import urllib.request

NAMES = """
acetaminophen amoxicillin cetirizine metformin ibuprofen azithromycin
albuterol hydrocortisone clotrimazole mupirocin diclofenac fluticasone
ofloxacin lidocaine bisacodyl polyethylene+glycol+3350 loratadine
amlodipine aspirin atorvastatin omeprazole sodium+chloride
""".split()


def download(name):
    time.sleep(0.6)
    url = 'https://rxnav.nlm.nih.gov/REST/drugs.json?name=' + name
    with urllib.request.urlopen(url, timeout=25) as response:
        groups = json.load(response)['drugGroup']['conceptGroup']
    return {p['rxcui']: p['name'] for group in groups
            if group['tty'] in ['SCD', 'SBD']
            for p in group.get('conceptProperties', [])}


if __name__ == '__main__':
    path = Path(__file__).with_name('medicines.json')
    catalog = json.loads(path.read_text())
    products = {}
    with ThreadPoolExecutor(4) as pool:
        for entries in pool.map(download, NAMES):
            products.update(entries)
    for row in catalog['products']:
        row['name'] = products[row['rxcui']]
    catalog['updated'] = date.today().isoformat()
    path.write_text(json.dumps(catalog, indent=2) + '\n')
