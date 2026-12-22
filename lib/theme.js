// One place for the site-wide look. Delete its use in pages/_app.js to undo.
export const THEME_CSS = `
:root{--navy:#0b1024;--navy-mid:#131a36;--surf:#171f40;--surf2:#212b55;--teal:#22d3b6;--r:16px;
  --font:'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',sans-serif;
  --fd:var(--font);--fb:var(--font);--fm:var(--font);--fq:var(--font);--fqh:var(--font);--font-d:var(--font);--font-b:var(--font);--qx-font-display:var(--font)}
body,button,input,select,textarea,h1,h2,h3,h4{font-family:var(--font)!important}
body::before{content:'';position:fixed;inset:0;z-index:-1;pointer-events:none;
  background:radial-gradient(60vw 50vh at 0% 0%,rgba(99,102,241,.16),transparent 70%),radial-gradient(50vw 50vh at 100% 100%,rgba(34,211,182,.12),transparent 70%)}
.card{border-radius:var(--r);box-shadow:0 8px 24px rgba(3,7,30,.18)}
button{transition:transform .15s,filter .15s,background-color .15s}
button:not(:disabled):hover{filter:brightness(1.08)}
button:not(:disabled):active{transform:scale(.98)}
.btn-t,.btn-t-sm,.btn-outline{border-radius:12px}
:focus-visible{outline:2px solid var(--teal);outline-offset:2px}
.nb{border-radius:12px}
.nb i{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;margin-right:8px;border-radius:9px;background:rgba(127,140,200,.16)}
.nb.active i{background:var(--teal);color:#07122b}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;
