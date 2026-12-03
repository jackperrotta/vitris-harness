import {escapeHtml} from '../html.ts';
import {bookingOrigin} from '../scheduling/config.ts';
import type {PageSource} from '../types.ts';

export type JobberConnection = {
  version:1; apiOrigin:string; installationId:string; siteId:string;
  routes:{booking?:string; quote?:string}; contactPath:string;
};
type Placement = keyof JobberConnection['routes'];
const titles = {booking:'Book an appointment',quote:'Request a quote'};

function sitePath(path:unknown): path is string {
  return typeof path === 'string' && /^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(path) &&
    !/^\/(?:api|assets|media|404)(?:\/|$)/.test(path);
}

export function jobberPages(config:JobberConnection | undefined,pages:PageSource[], publicOrigin:string | undefined, name:string) {
  const placements = new Map<string,Placement>();
  if (!config) return placements;
  bookingOrigin(publicOrigin);
  bookingOrigin(config.apiOrigin);
  if (config.version !== 1 || ![config.installationId,config.siteId].every(v=>typeof v==='string' && /^[\w-]{1,100}$/.test(v)) ||
      !config.routes || !Object.keys(config.routes).length ||
      Object.keys(config).some(k=>!['version','apiOrigin','installationId','siteId','routes','contactPath'].includes(k)))
    throw Error('Invalid Jobber website connection');
  if (config.contactPath !== '/' && !sitePath(config.contactPath) || !pages.some(p=>p.path===config.contactPath))
    throw Error('Jobber contactPath must be an existing website page');
  for (const [key,path] of Object.entries(config.routes)) {
    if (!(key==='booking' || key==='quote') || !sitePath(path) || placements.has(path) || path===config.contactPath)
      throw Error('Choose distinct website routes for each Jobber form and the contact fallback');
    const existing = pages.find(p=>p.path===path);
    if (existing) {
      if (!existing.body.includes('data-vitris-jobber') || /data-vitris-(?:booking|customer-management)\b/.test(existing.body))
        throw Error('Jobber route already exists. Choose a new route or add the Jobber mount to an authored page.');
    } else {
      const title=titles[key];
      pages.push({path,file:path.slice(1)+'/index.html',title,body:'<header class="vj-header"><a href="/">'+escapeHtml(name)+'</a></header><main class="vj-page"><h1>'+title+'</h1><div data-vitris-jobber></div></main>'});
    }
    placements.set(path,key);
  }
  return placements;
}

export function mountJobber(html:string, key:Placement, config:JobberConnection, origin:string, script:string, style:string) {
  const mount=/<div\s+data-vitris-jobber(?:="")?\s*>\s*<\/div>/g;
  if (Array.from(html.matchAll(mount)).length!==1) throw Error('Use exactly one <div data-vitris-jobber></div> on the Jobber route');
  const data = JSON.stringify({key,origin,apiOrigin:config.apiOrigin,installationId:config.installationId,siteId:config.siteId}).replaceAll('<','\\u003c');
  const root='<div data-vitris-jobber><p data-jobber-status role="status"></p><div data-jobber-frame></div><p class="vj-links"><a href="'+escapeHtml(config.contactPath)+'">Contact us</a></p></div>';
  return html.replace(mount,()=>root).replace('</head>','<link rel="stylesheet" href="'+style+'"></head>')
    .replace('</body>','<script type="application/json" data-jobber-config>'+data+'</script><script defer src="'+script+'"></script></body>');
}

export const jobberStyles = `
.vj-header,.vj-page{width:min(100% - 2rem,56rem);margin-inline:auto}.vj-header{padding-block:1.2rem}.vj-page{padding-block:clamp(1.5rem,5vw,4rem)}.vj-page h1{margin:0 0 1rem}
[data-jobber-frame] iframe{display:block;width:100%;height:48rem;border:0;background:#fff}.vj-links{display:flex;flex-wrap:wrap;gap:1.5rem;margin-block:1.25rem}.vj-links a{text-decoration:underline}
`;

export const jobberScript = String.raw`
(async function () {
  const config = JSON.parse(document.querySelector('[data-jobber-config]').textContent);
  const root = document.querySelector('[data-vitris-jobber]');
  const status = root.querySelector('[data-jobber-status]');
  const host = 'https://clienthub.getjobber.com';
  function providerUrl(value) {
    const url = new URL(value);
    if (url.origin !== host || url.username || url.password) throw Error('Invalid form destination');
    return url;
  }
  function showFallback() {
    status.textContent = 'The online form is unavailable. Please contact us for assistance.';
  }
  if (location.origin !== config.origin) { showFallback(); return; }
  try {
    status.textContent = 'Loading form…';
    const response = await fetch(config.apiOrigin+'/api/jobber/v1/placements', {
      credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)
    });
    if (!response.ok) throw Error('Settings unavailable');
    const data = await response.json();
    if (data.version !== 1 || data.installationId !== config.installationId || data.siteId !== config.siteId || data.siteOrigin !== location.origin)
      throw Error('Wrong website');
    const form = data.placements[config.key];
    if (!form) { showFallback(); return; }
    const direct = document.createElement('a');
    direct.href = providerUrl(form.href).href;
    direct.textContent = 'Open form in Jobber';
    direct.rel = 'noreferrer';
    root.querySelector('.vj-links').prepend(direct);
    let src = providerUrl(form.embedUrl);
    if (form.wrapper) {
      // Legacy request snippets fetch an HTML wrapper and mount its Jobber iframe.
      const result = await fetch(src,{credentials:'omit',referrerPolicy:'no-referrer',headers:{Accept:'text/html'},signal:AbortSignal.timeout(12000)});
      if (!result.ok || new URL(result.url).origin !== host) throw Error('Form unavailable');
      const doc = new DOMParser().parseFromString(await result.text(),'text/html');
      const embedded = doc.querySelector('iframe.jobber-work-request, iframe')?.getAttribute('src');
      if (!embedded) throw Error('Missing form');
      src = providerUrl(new URL(embedded,result.url).href);
    }
    const frame = document.createElement('iframe');
    frame.title = config.key==='booking' ? 'Book an appointment with Jobber' : 'Request a quote with Jobber';
    frame.referrerPolicy = 'no-referrer';
    frame.src = src.href;
    window.addEventListener('message',event=>{
      if (event.source !== frame.contentWindow || event.origin !== host || typeof event.data !== 'string' ||
          !/^\d{1,5}(?:\.\d+)?px$/.test(event.data)) return;
      frame.style.height = Math.min(12000, Math.max(320,parseFloat(event.data)))+'px';
    });
    const timer=setTimeout(showFallback,15000);
    frame.addEventListener('load',()=>{clearTimeout(timer);status.textContent='';});
    frame.addEventListener('error',()=>{clearTimeout(timer);showFallback();});
    root.querySelector('[data-jobber-frame]').replaceChildren(frame);
  } catch { showFallback(); }
})();
`;
