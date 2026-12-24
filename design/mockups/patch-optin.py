p='gen-stage1.mjs'
s=open(p).read()
def rep(old,new,count=1):
    global s
    n=s.count(old)
    if n!=count: raise SystemExit('expected %d got %d: %r'%(count,n,old[:100]))
    s=s.replace(old,new)
OPT = "\n      <div style=\"margin-top:14px;background:#fff;border:1px solid var(--kept-border);border-radius:18px;padding:16px 22px;display:flex;align-items:center;gap:14px;\">\n        <div style=\"width:34px;height:34px;border-radius:99px;background:var(--kept-surface);display:flex;align-items:center;justify-content:center;flex-shrink:0;\">\n          <svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#111612\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 6h16v12H4z\"/><path d=\"m4 7 8 6 8-6\"/></svg>\n        </div>\n        <div style=\"flex:1;\">\n          <div style=\"font-weight:800;font-size:15px;\">0 customers have opted in to messages</div>\n          <div style=\"font-size:14px;line-height:20px;color:var(--kept-ink-muted);\">Customers choose whether to get offers, news and rating requests when they join, and it starts off. Once your poster is out, customers who opt in will show here.</div>\n        </div>\n        <span class=\"badge badge-neutral\">Example data</span>\n      </div>"
old = '          <span class="btn btn-secondary">Add staff</span>\n        </div>\n      </div>\n    </div>'
new = '          <span class="btn btn-secondary">Add staff</span>\n        </div>\n      </div>' + OPT + '\n    </div>'
rep(old,new)
old2 = '    </section>\n  </main>\n`);'
new2 = '    </section>\n    <p style="max-width:980px;margin:18px auto 0;text-align:center;font-size:14px;color:var(--kept-ink-muted);">Prices are for Unlimited. At 20% VAT, that&rsquo;s £22.80 a month or £228 a year.</p>\n  </main>\n`);'
rep(old2,new2)
old3 = 'every card, stamp and reward stays until you subscribe.\n    </div>'
new3 = old3 + '\n    <p style="margin:14px 4px 0;font-size:14px;line-height:20px;color:var(--kept-ink-muted);">At 20% VAT, that&rsquo;s £22.80 a month or £228 a year.</p>'
rep(old3,new3)
open(p,'w').write(s)
print('ok')