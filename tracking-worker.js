// Classic worker: permits MediaPipe's WASM loader to use importScripts when needed.
let pose=null,hands=null,helpers=null,vision=null,bodyCanvas=null,bodyCtx=null,cropCanvas=null,cropCtx=null,schedule=null,lastStamp=0,handAverage=0;
const CDN='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304';
function crop(w,e,W,H){if(!w||!e||![w.x,w.y,e.x,e.y].every(Number.isFinite))return null;const dx=(w.x-e.x)*W,dy=(w.y-e.y)*H,size=Math.max(96,Math.hypot(dx,dy)*2.4);return {x:w.x*W+dx*.35-size/2,y:w.y*H+dy*.35-size/2,size};}
async function initialize(m){
 vision=await import(CDN+'/vision_bundle.mjs');helpers=await import('./performance.js?v=3.3');schedule=new helpers.CropSchedule();
 const fs=await vision.FilesetResolver.forVisionTasks(CDN+'/wasm');
 const create=async(Type,options)=>{for(const delegate of ['GPU','CPU']){try{return await Type.createFromOptions(fs,{...options,baseOptions:{...options.baseOptions,delegate},canvas:new OffscreenCanvas(1,1)});}catch(e){if(delegate==='CPU')throw e;}}};
 pose=await create(vision.PoseLandmarker,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_'+m.model+'/float16/1/pose_landmarker_'+m.model+'.task'},runningMode:'VIDEO',numPoses:m.people,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.45,minTrackingConfidence:.5});
 try{hands=await create(vision.HandLandmarker,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'},runningMode:'IMAGE',numHands:1,minHandDetectionConfidence:.45,minHandPresenceConfidence:.45,minTrackingConfidence:.5});}catch{}
 bodyCanvas=new OffscreenCanvas(1,1);bodyCtx=bodyCanvas.getContext('2d',{alpha:false});cropCanvas=new OffscreenCanvas(256,256);cropCtx=cropCanvas.getContext('2d',{alpha:false});
 self.postMessage({type:'ready',hands:!!hands});
}
function infer(m){const bitmap=m.bitmap,begin=performance.now();try{
 const W=bitmap.width,H=bitmap.height,ratio=Math.min(1,m.target/Math.max(W,H)),w=Math.max(2,Math.round(W*ratio)),h=Math.max(2,Math.round(H*ratio));
 if(bodyCanvas.width!==w||bodyCanvas.height!==h){bodyCanvas.width=w;bodyCanvas.height=h;}
 bodyCtx.drawImage(bitmap,0,0,w,h);lastStamp=Math.max(lastStamp+1,m.stamp);const p=pose.detectForVideo(bodyCanvas,lastStamp);
 let handResult={landmarks:[],worldLandmarks:[]};if(hands&&m.handAI){const people=p.landmarks.map(l=>({l}));const candidates=helpers.handCandidates(people,W,H,crop);const cost=performance.now()-begin;handResult=schedule.run(candidates,lastStamp,m.people===1&&cost+handAverage*2<45?2:1,({region})=>{const started=performance.now();cropCtx.fillStyle='#000';cropCtx.fillRect(0,0,256,256);cropCtx.drawImage(bitmap,region.x,region.y,region.size,region.size,0,0,256,256);const r=hands.detect(cropCanvas);const spent=performance.now()-started;handAverage=handAverage?handAverage*.75+spent*.25:spent;if(!r?.landmarks?.[0]||!r.worldLandmarks?.[0])return null;return {landmarks:r.landmarks[0].map(p=>({...p,x:(region.x+p.x*region.size)/W,y:(region.y+p.y*region.size)/H})),worldLandmarks:r.worldLandmarks[0]};},W/H,200);}else schedule.reset();
 self.postMessage({type:'frame',id:m.id,result:{landmarks:p.landmarks,worldLandmarks:p.worldLandmarks},handResult,width:w,height:h,cost:performance.now()-begin,handReady:!!hands});
 }finally{bitmap.close();}}
self.onmessage=async e=>{const m=e.data;try{if(m.type==='init')await initialize(m);else if(m.type==='frame')infer(m);}catch(e){m.bitmap?.close();self.postMessage({type:'error',message:String(e?.message||e),id:m.id});}};
