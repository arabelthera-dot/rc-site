import json
ms=json.load(open('muzei-32.json')); t={m['slug']:m['title_ru'] for m in ms}
g=[json.load(open(f'panel-{x}.json')) for x in ('tvorcheskie','inostrancy','posetiteli')]
for p in g:
    s=[r['slug'] for r in p['poryadok']]; m=sorted(r['mesto'] for r in p['poryadok'])
    assert sorted(s)==sorted(t) and m==list(range(4,36)), p['golos']
mesto={x:[next(r['mesto'] for r in p['poryadok'] if r['slug']==x) for p in g] for x in t}
# сумма мест (Борда); равенство — по лучшему месту у кого-то из голосов
o=sorted(t,key=lambda x:(sum(mesto[x]),min(mesto[x])))
rows=["| № | Музей | Творч. | Иностр. | Посет. |","|---|---|---|---|---|"]
rows+=[f"| {i} | {t[x]} | "+" | ".join(map(str,mesto[x]))+" |" for i,x in enumerate(o,4)]
json.dump([{'mesto':i,'slug':x,'golosa':mesto[x]} for i,x in enumerate(o,4)],open('svod.json','w'),ensure_ascii=False,indent=1)
print("\n".join(rows))
