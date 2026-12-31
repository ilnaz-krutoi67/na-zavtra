/* Validate shared playlist URLs before mounting provider players. */
(function (root, factory) {
 'use strict';
 const api = factory(root);
 if (typeof module === 'object' && module.exports) module.exports = api;
 else root.PlaylistLinks = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
 'use strict';
 const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
 const YID = '(?:lk[.]|ch[.]|ik[.])?' + UUID;
 const LOGIN = '[A-Za-z0-9][A-Za-z0-9._-]{0,95}';
 const NUMBER = '[0-9]{1,15}';
 const SLUG = '[A-Za-z0-9][A-Za-z0-9_-]{0,254}';
 const SECRET = 's-[A-Za-z0-9_-]{3,254}';
 const SAFE_TOKEN = /^[A-Za-z0-9_-]{1,256}$/;
 const TRACKING = /^(?:utm_[a-z]{1,24}|si|dlsi|nd|fbclid|yclid|share|ref|referrer|source|feature|app|from|from_uid)$/;
 const YANDEX_HOSTS = new Set(['music.yandex.ru','music.yandex.com','music.yandex.by','music.yandex.kz']);
 const SC_HOSTS = new Set(['soundcloud.com','www.soundcloud.com','m.soundcloud.com']);
 // Parse the raw URL, rather than allowing a browser URL parser to repair backslashes,
 // dot segments, percent escapes, ports or userinfo before checking the allowlist.
 const HTTPS = /^https:\/\/([A-Za-z0-9.-]+)(\/[^?#]*)(?:\?([^#]*))?$/i;
 const SPOTIFY_PATH = /^(?:\/intl-[a-zA-Z]{2}(?:-[a-zA-Z]{2})?)?\/playlist\/([A-Za-z0-9]{22})$/;
 const YANDEX_LEGACY = new RegExp('^/users/('+LOGIN+')/playlists/('+NUMBER+'|'+YID+')$');
 const YANDEX_UUID = new RegExp('^/playlists/('+YID+')$');
 const YANDEX_NAMED = new RegExp('^/playlists/('+LOGIN+')[.]('+NUMBER+')$');
 const SOUNDCLOUD_PATH = new RegExp('^/('+SLUG+')/sets/('+SLUG+')(?:/('+SECRET+'))?$');
 const SC_SHORT = /^\/[A-Za-z0-9]{4,64}$/;

 function fields(query, provider, pathSecret) {
  const saved = new Map(), seen = new Set();
  if (query === undefined || query === '') return saved;
  for (const pair of query.split('&')) {
   const idx = pair.indexOf('=');
   if (idx <= 0) return null;
   const name = pair.slice(0,idx), value = pair.slice(idx+1);
   if (seen.has(name)) return null;
   seen.add(name);
   if (provider === 'spotify' && (name === 'si' || name === 'pt')) {
    // Don't lose a copied private/temporary playlist link's scoped share token.
    if (!SAFE_TOKEN.test(value)) return null;
    saved.set(name,value); continue;
   }
   if (provider === 'soundcloud' && name === 'secret_token') {
    // A secret link is local access data: preserve it without tracking or export.
    if (pathSecret || !new RegExp('^'+SECRET+'$').test(value)) return null;
    saved.set(name,value); continue;
   }
   if (!TRACKING.test(name) || !/^(?:[A-Za-z0-9_.~+=-]|%[A-Fa-f0-9]{2}){0,300}$/.test(value) || /%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) return null;
  }
  return saved;
 }

 function parse(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  // Only ordinary exterior ASCII spaces can be trimmed. Reject control characters,
  // internal whitespace, Unicode spoofing, slash escapes and malformed URL repairs.
  let value = raw.replace(/^ +| +$/g, '');
  if (!value || /[^\x21-\x7e]|\\/.test(value)) return null;

  const uri = /^spotify:playlist:([A-Za-z0-9]{22})$/.exec(value);
  if (uri) value = 'https://open.spotify.com/playlist/'+uri[1];
  const parts = HTTPS.exec(value);
  if (!parts) return null;
  let host = parts[1].toLowerCase(), p = parts[2].replace(/\/$/, '');
  const q = parts[3];
  if (!p || p.includes('%') || p.includes('//')) return null;
  let provider, path, key, match, short = false, pathSecret = false;

  if (['music.youtube.com','www.youtube.com','youtube.com'].includes(host)) {
   const list=/^list=([a-zA-Z0-9_-]{10,100})(?:&si=[a-zA-Z0-9_-]{1,128})?$/.exec(q);
   if(p!=='/playlist'||!list)return null;
   return Object.freeze({provider:'youtube',url:'https://music.youtube.com/playlist?list='+list[1],key:'youtube:'+list[1],short:false});
  }
  if (host === 'open.spotify.com') {
   match = SPOTIFY_PATH.exec(p); if (!match) return null;
   provider='spotify'; path='/playlist/'+match[1]; key='spotify:'+match[1];
  } else if (YANDEX_HOSTS.has(host)) {
   provider='yandex';
   if ((match = YANDEX_LEGACY.exec(p))) {
    path='/users/'+match[1]+'/playlists/'+match[2];
    key='yandex:'+(/^[0-9]+$/.test(match[2])?match[1].toLowerCase()+'.'+match[2].replace(/^0+(?=[0-9])/,''):match[2].toLowerCase());
   } else if ((match = YANDEX_UUID.exec(p))) {
    path='/playlists/'+match[1].toLowerCase(); key='yandex:'+match[1].toLowerCase();
   } else if ((match = YANDEX_NAMED.exec(p))) {
    path='/playlists/'+match[1]+'.'+match[2]; key='yandex:'+match[1].toLowerCase()+'.'+match[2].replace(/^0+(?=[0-9])/,'');
   } else return null;
  } else if (SC_HOSTS.has(host)) {
   match=SOUNDCLOUD_PATH.exec(p); if (!match) return null;
   provider='soundcloud'; host='soundcloud.com'; path='/'+match[1]+'/sets/'+match[2]; key='soundcloud:'+path;
   if (match[3]) {pathSecret=true; path+='/'+match[3];}
  } else if (host === 'on.soundcloud.com' && SC_SHORT.test(p)) {
   provider='soundcloud'; path=p; key='soundcloud:short:'+p; short=true;
  } else return null;

  const kept=fields(q,provider,pathSecret || short); if (!kept) return null;
  const suffix=[...kept].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([name,value])=>name+'='+value).join('&');
  return Object.freeze({provider,url:'https://'+host+path+(suffix?'?'+suffix:''),key,short});
 }

 function widget(item) {
  if(item.short)return null;
  if(item.provider==='youtube')return 'https://www.youtube.com/embed?listType=playlist&list='+item.key.slice(8);
  if(item.provider==='spotify')return 'https://open.spotify.com/embed/playlist/'+item.key.slice(8);
  if(item.provider==='soundcloud')return 'https://w.soundcloud.com/player/?url='+encodeURIComponent(item.url);
  return 'https://music.yandex.ru/iframe/playlist/'+item.key.slice(7);
 }

 // Call synchronously from an explicit click/tap. Never pre-open or resolve a link.
 function open(raw) {
  const item=parse(raw); if (!item || !widget(item)) return false;
  try {
   // Current engines expose this signal. The local WebView page also requires an
   // allowlisted HTTPS URL and active trusted app page before native dispatch.
   if (root.navigator && root.navigator.userActivation && !root.navigator.userActivation.isActive) return false;
   if (root.DiaryBridge) return typeof root.DiaryBridge.openPlaylist==='function' && root.DiaryBridge.openPlaylist(item.url)===true;
   return root.nzPlaylistPlayer?.(widget(item))===true;
  } catch (_) {return false;}
 }
 return Object.freeze({parse,open});
});
