/* Presentation-only display mode. No new storage, worker, permission or
   navigation owner. Standalone does not imply real member authentication. */
(function(){
 'use strict';
 const query=typeof window.matchMedia==='function'?window.matchMedia('(display-mode: standalone)'):null;
 const refresh=()=>{document.documentElement.dataset.rallyDisplay=(query?.matches||navigator.standalone===true)?'standalone':'browser';};
 refresh();
 // A resumed installed window may be restored from the back/forward cache.
 // Refresh only presentation metadata; never redraw or restore domain state.
 window.addEventListener('pageshow',refresh);
 if(query?.addEventListener)query.addEventListener('change',refresh);
 else if(query?.addListener)query.addListener(refresh);
})();
