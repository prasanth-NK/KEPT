from html.parser import HTMLParser
import json, re
VOID={'meta','link','br','img','input','hr'}
class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.root={'tag':'root','attrs':{},'kids':[]}; s.stack=[s.root]; s.skip=False
    def handle_starttag(s, tag, attrs):
        if tag in ('script','style'): s.skip=True; return
        n={'tag':tag,'attrs':dict(attrs),'kids':[]}
        s.stack[-1]['kids'].append(n)
        if tag not in VOID: s.stack.append(n)
    def handle_startendtag(s, tag, attrs):
        s.stack[-1]['kids'].append({'tag':tag,'attrs':dict(attrs),'kids':[]})
    def handle_endtag(s, tag):
        if tag in ('script','style'): s.skip=False; return
        if tag in VOID: return
        if s.stack[-1]['tag']==tag: s.stack.pop()
    def handle_data(s, d):
        if s.skip: return
        s.stack[-1]['kids'].append(d)
def style(v):
    o={}
    for part in v.split(';'):
        if ':' not in part: continue
        k,val=part.split(':',1); k=k.strip(); val=val.strip()
        if not k.startswith('--'):
            k=re.sub(r'-([a-z])', lambda m:m.group(1).upper(), k)
        o[k]=val
    return o
SVGATTR={'viewbox':'viewBox','stroke-width':'strokeWidth','stroke-linecap':'strokeLinecap','stroke-linejoin':'strokeLinejoin','text-anchor':'textAnchor','font-family':'fontFamily','font-weight':'fontWeight','font-size':'fontSize','fill-rule':'fillRule','clip-rule':'clipRule','shape-rendering':'shapeRendering'}
def props(a):
    o={}
    for k,v in a.items():
        if v is None: v=''
        if k=='class': o['className']=v
        elif k=='style': o['style']=style(v)
        elif k=='for': o['htmlFor']=v
        elif k in SVGATTR: o[SVGATTR[k]]=v
        elif k=='tabindex': o['tabIndex']=v
        else: o[k]=v
    return o
def jsx(n, ind):
    if isinstance(n,str):
        if n.strip()=='' and '\n' in n: return ''
        return '{'+json.dumps(n, ensure_ascii=False)+'}'
    kids=''.join(jsx(k, ind+1) for k in n['kids'])
    p=json.dumps(props(n['attrs']), ensure_ascii=False)
    p=p[1:-1]
    # convert {"k": v} to k={v}
    pr=props(n['attrs']); parts=[]
    for k,v in pr.items():
        key = k if (re.match(r'^[A-Za-z_][A-Za-z0-9_]*$', k) or k.startswith('data-') or k.startswith('aria-')) else json.dumps(k)
        parts.append(key+'={'+json.dumps(v, ensure_ascii=False)+'}')
    attrs=(' '+' '.join(parts)) if parts else ''
    if not kids: return ' '*ind+'<'+n['tag']+attrs+' />'
    return ' '*ind+'<'+n['tag']+attrs+'>'+kids+'</'+n['tag']+'>'
out={}
for f in ['01-stamp-landing','02-reward-ready','03-prize-wheel','04-card-into-wallet']:
    h=open(f+'.html').read()
    p=P(); p.feed(h)
    body=[k for k in p.root['kids'] if not isinstance(k,str) and k['tag']=='html'][0]
    body=[k for k in body['kids'] if not isinstance(k,str) and k['tag']=='body'][0]
    demo=[k for k in body['kids'] if not isinstance(k,str)][0]
    moment=body['attrs']['data-moment']
    out[f]={'moment':moment,'jsx':jsx(demo,6)}
json.dump(out, open('tools/jsx.json','w'), ensure_ascii=False)
print(out['03-prize-wheel']['jsx'][:1500])
