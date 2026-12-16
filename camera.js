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
