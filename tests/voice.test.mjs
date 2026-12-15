import assert from 'node:assert/strict';
import {parseVoice} from '../voice.js';
for(const [text,cmd] of [['Start!','start'],['Aufnahme starten','start'],['Stopp','stop'],['Zeige die Aufnahme','show'],['Löschen','erase'],['Bitte Aufnahme löschen!','erase'],['Rückgängig','undo'],['Live','live'],['Pause','pause'],['Kalibrieren','calibrate'],['Mikrofon aus','off'],['Kreiskicker Start','start'],['Nicht löschen',null],['Ich sage jetzt Start',null],['Das ist ein Start',null]])assert.equal(parseVoice(text),cmd,text);
import {audioLevel,attachVoice} from '../voice.js';
assert.deepEqual(audioLevel(new Float32Array(16)),{db:-60,percent:0});
assert.equal(audioLevel(Float32Array.from([1,-1])).percent,100);
assert(Math.abs(audioLevel(Float32Array.from([.1,-.1])).db+20)<.001);
let executed=[],requests=0,stops=0,denied=false,raf=0;class FakeSpeech{constructor(){globalThis.instance=this;}start(){this.onstart?.();}abort(){this.onend?.();}}
class FakeAudio{resume(){return Promise.resolve()}close(){return Promise.resolve()}createMediaStreamSource(){return {connect(){},disconnect(){}}}createAnalyser(){return {fftSize:8,getFloatTimeDomainData(a){a.fill(.1)},disconnect(){}}}}
const track={label:'MacBook-Mikrofon',stop(){stops++},addEventListener(){}},stream={getAudioTracks:()=>[track],getTracks:()=>[track]};
globalThis.window={SpeechRecognition:FakeSpeech,AudioContext:FakeAudio,navigator:{mediaDevices:{getUserMedia(o){assert.deepEqual(o,{audio:true,video:false});requests++;return denied?Promise.reject(Object.assign(Error('denied'),{name:'NotAllowedError'})):Promise.resolve(stream)}}},addEventListener(){},requestAnimationFrame(){return ++raf},cancelAnimationFrame(){}};
globalThis.document={hidden:false,addEventListener(){}};
const button={textContent:'',setAttribute(){}},state={},last={},meter={},dbLabel={},device={},permission={},speechState={};
const control=attachVoice({button,state,last,meter,dbLabel,device,permission,speechState,execute:c=>{executed.push(c);return 'OK'}});
const opening=button.onclick();assert.equal(requests,1);await opening;assert.equal(device.textContent,'MacBook-Mikrofon');assert.match(permission.textContent,/erlaubt/);assert(meter.value>0);assert.equal(dbLabel.textContent,'-20 dBFS');
const result=(s,final=true,confidence=.9)=>{const a=[{transcript:s,confidence}];a.isFinal=final;return a};instance.onresult({resultIndex:0,results:[result('Start',false),result('Nicht löschen'),result('Start'),result('Löschen',true,.2),result('Zeige')]});assert.deepEqual(executed,['start','show']);instance.onerror({error:'network'});assert.match(speechState.textContent,/Pegel bleibt aktiv|Mikrofonpegel bleibt aktiv/);assert(meter.value>0);control.stop();assert.equal(state.textContent,'Mikrofon aus');assert.equal(stops,1);assert.equal(meter.value,0);denied=true;await button.onclick();assert.match(permission.textContent,/verweigert/);assert.equal(meter.value,0);
console.log('PASS: German commands, permission request, real RMS level math, mocked microphone lifecycle, independent speech errors and cleanup.');
