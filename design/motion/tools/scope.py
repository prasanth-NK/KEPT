import re
css = open('tokens.css').read() + "\n" + open('base.css').read() + "\n" + open('motion.css').read()
css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
def parse(s):
    res=[]; j=0
    while j < len(s):
        k = s.find('{', j)
        if k < 0: break
        head = s[j:k].strip()
        depth=1; m=k+1
        while depth:
            if s[m]=='{': depth+=1
            elif s[m]=='}': depth-=1
            m+=1
        res.append((head, s[k+1:m-1])); j=m
    return res
def sel(head):
    o=[]
    for p in [p.strip() for p in head.split(',')]:
        if p in (':root','html','body'): o.append('.km-root')
        elif p == '*': o.append('.km-root, .km-root *')
        elif p.startswith('*::'): o.append('.km-root ' + p)
        else: o.append('.km-root ' + p)
    return ', '.join(o)
res=[]
for head, body in parse(css):
    if head.startswith('@media') or head.startswith('@supports'):
        inner=''.join(sel(h)+' {'+b.strip()+'}\n' for h,b in parse(body))
        res.append(head+' {\n'+inner+'}')
    elif head.startswith('@'):
        res.append(head+' {'+body+'}')
    else:
        res.append(sel(head)+' {'+body.strip()+'}')
open('page-scoped.css','w').write('\n'.join(res))
print('ok')
