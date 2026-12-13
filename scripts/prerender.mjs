/**
 * After `vite build`: write one index.html per page (with that page's title,
 * description, canonical URL and social tags), a 404.html fallback, sitemap.xml
 * and robots.txt. GitHub Pages then serves every URL with status 200 and the
 * right metadata, and the single-page app takes over in the browser.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PAGES, APP_TABS, NOT_FOUND, SITE_URL, SITE_NAME } from '../src/site/meta.js';

const dist = path.resolve('dist');
// The GitHub Pages copy forwards visitors to the main address (VITE_REDIRECT_TO), keeping
// the page they asked for and the settings saved in their browser (watchlist, routes…).
const REDIRECT = (process.env.VITE_REDIRECT_TO || '').replace(/\/$/, '');
const BASE = process.env.VITE_BASE || '/';
const forward = REDIRECT ? `<script>(function(){try{var t=${JSON.stringify(REDIRECT)},b=${JSON.stringify(BASE)},p=location.pathname;
if(p.indexOf(b)===0)p='/'+p.slice(b.length);var q=location.search,d={},n=0;
for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^gmp/.test(k)&&!/^gmp:(lastNotify|ownerAlerts)/.test(k)){d[k]=localStorage.getItem(k);n++;}}
var s=n?encodeURIComponent(JSON.stringify(d)):'';if(s.length>8000)s='';
location.replace(t+p+q+(s?(q?'&':'?')+'gmp-import='+s:'')+location.hash);}catch(e){}})();</script>` : '';
// On the main address: take over those settings once, without replacing anything already saved here.
const welcome = `<script>(function(){try{var u=new URL(location.href),s=u.searchParams.get('gmp-import');if(!s)return;
var d=JSON.parse(s);for(var k in d){if(/^gmp/.test(k)&&localStorage.getItem(k)===null)localStorage.setItem(k,d[k]);}
u.searchParams.delete('gmp-import');history.replaceState(history.state,'',u.pathname+u.search+u.hash);}catch(e){}})();</script>`;
const shell = fs.readFileSync(path.join(dist, 'index.html'), 'utf8').replace('<head>', `<head>\n    ${forward}${welcome}`);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function render(urlPath, meta) {
  const url = `${SITE_URL}${urlPath === '/' ? '/' : `${urlPath}/`}`;
  const head = [
    `<title>${esc(meta.title)}</title>`,
    `<meta name="description" content="${esc(meta.description)}" />`,
    meta.noindex ? '<meta name="robots" content="noindex" />' : `<link rel="canonical" href="${url}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${esc(meta.title)}" />`,
    `<meta property="og:description" content="${esc(meta.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    '<meta name="twitter:card" content="summary" />',
  ].join('\n    ');
  return shell
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta name="description"[^>]*>/, '')
    .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${head}`);
}

function write(urlPath, meta) {
  const dir = path.join(dist, urlPath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), render(urlPath, meta));
}

const pages = [...Object.entries(PAGES), ...APP_TABS.map((t) => [t.path, t])];
pages.forEach(([p, meta]) => write(p, meta));
fs.writeFileSync(path.join(dist, '404.html'), render('/404', NOT_FOUND));

const today = new Date().toISOString().slice(0, 10);
const urls = pages.filter(([, m]) => !m.noindex).map(([p]) => `  <url><loc>${SITE_URL}${p === '/' ? '/' : `${p}/`}</loc><lastmod>${today}</lastmod></url>`);
fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: ${new URL(SITE_URL).pathname.replace(/\/$/, '')}/inbox\nSitemap: ${SITE_URL}/sitemap.xml\n`);
console.log(`prerendered ${pages.length} pages + 404, sitemap and robots`);
