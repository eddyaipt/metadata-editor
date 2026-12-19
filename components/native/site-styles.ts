// The site's own stylesheet, layered on top of the design stage's recipe.
// PageRenderer inlines it after the recipe in every page's <head>, so every
// rule here ships on every page.
//
// Everything is built from the recipe's tokens: the ink ground, the red
// accent, the display and text faces from the recipe. Nothing here fetches,
// executes or covers the page.

export const siteStyles: string = `
:root{
  /* compat layer: legacy token names onto the approved ink recipe */
  --bg:var(--background);
  --muted:var(--text-quiet);
  --text-muted:var(--text-quiet);
  --t-display:clamp(2.5rem,5vw,3.4rem);
  --t-h2:clamp(1.5rem,3vw,1.9rem);
  --t-body:1.0625rem;
  --t-small:.95rem;
  --t-micro:.8125rem;
  --r-card:var(--radius-card);
  --r-ctrl:var(--radius-control);
  --radius:var(--radius-control);
  --field-edge:var(--line);
  --edge:var(--line);
  --inset:var(--background);
  --accent-hover:var(--accent-deep);
  --ink-on-accent:var(--accent-ink);
  --on-accent:var(--accent-ink);
  --notready:var(--text-quiet);
  --ok:var(--secondary);
  --err:#FF9BAF;
  --surface-alt:var(--surface-2);
  --type-heading:var(--font-display);
  --space-group:var(--space-5);
  --space-related:var(--space-4);
  --space-section:var(--space-6);
  --s-seam:clamp(10px,1.2vw,16px);
  --gutter:clamp(16px,4vw,32px);
  --ss-sticky-top:72px;
  --ss-columns:repeat(auto-fit,minmax(240px,1fr));
}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font-family:var(--font-body);font-size:var(--t-body);line-height:1.6}
img{max-width:100%;height:auto}
a{color:var(--text);text-decoration-color:var(--field-edge);text-underline-offset:2px}
a:hover{color:var(--accent-hover)}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
h1,h2,h3{font-family:var(--font-display);font-weight:400;line-height:1.12;margin:0;text-wrap:balance}
p{margin:0;text-wrap:pretty}
ul,ol{margin:0;padding:0}
.container{width:100%;max-width:var(--container);margin-inline:auto;padding-inline:clamp(16px,4vw,32px)}

/* ---- skip link ---- */
.skip-link{position:absolute;left:12px;top:-60px;z-index:60;background:var(--accent);color:var(--ink-on-accent);padding:10px 16px;border-radius:var(--r-ctrl);font-weight:600;text-decoration:none;min-height:44px;display:inline-flex;align-items:center}
.skip-link:focus{top:10px;color:var(--ink-on-accent)}

/* ---- header ---- */
.site-header{background:var(--bg);position:relative;z-index:30}
.site-header .container{display:flex;align-items:center;gap:clamp(16px,3vw,36px);min-height:72px;padding-block:12px}
.brand{display:inline-flex;align-items:center;gap:10px;font-family:var(--font-display);font-size:1.375rem;line-height:1;text-decoration:none;color:var(--text);letter-spacing:.01em}
.brand img{width:30px;height:30px;display:block}
.brand:hover{color:var(--text)}
.nav-links{display:flex;align-items:center;gap:clamp(10px,1.6vw,26px);margin-inline-start:auto}
.nav-links a{display:inline-flex;align-items:center;min-height:44px;padding:0 6px;text-decoration:none;color:var(--muted);font-size:var(--t-small);font-weight:500}
.nav-links a:hover{color:var(--text)}
.nav-links a[aria-current=page]{color:var(--text);box-shadow:inset 0 -2px 0 var(--accent)}
.header-cta{flex:none}
.site-header .btn--primary{width:auto;min-width:0;padding-inline:20px}
.recovery-wrap:empty{display:none}
.recovery-wrap:not(:empty){padding-block:0 12px}
.recovery{background:var(--surface);border:1px solid var(--field-edge);border-radius:var(--r-card);padding:12px 16px;font-size:var(--t-small);color:var(--text);max-width:100%}
.recovery-left{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px}
.recovery-copy{margin:0;flex:1 1 260px;min-width:0;line-height:1.5;overflow-wrap:break-word}
.recovery-left .plan-cta-wrap{width:auto;flex:0 0 auto;max-width:100%}
.recovery-form{display:grid;gap:10px}
.recovery-form label{display:grid;gap:4px;font-size:var(--t-small)}
.recovery-form input[type="email"]{width:100%;max-width:340px;min-height:40px;padding:8px 12px;border-radius:var(--r-ctrl);border:1px solid var(--field-edge);background:var(--bg);color:var(--text);font:inherit;font-size:var(--t-small)}
.recovery-form label:has(input[type="checkbox"]){display:flex;align-items:flex-start;gap:8px}
.recovery-form input[type="checkbox"]{margin-top:3px;width:18px;height:18px;flex:0 0 auto;accent-color:var(--accent)}
@media (max-width:720px){
  .recovery{padding:12px}
  .recovery-left{flex-direction:column;align-items:stretch}
  .recovery-copy{flex:none}
  .recovery-left .plan-cta-wrap{width:100%}
  .recovery-left .btn{width:100%}
}

/* ---- buttons ---- */
.edit-add-field-foot{display:none}
/* The homepage is the editor: a short masthead, then the tool, with no second
   call to action competing with the drop zone on the first screen. */
.first-screen .masthead{font-size:clamp(1.65rem,2.7vw,2.15rem);line-height:1.08;max-width:30ch;margin:0 0 4px}
.first-screen .lede{margin:0 0 12px;max-width:58ch;color:var(--muted);font-size:1rem;line-height:1.45}
@media (min-width:900px){.first-screen .dropzone{min-height:clamp(240px,31vh,300px)}}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border-radius:var(--r-ctrl);border:0;font:inherit;font-weight:600;font-size:var(--t-small);line-height:1.2;text-decoration:none;cursor:pointer;transition:background-color .15s ease,color .15s ease,transform .12s ease}
.btn--primary{background:var(--accent);color:var(--ink-on-accent)}
.btn--primary:hover{background:var(--accent-hover);color:var(--ink-on-accent)}
.btn--primary:active{background:var(--accent-press);color:var(--ink-on-accent);transform:translateY(1px)}
.btn--primary[aria-disabled=true],.btn--primary:disabled{background:var(--notready);color:var(--ink-on-accent);cursor:not-allowed;transform:none}
.btn--outline{background:var(--surface-2);color:var(--text)}
.btn--outline:hover{background:var(--surface-2);color:var(--text)}
.btn--outline:active{background:var(--accent-deep);transform:translateY(1px)}
.btn--outline:disabled{background:var(--accent-deep);color:var(--muted);cursor:not-allowed}
.btn--quiet{background:transparent;color:var(--text);text-decoration:underline;text-underline-offset:3px;padding:0 4px;min-height:44px;font-weight:500}
.btn--quiet:hover{color:var(--accent-hover)}
.btn--quiet:active{color:var(--accent-press)}
.btn--small{min-height:40px;padding:0 14px}
.btn[aria-busy=true]{cursor:progress}

/* ---- hero ---- */
.hero{padding-block:clamp(20px,3.4vw,40px) clamp(16px,2vw,24px);max-width:940px}
.hero h1{font-size:var(--t-display);letter-spacing:-.01em}
.hero-lead{margin-top:14px;color:var(--muted);font-size:1.125rem;line-height:1.5;max-width:64ch}

/* ---- the tool card ---- */
.tool-section{position:relative;padding-bottom:clamp(20px,3vw,36px)}
.tool{background:var(--surface);border-radius:calc(var(--r-card) + 4px);padding:clamp(14px,1.8vw,22px);box-shadow:none;color:var(--text);position:relative}
.tool-top{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:14px}
.tool-title{font-family:var(--font-body);font-size:1.0625rem;font-weight:700;line-height:1.3;overflow-wrap:anywhere}
.tool-sub{margin-top:4px;color:var(--muted);font-size:var(--t-small)}
.tool-local{flex:none;color:var(--muted);font-size:var(--t-micro);text-align:right;max-width:190px}

/* drop zone */
.dropzone{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:260px;padding:28px;background:var(--surface-2);border:3px dashed var(--accent);border-radius:var(--r-card);text-align:center;position:relative;transition:background-color .15s ease,border-color .15s ease}
.dropzone.is-over{background:var(--surface-2);border-color:var(--accent)}
.dropzone.is-arrived{outline:3px solid var(--accent);outline-offset:4px;animation:dz-arrive 1.6s ease-in-out 2}
@keyframes dz-arrive{0%,100%{outline-color:var(--accent)}50%{outline-color:transparent}}
.dropzone-title{font-size:1.375rem;font-weight:700}
.dropzone-sub{color:var(--text);font-size:var(--t-small);max-width:46ch}
.dz-mark{width:44px;height:44px;border-radius:12px;background:var(--bg);display:grid;place-items:center;color:var(--accent);flex:none}
.dz-mark svg{width:24px;height:24px}
.dz-input{position:absolute;top:0;left:0;width:1px;max-width:100%;height:1px;opacity:0;pointer-events:none}
.dz-button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 22px;border-radius:var(--r-ctrl);background:var(--accent);color:var(--ink-on-accent);font-weight:600;font-size:var(--t-small);cursor:pointer}
.dz-button:hover{background:var(--accent-hover)}
.dz-formats{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
.chip{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;font-size:var(--t-micro);font-weight:600;line-height:1.5}
.chip--write{background:var(--accent-deep);color:var(--text)}
.chip--read{background:var(--surface-2);color:var(--muted)}
.chip small{font-weight:400;opacity:.85}

/* facts + actions */
.facts{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 18px;padding:10px 2px 12px;color:var(--text)}
.fact{display:inline-flex;align-items:baseline;gap:6px;font-size:var(--t-small);color:var(--text)}
.fact-k{color:var(--muted)}
.fact-dim{color:var(--muted)}
.fact-file b{overflow-wrap:anywhere}
.fact b{font-weight:600}
.fact--dim{color:var(--muted)}
.tool-actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding-bottom:12px}
.tool-count{color:var(--muted);font-size:var(--t-small)}
.tool-error{background:var(--accent-deep);color:var(--err);padding:12px 14px;border-radius:var(--r-ctrl);font-size:var(--t-small);margin-bottom:12px}
.tool-readonly{background:var(--surface-2);color:var(--text);padding:12px 14px;border-radius:var(--r-ctrl);font-size:var(--t-small);margin-bottom:12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}

/* field tools */
.field-tools{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;justify-content:space-between;padding-bottom:10px}
.filter{display:flex;flex-direction:column;gap:4px;font-size:var(--t-micro);color:var(--muted);flex:1 1 220px;max-width:320px}
.filter input{min-height:40px;padding:0 12px;border-radius:var(--r-ctrl);border:1px solid var(--field-edge);background:var(--bg);color:var(--text);font:inherit;font-size:var(--t-small)}
.filter input::placeholder{color:var(--text-quiet)}
.add-field{background:var(--surface-2);border-radius:var(--r-card);padding:12px;margin-bottom:12px}
.add-field label{display:block;font-size:var(--t-micro);color:var(--muted);margin-bottom:6px}
.add-field input{width:100%;min-height:42px;padding:0 12px;border-radius:var(--r-ctrl);border:1px solid var(--field-edge);background:var(--bg);color:var(--text);font:inherit;font-size:var(--t-small)}
.add-list{list-style:none;margin-top:8px;max-height:210px;overflow:auto;display:grid;gap:2px}
.add-option{display:flex;width:100%;align-items:baseline;gap:10px;justify-content:space-between;min-height:40px;padding:6px 10px;background:transparent;border:0;border-radius:var(--r-ctrl);color:var(--text);font:inherit;font-size:var(--t-small);text-align:left;cursor:pointer}
.add-option:hover{background:var(--surface-2)}
.add-option span{color:var(--muted);font-size:var(--t-micro);font-family:ui-monospace,"SF Mono",Menlo,monospace}

/* ledger + fields */
.ledger{max-height:min(46vh,380px);overflow:auto;background:var(--inset);border-radius:var(--r-card);padding:6px 10px 10px;overscroll-behavior:contain}
.field-group{padding-top:10px}
.field-head{position:sticky;top:0;z-index:1;background:var(--inset);display:flex;align-items:baseline;gap:10px;padding:6px 2px;flex-wrap:wrap}
.field-head h3{font-family:var(--font-body);font-size:var(--t-small);font-weight:700;letter-spacing:0}
.field-hint{color:var(--muted);font-size:var(--t-micro)}
.field-row{display:grid;grid-template-columns:22px minmax(120px,1fr) minmax(140px,1.5fr) auto;gap:8px;align-items:center;padding:5px 4px;border-radius:8px}
.field-row[data-changed]{background:rgba(242,194,48,.1)}
.field-remove{width:20px;height:20px;margin:0;accent-color:var(--accent);cursor:pointer}
.field-name{display:flex;flex-direction:column;gap:1px;font-size:var(--t-small);color:var(--text);line-height:1.25;overflow-wrap:anywhere}
.field-tag{color:var(--muted);font-size:var(--t-micro);font-family:ui-monospace,"SF Mono",Menlo,monospace;overflow-wrap:anywhere}
.field-input{width:100%;min-height:40px;padding:0 10px;border-radius:var(--r-ctrl);border:1px solid var(--field-edge);background:var(--surface);color:var(--text);font:inherit;font-size:var(--t-small)}
.field-input::placeholder{color:var(--text-quiet)}
.field-input:disabled{background:var(--accent-ink);color:var(--muted);text-decoration:line-through}
.field-undo{background:transparent;border:0;color:var(--accent);font:inherit;font-size:var(--t-micro);text-decoration:underline;cursor:pointer;min-height:28px;padding:0 4px}
.field-empty{color:var(--muted);font-size:var(--t-small);padding:8px 2px}
.empty-value{color:var(--muted)}

/* erase panel */
.erase-panel{background:var(--surface-2);border-radius:var(--r-card);padding:14px;margin-bottom:12px}
.erase-panel h3{font-family:var(--font-body);font-size:1rem;font-weight:700}
.erase-body{color:var(--muted);font-size:var(--t-small);margin-top:4px}
.erase-groups{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:10px}
.check{display:inline-flex;align-items:center;gap:8px;font-size:var(--t-small);cursor:pointer;min-height:32px}
.check input{width:18px;height:18px;accent-color:var(--accent)}
.erase-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:12px}

/* working */
.stages{background:var(--inset);border-radius:var(--r-card);padding:14px;margin-top:12px}
.working-title{font-weight:600;font-size:var(--t-small);margin-bottom:8px}
.bar{height:10px;border-radius:999px;background:var(--surface-2);overflow:hidden}
.bar i{display:block;height:100%;background:var(--accent);border-radius:999px;transition:width .3s ease}
.stage-list{list-style:none;display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:10px;font-size:var(--t-micro);color:var(--muted)}
.stage-list li{display:inline-flex;align-items:center;gap:6px}
.stage-list li[data-done=true]{color:var(--ok)}
.stage-list li[data-now=true]{color:var(--text);font-weight:600}
.working-note{color:var(--muted);font-size:var(--t-micro);margin-top:8px}

/* result */
.result{background:var(--surface-2);border-radius:var(--r-card);padding:16px;margin-top:14px}
.result-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 14px}
.result-head h3{font-family:var(--font-body);font-size:1.0625rem;font-weight:700;overflow-wrap:anywhere}
.result-meta{color:var(--muted);font-size:var(--t-small)}
.diff{list-style:none;margin-top:12px;display:grid;gap:6px}
.diff li{display:grid;grid-template-columns:minmax(120px,.9fr) minmax(0,1.6fr);gap:4px 14px;align-items:baseline;padding:6px 10px;background:var(--inset);border-radius:8px;font-size:var(--t-small)}
.diff-label{font-weight:600}
.diff-old{color:var(--muted);text-decoration:line-through;text-decoration-color:rgba(255,180,162,.7);overflow-wrap:anywhere}
.diff-new{color:var(--ok);overflow-wrap:anywhere}
.result-actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;margin-top:14px}
.result-note{color:var(--muted);font-size:var(--t-micro);margin-top:10px}
.tool-status{font-size:var(--t-small);color:var(--muted);margin-top:10px}
.tool-status:not(:empty){min-height:1.4em;background:rgba(242,194,48,.12);border-radius:10px;padding:8px 12px}
.tool-status[data-tone=error]{color:var(--err)}
.tool-status[data-tone=ok]{color:var(--ok)}
.queue{list-style:none;display:grid;gap:6px;margin:10px 0}
.queue li{display:flex;justify-content:space-between;gap:10px;font-size:var(--t-small);color:var(--muted)}
.tool-footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 0 2px;background:var(--surface);position:sticky;bottom:0;z-index:5;border-radius:0 0 var(--r-card) var(--r-card)}
/* Before a photo the footer holds no action, only the sample credit: keep it in
   the flow so no sticky bar can sit on top of the line's words. */
.tool-footer.tool-footer--flat{position:static;bottom:auto;z-index:auto;background:transparent;padding:10px 0 0;border-radius:0}
.btn--save{min-width:220px}

/* ---- page sections ---- */
.page-prose{padding-block:0}
.section{display:grid;grid-template-columns:minmax(0,320px) minmax(0,1fr);gap:clamp(20px,4vw,56px);padding-block:var(--s-seam);align-items:start;border-top:0}
.section-anchor{display:block;height:0;scroll-margin-top:16px}
.section+.section{padding-top:0;margin-top:var(--s-seam)}
.section-head h2{font-size:var(--t-h2)}
.section-head .section-note{margin-top:10px;color:var(--muted);font-size:var(--t-small)}
.section-body{max-width:60ch}
.section-body .prose{max-width:60ch}
.section-body>*+*{margin-top:16px}
.prose p+p{margin-top:14px}
.prose ul,.prose ol{list-style:none;display:grid;gap:10px;margin-top:12px}
.prose li{position:relative;padding-left:22px}
.prose ul li::before{content:"";position:absolute;left:2px;top:.62em;width:7px;height:7px;border-radius:50%;background:var(--accent)}
.prose ol{counter-reset:step}
.prose ol li{counter-increment:step;padding-left:34px}
.prose ol li::before{content:counter(step);position:absolute;left:0;top:.05em;width:24px;height:24px;border-radius:50%;background:var(--surface-2);color:var(--accent);font-size:var(--t-micro);font-weight:700;display:grid;place-items:center}
.prose a{color:var(--text);text-decoration-color:var(--accent);text-decoration-thickness:1px}
.prose a:hover{color:var(--accent-hover)}
.step-list{display:grid;gap:14px;margin-top:4px}
.step{display:grid;grid-template-columns:30px minmax(0,1fr);gap:12px}
.step-num{width:30px;height:30px;border-radius:50%;background:var(--surface-2);color:var(--accent);font-weight:700;display:grid;place-items:center;font-size:var(--t-small)}
.step h3{font-family:var(--font-body);font-size:1rem;font-weight:700}
.step p{color:var(--muted);font-size:var(--t-small);margin-top:8px}
.item-cards{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-top:14px}
.item-cards li{background:var(--surface);border-radius:var(--r-card);padding:16px}
.item-cards h3{font-family:var(--font-body);font-size:1rem;font-weight:700}
.item-cards p{color:var(--muted);font-size:var(--t-small);margin-top:4px}
/* A long list item reads as a wall when it is one paragraph: when the copy
   marks a break, the first chunk is the point and the rest sits under it. */
.item-cards .entry-lead,.step .entry-lead{color:var(--text)}
/* the space between an item's point and its detail comes from the spacing
   scale: at the reading sizes here a 8-10px margin left the two paragraphs
   nearly touching once the line boxes' leading is subtracted */
.item-cards .entry-detail,.step .entry-detail{color:var(--muted);font-size:12px;margin-top:var(--space-xs-s)}
/* the item's own sub-points: the copy's "- " lines render as a compact
   bulleted list, so a long item reads as itemized points, not a wall */
.entry-points{list-style:none;display:grid;gap:var(--space-3xs);margin:var(--space-xs-s) 0 0;padding:0}
.entry-points li{position:relative;padding-left:18px;color:var(--muted);font-size:12px}
.entry-points li::before{content:"";position:absolute;left:2px;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--accent)}
.table-wrap{overflow-x:auto;margin-top:16px;background:var(--surface);border-radius:var(--r-card);padding:4px 14px 10px}
table{width:100%;border-collapse:collapse;font-size:var(--t-small)}
caption{text-align:left;padding:10px 0 6px;color:var(--muted);font-size:var(--t-micro)}
th,td{text-align:left;padding:9px 10px;vertical-align:top}
thead th{font-weight:700;color:var(--text);border-bottom:1px solid var(--edge)}
tbody tr+tr td{border-top:1px solid rgba(60,114,100,.5)}
td{color:var(--muted)}
td:first-child{color:var(--text);font-weight:500}
.faq-list{margin:16px 0 0;padding:0;list-style:none;display:grid;gap:8px}
.faq-item{background:var(--surface);border-radius:var(--r-card);padding:0}
.chip--sample{cursor:pointer;min-height:40px;padding:6px 16px;background:var(--surface-2);color:var(--text);border:1px solid var(--line,rgba(0,0,0,.18))}
.chip--sample:hover{border-color:var(--accent);color:var(--accent-deep)}
/* the extra samples are quiet text links on the same row: one clear main
   path ("Try the sample photo"), the alternates kept visible but unobtrusive */
.chip--quiet{background:transparent;border-color:transparent;color:var(--muted);text-decoration:underline;text-underline-offset:3px;min-height:24px;padding:2px 4px;font-size:var(--t-micro)}
.chip--quiet:hover{color:var(--accent-deep);border-color:transparent}
.samples{margin-top:12px}
.samples-title{font-size:var(--t-small);font-weight:600;margin-bottom:4px}
.samples-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:8px 0}
.samples-credit{font-size:var(--t-micro);color:var(--muted)}
.tool-edit-note{flex:1 0 100%;grid-column:1/-1;margin:2px 0 0;padding:8px 12px;border-radius:var(--r-ctrl);background:rgba(242,194,48,.12);color:var(--text);font-size:var(--t-small)}
/* the aside beside the tool's how-it-works steps, so the two-column
   section never leaves an empty half */
.tool-aside{background:var(--surface);border:1px solid var(--line,rgba(0,0,0,.18));border-radius:var(--r-card);padding:16px 18px;display:grid;gap:10px;align-content:start}
.tool-aside figcaption{font-size:var(--t-micro);font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)}
.tool-aside dl{display:grid;grid-template-columns:auto auto;gap:6px 14px;margin:0}
.tool-aside dt{color:var(--muted);font-size:var(--t-small)}
.tool-aside dd{margin:0;font-weight:700;text-align:right}
.tool-aside > p{margin:0;color:var(--muted);font-size:var(--t-micro)}
.faq-item summary,.faq-question{cursor:pointer;list-style:none;padding:18px 20px;font-weight:600;font-size:1rem;display:flex;gap:10px;align-items:center;justify-content:space-between;min-height:56px;width:100%;background:transparent;border:0;color:inherit;text-align:left;font-family:inherit}
.faq-item summary::-webkit-details-marker{display:none}
.faq-question-text{flex:1;text-align:left}
.faq-mark{color:var(--accent);font-weight:700;width:14px;flex:none;line-height:1;text-align:center}
.faq-item summary::before{content:"+";color:var(--accent);font-weight:700;width:14px;flex:none}
.acct-center{align-items:center}
.acct-grid{place-items:center}
.faq-item[open] summary::before{content:"+";transform:rotate(45deg)}
.faq-body .faq-list,.section-body .faq-list{margin:0}
.faq-item p{padding:0;color:var(--muted);font-size:var(--t-small);max-width:64ch;text-align:left}
.faq-item .faq-answer{padding:0 16px 16px;text-align:left}
.faq-item summary::-moz-list-bullet{display:none}
.tool-link{display:inline-flex;align-items:center;gap:8px}

/* ---- inner page hero ---- */
.page-hero{padding-block:clamp(28px,4vw,52px) clamp(8px,1.5vw,16px)}
.page-hero h1{max-width:46ch;font-size:clamp(2rem,3.2vw,2.875rem);max-width:46ch}
.page-hero p{margin-top:12px;color:var(--muted);font-size:1.0625rem;max-width:64ch}

/* ---- legal pages: contents rail + prose ---- */
.legal{display:grid;grid-template-columns:minmax(0,1fr);gap:clamp(20px,4vw,48px);padding-block:clamp(8px,2vw,20px) var(--s-seam);align-items:start}
.contents{position:sticky;top:16px;background:var(--surface);border-radius:var(--r-card);padding:14px}
.contents p{font-size:var(--t-micro);color:var(--muted);margin-bottom:6px}
.contents ol{list-style:none;display:grid;gap:2px;counter-reset:c}
.contents li{counter-increment:c}
.contents a{display:block;padding:6px 4px;font-size:var(--t-small);color:var(--muted);text-decoration:none;border-radius:6px}
.contents a:hover{color:var(--text);background:var(--surface-2)}
.legal-body{max-width:72ch}
.legal-body section{scroll-margin-top:24px;padding-bottom:26px}
.legal-body section+section{padding-top:26px;border-top:1px solid rgba(60,114,100,.45)}
.legal-body h2{font-size:1.5rem;margin-bottom:10px}
.legal-body p+p{margin-top:12px}
.legal-body ul{list-style:none;display:grid;gap:8px;margin-top:12px}
.legal-body li{padding-left:20px;position:relative;color:var(--text)}
.legal-body li::before{content:"";position:absolute;left:2px;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--secondary)}
.legal-meta{color:var(--muted);font-size:var(--t-small);margin-top:10px}

/* ---- pricing ---- */
.pricing-hero{padding-block:clamp(28px,4vw,48px) 10px}
.pricing-hero h1{font-size:clamp(2rem,3.4vw,3rem)}
.pricing-hero p{margin-top:12px;color:var(--muted);max-width:64ch}
.toggle{display:inline-flex;gap:4px;padding:4px;background:var(--surface);border-radius:999px;margin-top:18px}
.toggle button{min-height:44px;padding:0 18px;border:0;border-radius:999px;background:transparent;color:var(--muted);font:inherit;font-size:var(--t-small);font-weight:600;cursor:pointer}
.toggle button[aria-pressed=true]{background:var(--accent);color:var(--ink-on-accent)}
.toggle button:hover{color:var(--text)}
.toggle button[aria-pressed=true]:hover{color:var(--ink-on-accent)}
.plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin-top:26px;align-items:stretch}
/* The three tiers are compared side by side across the whole content width,
   not squeezed into a reading column: each card keeps enough width for its
   price, its list and its own button, and one row's cards share a height. */
.section--plans{grid-template-columns:minmax(0,1fr)}
.section--plans .section-body{max-width:none}
/* every price on one screen: the three plans side by side, toggle above them */
.section--plans .plans{grid-template-columns:repeat(3,minmax(0,1fr))}
@media (max-width:900px){.section--plans .plans{grid-template-columns:minmax(0,1fr)}}
.plan-badge{display:inline-block;margin:0 0 8px;padding:2px 10px;border:1px solid currentColor;border-radius:999px;font-size:.8em;font-weight:600;letter-spacing:.02em}
.section--plans .plan{height:100%}
.section--plans .plan > .btn{margin-top:auto}
.plan{background:var(--surface);border-radius:var(--r-card);padding:22px 20px;display:flex;flex-direction:column;gap:12px}
.plan--featured{background:var(--surface-2);outline:2px solid var(--accent);outline-offset:-2px}
.plan-rank{font-size:var(--t-micro);color:var(--accent);font-weight:700}
.plan h2{font-size:1.5rem}
.plan-price{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.plan-figure{font-family:var(--font-display);font-size:2.75rem;line-height:1}
.plan-per{color:var(--muted);font-size:var(--t-small)}
.plan-then{color:var(--muted);font-size:var(--t-micro)}
.plan-who{color:var(--text);font-size:var(--t-small)}
.plan-features{list-style:none;display:grid;gap:8px;font-size:var(--t-small);color:var(--muted)}
.plan-features li{position:relative;padding-left:20px}
.plan-features li::before{content:"";position:absolute;left:2px;top:.6em;width:7px;height:7px;border-radius:50%;background:var(--secondary)}
.plan .btn{margin-top:auto;width:100%}
.compare{margin-top:clamp(28px,4vw,44px)}
.compare h2{font-size:var(--t-h2)}
.plan-note{color:var(--muted);font-size:var(--t-micro);margin-top:10px}
/* the refund/cancel promise sits beside the offer: right under the paid CTA */
.plan-refund{color:var(--muted);font-size:var(--t-micro);margin-top:0}
.plan-refund a{color:inherit;text-decoration:underline}
/* the buy button's own loading and failure line, under the button it belongs to */
.plan-cta-wrap{display:grid;gap:8px;width:100%}
.plan-cta-status{margin:0;font-size:var(--t-micro);line-height:1.4}
.plan-cta-status[role="status"]{color:var(--text)}
.plan-cta-status[role="alert"]{color:var(--accent)}
.plan-cta-note{margin:0;font-size:var(--t-micro);line-height:1.4;color:var(--muted)}
/* the real results figure under the plans grid */
.weekly-results{color:var(--muted);font-size:var(--t-small);margin-top:4px}
.weekly-results strong{color:var(--text)}

/* ---- contact ---- */
.contact-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(20px,4vw,52px);padding-block:10px var(--s-seam);align-items:start}
.contact-form{background:var(--surface);border-radius:var(--r-card);padding:clamp(16px,2.4vw,26px);display:grid;gap:14px}
.contact-form h2{font-size:1.5rem}
.field{display:grid;gap:6px}
.field label{font-size:var(--t-small);font-weight:600}
.field .hint{color:var(--muted);font-size:var(--t-micro)}
.field input,.field textarea{width:100%;min-height:44px;padding:10px 12px;border-radius:var(--r-ctrl);border:1px solid var(--field-edge);background:var(--bg);color:var(--text);font:inherit;font-size:var(--t-small)}
.field textarea{min-height:150px;resize:vertical}
.field input::placeholder,.field textarea::placeholder{color:var(--text-quiet)}
.form-status{font-size:var(--t-small);color:var(--muted);min-height:1.4em}
.form-status[data-tone=ok]{color:var(--ok)}
.form-status[data-tone=error]{color:var(--err)}
.contact-aside{display:grid;gap:16px;align-content:start}
.contact-aside h2{font-size:1.5rem}
.contact-aside p{margin:0 0 10px;color:var(--muted);font-size:var(--t-small)}
.contact-aside ul{list-style:none;display:grid;gap:10px}
.contact-aside li{color:var(--muted);font-size:var(--t-small);padding-left:20px;position:relative}
.contact-aside li::before{content:"";position:absolute;left:2px;top:.6em;width:6px;height:6px;border-radius:50%;background:var(--accent)}

/* ---- footer ---- */
.site-footer{margin-top:clamp(24px,4vw,48px);background:var(--inset);color:var(--text);padding-block:clamp(28px,4vw,44px) 20px}
.site-footer .container{display:grid;grid-template-columns:minmax(0,1.2fr) repeat(3,minmax(0,.8fr));gap:clamp(18px,3vw,40px)}
.footer-brand{display:grid;gap:10px;align-content:start}
.footer-brand .brand{font-size:1.25rem}
.footer-note{color:var(--muted);font-size:var(--t-micro);line-height:1.6;max-width:42ch}
.footer-group h2{font-family:var(--font-body);font-size:var(--t-micro);font-weight:700;letter-spacing:0;color:var(--text)}
.footer-group ul{list-style:none;display:grid;gap:2px;margin-top:6px}
.footer-group a{display:inline-flex;align-items:center;min-height:44px;font-size:var(--t-small);color:var(--muted);text-decoration:none}
.footer-group a:hover{color:var(--accent-hover)}
.footer-base{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px 20px;justify-content:space-between;align-items:center;margin-top:10px;padding-top:14px;color:var(--muted);font-size:var(--t-micro)}
.footer-base a{color:var(--muted);text-decoration:underline;text-underline-offset:2px;display:inline-flex;align-items:center;min-height:28px}

/* ---- responsive ---- */
@media (max-width:900px){
  .section,.legal,.contact-grid{grid-template-columns:1fr;gap:18px}
  .contents{position:static;order:-1}
  .plans{grid-template-columns:1fr}
  .site-footer .container{grid-template-columns:1fr 1fr}
  .footer-brand{grid-column:1/-1}
  .tool-local{max-width:140px}
}
@media (max-width:720px){
  .site-header .container{min-height:60px;gap:10px;flex-wrap:nowrap}
  .brand{font-size:1.125rem}
  .nav-links{gap:4px}
  .nav-links a{font-size:var(--t-micro);padding:0 4px;min-height:44px}
  .header-cta{padding-inline:12px;font-size:var(--t-micro)}
  .hero{padding-block:16px 10px}
  .hero h1{font-size:clamp(1.9rem,7vw,2.5rem)}
  .hero-lead{font-size:1rem}
  .tool{padding:12px}
  .tool-top{flex-direction:column;gap:4px}
  .tool-local{text-align:left;max-width:none}
  .dropzone{min-height:200px;padding:18px}
  .ledger{max-height:none;overflow:visible}
  .tool-aside dl{grid-template-columns:1fr}
  .tool-aside dd{text-align:left}
  .field-row{grid-template-columns:22px minmax(0,1fr);gap:6px 8px;padding:8px 6px;background:var(--surface);border-radius:10px;margin-top:6px}
  .field-row[data-changed]{background:var(--surface-2)}
  .field-input{grid-column:1/-1;min-height:44px}
  .field-undo{grid-column:2;justify-self:start}
  .field-head{position:static;background:transparent}
  .tool-footer{position:sticky;bottom:0;padding:10px 0 4px;z-index:5}
  .btn--save{width:100%;min-width:0}
  .diff li{grid-template-columns:1fr}
  .site-footer .container{grid-template-columns:1fr}
  .plan-figure{font-size:2.5rem}
}
@media (prefers-reduced-motion:reduce){
  .btn,.bar i{transition:none}
}
/* ---- pricing period toggle (pricing page) ---- */
.price-period{display:flex;gap:8px;margin-top:22px}
.price-period .chip{min-height:44px;padding:8px 18px;cursor:pointer}
.price-period .chip[aria-pressed="true"]{background:var(--accent);color:var(--ink-on-accent);border-color:var(--accent)}
.price-period .chip[aria-pressed="false"]{background:transparent;color:var(--muted)}
.price-period .chip:hover{color:var(--text)}
.price-block .plan .btn{width:100%}
@media (max-width:820px){.price-period{margin-top:16px}}
/* ---- header: brand, one grouped nav, the phone menu ---- */
.nav-drawer{margin-inline-start:auto;display:flex;align-items:center;min-width:0}
.nav-drawer>summary{display:none}
.nav-drawer>.nav-links{margin:0}
.header-cta{margin-inline-start:8px}
.tool-local--top{margin:0 0 10px;color:var(--muted);font-size:var(--t-small)}
@media (max-width:760px){
  .site-header .container{gap:8px}
  .brand{flex:0 0 auto;font-size:1.0625rem;white-space:nowrap;min-width:0}
  .nav-drawer{position:static;flex:none}
  .nav-drawer>summary{display:inline-flex;align-items:center;justify-content:center;list-style:none;min-height:44px;min-width:44px;padding:0 14px;border:1px solid var(--field-edge);border-radius:var(--r-ctrl);background:var(--surface-2);color:var(--text);font:inherit;font-size:var(--t-small);font-weight:600;cursor:pointer}
  .nav-drawer>summary::-webkit-details-marker{display:none}
  .nav-drawer>summary::marker{content:""}
  .nav-drawer>summary:hover{background:var(--surface-2);border-color:var(--text)}
  .nav-drawer>summary:active{background:var(--accent-deep)}
  .site-header .nav-drawer>.nav-links{position:absolute;left:clamp(16px,4vw,32px);right:clamp(16px,4vw,32px);top:calc(100% - 4px);z-index:80;display:flex;flex-direction:column;align-items:stretch;gap:2px;padding:8px;background:var(--surface);border:1px solid var(--field-edge);border-radius:12px;box-shadow:0 18px 44px rgba(0,0,0,.45)}
  .site-header .nav-drawer>.nav-links a{font-size:var(--t-body);padding:0 14px;min-height:48px;border-radius:8px}
  .header-cta{padding-inline:12px;font-size:var(--t-small);margin-inline-start:4px}
  .hero{padding-block:10px 8px}
  .hero h1{font-size:clamp(1.75rem,6.6vw,2.25rem);line-height:1.06}
  .hero-lead{margin-top:8px;font-size:.9375rem;line-height:1.45;max-width:46ch}
  .tool-section{padding-top:4px}
  .tool{padding:12px}
  .tool-top{margin-bottom:10px}
  .tool-title{font-size:1rem}
  .tool-status{margin-bottom:8px;min-height:0}
  .dropzone{min-height:168px;gap:6px;padding:14px}
}
@media (max-width:430px){
  .brand{font-size:1rem;gap:8px}
  .header-cta{padding-inline:10px}
}

/* ---- navigation: a row of links on desktop, one menu button on a phone ---- */
.nav-drawer{display:flex;align-items:center;margin-inline-start:auto;min-width:0}
.nav-toggle{display:none}
.theme-toggle{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 12px;border:1px solid var(--field-edge);border-radius:var(--r-ctrl);background:var(--surface-2);color:var(--muted,var(--text-quiet));font:inherit;font-size:var(--t-small);font-weight:600;cursor:pointer}
.theme-toggle:hover{color:var(--text);border-color:var(--text)}
.theme-toggle:active{background:var(--accent-deep);color:#fff}
.nav-toggle-bars{display:none}
@media (max-width:760px){
  .theme-toggle{display:none}
  .nav-drawer{position:static;flex:none;margin-inline-start:auto}
  .nav-toggle{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border:1px solid var(--field-edge);border-radius:var(--r-ctrl);background:var(--surface-2);color:var(--text);font:inherit;font-size:var(--t-small);font-weight:600;cursor:pointer}
  .nav-toggle-bars{display:block;width:16px;height:2px;background:currentColor;box-shadow:0 5px 0 currentColor,0 -5px 0 currentColor;border-radius:2px}
  .nav-toggle:hover{background:var(--surface-2);border-color:var(--text)}
  .nav-toggle:active{background:var(--accent-deep)}
  .site-header .nav-drawer .nav-links{display:none}
  .site-header .nav-drawer[data-open="1"] .nav-links{display:flex;flex-direction:column;align-items:stretch;gap:2px;position:absolute;left:clamp(16px,4vw,32px);right:clamp(16px,4vw,32px);top:calc(100% - 4px);z-index:80;padding:8px;background:var(--surface);border:1px solid var(--field-edge);border-radius:12px;box-shadow:0 18px 44px rgba(0,0,0,.45)}
  .site-header .nav-drawer .nav-links a{display:flex;align-items:center;min-height:48px;padding:0 14px;border-radius:8px;font-size:var(--t-body)}
  .header-cta{flex:none;min-height:40px;padding-inline:12px;font-size:var(--t-small)}
}

/* Tool note sits on its own line; header action folds on a phone. */
.tool-local--top{flex:1 1 100%;grid-column:1/-1;min-width:0;max-width:70ch;margin:0 0 10px;color:var(--muted);font-size:var(--t-small);line-height:1.45}
@media (max-width:560px){.header-cta{display:none}}

/* Figures drawn from the tool's own model: a photo's byte layout and the
   field sheet. They sit under the section they prove. */
.section-fig{grid-column:1/-1;margin:2px 0 0}
/* reading paragraphs inside a full-width figure block keep the page's measure */
.section-fig > p{max-width:60ch;margin-inline:auto}
.section-fig .tool-aside{max-width:60ch;margin-inline:auto}
.fig{margin:0;display:grid;gap:10px;background:var(--surface);border-radius:var(--r-card);padding:clamp(14px,2vw,20px)}
.fig figcaption{font-size:var(--t-small);color:var(--muted);line-height:1.5;max-width:78ch}
.fig-title{font-size:var(--t-body);font-weight:700;color:var(--text);margin:0}
.bytes{display:grid;grid-template-columns:minmax(0,2.4fr) minmax(0,1fr);gap:8px;align-items:stretch}
.bytes-seg{display:flex;flex-direction:column;justify-content:center;gap:3px;padding:12px 14px;border-radius:10px;font-size:var(--t-micro);line-height:1.35;min-height:64px}
.bytes-meta{background:var(--inset);color:var(--text)}
.bytes-head{font-weight:700}
.bytes-img{background:var(--accent);color:var(--ink-on-accent);font-weight:700}
.fig-legend{display:flex;flex-wrap:wrap;gap:6px 20px;font-size:var(--t-micro);color:var(--muted)}
.fig-legend span{display:inline-flex;align-items:center;gap:7px}
.fig-dot{width:9px;height:9px;border-radius:50%;display:inline-block;flex:0 0 auto}
.fig-dot-meta{background:var(--edge)}
.fig-dot-img{background:var(--accent)}
.field-sheet{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;align-items:stretch}
.fs-group{display:flex;flex-direction:column;gap:8px;background:var(--inset);border-radius:10px;padding:12px}
.fs-name{font-size:var(--t-small);font-weight:700;color:var(--text)}
.fs-tag{overflow-wrap:anywhere;word-break:break-word;font-size:var(--t-micro);color:var(--text);background:var(--surface);border-radius:6px;padding:3px 7px;line-height:1.35;align-self:flex-start}
.fs-tag--private{box-shadow:inset 0 0 0 2px var(--accent)}
.fs-hint{font-size:var(--t-micro);color:var(--muted)}
/* One desktop screen: the fields, the Save button and the result sit in one
   row, each column scrolling on its own, so the receipt and the download
   appear beside the fields the visitor just edited. */
@media (min-width:980px){
  .tool-body{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:16px;align-items:start}
  .tool-main{display:flex;flex-direction:column;gap:10px;min-width:0}
  .tool-main .ledger{max-height:calc(100vh - 560px);min-height:150px}
  /* The home page's fields-by-group figure is a static figure, not a scroll
     region: cap the grid by rows instead of clipping it, so nothing inside it
     is cut off or made scrollable behind the visitor. */
  #fields-by-group .field-sheet{max-height:none;overflow:visible;padding-right:0}
  .tool-side{display:flex;flex-direction:column;gap:10px;min-width:0}
  .tool-foot-wrap{display:flex;flex-wrap:wrap;gap:10px;align-items:center;position:sticky;top:12px;z-index:5}
  .tool-side .result .diff{max-height:150px;overflow:auto}
  .tool-side .batch-list{max-height:190px;overflow:auto}
}
@media (max-width:820px){
  .field-sheet{grid-template-columns:repeat(2,minmax(0,1fr))}
  .bytes{grid-template-columns:minmax(0,1fr)}
}

/* first screen: the hero aligns with the container edge, shorter so the tool fits */
.hero{margin-inline:auto;max-width:var(--container);padding-block:clamp(14px,2.4vw,26px) clamp(12px,1.6vw,18px)}
.hero h1{max-width:24ch}
.hero-lead{max-width:76ch;margin-top:10px;font-size:1.0625rem}
/* no empty readout: the status line draws only when it has words */
.tool .tool-status:empty{min-height:0;margin:0;padding:0;background:none;border:0;box-shadow:none}
.tool .tool-local{font-size:var(--t-micro)}

/* Links inside running copy are underlined, so a link is visible without
   relying on colour (WCAG 1.4.1) on every ground the page uses. */
.legal-body a,.item-cards a,td a,th a,.aside-list a,.page-hero a:not(.btn),li a:not(.btn){text-decoration:underline;text-underline-offset:2px}
/* Billing chips: one token pair, readable pressed and at rest. */
.price-period .chip[aria-pressed="true"]{background:var(--accent);color:var(--ink-on-accent);border-color:var(--accent)}
.price-period .chip[aria-pressed="false"]:hover{color:var(--text)}
/* Lists are lists: a marker and a lead phrase, not a grid of boxes. */
.item-cards{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px 40px;margin-top:16px}
.item-cards li{position:relative;padding:0 0 0 20px;border:0;background:none;border-radius:0}
.item-cards li::before{content:"";position:absolute;left:0;top:.55em;width:7px;height:7px;border-radius:2px;background:var(--secondary)}
.item-cards h3{font-size:1rem;margin:0}
.item-cards p{color:var(--muted);font-size:var(--t-small);margin:4px 0 0}
/* Long tokens wrap instead of widening a column past the screen. */
h1,h2,h3,p,li,td,th,dd,a,code,.page-lede{overflow-wrap:anywhere}
/* Legal pages: a fixed sidebar only where there is room for it. */
.legal{grid-template-columns:minmax(0,1fr)}
@media (max-width:720px){.legal{grid-template-columns:minmax(0,1fr)}}
.legal-body{min-width:0}
.table-wrap th:first-child,.table-wrap td:first-child{min-width:96px}
.table-wrap:focus-visible{outline:2px solid var(--accent);outline-offset:2px}

/* running-copy links: underlined, so the link is visible without colour (WCAG 1.4.1) */
main p a:not(.btn):not(.chip),main li a:not(.btn):not(.chip),main td a,main th a,main dd a,main figcaption a{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:2px}
/* a section reads as one column: heading above its body, one measure for both */
.section{grid-template-columns:minmax(0,1fr)}
/* one reading column, one measure, centred in the container so no screen
   leaves an empty half beside it (the layout review's half-width column) */
.section-head,.section-body{max-width:60ch;width:100%;min-width:0;margin-inline:auto}
.section-fig,.prose,.table-wrap{min-width:0;max-width:100%}
.section-head{margin-bottom:14px}
.prose li+li,.item-cards li+li{margin-top:10px}
.item-cards{grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))}
.table-wrap th:first-child,.table-wrap td:first-child{min-width:120px}
/* narrow screens: a wide table restacks as labelled rows inside its own box */
@media (max-width:560px){
  .table-wrap{overflow-x:visible}
  .table-wrap table{display:block;width:100%}
  .table-wrap thead{display:none}
  .table-wrap tbody{display:block}
  .table-wrap tr{display:block;padding:12px 0}
  .table-wrap tr+tr{border-top:1px solid var(--line)}
  .table-wrap th[scope="row"]{display:block;border:0;padding:0;font-weight:700}
  .table-wrap td{display:block;border:0;padding:2px 0 0}
  .table-wrap td[data-label]::before{content:attr(data-label) ": ";color:var(--muted);font-weight:600}
}

/* ---- reading measure and page length (repair pass) ----
   Cards and lists that carry a paragraph are set in one column on the legal
   pages, so a line runs about 60-75 characters instead of 36-41 inside a
   340px card. The home page's step list and field sheet run in two and three
   columns on a desktop so the same copy is read in about five screens. */
.legal-body .item-cards{grid-template-columns:minmax(0,1fr)}
.fs-group li{display:flex;align-items:baseline;justify-content:space-between;gap:6px;flex-wrap:wrap;padding-block:1px;line-height:1.45}
.field-sheet{align-items:stretch;grid-auto-rows:1fr}
@media (max-width:820px){.field-sheet{align-items:start}}
@media (min-width:900px){
  .legal-body .step-list{grid-template-columns:minmax(0,1fr)}
  .step-list{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 32px}
  .field-sheet{grid-template-columns:repeat(3,minmax(0,1fr))}
  .fs-group ul{columns:2;column-gap:16px}
}

/* The home page's reference depth sits beside its reading text on a desktop
   screen, so the same words the visitor decides with need five screens
   instead of seven: the figure next to the steps it draws, the field sheet
   next to the group list, the two long lists split in half. */
@media (min-width:1000px){
  #tool,#fields-by-group{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);column-gap:clamp(24px,3vw,44px)}
  #tool > .section-head,#fields-by-group > .section-head{grid-column:1 / -1;margin-inline:0}
  #tool > .section-body,#fields-by-group > .section-body{grid-column:1;grid-row:2;min-width:0}
  #tool > .section-fig{grid-column:2;grid-row:2;margin:0;min-width:0}
  /* The group list reads in one measure and the field sheet that draws it sits
     beside it, so the section occupies one screen instead of two. */
  #fields-by-group{grid-template-columns:minmax(0,1fr)}
  #fields-by-group > .section-head{grid-column:1}
  #fields-by-group > .section-body{grid-column:1;grid-row:2;max-width:none;margin-inline:0}
  #fields-by-group > .section-body .item-cards{grid-template-columns:repeat(2,minmax(0,1fr))}
  #fields-by-group > .section-fig{grid-column:1;grid-row:3;margin:0;min-width:0}
  #fields-by-group .field-sheet{grid-template-columns:repeat(3,minmax(0,1fr))}
  #fields-by-group .fs-group ul{columns:2;column-gap:14px}

  #about-this-tool .item-cards{grid-template-columns:repeat(2,minmax(0,1fr))}
  #formats-and-limits .section-body{max-width:none}
  #formats-and-limits > .section-head{margin-inline:0}
  #formats-and-limits .item-cards{grid-template-columns:repeat(2,minmax(0,1fr))}
}

/* ---- density: the home page's depth, said once and set tight ----
   The page reads in about five screens at 1440x900 (page-length review);
   these are the same measures and spacing, only closer together: no copy
   is removed and every block keeps its own text. */
:root{--s-seam:clamp(8px,1.1vw,14px)}
.hero{padding-block:clamp(14px,2vw,26px) 10px}
.tool-footnote{margin-top:8px;font-size:13px}
.section-head{margin-bottom:9px}
.section h2,.section-head h2{font-size:1.375rem}
.step p{font-size:13px}
.step-list{gap:10px}
#about-this-tool .item-cards p{font-size:13px}
#about-this-tool .item-cards{gap:12px 24px}
#formats-and-limits .item-cards{gap:10px 24px}
#formats-and-limits .item-cards p{font-size:13px}
#formats-and-limits .item-cards li{padding-bottom:2px}
.table-wrap table{font-size:.92rem}
.table-wrap th,.table-wrap td{padding-block:5px}
#fields-by-group .fs-group{padding:9px;gap:5px}
#fields-by-group .fs-group li{padding-block:0;line-height:1.32}
#faq details,#faq .faq-item{padding-block:0}

/* Text blocks share one reading measure. Inside the multi-column layouts the
   home page uses to keep its length down, a card or a step set in one of two
   or three columns was only 245-355px wide, about 17-44 characters a line;
   a span that crosses the columns gives the paragraph a line of about 45-75
   characters while the cards themselves stay as they are. */
.step{grid-template-columns:30px minmax(0,1fr)}
.item-cards li{display:grid;grid-template-columns:minmax(0,1fr)}
.fig-legend{display:block}
.fig-legend span{display:flex;margin-bottom:4px}
@media (min-width:900px){
  .step-list{grid-template-columns:minmax(0,1fr);gap:0}
  /* A step list scans as a row per step: the number and its bold phrase lead
     the left column, the body reads beside it at the same measure, and a rule
     between rows marks each step as its own point. */
  .step{grid-template-columns:30px minmax(9rem,12rem) minmax(0,1fr);column-gap:clamp(14px,2vw,30px);row-gap:10px;align-items:baseline;padding-block:10px}
  .step+.step{border-top:1px solid var(--line)}
  .step-text{display:contents}
  .step h3{grid-column:2}
  .step p{grid-column:3;margin-top:0}
  .step .entry-detail,.step .entry-points{grid-column:3;margin-top:var(--space-xs-s)}
  .legal-body .item-cards,#fields-by-group > .section-body .item-cards,#about-this-tool .item-cards,#formats-and-limits .item-cards,#gps-and-location .item-cards{grid-template-columns:minmax(0,1fr)}
  /* A long list scans as a label column: each item's bold phrase leads its
     own left column, the body reads beside it at the same measure, and a rule
     between rows marks each item as its own point. */
  #fields-by-group > .section-body .item-cards,#about-this-tool .item-cards,#gps-and-location .item-cards{gap:0}
  #fields-by-group > .section-body .item-cards li,#about-this-tool .item-cards li,#gps-and-location .item-cards li{grid-template-columns:minmax(9.5rem,12rem) minmax(0,1fr);column-gap:clamp(16px,2.5vw,36px);row-gap:0;align-items:baseline;padding-left:0}
  /* without an explicit column the item's detail paragraph auto-placed into
     the narrow label column under the title; every body block reads beside it */
  #fields-by-group > .section-body .item-cards li h3,#about-this-tool .item-cards li h3,#gps-and-location .item-cards li h3{grid-column:1}
  #fields-by-group > .section-body .item-cards li p,#about-this-tool .item-cards li p,#gps-and-location .item-cards li p,#fields-by-group > .section-body .item-cards li .entry-points,#about-this-tool .item-cards li .entry-points,#gps-and-location .item-cards li .entry-points{grid-column:2}
  #fields-by-group > .section-body .item-cards li::before,#about-this-tool .item-cards li::before,#gps-and-location .item-cards li::before{content:none}
  #fields-by-group > .section-body .item-cards li p,#about-this-tool .item-cards li p,#gps-and-location .item-cards li p{margin:0}
  #fields-by-group > .section-body .item-cards li p+p,#about-this-tool .item-cards li p+p,#gps-and-location .item-cards li p+p,#fields-by-group > .section-body .item-cards li .entry-points,#about-this-tool .item-cards li .entry-points,#gps-and-location .item-cards li .entry-points{margin-top:var(--space-xs-s)}
  #fields-by-group > .section-body .item-cards li+li,#about-this-tool .item-cards li+li,#gps-and-location .item-cards li+li{margin-top:0;padding-top:10px;border-top:1px solid var(--line)}
  /* A small plan card and the contact list read in one column as rows; beside
     another in a row they were 245-355px wide, under 45 characters a line. */
  .plans,.item-cards,.plan-who,.plan-notes,.price-block .plan{max-width:none}
  .plan .plan-who,.item-cards li p,.item-cards li span:not(.card-kicker){max-width:68ch}
}

/* ---- phone: the field list folds into cards; Add field and Save stay on a pinned bottom bar ---- */
@media (max-width:720px){
  .tool-body .edit-add-field{display:none}
  /* the pinned bar's Add field opens the hidden picker inside .tool-main, so
     the fields grid must not scroll on its own between them */
  .tool-main{overflow:visible}
  .tool-foot-wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;position:sticky;top:auto;bottom:0;z-index:30;margin-top:0;padding:10px 6px calc(10px + env(safe-area-inset-bottom,0px));background:var(--surface);border-radius:14px 14px 0 0;box-shadow:0 -10px 20px rgba(0,0,0,.35),0 -1px 0 var(--line)}
  .tool-foot-wrap .btn{width:100%;min-width:0;min-height:48px}
  .tool-foot-wrap .tool-count{grid-column:1/-1;margin:0;order:-1}
  .tool-foot-wrap .s-ready,.tool-foot-wrap .s-changed,.tool-foot-wrap .s-done,.tool-foot-wrap .s-error{grid-column:1/-1}
  .edit-add-field-foot{display:inline-flex}
  .add-field{scroll-margin-bottom:110px}
}

/* ---- /metadata-standards/: the before/after figure of one photo ---- */
.standards-figure{margin:18px 0 0}
.fig-lanes{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.fig-lane{background:var(--surface);border:1px solid var(--line,var(--line));border-radius:14px;padding:14px 16px}
.fig-lane-title{margin:0 0 10px;font-size:15px;letter-spacing:.01em;color:var(--accent)}
/* Screen readers get the columns' labels; the rows already say their block. */
.fig-lane-title--sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.fig-rows{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.fig-rows li{display:grid;grid-template-columns:76px minmax(0,1fr) auto;gap:8px;align-items:baseline;font-size:14px;line-height:1.35;padding:0;border:0}
.fig-block{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,var(--text-quiet))}
.fig-value{font-weight:600;white-space:nowrap}
.fig-value--removed{color:var(--accent)}
.fig-value--absent{color:var(--muted,var(--text-quiet));font-weight:400}
.standards-figure figcaption{margin-top:12px;font-size:14px;line-height:1.5;color:var(--muted,var(--text-quiet));max-width:68ch}
@media (min-width:820px){
  .fig-lanes{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px}
}
@media (max-width:520px){
  .fig-rows li{grid-template-columns:minmax(0,1fr) auto;row-gap:2px}
  .fig-field{grid-column:1/-1;grid-row:2}
  .fig-value{grid-column:2;grid-row:1}
  .fig-block{grid-column:1/-1}
}
/* closing action: a text link aligned with the content edge (a button's padding put its label 18px inside the shared edge), laid out with a gap so the closing links never run together */
.back-to-tool .section-body{max-width:none;display:flex;flex-wrap:wrap;align-items:baseline;gap:10px 18px}
.back-to-tool .section-body>*+*{margin-top:0}
.back-link{display:inline-flex;align-items:center;min-height:24px;font-size:var(--t-h3,20px);font-weight:600;color:var(--accent);text-decoration:underline;text-underline-offset:4px;cursor:pointer}
.back-link:hover{color:var(--accent-hover,var(--accent));text-underline-offset:6px}
.back-link:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:4px}
/* the header's sign-in area overflows a 390px screen; the phone menu carries the list layout */
.nav-account--mobile{display:none}
@media (max-width:720px){
  .nav-account--desktop{display:none}
  .nav-drawer[data-open="1"] .nav-account--mobile{display:block}
}
`;
