"""Contrôles structurels après export, sans accès réseau."""
import json
import re
from ipaddress import IPv4Network, IPv4Interface, IPv4Address
from pathlib import Path

root = Path(__file__).resolve().parents[1]
data = json.loads((root / 'dist/data.json').read_text())
terms = {t['slug'] for t in data['terms']}
courses = {c['id'] for c in data['chapters']}
assert len(terms) == len(data["terms"]) >= 476
assert len(courses) == len(data['chapters']) >= 81
assert terms == {t for t, c in data['links']}
assert courses == {c for t, c in data['links']}
for t in data['terms']:
    assert all(t.get(k) for k in ('name','simple','technical','situation')), t['slug']
for c in data['chapters']:
    assert c['sections'] and c['summary'], c['id']
    for q in c['extra'].get('quiz', []):
        assert 0 <= q['bonne'] < len(q['choix']) and q['explication'], c['id']
for key, lab in json.loads((root / 'data/labos/specs.json').read_text()).items():
    assert lab['verification']['text'], key
    nets = {s['nom']: IPv4Network(s['reseau']) for s in lab.get('segments', [])}
    hosts = []
    for m in lab.get('machines', []):
        if m['ip'] != 'dhcp':
            hosts.append((IPv4Address(m['ip']), nets[m['segment']]))
    for name, addr, notes in lab.get('adressage', []):
        base, prefix = addr.replace(' ', '').split('/')
        if name.startswith('VLAN'):
            net = IPv4Network(addr)
            hosts.extend((IPv4Address(ip), net) for ip in re.findall(r'[0-9.]+\.[0-9.]+', notes))
            continue
        for ip in base.split('et'):
            if ip.startswith('.'):
                ip = base.rsplit('.', 2)[0] + ip
            interface = IPv4Interface(ip + '/' + prefix)
            hosts.append((interface.ip, interface.network))
    assert len({ip for ip, net in hosts}) == len(hosts), key
    for ip, net in hosts:
        assert ip in net and ip not in (net.network_address, net.broadcast_address), (key, ip)
print(len(terms), 'fiches,', len(courses), 'chapitres et plans IP contrôlés')

import unicodedata
def norm(text):
    text = unicodedata.normalize('NFKD', text.lower()).replace('œ','oe').replace('æ','ae')
    return re.sub('[^a-z0-9]+',' ', ''.join(ch for ch in text if not unicodedata.combining(ch))).strip()

aliases = {}
for t in data['terms']:
    for a in [t['name'], t['acronym'], *t['synonyms']]:
        if a:
            aliases.setdefault(norm(a),set()).add(t['slug'])
missing = sorted((t['slug'],a) for t in data['terms'] for a in t['related']
                 if not aliases.get(norm(a),set()) - {t['slug']})
print(len(missing), 'renvois sans fiche cible')
(root / 'audit-renvois.tsv').write_text('fiche\tmention\n'+''.join(f'{k}\t{a}\n' for k,a in missing))
assert not missing, missing
