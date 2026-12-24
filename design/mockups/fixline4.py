p='patch-pass1.py'
L=open(p).read().split('\n')
D=chr(36)
n=0
for i,l in enumerate(L):
    if l.startswith('rep(') and (D + '{') in l:
        # convert f-strings on this line to plain concatenation-safe strings
        L[i] = l.replace(", f'", ", '")
        n+=1
        print(L[i][:160])
open(p,'w').write('\n'.join(L))
print('changed', n)