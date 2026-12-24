p='patch-pass1.py'
s=open(p).read()
a = "rep('background:#161C17;color:#fff;border-radius:20px;', f'background:{DEEP};color:{CREAM};border-radius:20px;')"
b = "rep('background:#161C17;color:#fff;border-radius:20px;padding:{compact'".replace('{compact','@@C@@')
assert a in s
s = s.replace(a, "rep('background:#161C17;color:#fff;border-radius:20px;padding:@@C@@', f'background:{DEEP};color:{CREAM};border-radius:20px;padding:@@C@@')")
s = s.replace('@@C@@', chr(36) + '{compact')
open(p,'w').write(s)
print('done')