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
export function attachVoice({button,state,last,execute}){
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 let wanted=false,active=false,engine=null,timer=null,retries=0,previous='',previousAt=0;
 const paint=(msg)=>{state.textContent=msg;button.textContent=wanted?'🎙 Sprachsteuerung deaktivieren':'🎙 Mikrofon / Sprachsteuerung aktivieren';button.setAttribute('aria-pressed',String(wanted));};
 function stop(message='Mikrofon aus'){
   wanted=false;clearTimeout(timer);const old=engine;engine=null;active=false;try{old?.abort()}catch{}paint(message);
 }
 function begin(){
   if(!wanted||engine)return;
   const r=new Speech();engine=r;r.lang='de-DE';r.continuous=true;r.interimResults=false;r.maxAlternatives=1;
   r.onstart=()=>{if(engine!==r)return;active=true;paint('Mikrofon aktiv • hört auf Befehle');};
   r.onresult=e=>{
     if(engine!==r||!wanted)return;
     retries=0;
     for(let i=e.resultIndex;i<e.results.length;i++){
       if(!e.results[i].isFinal)continue;
       const item=e.results[i][0],spoken=item.transcript.trim(),command=parseVoice(spoken);
       last.textContent='Erkannt: „'+spoken+'“';
       if(!command){paint('Kein bekannter Befehl • hört weiter');continue;}
       if(item.confidence>0&&item.confidence<.45){paint('Unsicher erkannt • bitte wiederholen');continue;}
       const now=Date.now();if(command===previous&&now-previousAt<1200)continue;previous=command;previousAt=now;
       if(command==='off'){stop();return;}
       try{const msg=execute(command);paint(msg||'Befehl ausgeführt • hört weiter');}catch(error){paint(error.message||String(error));}
     }
   };
   r.onerror=e=>{
     if(engine!==r)return;
     const errors={'not-allowed':'Mikrofon verweigert. Browser und macOS Mikrofonzugriff erlauben.','service-not-allowed':'Spracherkennung nicht erlaubt. Browser-Einstellungen prüfen.','audio-capture':'Kein Mikrofon verfügbar. macOS Eingabegerät prüfen.','network':'Sprachdienst nicht erreichbar. Internet prüfen.','language-not-supported':'Deutsch wird von diesem Sprachdienst nicht unterstützt.'};
     if(e.error==='no-speech'||e.error==='aborted')return;
     stop(errors[e.error]||'Spracherkennung: '+e.error);
   };
   r.onend=()=>{if(engine!==r)return;engine=null;active=false;if(!wanted)return;if(document.hidden){stop('Mikrofon aus • Fenster nicht aktiv');return;}if(++retries>5){stop('Sprachdienst beendet. Mikrofon erneut aktivieren.');return;}paint('Mikrofon verbindet erneut …');timer=setTimeout(begin,350);};
   try{r.start()}catch(e){stop('Mikrofonstart fehlgeschlagen: '+(e.message||e));}
 }
 button.onclick=()=>{if(wanted){stop();return;}if(!Speech){paint('Spracherkennung nicht verfügbar. Aktuelles Chrome oder Safari verwenden.');return;}wanted=true;retries=0;previous='';previousAt=0;paint('Mikrofonzugriff wird angefragt …');begin();};
 window.addEventListener('pagehide',()=>stop());
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&wanted)stop('Mikrofon aus • Fenster nicht aktiv');});
 paint(Speech?'Mikrofon aus • zum Aktivieren klicken':'Browser unterstützt keine Spracherkennung');
 return {stop};
}
