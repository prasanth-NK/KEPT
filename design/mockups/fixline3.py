p='patch-pass1.py'
L=open(p).read().split('\n')
D=chr(36)
for i,l in enumerate(L):
    if l.startswith("rep('background:#161C17;color:#fff;border-radius:20px;padding:"):
        L[i] = "rep('background:#161C17;color:#fff;border-radius:20px;padding:" + D + "{compact', 'background:' + DEEP + ';color:' + CREAM + ';border-radius:20px;padding:" + D + "{compact')"
        print(L[i])
open(p,'w').write('\n'.join(L))