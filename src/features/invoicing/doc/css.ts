// Stylesheets of the bill designs. Print-exact (vector text, colours kept). Colours/fonts come from CSS variables set per bill.
export const DOC_CSS = `
.ivd{--pt:color-mix(in srgb,var(--p) 8%,#fff);--pl:color-mix(in srgb,var(--p) 22%,#fff);box-sizing:border-box;position:relative;background:#fff;color:var(--t);font-family:var(--f),system-ui,-apple-system,"Segoe UI",sans-serif;font-size:11.5px;line-height:1.45;width:210mm;min-height:297mm;padding:12mm 12mm 10mm;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact;text-align:left}
.ivd *{box-sizing:border-box}
.ivd h1,.ivd h2,.ivd h3,.ivd h4{font-family:var(--hf),var(--f),system-ui,sans-serif;margin:0;font-weight:700}
.ivd p{margin:0}
.ivd[data-paper=A5]{width:148mm;min-height:210mm;padding:8mm;font-size:10px}
.ivd-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;position:relative}
.ivd-brand{display:flex;gap:10px;align-items:flex-start;min-width:0}
.ivd-logo{max-height:54px;max-width:150px;object-fit:contain}
.ivd-brand h1{font-size:19px;line-height:1.15;letter-spacing:-.01em}
.ivd-brand p,.ivd-muted{color:var(--m)}
.ivd-pre{white-space:pre-line}
.ivd-title{text-align:right;flex:none}
.ivd-title h2{font-size:21px;letter-spacing:.05em;color:var(--p);line-height:1.1}
.ivd-title dl{margin:8px 0 0;display:grid;grid-template-columns:auto auto;gap:2px 10px;justify-content:end}
.ivd-title dt{color:var(--m)}
.ivd-title dd{margin:0;font-weight:600;text-align:right}
.ivd-chip{display:inline-block;margin-top:6px;padding:1px 9px;border-radius:99px;font-size:.85em;font-weight:700;letter-spacing:.06em;border:1.5px solid currentColor}
.ivd-chip[data-s=paid]{color:#15803d}.ivd-chip[data-s=partial]{color:#b45309}.ivd-chip[data-s=pending]{color:#b91c1c}.ivd-chip[data-s=draft]{color:#6b7280}.ivd-chip[data-s=cancelled]{color:#6b7280;text-decoration:line-through}
.ivd-htext{margin-top:8px;color:var(--m);font-size:.95em}
.ivd-parties{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-top:16px}
.ivd-box{background:var(--pt);border-radius:var(--r);padding:9px 11px;min-width:0}
.ivd-box h3{font-size:.78em;text-transform:uppercase;letter-spacing:.09em;color:var(--p);margin-bottom:4px}
.ivd-box b{font-weight:600}
.ivd-box p{overflow-wrap:anywhere}
.ivd-items{width:100%;border-collapse:collapse;margin-top:14px}
.ivd-items th{font-size:.8em;text-transform:uppercase;letter-spacing:.06em;font-weight:600;text-align:right;padding:7px 6px;background:var(--p);color:#fff;white-space:nowrap}
.ivd-items th:first-child{border-radius:var(--r) 0 0 var(--r)}.ivd-items th:last-child{border-radius:0 var(--r) var(--r) 0}
.ivd-items td{padding:7px 6px;text-align:right;vertical-align:top;border-bottom:1px solid var(--pl)}
.ivd-items .l{text-align:left}.ivd-items .c{text-align:center}
.ivd-items td small{display:block;color:var(--m);font-size:.88em}
.ivd-items tr{break-inside:avoid}.ivd-items thead{display:table-header-group}
.ivd-bottom{display:flex;gap:18px;margin-top:12px;align-items:flex-start;break-inside:avoid}
.ivd-left{flex:1;min-width:0;display:flex;flex-direction:column;gap:10px}
.ivd-words b{display:block;font-size:.78em;text-transform:uppercase;letter-spacing:.09em;color:var(--p);margin-bottom:2px}
.ivd-words span{font-weight:600}
.ivd-pay{display:flex;gap:12px;align-items:center;border:1px dashed var(--pl);border-radius:var(--r);padding:8px 10px}
.ivd-pay img{width:84px;height:84px;flex:none}
.ivd-pay dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:1px 8px}
.ivd-pay dt{color:var(--m)}.ivd-pay dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.ivd-totals{width:44%;flex:none}
.ivd-totals div{display:flex;justify-content:space-between;gap:10px;padding:3px 2px}
.ivd-totals .sub{color:var(--m)}
.ivd-totals .grand{margin-top:6px;background:var(--p);color:#fff;border-radius:var(--r);padding:8px 10px;font-size:1.3em;font-weight:700}
.ivd-totals .bal{font-weight:700;color:var(--p)}
.ivd-taxsum{width:100%;border-collapse:collapse;margin-top:14px;font-size:.92em;break-inside:avoid}
.ivd-taxsum th,.ivd-taxsum td{padding:4px 6px;text-align:right;border-bottom:1px solid var(--pl)}
.ivd-taxsum th{font-size:.8em;text-transform:uppercase;letter-spacing:.05em;color:var(--m);font-weight:600}
.ivd-taxsum .l{text-align:left}
.ivd-foot{display:flex;justify-content:space-between;gap:18px;align-items:flex-end;margin-top:16px;break-inside:avoid}
.ivd-terms{flex:1;min-width:0;font-size:.9em;color:var(--m)}
.ivd-terms h3{font-size:.78em;text-transform:uppercase;letter-spacing:.09em;color:var(--p);margin-bottom:3px}
.ivd-sign{text-align:center;width:46mm;flex:none}
.ivd-sign img{max-height:46px;max-width:100%;object-fit:contain;display:block;margin:0 auto 2px}
.ivd-sign i{display:block;border-top:1px solid var(--t);margin-top:34px;padding-top:3px;font-style:normal;font-size:.9em}
.ivd-sign img + i{margin-top:2px}
.ivd-thanks{text-align:center;color:var(--m);margin-top:14px;font-size:.95em}
.ivd-wm{position:absolute;inset:0;display:grid;place-items:center;font-size:92px;font-weight:800;color:var(--p);opacity:.06;transform:rotate(-30deg);pointer-events:none;letter-spacing:.1em;text-transform:uppercase;white-space:nowrap;z-index:0}
.ivd>*{position:relative;z-index:1}.ivd>.ivd-wm{position:absolute;z-index:0}
.ivd-note{margin-top:10px;font-size:.92em}.ivd-note b{color:var(--p)}

/* modern */
.ivd[data-layout=modern]{padding-top:16mm}
.ivd[data-layout=modern]::before{content:"";position:absolute;inset:0 0 auto 0;height:7px;background:linear-gradient(90deg,var(--p),var(--a));z-index:2}
/* minimal */
.ivd[data-layout=minimal] .ivd-box{background:none;padding:0;border-radius:0}
.ivd[data-layout=minimal] .ivd-items th{background:none;color:var(--p);border-bottom:1.5px solid var(--t);border-radius:0!important}
.ivd[data-layout=minimal] .ivd-items td{border-bottom:1px solid #eceff3}
.ivd[data-layout=minimal] .ivd-totals .grand{background:none;color:var(--t);border-top:1.5px solid var(--t);border-radius:0;padding:8px 2px}
.ivd[data-layout=minimal] .ivd-title h2{color:var(--t);font-weight:600;letter-spacing:.18em}
/* classic */
.ivd[data-layout=classic]{border:1px solid var(--p);outline:1px solid var(--p);outline-offset:-5px;padding:14mm}
.ivd[data-layout=classic] .ivd-head{border-bottom:3px double var(--p);padding-bottom:10px}
.ivd[data-layout=classic] .ivd-box{background:none;border:1px solid var(--pl)}
.ivd[data-layout=classic] .ivd-items{border:1px solid var(--p)}
.ivd[data-layout=classic] .ivd-items th{background:var(--pt);color:var(--p);border:1px solid var(--p);border-radius:0!important;text-align:center}
.ivd[data-layout=classic] .ivd-items td{border:1px solid var(--pl)}
.ivd[data-layout=classic] .ivd-totals .grand{border-radius:0}
.ivd[data-layout=classic] .ivd-title h2{font-weight:700}
/* bold */
.ivd[data-layout=bold]{padding-top:0}
.ivd[data-layout=bold] .ivd-head{margin:0 -12mm;padding:12mm 12mm 9mm;background:linear-gradient(135deg,var(--p),color-mix(in srgb,var(--p) 70%,#000));color:#fff}
.ivd[data-layout=bold] .ivd-head .ivd-muted,.ivd[data-layout=bold] .ivd-brand p{color:rgba(255,255,255,.82)}
.ivd[data-layout=bold] .ivd-title h2{color:#fff;font-size:30px}
.ivd[data-layout=bold] .ivd-title dt{color:rgba(255,255,255,.75)}
.ivd[data-layout=bold] .ivd-chip{color:#fff!important;background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.7)}
.ivd[data-layout=bold] .ivd-htext{color:rgba(255,255,255,.85)}
.ivd[data-layout=bold] .ivd-items th{background:var(--t);color:#fff}
.ivd[data-layout=bold] .ivd-totals .grand{background:var(--a);color:var(--t)}
/* gst detailed + compact */
.ivd[data-layout=gst]{font-size:10.5px;padding:10mm}
.ivd[data-layout=gst] .ivd-items th{background:var(--pt);color:var(--p);border:1px solid var(--pl);border-radius:0!important;padding:5px 4px;text-align:center}
.ivd[data-layout=gst] .ivd-items td{border:1px solid var(--pl);padding:5px 4px}
.ivd[data-layout=gst] .ivd-box{border:1px solid var(--pl);background:none;border-radius:0}
.ivd[data-layout=gst] .ivd-totals .grand{border-radius:0}
.ivd[data-layout=compact]{font-size:10px;padding:9mm 10mm;line-height:1.35}
.ivd[data-layout=compact] .ivd-items td{padding:3px 5px}.ivd[data-layout=compact] .ivd-items th{padding:4px 5px}
.ivd[data-layout=compact] .ivd-box{padding:6px 8px}.ivd[data-layout=compact] .ivd-parties{margin-top:10px}
.ivd[data-layout=compact] .ivd-logo{max-height:40px}.ivd[data-layout=compact] .ivd-brand h1{font-size:16px}
.ivd[data-layout=a5] .ivd-title h2{font-size:17px}.ivd[data-layout=a5] .ivd-parties{grid-template-columns:1fr 1fr}.ivd[data-layout=a5] .ivd-parties .ivd-box:nth-child(3){grid-column:1/-1}
.ivd[data-layout=a5] .ivd-totals{width:52%}.ivd[data-layout=a5] .ivd-logo{max-height:40px}.ivd[data-layout=a5] .ivd-brand h1{font-size:15px}
.ivd[data-layout=a5]::before{content:"";position:absolute;inset:0 0 auto 0;height:5px;background:var(--p)}

/* thermal 80mm */
.ivd-th{box-sizing:border-box;background:#fff;color:#000;width:80mm;padding:4mm 3.5mm 6mm;font-family:var(--f),ui-monospace,monospace;font-size:11px;line-height:1.35;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ivd-th *{box-sizing:border-box}
.ivd-th h1{font-size:15px;text-align:center;margin:0;font-family:var(--hf),var(--f),monospace;font-weight:700}
.ivd-th .c{text-align:center}.ivd-th .r{text-align:right}
.ivd-th hr{border:0;border-top:1px dashed #000;margin:5px 0}
.ivd-th .row{display:flex;justify-content:space-between;gap:6px}
.ivd-th .it{margin:3px 0}.ivd-th .it .row span:first-child{font-weight:700}
.ivd-th .big{font-size:14px;font-weight:700}
.ivd-th img.qr{display:block;margin:6px auto 2px;width:30mm;height:30mm}
.ivd-th img.lg{display:block;margin:0 auto 3px;max-height:14mm;max-width:50mm;object-fit:contain}
.ivd-th .pre{white-space:pre-line}

@media print{.ivd,.ivd-th{box-shadow:none!important;margin:0!important}}
`;

/**
 * 'sky-classic' — the owner's original admin invoice, ported 1:1 from the legacy PHP page (same CSS values, same grid, same dimensions).
 * Selectors are only scoped with `.skc` (so they don't leak into the app) and the two custom tags span2/span3 became span-2/span-3
 * (valid custom-element names, same inline behaviour). Documented deviations: the label is IGST only for inter-state (CGST+SGST rows for intra-state)
 * and the page zooms to A4 width when printing.
 */
export const SKY_CSS = `
.skc{font-family:'SamsungOne','Samsung Sharp Sans','Poppins',sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;text-align:left}
.skc *{box-sizing:content-box}
.skc span{font-family:"SamsungOne","Poppins",sans-serif;font-weight:400}
.skc span-2{font-family:"Samsung Sharp Sans","Poppins",sans-serif}
.skc span-3{font-family:"Poppins",sans-serif}
.skc .main-container{width:45rem;height:63rem;background:#ffffff;border:1px solid grey;position:relative;overflow:hidden;color:#000;line-height:normal;display:flex;flex-direction:column}
.skc .main-container>*{flex-shrink:0}
.skc .bg-container{display:flex;justify-content:space-between;width:100%;height:22rem;background:linear-gradient(to top right,#0a2351 47%,#23acf2 135%)}
.skc .icon-container{background:#ffffff;width:403px;height:57px;clip-path:polygon(0 0,calc(100% - 0px) 0,100% 0px,100% calc(100% - 20px),calc(100% - 20px) 100%,0 100%,0 calc(100% - 20px),0 20px);margin-top:4px;margin-left:4px;position:absolute}
.skc .cnt{display:flex;justify-content:space-between;margin:16px 17px}
.skc .round{background:#042156;width:25px;height:25px;border-radius:100%;align-content:center;text-align:-webkit-center;color:white;display:grid;place-items:center}
.skc .c_detail{display:flex;align-items:center}
.skc .c_detail span{font-size:9px;font-family:'SamsungOne','Poppins',sans-serif;font-weight:400;margin-left:5px}
.skc .part{width:fit-content;height:100%}
.skc .inv1{color:white;direction:rtl;margin-top:10px;margin-right:32px}
.skc .inv2{direction:rtl;margin-bottom:20px;margin-right:32px;color:white}
.skc .box_dark{width:12px;height:12px;border:1.5px solid white;border-radius:4px;margin-left:7px}
.skc .fr_detail{color:white;margin-top:63px;margin-left:29px}
.skc .cx_detail{font-size:9px;display:flex;justify-content:space-between;gap:18px}
.skc .logo{margin-top:27px}
.skc .logo img{width:259px;filter:brightness(0) invert(1)}
.skc .border1{width:41rem;height:3px;background:#042156}
.skc .border2{width:41rem;height:3px;background:#23acf2;margin-top:1px}
.skc .billing{margin:58px 32px 18px}
.skc .billing.cont{margin-top:32px}
.skc .biltop-text{font-size:11px;display:flex;gap:11px;justify-content:space-between;margin:7px 0}
.skc .row{display:grid;grid-template-columns:20px 149px 82px 105px 76px 59px 79px 1fr;grid-auto-rows:minmax(28px,auto);gap:0;font-size:11px;font-family:'SamsungOne','Poppins',sans-serif}
.skc .cell{border:1px solid black;padding:3px;align-content:center}
.skc .cell small{display:block;font-size:8.5px;color:#475569}
.skc .bill_total{background:#0a2351;width:100%;height:26px;color:white;font-size:12px;align-content:center;display:grid;grid-template-columns:20px 231px 104px 132px 79px 86px 1fr;grid-auto-rows:minmax(28px,auto);gap:0;align-items:anchor-center}
.skc .sub{display:grid;grid-template-columns:83px 141px;grid-auto-rows:minmax(23px,7px);gap:0;font-size:11px}
.skc .sub span-2{border:1px solid black;align-content:center;padding:0 8px}
.skc .sub span{border:1px solid black;align-content:center;direction:rtl;padding:0 2px}
.skc .subtt{background:#0a2351;width:224px;height:41px;corner-shape:bevel;border-radius:0 0 0 19px;color:white;display:flex;justify-content:space-between;align-items:center}
.skc .vel{position:absolute;color:aliceblue;width:87px;height:28px;border:2px solid #23acf2;border-radius:100%;rotate:162deg;margin-left:130px;z-index:1}
.skc .total_amount{display:flex;justify-content:space-between}
.skc .underline{background:#0a2351;width:123px;height:3px}
.skc .in_words{padding:15px 0;max-width:420px}
.skc .r_p{display:flex;justify-content:space-between;width:169px}
.skc .ti{border:1px solid #0a2351;width:14px;height:14px;border-radius:5px}
.skc .r{display:flex;gap:5px;align-self:anchor-center;align-items:center;font-size:12px}
.skc .bd{color:white;width:102px;height:24px;background:#0a2351;corner-shape:bevel;border-radius:0 12px 0 0;align-items:center;display:flex;flex-direction:row-reverse;padding:1px 9px;font-size:13px}
.skc .bds{font-size:9px;margin-left:33px}
.skc .bd1{display:flex;width:175px;justify-content:space-between;flex-direction:row;margin-top:5px}
.skc .t_c{margin-left:33px;margin-top:15px}
.skc .td{width:344px;font-size:9px}
.skc .underline-big{width:221px;height:2px;background:#0a2351}
.skc .br{text-align:-webkit-center;align-self:flex-end;margin-left:83px}
.skc .b{display:flex;margin-top:auto;padding-bottom:10px}
.skc .lb{position:absolute;opacity:0.1;margin-top:37rem;z-index:0}
.skc .lb img{width:27rem;margin-left:14rem}
.skc .lb{opacity:0.1}
.skc .stamp{position:absolute;right:30px;top:23.4rem;font-size:30px;font-weight:700;letter-spacing:.2em;color:#b91c1c;border:3px solid #b91c1c;padding:0 14px;rotate:-12deg;opacity:.55;z-index:3}
.skc .pg{page-break-after:always;break-after:page;margin:0 auto 24px}
.skc .pg:last-child{page-break-after:auto;break-after:auto;margin-bottom:0}
@media print{.skc .main-container{zoom:1.1028;border:none;margin:0 auto}.skc .pg{margin:0 auto}}
`;
