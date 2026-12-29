// Always ask for the newest game first. The saved copy is only for when there's no internet.
const scope=self.registration.scope, name='round-the-houses-1';
const assets=['icon.png'].map(path=>new URL(path,scope).href);
async function game(response){
 if(response.status!==200)return false;
 const page=await response.clone().text();
 return page.includes("KEY='round-the-houses'")&&page.includes('window.RTH=')&&page.trimEnd().endsWith('</body></html>');
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const res=await fetch(scope,{cache:'reload'});
 if(!await game(res))throw Error('Waiting for the game page');
 const cache=await caches.open(name);
 await cache.put(scope,res);
 await Promise.allSettled(assets.map(url=>cache.add(url)));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const entry=req.url===scope||req.url===scope+'index.html';
 if(!entry&&!assets.includes(req.url))return;
 const newest=req.headers.has('X-Newest');
 event.respondWith((async()=>{
  const key=entry?scope:req.url;
  let cache,old;
  try{cache=await caches.open(name);if(!newest)old=await cache.match(key)}catch(_){}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),newest?24000:old?15000:90000);
  try{
   const res=await fetch(req,{cache:newest?'reload':'no-cache',signal:controller.signal});
   if(newest||!entry){
    if(entry?!await game(res):!res.ok)return newest?Response.error():old||res;
    if(cache)await cache.put(key,res.clone()).catch(()=>{});
    return res;
   }
   if(res.status!==200)return old||res;
   // Show the page as it arrives, so the loading screen is up straight away, and keep a copy once it has all come.
   if(cache){
    const copy=res.clone();
    event.waitUntil((async()=>{if(await game(copy))await cache.put(key,copy)})().catch(()=>{}));
   }
   return res;
  }catch(error){
   // Asking on purpose for the newest game should say so when it can't be reached.
   if(old&&!newest)return old;
   throw error;
  }finally{clearTimeout(timer)}
 })());
});
