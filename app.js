import {createZip,readProjectJson,exportReadme} from './zip.js?v=3.5.4';
import {isIPhoneCamera,cameraChoices,chooseIPhone,cameraProfile,formatRatio,formatConstraints,cameraZoomRange,clampCameraZoom,formatMatches,isUltraWideCamera,findUltraWide,nativeCameraRequest,previewRatio,zoomVerified} from './camera.js?v=3.4.2';
import {CropSchedule,handCandidates,liveResolution,previewWeight} from './performance.js?v=3.3';
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js';
import {PoseSlots,describePose,torsoEvidence} from './dual.js?v=3.3';
import {openLibrary,readLibrary,writeLibrary,isStoredClip,readPlayerModel,writePlayerModel} from './storage.js?v=3.5.5';
import {smoothFrame,smoothFrames,regularizeFrames,validFrames,makeAnimation,cleanClipName,renameClipMetadata,cleanDescription,clipMetadata,embedClipMetadata,codexManifest} from './clips.js?v=3.5.3';
import {attachRecordShortcut} from './keyboard.js?v=2.1';
import {attachVoice} from './voice.js?v=1.9';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {referenceRig,kreiskickerRig,kreiskickerBones,Rig,roles,getBones,mixFrame,averageFrames,spec,matchHands,handCropRegion,uncropHand} from './rig.js?v=3.5.1';
let player2026Slot=null, bundledPlayer2026=null, bundledPlayerError=null;
const FIXED_PLAYER_NAME='Kreiskicker_Player_2026_Rig49_FIXED3.glb';
const FIXED_PLAYER_SHA256='489da89b5c1dcd5fa26ec9aac6a72c0c81a221d11eb0553a4f57bcf842da60f6';
const FIXED_PLAYER_SIZE=1321420;
const FIXED_PLAYER_SLOT='player2026-fixed3';
async function isFixedPlayer(slot){
 if(!slot?.bytes||slot.bytes.byteLength!==FIXED_PLAYER_SIZE)return false;
 if(!globalThis.crypto?.subtle)return false;
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',slot.bytes));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')===FIXED_PLAYER_SHA256;
}
async function fetchFixedPlayer(){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetch(new URL('./'+FIXED_PLAYER_NAME+'?v=3.5.10',import.meta.url),{cache:'no-cache',signal:controller.signal});
  if(!response.ok)throw Error('Modell-Datei auf GitHub Pages fehlt (HTTP '+response.status+').');
  const slot={name:FIXED_PLAYER_NAME,bytes:await response.arrayBuffer()};
  if(!await isFixedPlayer(slot))throw Error('Modell-Datei ist unvollständig oder nicht die FIXED-Version.');
  return slot;
 }finally{clearTimeout(timer);}
}
let libraryDb=null,storedClips=[],storageError='',pendingWrites=0,writeFailed=false;
try{libraryDb=await openLibrary();storedClips=(await readLibrary(libraryDb)).filter(c=>isStoredClip(c,validFrames)).sort((a,b)=>(a.savedAt||0)-(b.savedAt||0));}catch(e){storageError=e.message||String(e);libraryDb=null;}
function storageStatus(msg){document.getElementById('storageStatus').textContent=msg;}
function persistClips(put=[],remove=[]){
 if(!libraryDb){storageStatus('Nur Sitzung • Projekt-JSON sichern');return;}
 pendingWrites++;storageStatus('Lokale Sicherung läuft …');
 // Start the transaction immediately: no deferred debounce can lose the last completed take.
 writeLibrary(libraryDb,{put,remove}).catch(e=>{writeFailed=true;storageStatus('Sicherung fehlgeschlagen: '+(e.message||e)+' • Projekt-JSON sichern');}).finally(()=>{pendingWrites--;if(!pendingWrites&&!writeFailed)storageStatus('✓ Lokal auf diesem Mac gespeichert');});
}

const $=s=>document.getElementById(s),video=$('video'),canvas=$('overlay'),ctx=canvas.getContext('2d'),tl=$('timeline'),tc=tl.getContext('2d');
const status=s=>{$('status').textContent=s;$('log').textContent=new Date().toLocaleTimeString()+' '+s+'\n'+$('log').textContent.slice(0,3500)};
const click=(s,f)=>$(s).onclick=async()=>{try{await f()}catch(e){status(e.message||String(e));console.error(e)}};
const change=(s,f)=>$(s).onchange=async e=>{try{await f(e)}catch(e){status(e.message||String(e));console.error(e)}};
const scene=new T.Scene();scene.background=new T.Color(0x080e15);const camera=new T.PerspectiveCamera(42,1,.01,100),renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(1,devicePixelRatio));$('viewport').appendChild(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;scene.add(new T.HemisphereLight(0xc9e8ff,0x354039,2),new T.GridHelper(12,48,0x466878,0x263746));const light=new T.DirectionalLight(0xffffff,2.4);light.position.set(3,5,4);scene.add(light);
let lastPoseTime=null,lostTime=0,trackingLost=false,calibrationSamples=[],detectCost=0,rateAvg=0;
let sourceGeneration=0,frameCallback=null,liveFrameSerial=0,lastProcessedSerial=-1,liveMediaTime=0,inferenceSize=640,lastRendered=0,lastLiveLabel='',displayMotion=null,previewRate=0,lastStats=0,lastTimeline=0;
const inferenceCanvas=document.createElement('canvas'),inferenceCtx=inferenceCanvas.getContext('2d',{alpha:false});
const hasVideoFrames=typeof video.requestVideoFrameCallback==='function';
let rig,root,helper,reference=true,frames=[],fps=30,idx=0,ip=0,op=0,undo=[],source='',stream=null,url=null,pose=null,handDetector=null,handCache=null,handStamp=-Infinity,handCost=0,vision=null,modelKey='',initPromise=null,record=false,live=false,playing=false,scanning=false,cancel=false,busy=false,lastTime=-1,lastDetect=0,stamp=0,recordStart=0,lastSlot=-1,drops=0,playStart=0,playOffset=0,quality=0,lastWorld=null,lastLandmarks=null;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const cropSchedule=new CropSchedule();let liveWorker=null,workerKey='',workerReady=false,workerFailedKey='',workerPending=null,workerTimer=null,workerId=0,liveEpoch=0,fallbackPending=false;
const slots=new PoseSlots();let personCount=1,secondRoot=null,secondRig=null,secondHelper=null,secondVisible=false,secondLost=true,secondQ=null,secondQuality=0,secondFrames=[],secondLast=null,secondWorld=null;
let clips=storedClips,activeClipId=null,clipSerial=storedClips.reduce((n,c)=>Math.max(n,Number(/^Take_(\d+)$/.exec(c.name)?.[1])||0),0),editSmooth=.35,previewCache=null,previewSource=null,previewAmount=-1;
function invalidatePreview(){previewCache=null;}
function previewFrame(i){if(!previewCache||previewSource!==frames||previewAmount!==editSmooth){previewCache=new Map();previewSource=frames;previewAmount=editSmooth;}if(!previewCache.has(i)){if(previewCache.size>=120)previewCache.clear();previewCache.set(i,smoothFrame(frames,i,editSmooth,fps));}return previewCache.get(i);}
function refresh(){const n=frames.length;$('count').textContent=n;$('drops').textContent=drops;$('seek').max=Math.max(0,n-1);$('seek').value=idx;$('time').textContent=(frames[idx]?.t||0).toFixed(2)+' s';$('range').textContent='IN '+ip+' / OUT '+op;drawTimeline();}
function drawTimeline(){const w=tl.clientWidth,h=tl.clientHeight;if(!w||!h)return;if(tl.width!==w||tl.height!==h){tl.width=w;tl.height=h;}tc.fillStyle='#0c141e';tc.fillRect(0,0,w,h);if(!frames.length)return;const x=i=>8+(w-16)*i/Math.max(1,frames.length-1);tc.fillStyle='#234937';tc.fillRect(x(ip),4,Math.max(2,x(op)-x(ip)),h-8);const stride=Math.max(1,Math.ceil(frames.length/w));for(let i=0;i<frames.length;i+=stride){tc.fillStyle=frames[i].quality>=.7?'#73e6a8':'#e9b569';tc.fillRect(x(i),h*.35,2,h*.35);}tc.fillStyle='#fff';tc.fillRect(x(idx),2,2,h-4);}
new ResizeObserver(()=>{const el=$('viewport');renderer.setSize(el.clientWidth,el.clientHeight,false);camera.aspect=el.clientWidth/Math.max(1,el.clientHeight);camera.updateProjectionMatrix();drawTimeline()}).observe($('viewport'));
function mapping(){const wrap=$('map');wrap.replaceChildren();for(const role of roles){const l=document.createElement('label'),s=document.createElement('select');s.dataset.role=role;l.textContent=role;s.append(new Option('— Nicht zugeordnet —','-1'),...rig.bones.map((b,i)=>new Option(b.name,i)));s.value=String(rig.bones.indexOf(rig.map[role]));l.append(s);wrap.append(l)}$('bone').replaceChildren(...rig.bones.map((b,i)=>new Option(b.name,i)));$('rigInfo').textContent=(root.userData.kreiskickerNewPlayer?'KREISKICKER • Spieler 2026 (49 Original-Bones)':root.userData.kreiskickerOriginal?'KREISKICKER GOLD • Original-Rig':reference?'Mixamo Referenz':'Importiertes GLB')+' • '+rig.bones.length+' Bones • '+roles.filter(r=>rig.map[r]).length+'/'+roles.length+' zugeordnet';}
function visibility(){if(!root)return;helper.visible=$('bones').checked;root.traverse(o=>{if(o.isMesh)o.visible=$('mesh').checked});if(secondRoot){secondRoot.visible=personCount===2&&secondVisible&&live&&!playing;secondHelper.visible=secondRoot.visible&&$('bones').checked;secondRoot.traverse(o=>{if(o.isMesh)o.visible=$('mesh').checked});}}
function setView(mode){
 if(mode!=='skeleton'&&!root?.userData.realPlayer){
  mode='skeleton';$('modelState').textContent='Kein echtes Spielermodell geladen. Original-GLB importieren.';status('Spielermodell fehlt. Bitte Kreiskicker-GLB importieren.');
 }
 $('bones').checked=mode!=='model';$('mesh').checked=mode!=='skeleton';$('viewMode').value=mode;visibility();
}
function updateModelState(){
 const real=!!root?.userData.realPlayer;
 $('modelState').textContent=real?'✓ Echtes Spielermodell: '+(root.userData.playerFile||root.name):'Nur Rig geladen • kein Spielermesh';
 $('loadPlayer').textContent=real?'Anderes Spielermodell laden':'Echtes Kreiskicker-Modell laden';
}
async function parsePlayer(bytes,filename){
 const gltf=await new GLTFLoader().parseAsync(bytes.slice(0),'');const obj=gltf.scene;let meshes=0,verts=0;
 obj.traverse(o=>{if(o.isSkinnedMesh){meshes++;verts+=o.geometry?.attributes.position?.count||0;}});
 if(!meshes||verts<100||!getBones(obj).length)throw Error('Das GLB enthält kein geeignetes animierbares Spielermesh.');
 obj.userData.realPlayer=true;obj.userData.playerFile=filename;obj.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;});
 return obj;
}
async function importPlayer(file){
 guard();if(!file)return;busy=true;
 try{
  const bytes=await file.arrayBuffer();
  if(await isFixedPlayer({bytes})){busy=false;await selectPlayer2026({name:file.name,bytes},true);return;}
  const obj=await parsePlayer(bytes,file.name);
  setRig(obj,false);setView('model');updateModelState();
  if(libraryDb){try{await writePlayerModel(libraryDb,{name:file.name,bytes});$('modelState').textContent+=' • lokal gespeichert';}catch(e){$('modelState').textContent+=' • nur Sitzung';}}
  status('Echtes GLB-Spielermodell geladen. Beide Rigs verwenden das Mesh.');
 }finally{busy=false;}
}
// Separate slot: never overwrite the existing imported player or clip library.
async function parsePlayer2026(bytes,filename){
 const obj=await parsePlayer(bytes,filename),bones=getBones(obj);
 if(bones.length!==kreiskickerBones.length)throw Error('Spieler 2026 benötigt exakt 49 Original-Bones.');
 for(let i=0;i<bones.length;i++){
  const [name,parent,p,q]=kreiskickerBones[i],b=bones[i];
  if(b.name!==name||(parent>=0?b.parent!==bones[parent]:b.parent?.isBone)||b.position.distanceTo(new T.Vector3().fromArray(p))>0.0001||1-Math.abs(b.quaternion.dot(new T.Quaternion().fromArray(q).normalize()))>0.00001)
   throw Error('Rig stimmt nicht mit Kreiskicker Gold überein: '+name);
 }
 obj.userData.kreiskickerNewPlayer=true;
 obj.userData.palmFrames={Left:{forward:[-.4992,.8639,.0674],across:[.8015,.4308,.4147]},Right:{forward:[-.1251,.9863,.1072],across:[.7536,.0242,.6569]}};
 return obj;
}
function fixedStatus(message,error=false){
 for(const id of ['player2026State','fixedViewStatus']){
  const el=$(id);if(el){el.textContent=message;el.style.color=error?'#ff8b91':'#a6eec9';}
 }
}
function fixedImportPanel(show=true){
 $('fixedImportPanel').hidden=!show;
}
async function selectPlayer2026(slot,save=false){
 guard();busy=true;
 fixedStatus('FIXED 3 wird geprüft und geladen …');
 try{
  if(!await isFixedPlayer(slot))throw Error('Bitte ausschließlich Kreiskicker_Player_2026_Rig49_FIXED3.glb für dieses Rig laden.');
  const obj=await parsePlayer2026(slot.bytes,FIXED_PLAYER_NAME);
  obj.userData.kreiskickerFixedPlayer=true;
  slot={name:FIXED_PLAYER_NAME,bytes:slot.bytes};
  const resume=!!source&&live&&!playing;
  setRig(obj,false);setView('model');$('viewMode').value='player2026';player2026Slot=slot;
  resetCaptureState();lastTime=-1;rig.resetTracking(true);
  if(resume){live=true;playing=false;updateLiveUI();}
  fixedStatus('✓ FIXED 3 in der Live-Ansicht geladen • 49 Bones');
  fixedImportPanel(false);
  if(save&&libraryDb){try{await writePlayerModel(libraryDb,slot,FIXED_PLAYER_SLOT);}catch(e){fixedStatus('Modell geladen, aber lokale Sicherung fehlgeschlagen: '+e.message,true);return;}}
  status('Spieler 2026 FIXED geladen • 49 Original-Bones');
  fixedStatus('✓ FIXED 3 in der Live-Ansicht geladen • 49 Bones');
 }catch(e){fixedStatus('Ladefehler: '+(e.message||String(e)),true);fixedImportPanel(true);throw e;}finally{busy=false;}
}
function removeSecond(){if(secondRoot)scene.remove(secondRoot,secondHelper);secondHelper?.dispose();secondRoot=secondRig=secondHelper=null;secondVisible=false;secondLost=true;secondLast=secondWorld=null;slots.reset();}
function buildSecond(){removeSecond();if(personCount!==2||!root)return;secondRoot=cloneSkeleton(root);const bones=getBones(secondRoot);for(let i=0;i<bones.length;i++){const r=rig.rest.get(rig.bones[i]);bones[i].position.copy(r.p);bones[i].quaternion.copy(r.q);}secondRoot.updateMatrixWorld(true);const map=Object.fromEntries(Object.entries(rig.map).map(([role,b])=>[role,bones[rig.bones.indexOf(b)]||null]));secondRig=new Rig(secondRoot,map);secondRig.neutralStance();const box=new T.Box3().setFromObject(root),size=box.getSize(new T.Vector3()),h=Math.max(.5,size.y);secondRoot.position.x+=h*.8;scene.add(secondRoot);secondHelper=new T.SkeletonHelper(secondRoot);secondHelper.material.depthTest=false;secondHelper.renderOrder=10;scene.add(secondHelper);controls.target.x+=h*.4;camera.position.x+=h*.4;camera.position.z+=h*.75;controls.update();visibility();}
function resetPeople(){invalidateLiveJobs();slots.reset();secondVisible=false;secondLost=true;secondQ=null;secondLast=secondWorld=null;secondRig?.resetTracking();visibility();$('peopleStatus').textContent='0 / '+personCount+' Personen';}
function setRig(obj,ref){invalidateLiveJobs();displayMotion=null;if(!getBones(obj).length)throw Error('Das GLB enthält keine Bones.');if(root){if(frames.length)saveClip(false);removeSecond();scene.remove(root,helper);helper.dispose();root.traverse(o=>{if(o.isMesh){o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m?.dispose()}})}root=obj;reference=ref;if(!root.userData.realPlayer){$('bones').checked=true;$('mesh').checked=false;$('viewMode').value='skeleton';}scene.add(root);rig=new Rig(root);rig.neutralStance();helper=new T.SkeletonHelper(root);helper.material.depthTest=false;helper.renderOrder=10;scene.add(helper);frames=[];undo=[];activeClipId=null;invalidatePreview();idx=ip=op=0;playing=false;mapping();visibility();const box=new T.Box3().setFromObject(root),size=box.getSize(new T.Vector3()),c=box.getCenter(new T.Vector3()),h=Math.max(size.x,size.y,size.z,.5);controls.target.copy(c);camera.position.copy(c).add(new T.Vector3(h*.65,h*.25,h*1.65));camera.near=Math.max(.001,h/1000);camera.far=Math.max(100,h*50);camera.updateProjectionMatrix();controls.update();refresh();renderLibrary();buildSecond();updateModelState();}
function guard(){if(record||scanning||busy)throw Error('Aufnahme oder Analyse zuerst stoppen.');}
function editGuard(){guard();if(!frames.length)throw Error('Kein Take vorhanden.');playing=false;live=false;}
function stash(){invalidatePreview();undo.push({frames:structuredClone(frames),fps,idx,ip,op,activeClipId,editSmooth,takeName:$('name').value,takeDescription:$('clipDescription').value,loop:$('loop').checked});if(undo.length>8)undo.shift();}
function newTake(handsFree=false){secondFrames=[];secondQ=null;if(frames.length){saveClip(false);stash();}activeClipId=null;frames=[];invalidatePreview();const suggested='Take_'+String(++clipSerial).padStart(3,'0');$('name').value=cleanClipName($('nextTakeName').value,suggested);$('clipDescription').value=cleanDescription($('nextDescription').value);$('nextTakeName').value='';$('nextDescription').value='';$('takeNameState').textContent='Aktueller Take: '+$('name').value;fps=Number($('fps').value);idx=ip=op=0;drops=0;lastSlot=-1;rig.resetTracking(true);resetCaptureState();refresh();return true;}
function show(){invalidateLiveJobs();live=false;visibility();updateLiveUI();if(frames[idx])rig.apply(previewFrame(idx).q);refresh();}
click('genericRig',()=>{guard();setRig(referenceRig(),true)});
click('reference',()=>{guard();setRig(kreiskickerRig(),false)});
change('rigFile',async e=>{try{await importPlayer(e.target.files[0]);}finally{e.target.value=''}});
click('loadPlayer',()=>{guard();$('rigFile').click();});
async function choosePlayer2026(){
 try{
  guard();
  if(root?.userData.kreiskickerFixedPlayer){setView('model');$('viewMode').value='player2026';fixedImportPanel(false);fixedStatus('✓ FIXED 3 aktiv');return;}
  if(player2026Slot||bundledPlayer2026){await selectPlayer2026(player2026Slot||bundledPlayer2026,true);return;}
  fixedImportPanel(true);
  fixedStatus('FIXED 3 fehlt im Browser. Wähle die GLB direkt hier unter der Ansicht aus.');
  $('fixedImportPanel').scrollIntoView({block:'nearest'});
  status('Bitte Kreiskicker_Player_2026_Rig49_FIXED3.glb auswählen.');
 }catch(e){fixedStatus(e.message||String(e),true);throw e;}
}
async function preloadBundledPlayer(){
 try{
  bundledPlayer2026=await fetchFixedPlayer();
  if(!player2026Slot&&!root?.userData.kreiskickerFixedPlayer)fixedStatus('✓ FIXED 3 vom Server verfügbar • direkt auswählen');
 }catch(e){
  bundledPlayerError=e;
  if(!player2026Slot&&!root?.userData.kreiskickerFixedPlayer)fixedStatus('Server-Datei fehlt. FIXED 3 einmal lokal auswählen.');
 }
}
click('player2026',choosePlayer2026);
async function importFixedFile(file){
 if(!file)return;
 try{guard();await selectPlayer2026({name:file.name,bytes:await file.arrayBuffer()},true);}
 catch(e){fixedImportPanel(true);fixedStatus('Ladefehler: '+(e.message||String(e)),true);throw e;}
}
for(const id of ['rig2026File','fixedViewFile'])change(id,async e=>{try{await importFixedFile(e.target.files[0]);}finally{e.target.value='';}});
const drop=$('fixedImportPanel');
drop.addEventListener('dragover',e=>{e.preventDefault();});
drop.addEventListener('drop',async e=>{e.preventDefault();try{await importFixedFile(e.dataTransfer?.files?.[0]);}catch(err){status(err.message||String(err));}});
click('remap',()=>{guard();if(frames.length)saveClip(false);const map=Object.fromEntries([...$('map').querySelectorAll('select')].map(s=>[s.dataset.role,rig.bones[Number(s.value)]||null]));const mapped=Object.values(map).filter(Boolean);if(new Set(mapped).size!==mapped.length)throw Error('Jeder Bone darf nur einer Rolle zugeordnet sein.');rig.reset();rig=new Rig(root,map);frames=[];undo=[];activeClipId=null;invalidatePreview();idx=ip=op=0;mapping();refresh();renderLibrary();buildSecond();status('Mapping übernommen.')});
$('bones').onchange=$('mesh').onchange=()=>setView($('bones').checked?($('mesh').checked?'both':'skeleton'):$('mesh').checked?'model':'skeleton');
change('viewMode',async e=>{
 const mode=e.target.value;
 if(mode!=='player2026'){setView(mode);return;}
 // Restore the actual current view until an import succeeds, including file-picker cancellation.
 e.target.value=$('mesh').checked?($('bones').checked?'both':'model'):'skeleton';
 await choosePlayer2026();
});
change('peopleMode',async()=>{if(record||scanning||busy){$('peopleMode').value=String(personCount);throw Error('Aufnahme oder Analyse zuerst stoppen.');}const next=Number($('peopleMode').value);if(next===personCount)return;const old=personCount;personCount=next;busy=true;try{if(source)await init();buildSecond();resetPeople();if(source){rig.resetTracking(true);lastTime=-1;live=true;playing=false;}status(personCount+' Personen-Modus aktiv.');}catch(e){personCount=old;$('peopleMode').value=String(old);throw e;}finally{busy=false;}});
function mirror(){const t=$('mirror').checked?'scaleX(-1)':'';video.style.transform=t;canvas.style.transform=t;}$('mirror').onchange=mirror;mirror();
$('conf').oninput=()=>$('confV').value=$('conf').value;$('smooth').oninput=()=>$('smoothV').value=$('smooth').value;
async function init(){const model=$('model').value,key=model+':'+personCount;if(pose&&key===modelKey)return;if(initPromise)return initPromise;initPromise=(async()=>{status('KI-Modell lädt …');vision=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/vision_bundle.mjs');const fs=await vision.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm');const opts={baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_'+model+'/float16/1/pose_landmarker_'+model+'.task',delegate:'GPU'},runningMode:'VIDEO',numPoses:personCount,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.45,minTrackingConfidence:.5};let next;try{next=await vision.PoseLandmarker.createFromOptions(fs,opts)}catch(e){status('GPU nicht verfügbar; CPU-Fallback …');opts.baseOptions.delegate='CPU';next=await vision.PoseLandmarker.createFromOptions(fs,opts)}pose?.close();pose=next;modelKey=key;stamp=0;handDetector?.close();handDetector=null;handCache=null;handStamp=-Infinity;try{const options={baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'GPU'},runningMode:'IMAGE',numHands:1,minHandDetectionConfidence:.45,minHandPresenceConfidence:.45,minTrackingConfidence:.5};try{handDetector=await vision.HandLandmarker.createFromOptions(fs,options)}catch{options.baseOptions.delegate='CPU';handDetector=await vision.HandLandmarker.createFromOptions(fs,options)}$('handAIState').textContent='21 Punkte pro Hand • bereit';}catch(e){$('handAIState').textContent='Hand-KI nicht verfügbar • Körper-Fallback';console.warn(e);}status('KI bereit • bis zu '+personCount+' Personen');})();try{await initPromise}finally{initPromise=null}}
function resetCaptureState(){invalidateLiveJobs();cropSchedule.reset();handCache=null;handStamp=-Infinity;displayMotion=null;lastProcessedSerial=-1;liveFrameSerial=0;lastDetect=0;lastPoseTime=null;lostTime=0;trackingLost=false;calibrationSamples=[];detectCost=0;rateAvg=0;quality=0;lastWorld=null;lastLandmarks=null;}
function stopSource(){if(record)endTake();closeLiveWorker();resetPeople();sourceGeneration++;if(frameCallback!==null&&video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(frameCallback);frameCallback=null;resetCaptureState();record=false;playing=false;live=false;source='';stream?.getTracks().forEach(t=>t.stop());stream=null;video.pause();video.srcObject=null;video.removeAttribute('src');video.load();if(url)URL.revokeObjectURL(url);url=null;lastTime=-1;lastWorld=null;lastLandmarks=null;rig.resetTracking();ctx.clearRect(0,0,canvas.width,canvas.height);$('tracking').textContent='OFFLINE';$('quality').textContent='0%';captureDiagnostics(null,null);updateLiveUI();}
function scheduleVideoFrames(){
 if(!hasVideoFrames||frameCallback!==null)return;
 const generation=sourceGeneration;
 const frame=(now,meta)=>{frameCallback=null;if(generation!==sourceGeneration||!source)return;liveFrameSerial++;liveMediaTime=meta.mediaTime;frameCallback=video.requestVideoFrameCallback(frame);};
 frameCallback=video.requestVideoFrameCallback(frame);
}
function updateLiveUI(){
 const active=!!source&&live&&!playing&&!scanning;
 const label=record?'● AUFNAHME':active?(busy?'● KAMERA • KI lädt':'● LIVE • keine Aufnahme'):source==='camera'&&!pose?'● KAMERA AKTIV • KI nicht bereit':source?'Ⅱ VORSCHAU PAUSIERT':'○ KAMERA AUS';if(label===lastLiveLabel)return;lastLiveLabel=label;$('recordKey').textContent=record?'R · STOPPEN':'R · AUFNEHMEN';$('recordKey').classList.toggle('recording',record);$('liveState').textContent=label;
 $('liveState').style.color=record?'#ff8b91':active?'#73e6a8':'#92a8b9';
}
const mediaDevices=navigator.mediaDevices;
let cameraDevices=[],cameraListSeq=0;
function cameraInfo(msg){$('cameraInfo').textContent=msg;}
function iphoneInfo(msg){$('iphoneInfo').textContent=msg;}
function activeCamera(){return stream?.getVideoTracks()[0]||null;}
let cameraFormatBusy=false,lastCameraDimensions='',lastPreviewMode='auto',zoomMessage='';
function cameraCaps(track){try{return track?.getCapabilities?.()||{};}catch{return {};}}
function trackIsIPhone(track){return !!track&&(isIPhoneCamera(track.label)||cameraDevices.some(d=>d.iphone&&d.deviceId===track.getSettings?.().deviceId));}
function resetCameraTracking(){invalidateLiveJobs();cropSchedule.reset();if(rig){rig.resetTracking(true);secondRig?.resetTracking(true);}lastPoseTime=null;lastTime=-1;calibrationSamples=[];}
function updateCameraControls(){
 const track=activeCamera(),s=track?.getSettings?.()||{},range=cameraZoomRange(cameraCaps(track)),z=$('cameraZoom'),mode=$('cameraFormat').value,iphone=trackIsIPhone(track);
 const width=video.videoWidth||s.width||0,height=video.videoHeight||s.height||0,ratio=previewRatio(mode,width,height);
 // Fit the panel by limiting width, not height: no aspect distortion, no clipping.
 const panel=$('cameraMedia');panel.style.aspectRatio=String(ratio);panel.style.maxWidth=Math.round(68*ratio)+'vh';panel.style.maxHeight='none';panel.style.width='100%';panel.style.marginInline='auto';
 $('cameraFormatInfo').textContent=width&&height?'Originalsignal: '+width+' × '+height+' · '+(width>=height?'Querformat':'Hochformat')+(formatMatches(mode,width,height)?'':' · Vorschauformat gewählt, Originalbild unbeschnitten'):'Vorschauformat wird beim Kamerastart angewendet.';
 $('cameraFormat').disabled=cameraFormatBusy;z.disabled=!track||!range||cameraFormatBusy;
 $('cameraZoomControls').hidden=!track||!range;
 $('cameraWide').disabled=!track||cameraFormatBusy;
 $('cameraNormal').disabled=!track||!range||cameraFormatBusy;
 if(range){z.min=String(range.min);z.max=String(range.max);z.step=String(range.step);z.value=String(clampCameraZoom(s.zoom??1,range));$('cameraZoomValue').textContent=Number.isFinite(s.zoom)?Number(s.zoom).toFixed(2)+'×':'nicht gemeldet';}
 else $('cameraZoomValue').textContent='—';
 const separate=findUltraWide(cameraDevices,s.deviceId),belowOne=range&&range.min<.99;
 $('cameraWide').textContent=separate?'Ultraweitwinkel-Kamera wählen':belowOne?'Weitester verfügbarer Zoom ('+range.min+'×)':iphone?'Ultraweitwinkel am Mac einstellen':'Weitwinkel prüfen';
 $('cameraLensInfo').textContent=zoomMessage||(track?(range?'Zoom-Bereich: '+range.min+'–'+range.max+'×. '+(belowOne?'Zoom unter 1× verfügbar, Objektiv nicht vom Browser bestätigt.':'Kein Zoom unter 1× gemeldet.'):'Kein Kamerazoom vom Browser freigegeben. '+(iphone?'Objektiv im macOS-Videomenü wechseln.':'Anderes Kameraobjektiv in der Geräteliste auswählen, falls vorhanden.')):'Kamera verbinden, um verfügbare Objektive zu prüfen.');
 $('nativeFormatApply').hidden=iphone||!track;
 $('nativeFormatApply').disabled=cameraFormatBusy;
}
async function applyCameraSettings(zoom=null,native=false){
 guard();const track=activeCamera();if(!track){updateCameraControls();return;}if(cameraFormatBusy)return;
 if(zoom===null&&(!native||trackIsIPhone(track))){updateCameraControls();return;}
 cameraFormatBusy=true;busy=true;zoomMessage='';updateCameraControls();
 try{
 const caps=cameraCaps(track),mode=$('cameraFormat').value,range=cameraZoomRange(caps),prev=track.getConstraints?.()||{},profile=cameraProfile($('captureRes').value);
 const constraints={...prev};
 if(zoom===null){delete constraints.width;delete constraints.height;delete constraints.aspectRatio;delete constraints.resizeMode;Object.assign(constraints,formatConstraints(mode,profile.height,caps));}
 else{const value=clampCameraZoom(zoom,range);if(value===null)return;constraints.zoom={exact:value};}
 await track.applyConstraints(constraints);if(activeCamera()!==track)return;
 resetCameraTracking();
 const actual=track.getSettings?.()||{};
 if(zoom!==null){const wanted=clampCameraZoom(zoom,range);zoomMessage=zoomVerified(wanted,actual.zoom,range)?'Kamerazoom bestätigt: '+actual.zoom+'×. Objektivwahl kann weiterhin bei macOS liegen.':'Zoomänderung nicht vom Kameratreiber bestätigt. Bei iPhone macOS-Videomenü nutzen.';status(zoomMessage);}
 else status('Kamerasignal: '+(actual.width||'?')+' × '+(actual.height||'?')+' • '+(formatMatches(mode,actual.width,actual.height)?'Format bestätigt':'gewünschtes Format nicht nativ verfügbar'));
 }catch(e){zoomMessage='Kameraeinstellung nicht verfügbar: '+(e.message||e);status(zoomMessage);}finally{cameraFormatBusy=false;busy=false;updateCameraControls();updateLiveUI();}
}
function cameraConstraints(deviceId,facing,height){
 const selected=cameraDevices.find(d=>d.deviceId===deviceId);
 return nativeCameraRequest(deviceId,facing,!!selected&&(selected.iphone||isUltraWideCamera(selected.label)),$('cameraFormat').value,height);
}
async function refreshCameras(){
 const seq=++cameraListSeq;
 if(!mediaDevices?.enumerateDevices){cameraInfo('Kameraerkennung benötigt HTTPS und einen aktuellen Safari oder Chrome.');return [];}
 try{
 const devices=(await mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
 if(seq!==cameraListSeq)return cameraDevices;
 cameraDevices=cameraChoices(devices);
 const sel=$('cameraDevice'),previous=sel.value;
 sel.replaceChildren(new Option('Automatisch / Standardkamera',''),...cameraDevices.map((d,i)=>new Option((d.iphone?'📱 ':'')+(d.label||'Kamera '+(i+1)+' (Name nach Freigabe)'),d.deviceId)));
 sel.value=cameraDevices.some(d=>d.deviceId===previous)?previous:'';
 const active=activeCamera(),id=active?.getSettings?.().deviceId,iphone=active&&(isIPhoneCamera(active.label)||cameraDevices.some(d=>d.iphone&&d.deviceId===id));
 if(iphone)iphoneInfo('iPhone-Kamera verbunden');else if(cameraDevices.some(d=>d.iphone))iphoneInfo('iPhone verfügbar • auswählen oder iPhone-Taste drücken');else iphoneInfo('iPhone nicht in Kameraliste • Integrationskamera am iPhone aktivieren. Auch manuelle Auswahl möglich.');
 updateCameraControls();
 if(source!=='camera'){
 const known=devices.filter(d=>d.label).length;
 cameraInfo(devices.length?(known?devices.length+' Kamera(s) erkannt.':'Kamera gefunden. Namen erscheinen nach Kamerafreigabe.'):'Noch keine Kamera angezeigt. Bitte Live-Kamera starten und Zugriff erlauben.');
 }
 return cameraDevices;
 }catch(e){if(source!=='camera')cameraInfo('Kameraliste nicht verfügbar. Live-Kamera starten.');return [];}
}
async function requestCamera(){
 const deviceId=$('cameraDevice').value,facing=$('facing').value,res=$('captureRes').value,{height}=cameraProfile(res,cameraDevices.some(d=>d.deviceId===deviceId&&d.iphone));
 try{return await mediaDevices.getUserMedia(!deviceId&&!facing&&$('cameraFormat').value==='auto'?{video:true,audio:false}:cameraConstraints(deviceId,facing,height))}
 catch(e){
 if(!['OverconstrainedError','NotFoundError','TypeError'].includes(e.name))throw e;
 // Retain explicit device selection even when ideal resolution constraints fail.
 if(deviceId)return mediaDevices.getUserMedia({video:{deviceId:{exact:deviceId}},audio:false});
 return mediaDevices.getUserMedia({video:true,audio:false});
 }
}
async function startCamera(preopened=null){
 guard();busy=true;
 try{
 stopSource();zoomMessage='';if(!mediaDevices?.getUserMedia)throw Error('Kamera benötigt HTTPS oder localhost. In Safari oder Chrome öffnen.');
 status('Kamera-Berechtigung anfragen …');stream=preopened||await requestCamera();
 video.muted=true;video.playsInline=true;video.setAttribute('playsinline','');video.srcObject=stream;video.controls=false;
 await video.play();source='camera';live=true;resetCaptureState();scheduleVideoFrames();updateLiveUI();
 const track=stream.getVideoTracks()[0];if(!track)throw Error('Keine Videospur von der Kamera empfangen.');
 const showCamera=()=>{if(activeCamera()!==track)return;const settings=track.getSettings?.()||{};cameraInfo((track.label||'Aktive Kamera')+(settings.width&&settings.height?' • '+settings.width+' × '+settings.height:'')+(settings.frameRate?' • '+Math.round(settings.frameRate)+' FPS':''));if(cameraDevices.some(d=>d.deviceId===settings.deviceId))$('cameraDevice').value=settings.deviceId;if(isIPhoneCamera(track.label)||cameraDevices.some(d=>d.iphone&&d.deviceId===settings.deviceId))iphoneInfo('iPhone-Kamera verbunden • '+(settings.width||'?')+' × '+(settings.height||'?')+' • '+Math.round(settings.frameRate||0)+' FPS');};
 showCamera();refreshCameras().then(showCamera);updateCameraControls();
 track.addEventListener('mute',()=>{if(activeCamera()!==track)return;cameraInfo('Kamera vorübergehend pausiert • iPhone ggf. sperren und stabil aufstellen');if(isIPhoneCamera(track.label))iphoneInfo('iPhone pausiert • Verbindung prüfen');});
 track.addEventListener('unmute',()=>{if(activeCamera()!==track)return;invalidateLiveJobs();rig.resetTracking(true);secondRig?.resetTracking(true);lastPoseTime=null;lastTime=-1;showCamera();updateCameraControls();});
 track.addEventListener('ended',()=>{if(source==='camera'&&stream?.getVideoTracks().includes(track)){stopSource();updateCameraControls();cameraInfo('Kamera getrennt. Bitte neu starten.');iphoneInfo('Verbindung getrennt • Kameras aktualisieren oder iPhone erneut verbinden.');status('Kamera getrennt. Bitte neu starten.');refreshCameras();}},{once:true});
 status('Kamera läuft • KI wird vorbereitet …');try{await init();status('Live-Tracking aktiv • Aufnahme ist optional.');}catch(e){live=false;status('Kamera aktiv, KI-Start fehlgeschlagen: '+(e.message||e)+'. Kamera aktivieren zum erneuten Versuch.');}
 }catch(e){
 stopSource();const hints={NotAllowedError:'Kamerazugriff verweigert. macOS: Systemeinstellungen → Datenschutz & Sicherheit → Kamera; im Browser diese Website erlauben.',NotReadableError:'Kamera nicht verfügbar. FaceTime, Zoom oder andere Kamera-Apps schließen.',NotFoundError:'Ausgewählte Kamera nicht gefunden. Kameraliste aktualisieren oder Automatisch wählen.',OverconstrainedError:'Kamera unterstützt die gewählten Einstellungen nicht.',SecurityError:'Kamera durch Browser- oder Systemeinstellungen gesperrt.',AbortError:'Kamerastart abgebrochen. Erneut versuchen.'};
 const msg=hints[e.name]||e.message||String(e);cameraInfo(msg);throw Error(msg);
 }finally{busy=false;updateLiveUI()}
}
change('cameraFormat',()=>{lastPreviewMode=$('cameraFormat').value;updateCameraControls();status('Vorschauformat geändert • Originalsignal unverändert.');});
click('nativeFormatApply',()=>applyCameraSettings(null,true));
$('cameraZoom').oninput=()=>{$('cameraZoomValue').textContent=Number($('cameraZoom').value).toFixed(2)+'×';};
change('cameraZoom',async()=>{await applyCameraSettings(Number($('cameraZoom').value));});
click('cameraWide',async()=>{
 guard();const track=activeCamera();if(!track)throw Error('Kamera zuerst verbinden.');
 const devices=await refreshCameras(),separate=findUltraWide(devices,track.getSettings?.().deviceId),range=cameraZoomRange(cameraCaps(track));
 if(separate){$('cameraDevice').value=separate.deviceId;await startCamera();return;}
 if(range&&range.min<.99){await applyCameraSettings(range.min);return;}
 $('wideHelp').open=true;zoomMessage=trackIsIPhone(track)?'Echter Ultraweitwinkel: grünes Videosymbol am Mac → Pfeil neben Folgemodus → Ultraweitwinkel.':'Kein separater Ultraweitwinkel oder Zoom unter 1× verfügbar.';updateCameraControls();status(zoomMessage);
});
click('cameraNormal',async()=>{await applyCameraSettings(1);});
click('cameraSettingsRefresh',()=>updateCameraControls());
video.addEventListener('resize',()=>{if(!video.videoWidth||!video.videoHeight)return;const size=video.videoWidth+'x'+video.videoHeight;if(size!==lastCameraDimensions){lastCameraDimensions=size;resetCameraTracking();if(canvas.width&&canvas.height)ctx.clearRect(0,0,canvas.width,canvas.height);}updateCameraControls();});
click('start',()=>startCamera());
click('iphoneCamera',async()=>{
 guard();if(!mediaDevices?.enumerateDevices||!mediaDevices?.getUserMedia)throw Error('Kamera benötigt HTTPS und einen aktuellen Browser.');
 let devices=await refreshCameras();
 // Before a site has camera permission, browsers commonly hide device labels.
 if(!devices.some(d=>d.iphone)&&!activeCamera()&&!devices.some(d=>d.label)){
   busy=true;let probe;try{iphoneInfo('Kamerazugriff erlauben, um Gerätenamen zu erkennen …');probe=await mediaDevices.getUserMedia({video:true,audio:false});devices=await refreshCameras();}finally{probe?.getTracks().forEach(t=>t.stop());busy=false;}
 }
 const candidates=devices.filter(d=>d.iphone);
 const choice=chooseIPhone(devices.map(d=>({...d,kind:'videoinput'})),$('cameraDevice').value);
 if(!choice){iphoneInfo(candidates.length>1?'Mehrere iPhone-Kameras gefunden • gewünschtes Gerät in Webcam / Kamera wählen.':'Kein iPhone erkannt • Integrationskamera, WLAN/Bluetooth und USB-Verbindung prüfen. Falls der Browser einen anderen Namen verwendet, Gerät manuell wählen.');$('cameraDevice').focus();return;}
 $('cameraDevice').value=choice.deviceId;
 await startCamera();
});
click('refreshCameras',async()=>{await refreshCameras();status('Kameraliste aktualisiert.');});
change('cameraDevice',async()=>{if(source==='camera')await startCamera();});
click('switchCam',async()=>{
 guard();const devices=await refreshCameras(),current=stream?.getVideoTracks()[0]?.getSettings?.().deviceId||$('cameraDevice').value;
 if(devices.length>1){const next=devices[(devices.findIndex(d=>d.deviceId===current)+1)%devices.length];$('cameraDevice').value=next.deviceId;}
 else if(/iPhone|iPad|Android/i.test(navigator.userAgent)||navigator.maxTouchPoints>1){$('cameraDevice').value='';$('facing').value=$('facing').value==='environment'?'user':'environment';}
 else{status('Nur eine Kamera verfügbar.');return;}
 await startCamera();
});
click('freeze',()=>{guard();if(!source)throw Error('Kamera oder Video zuerst starten.');live=!live;playing=false;if(live){lastPoseTime=null;lastTime=-1;rig.resetTracking(true);if(source==='file')video.play().catch(e=>status(e.message));}else if(source==='file')video.pause();updateLiveUI();});
click('stop',()=>{if(scanning){cancel=true;return;}if(busy)return;stopSource();updateCameraControls();cameraInfo('Kamera aus.');refreshCameras();status('Quelle gestoppt.')});
change('videoFile',async e=>{guard();const f=e.target.files[0];if(!f)return;busy=true;try{stopSource();await init();url=URL.createObjectURL(f);video.src=url;video.controls=true;await new Promise((ok,no)=>{video.onloadeddata=()=>{video.onloadeddata=null;ok()};video.onerror=()=>no(Error('Videoformat nicht unterstützt.'))});source='file';live=true;await video.play();scheduleVideoFrames();updateLiveUI();status('Video geladen. Live-Vorschau oder frameweise Analyse.')}finally{busy=false;e.target.value=''}});
change('model',async()=>{guard();if(source){busy=true;try{await init();lastTime=-1;rig.resetTracking(true);resetCaptureState()}finally{busy=false}}});
function overlay(l,other){if(!video.videoWidth)return;if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){canvas.width=video.videoWidth;canvas.height=video.videoHeight}ctx.clearRect(0,0,canvas.width,canvas.height);const w=canvas.width,h=canvas.height,min=Number($('conf').value);ctx.lineWidth=Math.max(2,w/340);for(const [points,color] of [[l,'#75ffb5'],[other,'#69baff']]){if(!points)continue;for(const {start,end} of vision.PoseLandmarker.POSE_CONNECTIONS){const a=points[start],b=points[end];if(Math.min(a.visibility??1,b.visibility??1)<min)continue;ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(a.x*w,a.y*h);ctx.lineTo(b.x*w,b.y*h);ctx.stroke();}for(const p of points){if((p.visibility??1)<min)continue;ctx.fillStyle=color;ctx.beginPath();ctx.arc(p.x*w,p.y*h,Math.max(2,w/270),0,Math.PI*2);ctx.fill()}}}
function captureDiagnostics(l,rigStats){
 $('wristInfo').textContent=rigStats?['Left','Right'].map(s=>(s==='Left'?'L':'R')+': '+Math.round((rig.wristMetrics[s]||0)*100)+'%').join(' · '):'—';
 $('stanceInfo').textContent=rigStats?Math.round(rig.stanceMetrics.pitch)+'° Rumpfneigung · Fußabstand '+(rig.stanceMetrics.width===null?'—':rig.stanceMetrics.width.toFixed(2)+' Rig-Einheiten'):'—';
 $('lowerState').textContent=rigStats?['Left','Right'].map(s=>{const q=rig.lowerMetrics[s]?.legQuality||0;return (s==='Left'?'L':'R')+': '+Math.round(q*100)+'% '+(q>=.55?'OK':'HOLD');}).join(' · '):'—';
 $('contactInfo').textContent=rigStats&&rig.floorImage!==null?['Left','Right'].map(s=>(s==='Left'?'L':'R')+': '+(rig.footLockStrength===0?'Aus':rig.contact[s]?.locked?'STAND':'FREI')).join(' · '):'Boden kalibrieren';
 $('stabilityInfo').textContent=rigStats?(rigStats.partialTorso?'Teiltracking':'Volltracking')+' · '+(rigStats.rejected||0)+' Ausreißer gefiltert · '+rigStats.held+' Gelenke gehalten':'—';
 const lm=rigStats?rig.lowerMetrics:null;for(const side of ['Left','Right']){const f=lm?.[side];$('foot'+side).textContent=f&&f.quality>0?Math.round(f.quality*100)+'%':'HOLD';$('knee'+side).textContent=f?.knee!=null?Math.round(f.knee)+'°':'—';}$('bodyRotation').textContent=lm?.quality>0?Math.round(lm.yaw)+'° / '+Math.round(lm.turn)+'°':'— / —';
 const hm=rigStats?rig.headMetrics:null;$('headQuality').textContent=hm&&hm.quality>0?Math.round(hm.quality*100)+'% • '+hm.method:'HOLD / —';
 $('headAngles').textContent=hm&&hm.quality>0?[hm.yaw,hm.pitch,hm.roll].map(x=>Math.round(x)+'°').join(' / '):'— / — / —';
 const confidence=i=>l?Math.min(l[i]?.visibility??0,l[i]?.presence??1):0;
 const groups={torso:[11,12,23,24],leftArm:[11,13,15],rightArm:[12,14,16],leftLeg:[23,25,27,29,31],rightLeg:[24,26,28,30,32]};
 for(const [id,indices] of Object.entries(groups)){const el=$('q_'+id);if(!el)continue;const q=indices.reduce((s,i)=>s+confidence(i),0)/indices.length;el.textContent=Math.round(q*100)+'%';el.style.color=q>=.75?'#78ecad':q>=.45?'#e9b569':'#ff9292';}
 if($('solve'))$('solve').textContent=rigStats?rigStats.solved+'/'+rigStats.mapped+' • '+rigStats.held+' gehalten':'—';
}
// Hand AI on a crop around each tracked wrist (IMAGE mode): hands in full-body shots are too small for a full-frame pass.
let handError='';const handCanvas=document.createElement('canvas');handCanvas.width=handCanvas.height=256;const handCtx=handCanvas.getContext('2d',{willReadFrequently:false});
function detectHandCrops(people){
 const W=video.videoWidth,H=video.videoHeight;if(!W||!H)return {landmarks:[],worldLandmarks:[]};
 const candidates=handCandidates(people,W,H,handCropRegion);
 return cropSchedule.run(candidates,stamp,scanning?candidates.length:1,({region})=>{handCtx.fillStyle='#000';handCtx.fillRect(0,0,256,256);handCtx.drawImage(video,region.x,region.y,region.size,region.size,0,0,256,256);const r=handDetector.detect(handCanvas);return r?.landmarks?.[0]&&r.worldLandmarks?.[0]?{landmarks:uncropHand(r.landmarks[0],region,W,H),worldLandmarks:r.worldLandmarks[0]}:null;},W/H,280);
}
function detect(sampleTime=performance.now()/1000,packet=null){
 if(!pose||video.readyState<2)return null;
 const dt=lastPoseTime===null?1/fps:clamp(sampleTime-lastPoseTime,1/120,.2);lastPoseTime=sampleTime;
 stamp=Math.max(stamp+dt*1000,performance.now());const begin=performance.now();
 const res=$('captureRes').value;
 const target=scanning||res==='high'?960:res==='low'?480:inferenceSize;
 let input=video;if(!packet){if(Math.max(video.videoWidth,video.videoHeight)>target&&inferenceCtx){const scale=target/Math.max(video.videoWidth,video.videoHeight),w=Math.max(2,Math.round(video.videoWidth*scale)),h=Math.max(2,Math.round(video.videoHeight*scale));if(inferenceCanvas.width!==w||inferenceCanvas.height!==h){inferenceCanvas.width=w;inferenceCanvas.height=h;}inferenceCtx.drawImage(video,0,0,w,h);input=inferenceCanvas;}
 }
 const result=packet?.result||pose.detectForVideo(input,stamp);const cost=packet?.cost??(performance.now()-begin);detectCost=detectCost?detectCost*.85+cost*.15:cost;
 if(!scanning&&res==='auto')inferenceSize=liveResolution(res,inferenceSize,detectCost);
 $('inputRes').textContent=(packet?.width??(input===video?video.videoWidth:input.width))+' × '+(packet?.height??(input===video?video.videoHeight:input.height));
 const poses=result.landmarks.map((l,i)=>describePose(l,result.worldLandmarks[i])).filter(Boolean);
 const assigned=slots.assign(poses,stamp/1000,personCount),a=assigned[0],b=assigned[1];
 const handStart=performance.now();if(packet){handCache=packet.handResult;handStamp=stamp;handError=packet.handReady?'':'Hand-KI nicht verfügbar';}else if(handDetector&&$('handAI').checked&&(scanning||stamp-handStamp>=Math.max(45,handCost*1.5))){try{handCache=detectHandCrops(assigned);handError='';handStamp=stamp;handCost=handCost*.7+(performance.now()-handStart)*.3;}catch(e){handCache=null;handError=String(e?.message||e);console.warn('Hand-KI',e);}}const handMatches=matchHands(assigned,$('handAI').checked&&stamp-handStamp<150?handCache:null,video.videoWidth/Math.max(1,video.videoHeight));rig.detailedHands=handMatches[0]||{};if(secondRig)secondRig.detailedHands=handMatches[1]||{};if(handDetector&&$('handAI').checked)$('handAIState').textContent=handError?'Hand-KI Fehler • Körper-Fallback':handMatches.reduce((n,h)=>n+Object.keys(h).length,0)+' Hände • 21 Punkte je Hand';if(!packet)detectCost=detectCost*.8+(performance.now()-begin)*.2;
 const l=a?.l,w=a?.w;overlay(l,b?.l);$('peopleStatus').textContent=assigned.filter(Boolean).length+' / '+personCount+' Personen';
 secondQ=null;secondQuality=0;
 if(secondRig&&personCount===2){
   if(b){if(secondLost){secondRig.resetTracking(true);secondLost=false;}secondLast=b.l;secondWorld=b.w;secondQuality=b.quality;secondRig.footLockStrength=Number($('footLock').value)/100;secondRig.imageAspect=video.videoWidth/Math.max(1,video.videoHeight);secondRig.lowerImageWeight=Number($('legAssist').value)/100;secondRig.stanceStrength=Number($('stanceAssist').value)/100;secondRig.uprightStrength=Number($('uprightAssist').value)/100;secondRig.minStance=Number($('stanceWidth').value)/100;secondRig.wristStrength=Number($('wristAssist').value)/100;secondRig.motionStrength=Number($('motionPolish').value)/100;secondQ=secondRig.pose(b.w,b.l,Number($('conf').value),Number($('smooth').value),dt);secondVisible=true;}
   else{secondLost=true;secondLast=secondWorld=null;secondVisible=false;}
 }
 visibility();
 const valid=l?.length===33&&w?.length===33&&w.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z));
 const threshold=Number($('conf').value),core=[11,12,23,24];quality=valid?core.reduce((a,i)=>a+Math.min(l[i].visibility??0,l[i].presence??1),0)/4:0;
 const pairQuality=valid?torsoEvidence(l,w):0;
 $('quality').textContent=Math.round(quality*100)+'%';if($('latency'))$('latency').textContent=Math.round(detectCost)+' ms';
 if(!valid||pairQuality<(trackingLost?Math.max(.35,threshold-.12):Math.max(.30,threshold-.18))){
   lostTime+=dt;lastWorld=null;lastLandmarks=null;calibrationSamples=[];
   if(lostTime>.28&&!trackingLost){rig.resetTracking(true);trackingLost=true;}
   $('tracking').textContent=valid?'SCHWACH • HOLD':'KEINE PERSON • HOLD';captureDiagnostics(valid?l:null,null);return null;
 }
 if(trackingLost){rig.resetTracking(true);trackingLost=false;}
 lostTime=0;lastWorld=w;lastLandmarks=l;
 if(quality>=.80&&core.every(i=>(l[i].visibility??0)>=.70)){calibrationSamples.push(w.map((p,i)=>({x:p.x,y:p.y,z:p.z,visibility:l[i].visibility??1,presence:l[i].presence??1})));if(calibrationSamples.length>12)calibrationSamples.shift();}else calibrationSamples=[];
 rig.footLockStrength=Number($('footLock').value)/100;rig.imageAspect=video.videoWidth/Math.max(1,video.videoHeight);rig.lowerImageWeight=Number($('legAssist').value)/100;rig.stanceStrength=Number($('stanceAssist').value)/100;rig.uprightStrength=Number($('uprightAssist').value)/100;rig.minStance=Number($('stanceWidth').value)/100;rig.wristStrength=Number($('wristAssist').value)/100;rig.motionStrength=Number($('motionPolish').value)/100;
 const q=rig.pose(w,l,threshold,Number($('smooth').value),dt);
 $('tracking').textContent=rig.reacquire>0?'WIEDERERKENNUNG':rig.metrics.partialTorso||quality<threshold?'TEILTRACKING':'TRACKING';captureDiagnostics(l,rig.metrics);return q;
}
function calibrateLive(){guard();invalidateLiveJobs();if(!lastWorld||quality<.8||calibrationSamples.length<5)throw Error('Frontal und vollständig sichtbar stehen; mindestens fünf stabile Frames abwarten.');
 const n=calibrationSamples.length,avg=Array.from({length:33},()=>({x:0,y:0,z:0,visibility:0,presence:0}));for(const f of calibrationSamples)for(let i=0;i<33;i++)for(const k of ['x','y','z','visibility','presence'])avg[i][k]+=(f[i][k]??1)/n;
 rig.calibrate(avg);if(secondRig&&secondWorld&&secondLast){try{secondRig.calibrate(secondWorld);secondRig.calibrateFloor(secondLast);}catch{}}const floor=rig.calibrateFloor(lastLandmarks);status((rig.calibrationPose||'Neutral')+'-Pose kalibriert • '+(floor?'Bodenkontakt kalibriert':'Boden nicht erkannt, Füße vollständig zeigen.'));
}
click('calibrate',calibrateLive);
$('footLock').oninput=()=>{$('footLockValue').textContent=$('footLock').value+'%';};$('legAssist').oninput=()=>{$('legAssistValue').textContent=$('legAssist').value+'%';};for(const id of ['stanceAssist','uprightAssist','stanceWidth','wristAssist','motionPolish'])$(id).oninput=()=>{$(id+'Value').textContent=$(id).value+'%';};
click('profile',()=>{const p=$('profileMode').value;const settings={sport:[.45,.25,30],balanced:[.50,.35,30],stable:[.60,.70,24]}[p];$('motionPolish').value=p==='sport'?25:p==='balanced'?40:75;$('motionPolishValue').textContent=$('motionPolish').value+'%';$('conf').value=settings[0];$('smooth').value=settings[1];$('fps').value=settings[2];$('confV').value=settings[0];$('smoothV').value=settings[1];status('Tracking-Profil '+p+' angewendet.')});
function append(q,t){if(secondQ&&personCount===2&&secondFrames.length<36000&&(!secondFrames.length||t>secondFrames.at(-1).t))secondFrames.push({t,q:secondQ.map(x=>x.slice()),quality:secondQuality});if(frames.length>=36000){if(record)endTake();else if(scanning)cancel=true;status('Maximale Cliplänge erreicht. Aufnahme gespeichert.');return;}if(!q){drops++;return;}if(frames.length&&t<=frames.at(-1).t)return;frames.push({t,q:q.map(x=>x.slice()),quality});idx=op=frames.length-1;}
function startTake(handsFree=false){guard();invalidateLiveJobs();if(!source||!pose)throw Error('Kamera oder Video zuerst starten.');if(!newTake(handsFree))return;playing=false;live=true;record=true;recordStart=performance.now();updateLiveUI();if(source==='file')video.play().catch(e=>status(e.message));status('Aufnahme läuft …');}
click('record',()=>startTake());
function endTake(){if(!record)return;invalidateLiveJobs();record=false;live=false;updateLiveUI();if(source==='file')video.pause();if(frames.length){const t=frames[0].t;frames.forEach(f=>f.t-=t);invalidatePreview();idx=0;show();saveClip(false);}saveSecondClip();secondVisible=false;visibility();$('takeNameState').textContent=frames.length?'Aufnahme gesichert. Namen bearbeiten und „Namen & Clip speichern“ drücken.':'Keine Frames aufgenommen.';status('Take gestoppt • '+frames.length+' Frames • '+clips.length+' Clips');}
click('end',endTake);
function resumeLive(){guard();invalidateLiveJobs();displayMotion=null;if(!source)throw Error('Kamera zuerst aktivieren.');playing=false;live=true;lastTime=-1;lastPoseTime=null;rig.resetTracking(true);if(source==='file')video.play().catch(e=>status(e.message));updateLiveUI();}
click('live',resumeLive);
function seekVideo(t){return new Promise((resolve,reject)=>{if(Math.abs(video.currentTime-t)<.0001&&video.readyState>=2){resolve();return;}const timer=setTimeout(()=>{video.removeEventListener('seeked',done);reject(Error('Video-Seeking Timeout.'))},6000);function done(){clearTimeout(timer);resolve()}video.addEventListener('seeked',done,{once:true});video.currentTime=t;})}
click('scan',async()=>{guard();if(source!=='file'||!Number.isFinite(video.duration))throw Error('Zuerst ein lokales Video öffnen.');if(!newTake())return;scanning=true;cancel=false;live=false;playing=false;video.pause();try{const n=Math.ceil(video.duration*fps);if(n>36000)throw Error('Maximal 36.000 Frames pro Take. Video kürzen.');status('Frameanalyse läuft …');for(let i=0;i<n&&!cancel;i++){await seekVideo(Math.min(i/fps,Math.max(0,video.duration-.002)));append(detect(i/fps),i/fps);$('progress').value=(i+1)/n;if(i%5===0){refresh();await new Promise(r=>setTimeout(r,0))}}}finally{scanning=false;if(frames.length){const start=frames[0].t;frames.forEach(f=>f.t-=start);idx=0;show()}if(frames.length)saveClip(false);saveSecondClip();secondVisible=false;visibility();status((cancel?'Analyse abgebrochen':'Analyse fertig')+' • '+frames.length+' Frames');}});
click('cancel',()=>{cancel=true});
$('seek').oninput=()=>{if(record||scanning)return;playing=false;idx=Number($('seek').value);show()};tl.onclick=e=>{if(record||scanning||!frames.length)return;playing=false;idx=clamp(Math.round((e.offsetX-8)/Math.max(1,tl.clientWidth-16)*(frames.length-1)),0,frames.length-1);show()};
function playTake(restart=false){invalidateLiveJobs();editGuard();visibility();if(source==='file')video.pause();if(restart||idx>=op||idx<ip)idx=ip;playOffset=frames[idx].t;playStart=performance.now();playing=true;}
click('play',()=>playTake());
click('pause',()=>{playing=false;live=false});click('prev',()=>{editGuard();idx=Math.max(0,idx-1);show()});click('next',()=>{editGuard();idx=Math.min(frames.length-1,idx+1);show()});click('in',()=>{editGuard();ip=Math.min(idx,op);refresh()});click('out',()=>{editGuard();op=Math.max(idx,ip);refresh()});
function normalize(){invalidatePreview();const t=frames[0]?.t||0;frames.forEach(f=>f.t-=t);idx=ip=0;op=Math.max(0,frames.length-1);show()}
click('trim',()=>{editGuard();stash();frames=frames.slice(ip,op+1);normalize()});click('delete',()=>{editGuard();stash();const delta=idx+1<frames.length?frames[idx+1].t-frames[idx].t:1/fps;frames.splice(idx,1);for(let i=idx;i<frames.length;i++)frames[i].t-=delta;normalize()});function restoreTake(){guard();if(!undo.length)throw Error('Keine vorherige Aufnahme verfügbar.');playing=false;const saved=undo.pop();({frames,fps,idx,ip,op,activeClipId,editSmooth}=saved);$('name').value=saved.takeName;$('clipDescription').value=cleanDescription(saved.takeDescription);$('loop').checked=saved.loop;$('fps').value=String(fps);invalidatePreview();syncSmooth();show();renderLibrary();if(frames.length)saveClip(false);status('Vorheriger Stand wiederhergestellt.');}
click('undo',restoreTake);
function rotate(range){editGuard();stash();const i=Number($('bone').value),r=['rx','ry','rz'].map(k=>T.MathUtils.degToRad(clamp(Number($(k).value)||0,-180,180))),q=new T.Quaternion().setFromEuler(new T.Euler(...r));for(let j=range?ip:idx;j<=(range?op:idx);j++)frames[j].q[i]=new T.Quaternion().fromArray(frames[j].q[i]).multiply(q).normalize().toArray();show()}
click('edit',()=>rotate(false));click('editRange',()=>rotate(true));click('smoothTake',()=>{editGuard();stash();const sm=averageFrames(frames.slice(ip,op+1),Number($('window').value));frames.splice(ip,sm.length,...sm);show();status('Take geglättet.')});click('loopFix',()=>{editGuard();if(op-ip<4)throw Error('Mindestens 5 Frames.');stash();const n=Math.min(Math.floor((op-ip)/2),Math.max(2,Math.round(fps*.2))),mid=mixFrame(frames[ip].q,frames[op].q,.5);for(let i=0;i<n;i++){frames[ip+i].q=mixFrame(frames[ip+i].q,mid,1-i/n);frames[op-i].q=mixFrame(frames[op-i].q,mid,1-i/n)}show();status('Loop-Übergang geglättet.')});
click('demo',()=>{guard();if(!newTake())return;const rest=rig.bones.map(b=>rig.rest.get(b).q.toArray());for(let i=0;i<=fps*2;i++){const q=rest.map(x=>x.slice()),phase=i/fps*Math.PI*2;for(const [r,m] of [['LeftUpLeg',1],['RightUpLeg',-1],['LeftArm',-1],['RightArm',1],['LeftLeg',-.5],['RightLeg',.5]]){const b=rig.map[r];if(!b)continue;const n=rig.bones.indexOf(b);q[n]=new T.Quaternion().fromArray(q[n]).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(r.endsWith('Arm')?0:1,0,r.endsWith('Arm')?1:0),Math.sin(phase)*m*.5)).toArray()}frames.push({t:i/fps,q,quality:1})}idx=0;op=frames.length-1;show();status('Synthetische Demo geladen.')});
function selection(){editGuard();const f=smoothFrames(frames.slice(ip,op+1),editSmooth,fps),t=f[0].t;return regularizeFrames(f.map(a=>({...a,t:a.t-t})),fps);}
const name=()=>($('name').value.trim()||'Kreiskicker_Take').replace(/[^a-zA-Z0-9_-]/g,'_');
function download(data,ext,mime,filename=name()){const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:mime})),a=document.createElement('a');a.href=u;a.download=filename+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
function takeDocument(f){return {format:'kreiskicker-mocap-v1',name:cleanClipName($('name').value),description:cleanDescription($('clipDescription').value),fps,bones:rig.names(),rest:rig.bones.map(b=>({rotation:rig.rest.get(b).q.toArray(),position:rig.rest.get(b).p.toArray()})),frames:f,loop:$('loop').checked,root_motion:'in_place'};}
function zipDownload(entries,filename){download(createZip(entries),'.zip','application/zip',filename);}
click('json',()=>{const f=selection(),doc=takeDocument(f);zipDownload([{name:name()+'.json',data:JSON.stringify(doc)},{name:'README.txt',data:'MotionCapture Take-JSON. Diese ZIP direkt unter Take laden importieren.\n'}],name()+'_Take');status('Take als ZIP exportiert.')});
change('takeFile',async e=>{guard();const f=e.target.files[0];if(!f)return;const d=await readProjectJson(f,'kreiskicker-mocap-v1');if(d.format!=='kreiskicker-mocap-v1'||JSON.stringify(d.bones)!==JSON.stringify(rig.names()))throw Error('Take benötigt dasselbe Rig.');if(!Number.isFinite(d.fps)||d.fps<1||d.fps>120||!Array.isArray(d.frames)||!d.frames.length||!d.frames.every((f,i)=>Number.isFinite(f.t)&&f.t>=0&&(!i||f.t>d.frames[i-1].t)&&Array.isArray(f.q)&&f.q.length===rig.bones.length&&f.q.every(q=>Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)&&Math.hypot(...q)>.01)))throw Error('Ungültiger Take.');if(frames.length){saveClip(false);stash();}activeClipId=null;fps=d.fps;frames=d.frames;editSmooth=0;syncSmooth();$('name').value=d.name||'Take';$('clipDescription').value=cleanDescription(d.description);$('loop').checked=!!d.loop;normalize();status('Take geladen.');e.target.value=''});
async function exportAnimations(list,filename,backup=list){
 guard();if(!list.length)throw Error('Keine Clips zum Exportieren.');playing=false;live=false;const used=new Set(),animations=list.map(c=>makeAnimation(c,rig.bones,used)),metadata=list.map((c,i)=>clipMetadata(c,animations[i])),old=rig.snapshot();busy=true;
 try{rig.reset();root.traverse(o=>{if(o.isMesh)o.visible=true});const data=await new GLTFExporter().parseAsync(root,{binary:true,animations,onlyVisible:false});const enriched=embedClipMetadata(data,metadata);const manifest=codexManifest(metadata,filename),excluded=backup.filter(c=>!list.includes(c));manifest.backup_file='MotionCapture_Projekt.json';manifest.backup_only_clips=excluded.map(c=>({name:c.name,clip_id:c.id,reason:'Anderes Rig; im Projekt gesichert, nicht im GLB'}));
 const entries=[{name:filename+'.glb',data:enriched},{name:filename+'_Codex_Info.json',data:JSON.stringify(manifest,null,2)},{name:'MotionCapture_Projekt.json',data:JSON.stringify({format:'kreiskicker-mocap-library-v1',clips:backup.map((c,i)=>({...c,id:c.id||'export_'+i,rig:c.rig||signature(),savedAt:c.savedAt||Date.now()}))})},{name:'README_Codex.txt',data:exportReadme(manifest,excluded.length?excluded.length+' Clips mit anderem Rig sind nur in der Projektsicherung enthalten.':'Alle enthaltenen Clips sind im GLB verfügbar.')}];
 zipDownload(entries,filename);status(animations.length+' Animation(en) als eine ZIP exportiert.');}
 finally{rig.apply(old);visibility();busy=false;}
}
click('glb',async()=>{editGuard();const f=frames.slice(ip,op+1),t=f[0].t;await exportAnimations([{id:activeClipId,name:cleanClipName($('name').value),description:cleanDescription($('clipDescription').value),fps,loop:$('loop').checked,smooth:editSmooth,frames:f.map(x=>({...x,t:x.t-t}))}],name());});
click('bvh',()=>{if(!reference||roles.some(r=>rig.map[r]?.name!=='mixamorig:'+r))throw Error('BVH ist nur für das optionale Mixamo-Referenzrig verfügbar. Original-Kreiskicker bitte als GLB oder JSON exportieren.');const f=selection(),order=[],map=rig.map;function joint(role,depth){const b=map[role],pad='  '.repeat(depth),child=spec.filter(x=>x[1]===role).map(x=>x[0]),p=b.position;order.push(role);let s=pad+(depth?'JOINT ':'ROOT ')+role+'\n'+pad+'{\n'+pad+'  OFFSET '+(depth?p.x*100:0)+' '+(depth?p.y*100:0)+' '+(depth?p.z*100:0)+'\n'+pad+'  CHANNELS '+(depth?'3 Xrotation Yrotation Zrotation':'6 Xposition Yposition Zposition Xrotation Yrotation Zrotation')+'\n';for(const c of child)s+=joint(c,depth+1);if(!child.length)s+=pad+'  End Site\n'+pad+'  {\n'+pad+'    OFFSET 0 5 0\n'+pad+'  }\n';return s+pad+'}\n'}let out='HIERARCHY\n'+joint('Hips',0),n=Math.max(1,Math.round(f.at(-1).t*fps)+1),j=0;out+='MOTION\nFrames: '+n+'\nFrame Time: '+1/fps+'\n';for(let i=0;i<n;i++){const t=i/fps;while(j+1<f.length&&f[j+1].t<t)j++;const a=f[j],b=f[Math.min(j+1,f.length-1)],q=mixFrame(a.q,b.q,clamp((t-a.t)/Math.max(1e-8,b.t-a.t),0,1)),v=[0,map.Hips.position.y*100,0];for(const r of order){const e=new T.Euler().setFromQuaternion(new T.Quaternion().fromArray(q[rig.bones.indexOf(map[r])]),'XYZ');v.push(...[e.x,e.y,e.z].map(T.MathUtils.radToDeg))}out+=v.map(x=>x.toFixed(5)).join(' ')+'\n'}zipDownload([{name:name()+'.bvh',data:out},{name:name()+'_Take.json',data:JSON.stringify(takeDocument(f))},{name:'README.txt',data:'BVH für das Mixamo-Referenzrig. Take-JSON enthält Beschreibung und Loop.\n'}],name()+'_BVH');status('BVH als ZIP exportiert.')});
// Live inference never queues more than one camera frame. Rendering has its own cadence.
function invalidateLiveJobs(){liveEpoch++;displayMotion=null;}
function closeLiveWorker(){clearTimeout(workerTimer);liveWorker?.terminate();liveWorker=null;workerReady=false;workerPending=null;workerKey='';invalidateLiveJobs();}
function workerFailure(message){
 const failed=workerKey;closeLiveWorker();workerFailedKey=failed;$('engineState').textContent='Kompatibilitätsmodus • reduzierte KI-Last';console.warn('Live worker:',message);
}
function ensureLiveWorker(){
 const key=$('model').value+':'+personCount;if(workerKey===key&&liveWorker)return;if(workerFailedKey===key)return;
 closeLiveWorker();workerKey=key;
 if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap!=='function'){workerFailure('Worker/OffscreenCanvas nicht verfügbar');return;}
 try{
 const w=new Worker('./tracking-worker.js?v=3.3');liveWorker=w;$('engineState').textContent='Separater KI-Thread startet …';
 workerTimer=setTimeout(()=>{if(liveWorker===w&&!workerReady)workerFailure('Initialisierung Timeout');},20000);
 w.onerror=e=>{if(liveWorker===w)workerFailure(e.message||'Worker-Fehler');};
 w.onmessage=e=>{if(liveWorker!==w)return;const m=e.data;
 if(m.type==='ready'){clearTimeout(workerTimer);workerReady=true;$('engineState').textContent='KI-Thread getrennt • Live-Ansicht';return;}
 if(m.type==='error'){workerFailure(m.message);return;}
 if(m.type!=='frame'||m.id!==workerPending?.id)return;const job=workerPending;workerPending=null;clearTimeout(workerTimer);
 if(job.epoch!==liveEpoch||!live||playing||scanning||busy||!source)return;
 try{acceptLive(job,m);}catch(e){workerFailure(e.message);}
 };
 w.postMessage({type:'init',model:$('model').value,people:personCount});
 }catch(e){workerFailure(e.message);}
}
function currentJob(now){
 const newVideoFrame=liveFrameSerial!==lastProcessedSerial,dt=lastDetect?now-lastDetect:1000/30;
 lastDetect=now;lastProcessedSerial=liveFrameSerial;
 if(lastTime>=0&&(video.currentTime<lastTime||video.currentTime-lastTime>.75)){rig.resetTracking(true);secondRig?.resetTracking(true);lastPoseTime=null;calibrationSamples=[];displayMotion=null;cropSchedule.reset();}
 lastTime=video.currentTime;
 return {id:++workerId,epoch:liveEpoch,at:now,dt,sampleTime:hasVideoFrames&&newVideoFrame?liveMediaTime:video.currentTime};
}
function acceptLive(job,packet=null){
 const before=rig.snapshot(),beforeB=secondVisible&&secondRig?secondRig.snapshot():null;
 const q=detect(job.sampleTime,packet);
 // Keep the solver's internal last pose intact, but immediately restore the rendered pose.
 displayMotion={from:before,to:q,fromB:beforeB,toB:secondQ,at:performance.now(),span:clamp(job.dt*.42,12,55)};
 if(q)rig.apply(before);if(secondRig&&beforeB&&secondQ)secondRig.apply(beforeB);
 const rate=1000/Math.max(1,job.dt);rateAvg=rateAvg?rateAvg*.8+rate*.2:rate;
 if(record&&job.at>=recordStart){const slot=Math.floor((job.at-recordStart)*fps/1000);if(slot>lastSlot){if(lastSlot>=0)drops+=Math.max(0,slot-lastSlot-1);lastSlot=slot;append(q,slot/fps);if(job.at-lastTimeline>120){lastTimeline=job.at;refresh();}}}
}
function scheduleLive(now){
 if(!live||playing||scanning||busy||!source||!pose||video.readyState<2||workerPending||fallbackPending)return;
 if(liveFrameSerial===lastProcessedSerial&&video.currentTime===lastTime)return;
 ensureLiveWorker();
 const period=workerReady?Math.max(1000/30,detectCost*.85):Math.max(1000/30,detectCost*1.05);
 if(now-lastDetect<period)return;
 const job=currentJob(now);
 if(workerReady&&liveWorker){
   const w=liveWorker;workerPending=job;workerTimer=setTimeout(()=>{if(workerPending===job)workerFailure('KI-Frame Timeout');},4000);
   createImageBitmap(video).then(bitmap=>{if(w!==liveWorker||workerPending!==job||job.epoch!==liveEpoch){bitmap.close();if(workerPending===job){workerPending=null;clearTimeout(workerTimer);}return;}
     w.postMessage({type:'frame',id:job.id,bitmap,stamp:job.at,target:liveResolution($('captureRes').value,inferenceSize,detectCost),handAI:$('handAI').checked,people:personCount},[bitmap]);
   }).catch(e=>{if(w===liveWorker)workerFailure(e.message);});
 }else{
   // Safari/older browsers: process one hand crop per frame, after allowing the renderer to paint.
   fallbackPending=true;setTimeout(()=>{fallbackPending=false;if(job.epoch!==liveEpoch||!live||playing||scanning||busy||!source)return;try{acceptLive(job);}catch(e){if(record)endTake();live=false;status('Trackingfehler: '+e.message);}},0);
 }
}
function tick(now){
 requestAnimationFrame(tick);
 if(playing&&frames.length){const t=playOffset+(now-playStart)/1000;if(t>=frames[op].t){idx=op;if($('loop').checked&&op>ip){idx=ip;playOffset=frames[ip].t;playStart=now}else playing=false;show()}else{while(idx<op&&frames[idx+1].t<=t)idx++;const a=previewFrame(idx),b=previewFrame(Math.min(idx+1,op)),gap=b.t-a.t;rig.apply(mixFrame(a.q,b.q,gap>.30?0:clamp((t-a.t)/Math.max(1e-8,gap),0,1)));if(now-lastTimeline>100){lastTimeline=now;refresh()}}}
 if(record&&source==='file'&&video.ended){endTake();status('Videoaufnahme beendet und gespeichert.');}
 updateLiveUI();
 if(now-lastRendered>=1000/60-1){
   const d=now-lastRendered;lastRendered=now;if(d>0&&d<1000){const r=1000/d;previewRate=previewRate?previewRate*.9+r*.1:r;}
   if(live&&!playing&&!scanning&&!busy&&displayMotion){const m=displayMotion,u=previewWeight(performance.now()-m.at,m.span);if(m.to)rig.apply(mixFrame(m.from,m.to,u));if(secondRig&&secondVisible&&m.toB&&m.fromB)secondRig.apply(mixFrame(m.fromB,m.toB,u));}
   controls.update();renderer.render(scene,camera);
 }
 if(now-lastStats>500){lastStats=now;$('rate').textContent=Math.round(previewRate)+' View FPS';$('perfInfo').textContent=Math.round(rateAvg)+' KI FPS · '+Math.round(detectCost)+' ms Inferenz · '+Math.round(displayMotion?.span||0)+' ms View-Übergang';}
 scheduleLive(now);
}

window.addEventListener('pagehide',()=>{if(source==='camera')stopSource()});document.addEventListener('visibilitychange',()=>{if(!document.hidden){lastTime=-1;lastPoseTime=null;rig.resetTracking(true);if(source==='camera'&&video.paused)video.play().catch(e=>status(e.message));}});setRig(kreiskickerRig(),false);setView('skeleton');syncSmooth();updateLiveUI();status('Kreiskicker Original-Rig • 49 Bones • Live-Kamera starten');
if(libraryDb){try{
 for(const id of [FIXED_PLAYER_SLOT,'player2026-fixed','player2026','player']){
  const saved=await readPlayerModel(libraryDb,id);
  if(await isFixedPlayer(saved)){player2026Slot={name:FIXED_PLAYER_NAME,bytes:saved.bytes};break;}
 }
 if(player2026Slot)fixedStatus('✓ FIXED 3 lokal gespeichert • per Klick auswählen');
}catch(e){status('Spieler-2026-Slot konnte nicht gelesen werden: '+e.message);}}
if(player2026Slot){try{await selectPlayer2026(player2026Slot);}catch(e){fixedStatus('Gespeichertes FIXED 3 konnte nicht geladen werden: '+e.message,true);}}
if(libraryDb&&!root?.userData.kreiskickerFixedPlayer){try{const saved=await readPlayerModel(libraryDb);if(saved?.bytes){const obj=await parsePlayer(saved.bytes,saved.name);setRig(obj,false);setView('model');updateModelState();$('modelState').textContent+=' • lokal wiederhergestellt';status('Gespeichertes Spielermodell wiederhergestellt.');}}catch(e){status('Modell konnte nicht wiederhergestellt werden: '+(e.message||e));}}refreshCameras();mediaDevices?.addEventListener?.('devicechange',()=>refreshCameras());requestAnimationFrame(tick);if(!player2026Slot)void preloadBundledPlayer();
if(window.cameraBoot){window.cameraBoot.connect(s=>startCamera(s).catch(e=>{status(e.message||String(e));cameraInfo(e.message||String(e));}));}

function voiceCommand(cmd){
 switch(cmd){
 case 'start': if(record)return 'Aufnahme läuft bereits';startTake(true);return '● Aufnahme gestartet';
 case 'stop': if(!record)return 'Keine laufende Aufnahme';endTake();return '■ Aufnahme gestoppt';
 case 'show': if(record)endTake();playTake(true);return '▶ Aufnahme wird gezeigt';
 case 'erase': if(record)endTake();guard();if(!frames.length)throw Error('Keine Aufnahme zum Löschen.');stash();if(activeClipId){clips=clips.filter(c=>c.id!==activeClipId);persistClips([],[activeClipId]);}activeClipId=null;renderLibrary();frames=[];idx=ip=op=drops=0;playing=false;live=false;rig.reset();refresh();if(source)resumeLive();status('Take gelöscht. Rückgängig möglich.');return 'Aufnahme gelöscht • „Rückgängig“ stellt sie wieder her';
 case 'undo': restoreTake();return 'Aufnahme wiederhergestellt';
 case 'live': resumeLive();return '● Live-Vorschau aktiv';
 case 'pause': guard();playing=false;live=false;updateLiveUI();return 'Vorschau pausiert';
 case 'calibrate': calibrateLive();return 'Neutralpose kalibriert';
 }
}
attachVoice({button:$('voiceToggle'),state:$('voiceState'),last:$('voiceLast'),meter:$('micMeter'),dbLabel:$('micDb'),device:$('micDevice'),permission:$('micPermission'),speechState:$('speechState'),execute:voiceCommand});

attachRecordShortcut({toggle:()=>{if(record)endTake();else startTake(true);},onError:status});

function signature(){
 return JSON.stringify(rig.bones.map(b=>{const r=rig.rest.get(b);return [b.name,b.parent?.isBone?b.parent.name:null,...r.p.toArray().map(x=>Math.round(x*1e6)),...r.q.toArray().map(x=>Math.round(x*1e6))];}));
}
function syncSmooth(){$('editSmooth').value=Math.round(editSmooth*100);$('editSmoothValue').textContent=Math.round(editSmooth*100)+'%';}
function snapshotClip(id){
 const f=frames.slice(ip,op+1),t=f[0].t;
 return {id,savedAt:Date.now(),name:cleanClipName($('name').value,'Take_'+String(clipSerial||1).padStart(3,'0')),description:cleanDescription($('clipDescription').value),fps,smooth:editSmooth,loop:$('loop').checked,rig:signature(),frames:f.map(a=>({t:a.t-t,quality:a.quality,q:a.q.map(q=>q.slice())}))};
}
function saveSecondClip(){
 if(!secondFrames.length)return;
 const t=secondFrames[0].t,id=crypto.randomUUID?.()||String(Date.now())+'_B_'+(++clipSerial);
 const clip={id,savedAt:Date.now(),name:cleanClipName($('name').value,'Take')+'_B',description:cleanDescription($('clipDescription').value),fps,smooth:editSmooth,loop:$('loop').checked,rig:signature(),frames:secondFrames.map(f=>({...f,t:f.t-t}))};
 clips.push(clip);persistClips([clip]);secondFrames=[];renderLibrary();
}
function saveClip(announce=true,copy=false){
 if(!frames.length){if(announce)throw Error('Keine Aufnahme vorhanden.');return;}
 const id=!copy&&activeClipId?activeClipId:crypto.randomUUID?.()||String(Date.now())+'_'+(++clipSerial),clip=snapshotClip(id),at=clips.findIndex(c=>c.id===id);
 if(at>=0)clips[at]=clip;else clips.push(clip);
 activeClipId=id;$('name').value=clip.name;persistClips([clip]);renderLibrary();$('takeNameState').textContent='Clipname: '+clip.name+' • gespeichert in der Bibliothek';if(announce)status('Clip gespeichert: '+clip.name);
}
function loadClip(id){
 guard();if(id===activeClipId)return;if(frames.length)saveClip(false);
 const clip=clips.find(c=>c.id===id);if(!clip||clip.rig!==signature())throw Error('Clip benötigt dasselbe Rig.');
 playing=false;live=false;activeClipId=id;frames=structuredClone(clip.frames);fps=clip.fps;editSmooth=clip.smooth;$('fps').value=String(fps);$('name').value=clip.name;$('clipDescription').value=cleanDescription(clip.description);$('loop').checked=clip.loop;undo=[];idx=ip=0;op=frames.length-1;drops=0;invalidatePreview();syncSmooth();show();renderLibrary();status('Clip geladen: '+clip.name);
}
function renderLibrary(){
 const el=$('clipList');if(!el)return;el.replaceChildren();$('clipCount').textContent=String(clips.length);
 const sig=rig?signature():'';
 for(const c of clips){
  const row=document.createElement('div');row.className='clip-row'+(c.id===activeClipId?' selected':'');
  const label=document.createElement('button');label.type='button';label.className='clip-open';label.textContent=c.name+' · '+c.frames.at(-1).t.toFixed(2)+' s · '+c.frames.length+' F';label.disabled=c.rig!==sig;label.title=c.rig===sig?'Clip bearbeiten':'Anderes Rig';
  label.onclick=()=>{try{loadClip(c.id)}catch(e){status(e.message)}};
  const del=document.createElement('button');del.type='button';del.textContent='×';del.title='Clip aus Bibliothek entfernen';del.onclick=()=>{try{guard();if(!confirm('Clip „'+c.name+'“ aus Bibliothek entfernen?'))return;clips=clips.filter(x=>x.id!==c.id);persistClips([],[c.id]);if(activeClipId===c.id){activeClipId=null;frames=[];undo=[];idx=ip=op=0;playing=false;live=false;invalidatePreview();refresh();}renderLibrary();}catch(e){status(e.message)}};
  const rename=document.createElement('button');rename.type='button';rename.textContent='✎';rename.title='Name und Beschreibung bearbeiten';rename.setAttribute('aria-label','Clip '+c.name+' umbenennen');
  rename.onclick=()=>{try{guard();if(row.querySelector('input'))return;const editor=document.createElement('div');editor.className='clip-rename';const field=document.createElement('input');field.type='text';field.maxLength=120;field.value=c.name;field.setAttribute('aria-label','Neuer Clipname');const desc=document.createElement('textarea');desc.rows=4;desc.maxLength=4000;desc.value=cleanDescription(c.description);desc.placeholder='Beschreibung / Hinweise für Codex';desc.setAttribute('aria-label','Clipbeschreibung');const save=document.createElement('button');save.type='button';save.textContent='Infos speichern';const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Abbrechen';const finish=()=>{try{guard();const at=clips.findIndex(x=>x.id===c.id);if(at<0)throw Error('Clip nicht mehr vorhanden.');const updated={...renameClipMetadata(clips[at],field.value),description:cleanDescription(desc.value)};clips[at]=updated;if(activeClipId===updated.id){$('name').value=updated.name;$('clipDescription').value=updated.description;$('takeNameState').textContent='Clipname: '+updated.name;}persistClips([updated]);renderLibrary();status('Clip umbenannt: '+updated.name);}catch(e){status(e.message)}};save.onclick=finish;cancel.onclick=()=>editor.remove();field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();finish();}else if(e.key==='Escape'){e.preventDefault();editor.remove();}};editor.append(field,desc,save,cancel);row.append(editor);field.focus();field.select();}catch(e){status(e.message)}};
  row.append(label,rename,del);if(c.description){const info=document.createElement('div');info.className='clip-description hint';info.textContent=c.description;row.append(info);}el.append(row);
 }
}
$('editSmooth').oninput=()=>{if(record||scanning||busy){syncSmooth();return;}editSmooth=Number($('editSmooth').value)/100;invalidatePreview();syncSmooth();if(frames.length&&!live&&!playing)show();};
click('clipSave',()=>{guard();saveClip();});
click('clipCopy',()=>{guard();saveClip(true,true);});
click('clipExport',async()=>{guard();if(frames.length)saveClip(false);const sig=signature(),compatible=clips.filter(c=>c.rig===sig);if(!compatible.length)throw Error('Keine Clips für das aktuelle Rig.');await exportAnimations(compatible,'Kreiskicker_Animation_Library',clips);if(compatible.length!==clips.length)status(compatible.length+' Clips im GLB; '+(clips.length-compatible.length)+' weitere Clips in der ZIP-Projektsicherung enthalten.');});
click('projectSave',()=>{guard();if(frames.length)saveClip(false);if(!clips.length)throw Error('Keine Clips vorhanden.');zipDownload([{name:'MotionCapture_Projekt.json',data:JSON.stringify({format:'kreiskicker-mocap-library-v1',clips})},{name:'README.txt',data:'Diese ZIP unter Bibliothek importieren öffnen. Alle gespeicherten Clips inklusive Beschreibungen sind enthalten.\n'}],'Kreiskicker_Clip_Bibliothek');status('Projekt mit '+clips.length+' Clips als ZIP gespeichert.');});
change('projectLoad',async e=>{guard();const file=e.target.files[0];if(!file)return;try{const d=await readProjectJson(file,'kreiskicker-mocap-library-v1');if(d.format!=='kreiskicker-mocap-library-v1'||!Array.isArray(d.clips)||d.clips.length>300)throw Error('Ungültige Clip-Bibliothek.');const incoming=d.clips.map(c=>{let bones;try{bones=JSON.parse(c.rig);}catch{throw Error('Ungültige Rig-Signatur.');}if(!Array.isArray(bones)||bones.length<1||bones.length>500||!Number.isFinite(c.fps)||c.fps<1||c.fps>120||!validFrames(c.frames,bones.length)||!Number.isFinite(c.smooth)||c.smooth<0||c.smooth>1)throw Error('Ungültiger Clip.');return {...c,id:crypto.randomUUID?.()||String(Date.now())+'_'+(++clipSerial),name:String(c.name||'Take').slice(0,120),description:cleanDescription(c.description)};});if(frames.length)saveClip(false);clips.push(...incoming);persistClips(incoming);renderLibrary();status(incoming.length+' Clips importiert.');}finally{e.target.value='';}});
$('name').addEventListener('input',()=>{$('takeNameState').textContent=record?'Name für laufende Aufnahme':frames.length?'Name geändert • mit „Namen & Clip speichern“ übernehmen.':'Name des aktuellen Takes';});
$('name').addEventListener('keydown',e=>{if(e.key==='Enter'&&!record&&!scanning&&!busy&&frames.length){e.preventDefault();saveClip();}});
$('clipDescription').addEventListener('input',()=>{$('takeNameState').textContent='Beschreibung geändert • Namen & Infos speichern.';});
click('saveNamedTake',()=>{guard();saveClip();});
for(const id of ['editSmooth','loop'])$(id).addEventListener('change',()=>{if(activeClipId&&frames.length&&!record&&!busy&&!scanning)saveClip(false);});
for(const id of ['edit','editRange','trim','delete','smoothTake','loopFix','in','out'])$(id).addEventListener('click',()=>{if(activeClipId&&frames.length&&!record&&!busy&&!scanning)saveClip(false);});
renderLibrary();storageStatus(libraryDb?'✓ '+clips.length+' lokal gespeicherte Clips geladen':'Nur Sitzung • '+storageError+' • Projekt-JSON sichern');
