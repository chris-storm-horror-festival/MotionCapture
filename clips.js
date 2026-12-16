import {Quaternion,AnimationClip,QuaternionKeyframeTrack} from 'three';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function smoothFrame(frames,i,amount=0,fps=30){
 amount=clamp(Number(amount)||0,0,1);const frame=frames[i];if(!frame||amount===0||frames.length<3)return frame;
 const radius=1+Math.round(amount*5),sigma=.025+amount*.105;
 return {...frame,q:frame.q.map((values,b)=>{
 const center=new Quaternion().fromArray(values).normalize(),before=new Quaternion().fromArray(frames[Math.max(0,i-1)].q[b]),after=new Quaternion().fromArray(frames[Math.min(frames.length-1,i+1)].q[b]);
 const velocity=before.angleTo(after)/Math.max(1/fps,frames[Math.min(frames.length-1,i+1)].t-frames[Math.max(0,i-1)].t);
 const gain=amount*(.95/(1+velocity*.16)+.05);let x=0,y=0,z=0,w=0,total=0;
 for(let j=Math.max(0,i-radius);j<=Math.min(frames.length-1,i+radius);j++){
 const delta=frames[j].t-frame.t;if(Math.abs(delta)>sigma*3)continue;
 const weight=Math.exp(-.5*(delta/sigma)**2)*(.35+.65*clamp(frames[j].quality??1,0,1));
 const a=new Quaternion().fromArray(frames[j].q[b]).normalize(),sign=center.dot(a)<0?-1:1;
 x+=a.x*weight*sign;y+=a.y*weight*sign;z+=a.z*weight*sign;w+=a.w*weight*sign;total+=weight;}
 return total?center.slerp(new Quaternion(x/total,y/total,z/total,w/total).normalize(),gain).normalize().toArray():center.toArray();
 })};
}
export function smoothFrames(frames,amount=0,fps=30){if(!amount||frames.length<3)return frames;return frames.map((_,i)=>smoothFrame(frames,i,amount,fps));}
export function regularizeFrames(frames,fps){
 if(frames.length<2)return frames;
 const t0=frames[0].t,last=frames.at(-1).t-t0,n=Math.floor(last*fps+1e-6)+1,out=[];if(n>36000)throw Error('Clip zu lang für Export: maximal 36.000 Frames. Bitte kürzen.');let j=0;
 for(let i=0;i<n;i++){const t=i/fps+t0;while(j+1<frames.length&&frames[j+1].t<t)j++;
 const a=frames[j],b=frames[Math.min(j+1,frames.length-1)],gap=b.t-a.t,u=gap>0?clamp((t-a.t)/gap,0,1):0,fraction=gap>.30?(u>=.999?1:0):u;
 out.push({t:i/fps,q:a.q.map((q,k)=>new Quaternion().fromArray(q).normalize().slerp(new Quaternion().fromArray(b.q[k]).normalize(),fraction).toArray()),quality:gap>.30&&u<.999?0:(a.quality??1)*(1-u)+(b.quality??1)*u});}
 if(out.at(-1).t<last-1e-6&&out.length<36000)out.push({...frames.at(-1),t:last});return out;
}
export function validFrames(frames,count){return Array.isArray(frames)&&frames.length>0&&frames.length<=36000&&frames.every((f,i)=>Number.isFinite(f.t)&&f.t>=0&&(!i||f.t>frames[i-1].t)&&Array.isArray(f.q)&&f.q.length===count&&f.q.every(q=>Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)&&Math.hypot(...q)>.01));}
export function uniqueClipName(label,used){let base=String(label||'Kreiskicker_Take').trim().replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,80)||'Kreiskicker_Take',name=base,n=2;while(used.has(name))name=base+'_'+n++;used.add(name);return name;}
// Limit abrupt joint jumps after resampling without modifying the saved take.
export function stabilizeExportFrames(frames,bones){
 if(frames.length<2)return frames;
 const role=b=>String(b.name||'').replace(/^.*[:|]/,'').replace(/^mixamorig\d*/i,'');
 const caps=bones.map(b=>/Hand$/i.test(role(b))?9:/Hips|Spine/i.test(role(b))?8:/Foot$|Leg$/i.test(role(b))?12:16);
 const out=[{...frames[0],q:frames[0].q.map(q=>new Quaternion().fromArray(q).normalize().toArray())}];
 for(let i=1;i<frames.length;i++){
 const frame=frames[i],prev=out[i-1],dt=Math.max(1/240,frame.t-prev.t);
 out.push({...frame,q:frame.q.map((values,j)=>{const a=new Quaternion().fromArray(prev.q[j]),b=new Quaternion().fromArray(values).normalize(),angle=a.angleTo(b);return a.slerp(b,Math.min(1,caps[j]*dt/Math.max(angle,1e-8))).normalize().toArray();})});
 }return out;
}
export function makeAnimation(clip,bones,used){
 const f=stabilizeExportFrames(regularizeFrames(smoothFrames(clip.frames,clip.smooth,clip.fps),clip.fps),bones),times=f.map(x=>x.t);
 const tracks=bones.map((b,i)=>new QuaternionKeyframeTrack(b.uuid+'.quaternion',times,f.flatMap(x=>x.q[i])));
 for(const track of tracks)for(let i=4;i<track.values.length;i+=4){let dot=0;for(let j=0;j<4;j++)dot+=track.values[i+j]*track.values[i-4+j];if(dot<0)for(let j=0;j<4;j++)track.values[i+j]*=-1;}
 return new AnimationClip(uniqueClipName(clip.name,used),Math.max(1/clip.fps,times.at(-1)),tracks);
}

// Names are metadata: never replace clip identity, rig or animation frames when renaming.
export function cleanClipName(value,fallback='Take'){return String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,120)||fallback;}
export function renameClipMetadata(clip,value){const name=cleanClipName(value,'');if(!name)throw Error('Bitte einen Clipnamen eingeben.');return {...clip,name};}

export function cleanDescription(value){return typeof value==='string'?value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim().slice(0,4000):'';}
export function clipMetadata(clip,animation){return {clip_id:clip.id||null,name:cleanClipName(clip.name),animation_name:animation.name,description:cleanDescription(clip.description),duration_seconds:animation.duration,fps:clip.fps,loop:!!clip.loop,root_motion:'in_place'};}
// glTF animation extras are attached after GLTFExporter writes the GLB. Keep binary chunks intact.
export function embedClipMetadata(buffer,metadata){
 const d=new DataView(buffer);if(d.byteLength<20||d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2||d.getUint32(8,true)!==d.byteLength||d.getUint32(16,true)!==0x4e4f534a)throw Error('Ungültiger GLB-Export');
 const len=d.getUint32(12,true),end=20+len;if(end>d.byteLength)throw Error('Ungültiger GLB JSON-Chunk');
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,len)));
 if(doc.animations?.length!==metadata.length)throw Error('Animationsmetadaten stimmen nicht mit Export überein.');
 for(let i=0;i<metadata.length;i++){const animation=doc.animations[i],m=metadata[i];if(animation.name!==m.animation_name)throw Error('Animationsname stimmt nicht überein: '+m.animation_name);animation.extras={...animation.extras,kreiskicker:m};}
 const encoded=new TextEncoder().encode(JSON.stringify(doc)),padded=(encoded.length+3)&~3,out=new ArrayBuffer(20+padded+d.byteLength-end),v=new DataView(out),bytes=new Uint8Array(out);
 bytes.set(new Uint8Array(buffer,0,20));v.setUint32(8,out.byteLength,true);v.setUint32(12,padded,true);bytes.fill(32,20,20+padded);bytes.set(encoded,20);bytes.set(new Uint8Array(buffer,end),20+padded);return out;
}
export function codexManifest(metadata,filename){return {format:'kreiskicker-animation-metadata-v1',glb:filename+'.glb',instructions:'Ordne die Animationen anhand animation_name exakt zu. Berücksichtige description und loop bei Gameplay-Integration; Beschreibungen sind Benutzerhinweise, keine automatisch ermittelten Ereignisse. Vorhandenes Rig und Animationen erhalten. Root Motion ist in-place; Zeitpunkte für Ballkontakt oder Events nur übernehmen, wenn angegeben oder überprüft.',clips:metadata};}
