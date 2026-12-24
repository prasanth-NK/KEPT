p="gen-stage1.mjs"; s=open(p).read()
D=chr(36)
old='''    <div class="panel" style="display:flex;flex-direction:column;gap:18px;">
      <h2 class="panel-title">6. Wallet card component</h2>
      ''' + D + '''{walletCardAlder({ stamps: 5, total: 8, compact: true })}
    </div>'''
assert old in s, "missing"
def row(n,t,d):
    return '<div style="display:flex;gap:12px;align-items:flex-start;"><span style="flex-shrink:0;width:26px;height:26px;border-radius:99px;background:var(--kept-ink);color:#fff;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;">%s</span><div><div style="font-size:15px;font-weight:700;">%s</div><div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);">%s</div></div></div>' % (n,t,d)
new='''    <div class="panel" style="display:flex;flex-direction:column;gap:18px;">
      <h2 class="panel-title" style="margin-bottom:0;">6. Wallet card component</h2>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) 200px;gap:22px;align-items:start;">
        ''' + D + '''{walletCardAlder({ stamps: 5, total: 8, compact: true })}
        <div style="display:grid;gap:16px;padding-top:4px;">
          <div style="font-size:13px;font-weight:700;color:var(--kept-ink-muted);">Parts</div>
          ''' + row(1,"Shop header","Logo tile, shop name and town in the shop's colours.") + '''
          ''' + row(2,"Progress","Filled stamps, then numbered empty ones; the last spot is the reward.") + '''
          ''' + row(3,"Reward and member","What a full card earns, and who the card belongs to.") + '''
          ''' + row(4,"Member code","Scanned or typed at the counter with the 6-digit code.") + '''
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div style="background:#fff;border:1px solid var(--kept-border);border-radius:14px;padding:12px 14px;font-size:14px;line-height:20px;"><strong>Shop colours</strong><br><span style="color:var(--kept-ink-muted);">Each shop keeps its own background and accent. Kept's green is never used on a shop's card.</span></div>
        <div style="background:#fff;border:1px solid var(--kept-border);border-radius:14px;padding:12px 14px;font-size:14px;line-height:20px;"><strong>Wallets</strong><br><span style="color:var(--kept-ink-muted);">The same card is saved to Apple Wallet or Google Wallet from the customer card page.</span></div>
      </div>
    </div>'''
s=s.replace(old,new)
open(p,"w").write(s)
print("ok")
