export const RESPONSIVE_CSS = `
html{-webkit-text-size-adjust:100%}
html body{font-family:Inter,system-ui,sans-serif;line-height:1.6;overflow-wrap:break-word}
html body h1,html body h2,html body h3,html body h4{font-family:Poppins,Inter,sans-serif;line-height:1.3;margin-block:0 .6em}
html body p{margin-block:0 .75em}
html body button,html body input,html body select,html body textarea{font-family:inherit;line-height:1.4}
html body img{max-width:100%;height:auto}
html body table{line-height:1.45}
@media(max-width:768px){
html body input:not([type=checkbox]):not([type=radio]),html body select,html body textarea{font-size:16px;max-width:100%}
html body button,html body select{min-height:44px}
html body .pt-tabs{display:flex;flex-wrap:nowrap;overflow-x:auto;gap:6px}
html body .pt-tab{flex:0 0 auto;white-space:nowrap}
html body .pt-stat-g{grid-template-columns:repeat(2,minmax(0,1fr))}
html body .card,html body .pt-card,html body .ct article{padding:14px}
html body .ct header button{margin:6px 6px 0 0}
html body .lp-fs-opts{grid-template-columns:1fr}
html body .lp-fs-question{font-size:22px;line-height:1.35}
html body .lp-fs-opt{padding:14px;font-size:16px}
html body .qp-submit{left:16px;right:16px!important;bottom:calc(10px + env(safe-area-inset-bottom,0px))!important}
html body .qp-nav{gap:10px!important}
html body .qp-nav button{flex:1;padding:12px!important}
}`;
