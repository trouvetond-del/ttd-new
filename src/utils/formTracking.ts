import { useEffect, useRef } from 'react';
import { hasAdConsent } from '../lib/ads';
import type { FORMS } from '../lib/funnelValidation';
let visit='';
export function sendFormEvent(form:typeof FORMS[number],event:'start'|'step'|'abandon'|'submit',step?:string) {
 if(!hasAdConsent() || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl===true) return;
 if(!visit) visit=Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2);
 const body=JSON.stringify({form,event,step,visit,consent:true});
 if(event==='abandon' && navigator.sendBeacon) navigator.sendBeacon('/api/form-event',new Blob([body],{type:'application/json'}));
 else void fetch('/api/form-event',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
}
export function useFormTracking(form:typeof FORMS[number]) {
 const s=useRef({started:false,done:false,step:''});
 useEffect(()=>{const exit=()=>{if(s.current.started&&!s.current.done){s.current.done=true;sendFormEvent(form,'abandon',s.current.step||undefined)}};window.addEventListener('pagehide',exit);return()=>{window.removeEventListener('pagehide',exit);exit()}},[form]);
 return {start:()=>{if(!s.current.started){s.current.started=true;sendFormEvent(form,'start');if(s.current.step)sendFormEvent(form,'step',s.current.step)}},step:(step:string)=>{s.current.step=step;if(s.current.started)sendFormEvent(form,'step',step)},submit:()=>{s.current.done=true;sendFormEvent(form,'submit')}};
}
