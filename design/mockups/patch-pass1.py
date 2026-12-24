
D = chr(36)
import re
p = "/workspace/kept-design/mockups/gen-stage1.mjs"
s = open(p).read()
log = []
def rep(old, new, count=1):
    global s
    n = s.count(old)
    if n != count:
        raise SystemExit(f"expected {count} got {n}: {old[:90]!r}")
    s = s.replace(old, new)
    log.append(old[:60])

DEEP, OAT, CREAM, MUTED, OATSOFT = "#3B2A20", "#E8D3AE", "#FBF6EC", "#E3D3C0", "#F3E8D6"

rep('? "background:#78D64B;color:#111612;"', f'? "background:{OAT};color:{DEEP};"')
rep('? "border:1.5px dashed #78D64B;color:#78D64B;"', f'? "border:1.5px dashed {OAT};color:{OAT};"')
rep('background:#161C17;color:#fff;border-radius:20px;padding:${compact', 'background:' + DEEP + ';color:' + CREAM + ';border-radius:20px;padding:${compact')
rep('background:#78D64B;color:#111612;font-weight:800;font-size:13px;', f'background:{OAT};color:{DEEP};font-weight:800;font-size:13px;')
rep('<div style="font-size:12px;color:#B2B8B3;line-height:16px;">${town}</div>', '<div style="font-size:12px;color:{MUTED};line-height:16px;">${town}</div>')
rep('<div style="font-size:12px;color:#B2B8B3;font-weight:600;">Stamps</div>', f'<div style="font-size:12px;color:{MUTED};font-weight:600;">Stamps</div>')
rep('color:#78D64B;">' + D + '{placeholder ? "0" : stamps}/' + D + '{total}</div>', 'color:' + OAT + ';">' + D + '{placeholder ? "0" : stamps}/' + D + '{total}</div>')
rep('<div style="color:#B2B8B3;font-size:12px;">Reward</div>', f'<div style="color:{MUTED};font-size:12px;">Reward</div>')
rep('<div style="color:#B2B8B3;font-size:12px;">Member</div>', f'<div style="color:{MUTED};font-size:12px;">Member</div>')

rep('<div style="background:#161C17;color:#fff;border-radius:18px;padding:16px 18px;', f'<div style="background:{DEEP};color:{CREAM};border-radius:18px;padding:16px 18px;')
rep('background:#78D64B;color:#111612;font-weight:800;font-size:12px;', f'background:{OAT};color:{DEEP};font-weight:800;font-size:12px;')
rep('<span style="font-weight:800;color:#78D64B;font-size:15px;">3/8 stamps</span>', f'<span style="font-weight:800;color:{OAT};font-size:15px;">3/8 stamps</span>')
rep('i<3?"background:#78D64B;color:#111612;":"border:1.5px solid rgba(255,255,255,0.22);color:#9aa19c;"', f'i<3?"background:{OAT};color:{DEEP};":"border:1.5px solid rgba(251,246,236,0.3);color:{MUTED};"')
rep('<span style="color:#B2B8B3;">Reward: <strong style="color:#fff;">Free flat white</strong></span>', f'<span style="color:{MUTED};">Reward: <strong style="color:{CREAM};">Free flat white</strong></span>')
rep('<span style="color:#B2B8B3;">Live preview</span>', f'<span style="color:{MUTED};">Live preview</span>')

rep('<div style="background:#161C17;color:#fff;border-radius:20px;padding:28px 24px;', f'<div style="background:{DEEP};color:{CREAM};border-radius:6px;padding:28px 24px;')
rep('background:#78D64B;color:#111612;font-weight:800;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;">AO</div>', f'background:{OAT};color:{DEEP};font-weight:800;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;">AO</div>')
rep('<div style="font-size:15px;color:#B2B8B3;margin-bottom:20px;">Collect 8 stamps', f'<div style="font-size:15px;color:{MUTED};margin-bottom:20px;">Collect 8 stamps')
rep('<div style="margin-top:16px;font-size:13px;color:#B2B8B3;">Point your camera', f'<div style="margin-top:16px;font-size:13px;color:{MUTED};">Point your camera')

rep('<div style="background:#161C17;color:#B2B8B3;border-radius:16px;padding:16px;border:1px dashed rgba(255,255,255,0.2);">',
    '<div style="background:#fff;color:var(--kept-ink-muted);border-radius:16px;padding:16px;border:1.5px dashed var(--kept-border-strong);">')
rep('<span style="font-weight:700;color:#fff;">Your shop name</span>', '<span style="font-weight:700;color:var(--kept-ink-muted);">Your shop name</span>')
rep('<span style="color:#78D64B;font-weight:700;font-size:13px;">0/8</span>', '<span style="color:var(--kept-ink-muted);font-weight:700;font-size:13px;">0/8</span>')

rep('.hero-code { background: #161C17; color: #fff;', f'.hero-code {{ background: {DEEP}; color: {CREAM};')
rep('background:var(--kept-green);color:#111612;font-weight:800;font-size:14px;display:flex;align-items:center;justify-content:center;">AO</span>', f'background:{OAT};color:{DEEP};font-weight:800;font-size:14px;display:flex;align-items:center;justify-content:center;">AO</span>')
rep('<span style="font-size:13px;font-weight:700;color:#78D64B;display:flex;align-items:center;gap:7px;">', f'<span style="font-size:13px;font-weight:700;color:{OAT};display:flex;align-items:center;gap:7px;">')
rep('<span style="width:8px;height:8px;border-radius:99px;background:#78D64B;"></span>', f'<span style="width:8px;height:8px;border-radius:99px;background:{OAT};"></span>')
rep('<span style="font-size:13px;color:#B2B8B3;">Show at counter</span>', f'<span style="font-size:13px;color:{MUTED};">Show at counter</span>')
rep('<div style="width:68%;height:100%;background:#78D64B;border-radius:99px;"></div>', f'<div style="width:68%;height:100%;background:{OAT};border-radius:99px;"></div>')
rep('<div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;color:#B2B8B3;">', f'<div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;color:{MUTED};">')
rep('i<3 ? "background:var(--kept-green);color:#111612;"', f'i<3 ? "background:{OAT};color:{DEEP};border:1.5px solid {OAT};"')
rep('<span class="badge badge-success">5 to go</span>', f'<span class="badge" style="background:{OATSOFT};color:{DEEP};">5 to go</span>')
rep('<span class="btn btn-dark" style="width:100%;min-height:48px;font-size:15px;">Add to Apple Wallet</span>', f'<span class="btn" style="width:100%;min-height:48px;font-size:15px;background:{DEEP};color:{CREAM};">Add to Apple Wallet</span>')

rep('background:var(--kept-green);color:#111612;font-weight:800;font-size:16px;display:flex;align-items:center;justify-content:center;margin:0 auto 10px;">AO</div>', f'background:{OAT};color:{DEEP};font-weight:800;font-size:16px;display:flex;align-items:center;justify-content:center;margin:0 auto 10px;">AO</div>', 2)

rep('Question 2 of 4 · Stamps card (1 of 7 pilot card types)', 'Question 2 of 4 · Stamps card')
rep('Most UK cafés choose 8 stamps', 'How many stamps fill the card')
rep('Most UK cafés choose 8', 'How many stamps fill the card')
rep('1 of 4 complete · takes about 3 minutes.', '1 of 4 complete.')
rep('Give baristas their own counter-only login in 30 seconds.', 'Give staff their own login for the counter.')
rep('Download your A5 QR poster for the till.', 'Download your A4 QR poster for the till.')
rep('Download A5 PDF →', 'Download A4 PDF →')
rep('Ready-to-print A5 counter poster', 'Ready-to-print A4 counter poster')
rep('Generating A5 counter poster…', 'Generating A4 counter poster…')
rep('Printable A5 poster', 'Printable A4 poster')

rep('''        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <span style="font-weight:800;font-size:16px;">Marketing messages</span>
          <span class="badge badge-proposed" style="padding:2px 8px;">Proposed</span>
        </div>
        <div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);">
          Offers and seasonal updates from Alder &amp; Oat. Turn off any time — your stamp alerts still arrive.
        </div>''',
'''        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <span style="font-weight:800;font-size:16px;">Marketing messages</span>
        </div>
        <div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);">
          Off: Alder &amp; Oat won&rsquo;t send you offers or news. You can change this at any time.
        </div>''')
rep('.toggle-track { width: 52px; height: 32px; border-radius: 99px; background: var(--kept-green); padding: 3px; display: flex; justify-content: flex-end; align-items: center; flex-shrink: 0; border: 1.5px solid #111612; }\n  .toggle-knob { width: 24px; height: 24px; border-radius: 99px; background: #111612; }',
    '.toggle-track { width: 52px; height: 32px; border-radius: 99px; background: #D9DCD5; padding: 3px; display: flex; justify-content: flex-start; align-items: center; flex-shrink: 0; border: 1.5px solid var(--kept-border-input); }\n  .toggle-knob { width: 24px; height: 24px; border-radius: 99px; background: #525853; }')
rep('<div class="toggle-track" role="switch" aria-checked="true"><div class="toggle-knob"></div></div>\n        <span style="font-size:12px;font-weight:700;color:var(--kept-ink);">On</span>',
    '<div class="toggle-track" role="switch" aria-checked="false"><div class="toggle-knob"></div></div>\n        <span style="font-size:13px;font-weight:700;color:var(--kept-ink);">Off</span>')

open(p, "w").write(s)
print("ok", len(log))
