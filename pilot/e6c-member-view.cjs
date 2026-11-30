'use strict';
// No identity, session, provider data or serialized initial state in the HTML.
// The local-only API is the sole source of member content.
function renderMember(){
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Rally One | Member group rehearsal</title>
 <style>
 :root{color-scheme:dark;background:#202124;color:#fff9ef;font:16px/1.5 system-ui,sans-serif}*{box-sizing:border-box}body{margin:0}main{max-width:36rem;margin:auto;padding:24px max(18px,env(safe-area-inset-right)) max(32px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left))}header{border-bottom:1px solid #55565a;padding-bottom:18px}h1,h2,h3{line-height:1.2;overflow-wrap:anywhere}h1{font-size:2rem;margin:12px 0}h2{font-size:1.75rem;margin:8px 0}h3{font-size:1.25rem;margin:8px 0}p{margin:8px 0;overflow-wrap:anywhere}a{color:#fff9ef;text-decoration:underline;text-underline-offset:3px;display:inline-flex;align-items:center;min-height:44px}button{font:inherit;font-weight:750;width:100%;min-height:48px;background:#b91829;color:white;border:1px solid #ff667e;border-radius:12px;cursor:pointer;padding:12px;margin:12px 0}a:focus-visible,button:focus-visible{outline:3px solid #fff;outline-offset:4px}.brand{font-weight:900;letter-spacing:-.04em;font-size:1.5rem}.brand b{color:#ff667e}.kicker{font-size:.75rem;letter-spacing:.09em;font-weight:750;color:#ffc1c6}.muted{color:#d3cfc9;font-size:.875rem}.panel{background:#2d2e31;border:1px solid #55565a;border-radius:18px;padding:20px;margin:16px 0}.event{border-top:1px solid #666;padding-top:16px;margin-top:20px}[hidden]{display:none!important}
 </style><script src="/member-view.js" defer></script></head><body><main>
 <header><a href="/">‹ Return to fictional review</a><p class="brand">RALLY <b>ONE.</b></p><p class="kicker">FICTIONAL · LOCAL REHEARSAL</p><h1>My group</h1><p class="muted">No live church data. This read-only screen uses the authorized sample member API.</p></header>
 <p id="member-status" role="status" aria-live="polite">Waiting for a verified response.</p>
 <section id="member-details" class="panel" aria-labelledby="member-group" hidden>
 <p class="kicker">YOUR AUTHORIZED GROUP</p><h2 id="member-group"></h2>
 <div class="event"><p class="kicker">NEXT GATHERING</p><h3 id="member-event"></h3><p id="member-time"></p></div>
 <p class="muted" id="member-source"></p></section>
 <button id="member-refresh" type="button">Refresh group information</button>
 <p class="muted">Details clear when this page is hidden, before refreshing, or when its short display window expires. Return to the fictional review to change or withdraw sample consent.</p>
 <noscript><p>JavaScript is required for this local API rehearsal. No group details have been loaded.</p></noscript>
 </main></body></html>`;
}
module.exports={renderMember};
