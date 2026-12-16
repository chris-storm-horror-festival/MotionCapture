// Store individual clips in IndexedDB, not localStorage (large animation data).
export function openLibrary(factory=globalThis.indexedDB){
 return new Promise((resolve,reject)=>{
   if(!factory){reject(Error('Lokaler Browserspeicher nicht verfügbar.'));return;}
   let settled=false;const request=factory.open('kreiskicker-mocap-library',2);
   const timer=setTimeout(()=>fail(Error('Lokaler Speicher antwortet nicht.')),3500);
   function fail(e){if(settled)return;settled=true;clearTimeout(timer);reject(e);}
   request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('clips'))db.createObjectStore('clips',{keyPath:'id'});if(!db.objectStoreNames.contains('models'))db.createObjectStore('models',{keyPath:'id'});};
   request.onerror=()=>fail(request.error||Error('Speicher konnte nicht geöffnet werden.'));
   request.onblocked=()=>fail(Error('Speicher durch anderen Tab blockiert.'));
   request.onsuccess=()=>{const db=request.result;if(settled){db.close();return;}settled=true;clearTimeout(timer);db.onversionchange=()=>db.close();resolve(db);};
 });
}
export function readLibrary(db){
 return new Promise((resolve,reject)=>{let tx;try{tx=db.transaction('clips','readonly');const request=tx.objectStore('clips').getAll();let rows=[];request.onsuccess=()=>{rows=request.result||[];};tx.oncomplete=()=>resolve(rows);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Bibliothek konnte nicht gelesen werden.'));}catch(e){reject(e);}});
}
export function writeLibrary(db,{put=[],remove=[]}={}){
 return new Promise((resolve,reject)=>{
  try{const tx=db.transaction('clips','readwrite'),store=tx.objectStore('clips');for(const id of remove)store.delete(id);for(const clip of put)store.put(clip);tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(tx.error||Error('Lokale Sicherung fehlgeschlagen.'));}
  catch(e){reject(e);}
 });
}
export function isStoredClip(c,validFrames){
 try{const bones=JSON.parse(c.rig);return typeof c.id==='string'&&typeof c.name==='string'&&Array.isArray(bones)&&bones.length>0&&bones.length<=500&&Number.isFinite(c.fps)&&c.fps>=1&&c.fps<=120&&Number.isFinite(c.smooth)&&c.smooth>=0&&c.smooth<=1&&validFrames(c.frames,bones.length);}catch{return false;}
}

export function readPlayerModel(db,id='player'){
 return new Promise((resolve,reject)=>{try{const tx=db.transaction('models','readonly'),r=tx.objectStore('models').get(id);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);tx.onabort=()=>reject(tx.error);}catch(e){reject(e);}});
}
export function writePlayerModel(db,model,id='player'){
 return new Promise((resolve,reject)=>{try{const tx=db.transaction('models','readwrite'),s=tx.objectStore('models');if(model)s.put({...model,id});else s.delete(id);tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(tx.error||Error('Modell konnte nicht gespeichert werden.'));}catch(e){reject(e);}});
}
