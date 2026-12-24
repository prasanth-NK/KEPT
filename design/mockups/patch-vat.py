p='gen-stage1.mjs'
s=open(p).read()
def rep(old,new,count=1):
    global s
    n=s.count(old)
    if n!=count: raise SystemExit('expected %d got %d: %r'%(count,n,old[:100]))
    s=s.replace(old,new)
# VAT wording
rep('<span class="w-light">Then £19 a month.</span>', '<span class="w-light">Then £19 + VAT a month.</span>', 2)
rep('>Monthly · £19</span>', '>Monthly · £19 + VAT</span>', 2)
rep('>Yearly · £190 (save £38)</span>', '>Yearly · £190 + VAT</span>')
rep('>Yearly · £190</span>', '>Yearly · £190 + VAT</span>')
rep('Or £190 a year (save £38 compared with monthly).', 'Or £190 + VAT a year.')
rep('Or £190 a year (save £38).', 'Or £190 + VAT a year.')
rep('<span style="font-size:16px;color:var(--kept-muted-on-dark);">a month</span>', '<span style="font-size:16px;color:var(--kept-muted-on-dark);">+ VAT a month</span>')
rep('<span style="font-size:15px;color:var(--kept-muted-on-dark);">/ month</span>', '<span style="font-size:15px;color:var(--kept-muted-on-dark);">+ VAT / month</span>')
# pricing billing wording aligned to code
rep('One staff stamp is one visit on the meter. A join, a reward redemption or a gift stamp does not use it.', 'One staff visit is one visit on the meter, on every card type. A join, a reward or a gift stamp does not use it.')
rep('Every card, stamp and reward stays safe. Subscribe', 'Every card, stamp and reward stays. Subscribe')
rep('every card, stamp and reward stays safe until you subscribe.', 'every card, stamp and reward stays until you subscribe.')
# marketing text on customer card covers rating requests
rep('Off: Alder &amp; Oat won&rsquo;t send you offers or news. You can change this at any time.', 'Off: Alder &amp; Oat won&rsquo;t send you offers, news or rating requests. You can change this at any time.')
open(p,'w').write(s)
print('ok')