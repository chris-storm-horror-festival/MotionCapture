// Strict command matching: ordinary conversations must not trigger actions.
const aliases={
 start:['start','aufnahme starten','aufnahme start','start aufnahme','aufnehmen','starte aufnahme','starte die aufnahme','aufnahme beginnen','los'],
 stop:['stopp','stop','aufnahme stoppen','aufnahme beenden','aufnahme stopp','stopp aufnahme','beende die aufnahme'],
 show:['zeige','zeigen','abspielen','aufnahme zeigen','zeige aufnahme','zeige die aufnahme','aufnahme abspielen','wiedergeben','wiederholung','play'],
 erase:['löschen','loeschen','aufnahme löschen','lösche aufnahme','lösche die aufnahme','take löschen','aufnahme verwerfen'],
 undo:['rückgängig','rueckgaengig','wiederherstellen','aufnahme wiederherstellen','undo'],
 live:['live','live modus','live vorschau','zurück zur kamera','zurück zu live','live tracking'],
 pause:['pause','pausieren','wiedergabe pausieren'],
 calibrate:['kalibrieren','kalibrierung','neutralpose kalibrieren'],
 off:['mikrofon aus','sprachsteuerung aus','sprachsteuerung beenden']
};
const lookup=new Map(Object.entries(aliases).flatMap(([key,values])=>values.map(v=>[v,key])));
export function parseVoice(text){
 const normalized=String(text).toLocaleLowerCase('de-DE').normalize('NFC').replace(/[.,!?;:„“"']/g,' ').replace(/[-–—]/g,' ').replace(/\s+/g,' ').trim().replace(/^(?:kreiskicker|hey kreiskicker|bitte)\s+/,'').replace(/\s+bitte$/,'');
 return lookup.get(normalized)||null;
}
export function audioLevel(samples){
 if(!samples.length)return {db:-60,percent:0};
 let energy=0;for(const x of samples)energy+=x*x;
 const rms=Math.sqrt(energy/samples.length),db=Math.max(-60,Math.min(0,20*Math.log10(Math.max(rms,1e-6))));
 return {db,percent:Math.round((db+60)/60*100)};
}
export function attachVoice({button,state,last,execute,meter,dbLabel,device,permission,speechState}){
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 let wanted=false,engine=null,timer=null,retries=0,previous='',previousAt=0,generation=0,stream=null,context=null,source=null,analyser=null,raf=null,peak=0;
 const paint=(msg)=>{state.textContent=msg;button.textContent=wanted?'🎙 Mikrofon deaktivieren':'🎙 Mikrofon / Sprache aktivieren';button.setAttribute('aria-pressed',String(wanted));};
 const say=msg=>{speechState.textContent=msg;};
 function zero(){meter.value=0;dbLabel.textContent='— dBFS';peak=0;}
 function closeAudio(){
   if(raf!==null){window.cancelAnimationFrame(raf);raf=null;}
   try{source?.disconnect()}catch{}try{analyser?.disconnect()}catch{}
   stream?.getTracks().forEach(t=>t.stop());stream=null;source=null;analyser=null;
   if(context){try{Promise.resolve(context.close()).catch(()=>{})}catch{}context=null;}zero();
 }
 function stop(message='Mikrofon aus'){
   wanted=false;generation++;clearTimeout(timer);const old=engine;engine=null;try{old?.abort()}catch{}closeAudio();device.textContent='Kein aktives Mikrofon';permission.textContent='Mikrofon ausgeschaltet';say('Spracherkennung aus');paint(message);
 }
 function meterLoop(){
   if(!wanted||!analyser)return;
   const samples=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(samples);
   const level=audioLevel(samples);peak=Math.max(level.percent,peak*.88);meter.value=Math.round(peak);
   dbLabel.textContent=level.db<=-60?'≤ −60 dBFS':Math.round(level.db)+' dBFS';
   raf=window.requestAnimationFrame(meterLoop);
 }
 function begin(){
   if(!wanted||engine||!stream)return;
   if(!Speech){say('Spracherkennung nicht verfügbar. Pegel läuft; aktuelles Chrome verwenden.');return;}
   const r=new Speech();engine=r;r.lang='de-DE';r.continuous=true;r.interimResults=false;r.maxAlternatives=1;
   r.onstart=()=>{if(engine!==r)return;say('Spracherkennung aktiv • hört auf Befehle');};
   r.onaudiostart=()=>{if(engine===r)say('Spracherkennung hört zu');};
   r.onresult=e=>{
     if(engine!==r||!wanted)return;
     retries=0;
     for(let i=e.resultIndex;i<e.results.length;i++){
       if(!e.results[i].isFinal)continue;
       const item=e.results[i][0],spoken=item.transcript.trim(),command=parseVoice(spoken);
       last.textContent='Erkannt: „'+spoken+'“';
       if(!command){say('Kein bekannter Befehl • hört weiter');continue;}
       if(item.confidence>0&&item.confidence<.45){say('Unsicher erkannt • bitte wiederholen');continue;}
       const now=Date.now();if(command===previous&&now-previousAt<1200)continue;previous=command;previousAt=now;
       if(command==='off'){stop();return;}
       try{say(execute(command)||'Befehl ausgeführt • hört weiter');}catch(error){say(error.message||String(error));}
     }
   };
   r.onerror=e=>{
     if(engine!==r)return;
     if(e.error==='no-speech'||e.error==='aborted')return;
     const errors={'not-allowed':'Sprachdienst verweigert. Browser-Spracherkennung erlauben.','service-not-allowed':'Sprachdienst nicht erlaubt. Browser-Einstellungen prüfen.','audio-capture':'Sprachdienst erhält keinen Ton. Systemmikrofon prüfen.','network':'Sprachdienst nicht erreichbar. Internet prüfen.','language-not-supported':'Deutsch wird nicht unterstützt.'};
     engine=null;try{r.abort()}catch{}say((errors[e.error]||'Spracherkennung: '+e.error)+' • Mikrofonpegel bleibt aktiv.');
   };
   r.onend=()=>{if(engine!==r)return;engine=null;if(!wanted)return;if(document.hidden){stop('Mikrofon aus • Fenster nicht aktiv');return;}if(++retries>5){say('Sprachdienst beendet. Mikrofon aus- und erneut einschalten.');return;}say('Sprachdienst verbindet erneut …');timer=setTimeout(begin,350);};
   try{r.start()}catch(e){engine=null;say('Sprachdienst konnte nicht starten: '+(e.message||e));}
 }
 async function activate(){
   if(wanted){stop();return;}
   const media=window.navigator?.mediaDevices;
   if(!media?.getUserMedia){permission.textContent='Mikrofon benötigt HTTPS und Browserfreigabe.';paint('Mikrofon nicht verfügbar');return;}
   wanted=true;const token=++generation;retries=0;previous='';previousAt=0;
   paint('Mikrofonfreigabe wird angefragt …');permission.textContent='Bitte im Browser auf „Erlauben“ klicken. Bei bereits erteilter Freigabe erscheint kein neuer Dialog.';say('Warte auf Mikrofonfreigabe');
   try{
     // Request permission immediately inside the click, not through the speech service.
     const request=media.getUserMedia({audio:true,video:false});
     const Audio=window.AudioContext||window.webkitAudioContext;
     if(Audio){try{context=new Audio();Promise.resolve(context.resume()).catch(()=>{});}catch{}}
     const incoming=await request;
     if(!wanted||token!==generation){incoming.getTracks().forEach(t=>t.stop());return;}
     stream=incoming;const track=stream.getAudioTracks()[0];if(!track)throw Error('Keine Audiospur gefunden.');
     device.textContent=track.label||'Standardmikrofon';
     permission.textContent='✓ Mikrofonzugriff erlaubt';
     paint('● Mikrofon aktiv');
     track.addEventListener?.('ended',()=>{if(stream===incoming)stop('Mikrofon getrennt');},{once:true});
     if(context){
       try{await context.resume();if(token!==generation||!wanted)return;source=context.createMediaStreamSource(stream);analyser=context.createAnalyser();analyser.fftSize=1024;source.connect(analyser);meterLoop();}
       catch(e){say('Pegel nicht verfügbar: '+(e.message||e));}
     }else say('Web Audio nicht verfügbar; kein Pegel.');
     if(token!==generation||!wanted)return;begin();
   }catch(e){if(token!==generation)return;const hints={NotAllowedError:'Mikrofonzugriff verweigert. Safari: Einstellungen → Websites → Mikrofon. macOS: Datenschutz & Sicherheit → Mikrofon.',NotFoundError:'Kein Mikrofon gefunden.',NotReadableError:'Mikrofon nicht verfügbar. Andere Apps und Systemeinstellungen prüfen.',SecurityError:'Mikrofon durch Sicherheitseinstellungen blockiert.'};const msg=hints[e.name]||e.message||String(e);stop(msg);permission.textContent=msg;}
 }
 button.onclick=activate;
 window.addEventListener('pagehide',()=>stop());
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&wanted)stop('Mikrofon aus • Fenster nicht aktiv');});
 zero();paint('Mikrofon aus • zum Aktivieren klicken');say(Speech?'Spracherkennung aus':'Browser unterstützt keine Spracherkennung; Pegel ist separat verfügbar');
 return {stop};
}
