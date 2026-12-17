import { AS_ALIASES, INTENT_IDS } from "./types";

/**
 * Inline script, runs before first paint (like the `data-u` hint in the site layout): puts `data-intent="…"` on <html> so the CSS in
 * `orderCss()` can re-order home sections and show the right "For you" panel with no flash and no server involvement — the cached HTML is the same for
 * everybody. Mirrors `resolve()` in engine.ts (kept tiny on purpose; the provider re-resolves after hydration and corrects any drift).
 */
export const INTENT_BOOT_SCRIPT =
  "try{var d=document.documentElement,n=Date.now(),A=" +
  JSON.stringify(AS_ALIASES) +
  ",L=" +
  JSON.stringify(INTENT_IDS) +
  ",s=JSON.parse(localStorage.getItem('sky_intent_v1')||'null'),id=null,q=new URLSearchParams(location.search),a=(q.get('as')||q.get('intent')||'').toLowerCase();" +
  "if(s&&s.v===1){" +
  "if(s.explicit&&n-s.explicit.at<2592e6)id=s.explicit.id;" +
  "else if(A[a])id=A[a];" +
  "else if(s.url&&n-s.url.at<864e5)id=s.url.id;" +
  "else{var t=0,i,k,v;for(i=0;i<L.length;i++){k=L[i];v=((s.scores&&s.scores[k])||0)+(s.role===k?3:0);if(v>t){t=v;id=k}}if(t<3)id=null}" +
  "}else if(A[a])id=A[a];" +
  "if(id&&L.indexOf(id)>-1)d.setAttribute('data-intent',id)}catch(e){}";
