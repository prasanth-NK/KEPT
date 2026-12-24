p='patch-pass1.py'
L=open(p).read().split('\n')
for i,l in enumerate(L):
    if 'placeholder ? "0"' in l:
        L[i] = 'rep(\'color:#78D64B;">\' + D + \'{placeholder ? "0" : stamps}/\' + D + \'{total}</div>\', \'color:\' + OAT + \';">\' + D + \'{placeholder ? "0" : stamps}/\' + D + \'{total}</div>\')'
        print(L[i])
L.insert(1, 'D = chr(36)')
open(p,'w').write('\n'.join(L))