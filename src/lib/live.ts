import type { Pack } from './game';

export type RoomSession = {kind:'host'|'player';pin:string;token:string};
export type PlayerState = {id:string;nickname:string;score:number;answered:boolean};
export type RoomState = {
 pin:string;title:string;game:'quiz'|'closest'|'impostor';status:'lobby'|'question'|'results'|'finished';
 questionIndex:number;total:number;questionStartedAt:string|null;expiresAt:string;
 category?:string|null;
 question:null|{question:string;options?:string[];timeLimit:number;correctIndex?:number;answer?:number;unit?:string;explanation?:string};
 players:PlayerState[];self:null|{id:string;answered:boolean;answer?:number;score:number;isImpostor:boolean;word:string|null};
 impostor:string|null;word:null|{word:string;category:string};
};
const base=(import.meta.env.VITE_SUPABASE_URL||'').replace(/\/+$/,'');
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||'';
export const liveConfigured=Boolean(base&&key);
export async function roomRequest<T>(action:string,params:Record<string,unknown>={}):Promise<T>{
 if(!liveConfigured)throw new Error('Live rooms are not configured yet. Set the Supabase URL and publishable key on Vercel.');
 const response=await fetch(base+'/functions/v1/mplace-live',{
  method:'POST',headers:{'content-type':'application/json','apikey':key},
  body:JSON.stringify({action,...params}),cache:'no-store'
 });
 const result=await response.json().catch(()=>({error:'Unexpected server response'}));
 if(!response.ok)throw new Error(typeof result.error==='string'?result.error:'Room request failed');
 return result as T;
}
export async function createRoom(pack:Pack):Promise<RoomSession>{
 const result=await roomRequest<{session:RoomSession}>('create',{pack});
 return result.session;
}
export async function joinRoom(pin:string,nickname:string):Promise<RoomSession>{
 const result=await roomRequest<{session:RoomSession}>('join',{pin,nickname});
 return result.session;
}
export async function readRoom(session:RoomSession):Promise<RoomState>{
 const result=await roomRequest<{room:RoomState}>('get',{pin:session.pin,token:session.token});
 return result.room;
}
export async function roomAction(session:RoomSession,action:'start'|'reveal'|'next'|'finish'|'submit',answer?:number):Promise<void>{
 await roomRequest(action,{pin:session.pin,token:session.token,...(answer===undefined?{}:{answer})});
}
export const SESSION_KEY='mplace-live-session';
export function restoreSession():RoomSession|null{
 try{
  const raw=localStorage.getItem(SESSION_KEY);if(!raw)return null;
  const s=JSON.parse(raw);
  return (s.kind==='host'||s.kind==='player')&&typeof s.pin==='string'&&/^\d{6}$/.test(s.pin)&&typeof s.token==='string'&&/^[a-f0-9]{64}$/.test(s.token)?s:null;
 }catch{return null;}
}
export function persistSession(session:RoomSession|null){
 if(session)localStorage.setItem(SESSION_KEY,JSON.stringify(session));else localStorage.removeItem(SESSION_KEY);
}
