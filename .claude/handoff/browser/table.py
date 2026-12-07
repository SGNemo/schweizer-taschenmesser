import json,sys
b=json.load(open(sys.argv[1])); a=json.load(open(sys.argv[2]))
def g(d,p,*ks):
    x=d['passes'].get(p)
    try:
        for k in ks: x=x[k]
        return x['median'] if isinstance(x,dict) and 'median' in x else x
    except Exception: return None
rows=[]
for p in b['passes']:
    for label,ks in [('open ready ms',('openInApp','ready')),('open settled ms',('openInApp','settled')),
                     ('open historyRowsRead',('openInApp','historyRowsRead')),
                     ('open configure',('openInApp','callCounts','configure')),('open show',('openInApp','callCounts','show')),
                     ('nav settled ms',('navigations','settled')),('nav historyRowsRead',('navigations','historyRowsRead')),
                     ('nav show',('navigations','callCounts','show')),
                     ('switch settled ms',('switches','settled')),('switch show',('switches','callCounts','show'))]:
        print(f"{p:18} {label:22} {g(b,p,*ks)!s:>10} -> {g(a,p,*ks)!s:>10}")
