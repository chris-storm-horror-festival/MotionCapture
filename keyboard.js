// Only an unmodified, fresh R press outside editable fields can toggle recording.
export function isRecordShortcut(event){
 if(event.defaultPrevented||event.repeat||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return false;
 const target=event.target;
 if(target?.isContentEditable||target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]'))return false;
 return String(event.key||'').toLowerCase()==='r';
}
export function attachRecordShortcut({toggle,onError,target=window}){
 const handler=event=>{
   if(!isRecordShortcut(event))return;
   event.preventDefault();
   try{toggle();}catch(e){onError(e.message||String(e));}
 };
 target.addEventListener('keydown',handler);
 return ()=>target.removeEventListener('keydown',handler);
}
