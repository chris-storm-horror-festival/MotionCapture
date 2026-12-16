// Browser device names are OS/browser supplied, so classification is only a hint.
export function isIPhoneCamera(label=''){
 return /iphone|continuity\s*camera|integrationskamera/i.test(String(label))&&!/desk\s*view|schreibtischansicht/i.test(String(label));
}
export function cameraChoices(devices){
 return devices.filter(d=>d.kind==='videoinput'&&d.deviceId).map(d=>({deviceId:d.deviceId,label:d.label||'',iphone:isIPhoneCamera(d.label)}));
}
export function chooseIPhone(devices,current=''){
 const list=cameraChoices(devices).filter(d=>d.iphone);
 return list.find(d=>d.deviceId===current)||(list.length===1?list[0]:null);
}
export function cameraProfile(res,iphone=false){
 return {height:res==='high'?1080:res==='low'?480:720,frameRate:30,iphone};
}

// Prefer native capture modes, never crop a full-body frame just to fill a panel.
export function formatRatio(mode){return mode==='portrait'?9/16:mode==='landscape'?16/9:mode==='classic'?4/3:null;}
export function formatConstraints(mode,shortEdge=720,capabilities={}){
 const ratio=formatRatio(mode);if(!ratio)return {};
 const width=ratio>=1?Math.round(shortEdge*ratio):shortEdge,height=ratio>=1?shortEdge:Math.round(shortEdge/ratio);
 const c={width:{ideal:width},height:{ideal:height},aspectRatio:{ideal:ratio}};
 if(capabilities.resizeMode?.includes('none'))c.resizeMode={exact:'none'};
 return c;
}
export function cameraZoomRange(capabilities={}){
 const z=capabilities.zoom;if(!z||!Number.isFinite(z.min)||!Number.isFinite(z.max)||z.min>=z.max)return null;
 return {min:z.min,max:z.max,step:Number.isFinite(z.step)&&z.step>0?z.step:.01};
}
export function clampCameraZoom(value,range){
 if(!range||!Number.isFinite(value))return null;
 const n=Math.max(range.min,Math.min(range.max,value)),steps=Math.round((n-range.min)/range.step);
 return Math.max(range.min,Math.min(range.max,Number((range.min+steps*range.step).toFixed(5))));
}
export function formatMatches(mode,width,height){
 const ratio=formatRatio(mode);return !ratio||width>0&&height>0&&Math.abs(width/height-ratio)/ratio<.08;
}

// Apple Continuity Camera owns the sensor/lens and framing. Avoid requesting a cropped
// capture mode for this virtual device. A browser may expose an independent ultrawide device.
export function isUltraWideCamera(label=''){
 return /ultra[\s-]*(?:wide|weitwinkel)|(?:^|\s)0[.,]5\s*[x×]/i.test(String(label))&&!/desk\s*view|schreibtischansicht/i.test(String(label));
}
export function findUltraWide(devices,activeId=''){
 const list=devices.filter(d=>d.deviceId&&d.deviceId!==activeId&&isUltraWideCamera(d.label));
 return list.length===1?list[0]:null;
}
export function nativeCameraRequest(deviceId='',facing='',iphone=false,mode='auto',shortEdge=720){
 const video={frameRate:{ideal:30}};
 if(deviceId)video.deviceId={exact:deviceId};else if(facing==='user'||facing==='environment')video.facingMode={ideal:facing};
 if(!iphone&&mode!=='auto')Object.assign(video,formatConstraints(mode,shortEdge));
 return {video,audio:false};
}
export function previewRatio(mode,width,height){return formatRatio(mode)||(width>0&&height>0?width/height:4/3);}
export function zoomVerified(requested,actual,range){return Number.isFinite(actual)&&Math.abs(actual-requested)<=Math.max(.025,(range?.step||.01)*.6);}
