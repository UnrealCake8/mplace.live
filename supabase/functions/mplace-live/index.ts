import { createClient } from "npm:@supabase/supabase-js@2.49.4";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type,apikey,authorization,x-client-info", "Access-Control-Allow-Methods": "POST,OPTIONS", "Cache-Control": "no-store" };
const send=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"content-type":"application/json; charset=utf-8"}});
const url=Deno.env.get("SUPABASE_URL")||"";
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const db=createClient(url||"https://placeholder.invalid",serviceKey||"missing",{auth:{persistSession:false,autoRefreshToken:false}});
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(v=>v.toString(16).padStart(2,"0")).join("");
const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(32))).map(v=>v.toString(16).padStart(2,"0")).join("");
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const validPack=(p:unknown)=>{
 if(!object(p)||p.version!==1||!["quiz","closest","impostor"].includes(String(p.game))||typeof p.title!=="string"||p.title.trim().length<2||p.title.length>100)return false;
 const questions=p.questions;
 if(p.game==="impostor")return Array.isArray(p.words)&&p.words.length>=1&&p.words.length<=100&&p.words.every(w=>object(w)&&typeof w.word==="string"&&w.word.trim().length>=1&&w.word.length<=60&&typeof w.category==="string"&&w.category.trim().length>=1&&w.category.length<=60);
 if(!Array.isArray(questions)||questions.length<1||questions.length>50)return false;
 return questions.every(q=>{
  if(!object(q)||typeof q.question!=="string"||q.question.trim().length<5||q.question.length>300||!Number.isInteger(q.timeLimit)||Number(q.timeLimit)<5||Number(q.timeLimit)>120)return false;
  if(q.explanation!==undefined&&(typeof q.explanation!=="string"||q.explanation.length>500))return false;
  if(p.game==="closest")return typeof q.answer==="number"&&Number.isFinite(q.answer)&&Math.abs(q.answer)<=1e12&&(q.unit===undefined||(typeof q.unit==="string"&&q.unit.length<=40));
  return Array.isArray(q.options)&&q.options.length===4&&q.options.every(x=>typeof x==="string"&&x.trim().length>0&&x.length<=120)&&new Set(q.options.map(x=>x.trim().toLowerCase())).size===4&&Number.isInteger(q.correctIndex)&&Number(q.correctIndex)>=0&&Number(q.correctIndex)<=3;
 });
};
const isPin=(x:unknown)=>typeof x==="string"&&/^\d{6}$/.test(x);
const isToken=(x:unknown)=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const getRoom=async(pin:string)=>{const {data,error}=await db.from("mplace_live_rooms").select("*").eq("pin",pin).maybeSingle();if(error)throw new Error("Room storage is unavailable");return data;};
const getPlayers=async(roomId:string)=>{const {data,error}=await db.from("mplace_live_players").select("id,nickname,score,joined_at,token_hash").eq("room_id",roomId).order("joined_at",{ascending:true});if(error)throw new Error("Player storage is unavailable");return data||[];};
type Room=Record<string,any>;
const publicState=async(room:Room,host:boolean,playerId:string|null)=>{
 const players=await getPlayers(room.id);
 const {data:answers,error}=await db.from("mplace_live_answers").select("player_id,question_index,answer,points").eq("room_id",room.id).eq("question_index",room.question_index);
 if(error)throw new Error("Answer storage is unavailable");
 const responded=new Set((answers||[]).map(a=>a.player_id));
 const myAnswer=(answers||[]).find(a=>a.player_id===playerId);
 const q=room.game==="impostor" ? null : room.pack.questions?.[room.question_index];
 const revealed=room.status==="results"||room.status==="finished";
 const question=room.status==="lobby"||!q?null:room.game==="quiz"?{
  question:q.question,options:q.options,timeLimit:q.timeLimit,...(revealed?{correctIndex:q.correctIndex,explanation:q.explanation}: {})
 }: {question:q.question,timeLimit:q.timeLimit,unit:q.unit,...(revealed?{answer:q.answer,explanation:q.explanation}: {})};
 const word=room.game==="impostor"?room.pack.words?.[room.question_index % room.pack.words.length]:null;
 const isImpostor=!!(playerId&&room.impostor_id===playerId);
 return {pin:room.pin,title:room.title,game:room.game,status:room.status,questionIndex:room.question_index,
  total:room.game==="impostor"?room.pack.words.length:room.pack.questions.length,questionStartedAt:room.question_started_at,category:room.game==="impostor"&&room.status!=="lobby"?word?.category:null,
  question,players:players.map(p=>({id:p.id,nickname:p.nickname,score:p.score,answered:responded.has(p.id)})),
  self:playerId?{id:playerId,answered:!!myAnswer,answer:myAnswer?.answer,score:players.find(p=>p.id===playerId)?.score||0,isImpostor,word:room.game==="impostor"&&!isImpostor&&room.status!=="lobby"?word?.word:null}:null,
  impostor:revealed||host?players.find(p=>p.id===room.impostor_id)?.nickname||null:null,
  word:host||revealed?word:null,expiresAt:room.expires_at};
};
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 if(!serviceKey||!url)return send({error:"Backend configuration missing"},503);
 try{
  const bodyText=await req.text();if(bodyText.length>70000)return send({error:"Request too large"},413);
  const data:unknown=JSON.parse(bodyText);if(!object(data))return send({error:"Invalid request"},400);
  const action=String(data.action||"");
  const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]||"unknown";
  const identity=await hash(serviceKey+":"+ip+":"+action);
  const limit=action==="create"?6:action==="join"?20:action==="get"?120:60;
  const {data:allowed,error:limitError}=await db.rpc("mplace_live_check_rate_limit",{actor:identity,max_hits:limit});
  if(limitError)return send({error:"Room database is not ready. Check the MPlace Live migration."},503);
  if(!allowed)return send({error:"Too many requests. Please try again shortly."},429);
  if(action==="create"){
   if(!validPack(data.pack))return send({error:"Invalid game pack"},400);
   const pack=data.pack as Record<string,any>; const token=secret();
   for(let attempt=0;attempt<7;attempt++){
    const pin=String(crypto.getRandomValues(new Uint32Array(1))[0]%1_000_000).padStart(6,"0");
    const {data:room,error}=await db.from("mplace_live_rooms").insert({pin,host_token_hash:await hash(token),title:pack.title.trim(),game:pack.game,pack}).select("pin").single();
    if(!error&&room)return send({session:{kind:"host",pin:room.pin,token}});
    if(error?.code==="23505")continue;
    return send({error:"Unable to create room"},503);
   }
   return send({error:"Unable to generate a room PIN"},503);
  }
  if(!isPin(data.pin))return send({error:"A six-digit game PIN is required"},400);
  const room=await getRoom(data.pin);
  if(!room||new Date(room.expires_at).getTime()<=Date.now())return send({error:"Room not found or expired"},404);
  if(action==="join"){
   const nickname=typeof data.nickname==="string"?data.nickname.trim():"";
   if(!/^[\p{L}\p{N} _.-]{2,24}$/u.test(nickname))return send({error:"Use a nickname of 2–24 letters or numbers"},400);
   if(room.status!=="lobby")return send({error:"Game already started"},409);
   const players=await getPlayers(room.id);if(players.length>=40)return send({error:"Room is full"},409);
   const token=secret();
   const {error}=await db.from("mplace_live_players").insert({room_id:room.id,nickname,token_hash:await hash(token)});
   if(error)return send({error:error.code==="23505"?"That nickname is already taken":"Unable to join room"},error.code==="23505"?409:503);
   return send({session:{kind:"player",pin:room.pin,token}});
  }
  if(!isToken(data.token))return send({error:"A valid room session is required"},401);
  const tokenHash=await hash(data.token);
  const host=tokenHash===room.host_token_hash;
  const {data:player,error:pErr}=host?{data:null,error:null}:await db.from("mplace_live_players").select("id,nickname").eq("room_id",room.id).eq("token_hash",tokenHash).maybeSingle();
  if(pErr)throw new Error("Cannot validate room session");
  if(!host&&!player)return send({error:"Room session not recognised"},403);
  if(action==="get")return send({room:await publicState(room,host,player?.id||null),kind:host?"host":"player"});
  if(action==="submit"){
   if(host||!player)return send({error:"Only players may answer"},403);
   if(room.game==="impostor")return send({error:"Impostor is played through discussion"},400);
   if(room.status!=="question")return send({error:"Question is not accepting answers"},409);
   const answer=data.answer;
   if(typeof answer!=="number"||!Number.isFinite(answer)||Math.abs(answer)>1e12||room.game==="quiz"&&(!Number.isInteger(answer)||answer<0||answer>3))return send({error:"Invalid answer"},400);
   const {error}=await db.from("mplace_live_answers").insert({room_id:room.id,player_id:player.id,question_index:room.question_index,answer});
   if(error)return send({error:error.code==="23505"?"Answer already submitted":"Answer not accepted (check the timer)"},409);
   return send({ok:true});
  }
  if(!host)return send({error:"Only the host can control the game"},403);
  if(!["start","reveal","next","finish"].includes(action))return send({error:"Unknown action"},400);
  if(action==="finish"){
   const {error}=await db.from("mplace_live_rooms").update({status:"finished"}).eq("id",room.id).neq("status","finished");
   return error?send({error:"Unable to finish game"},503):send({ok:true});
  }
  if(action==="start"&&room.status==="lobby"){
   const players=await getPlayers(room.id);
   if(players.length<(room.game==="impostor"?3:1))return send({error:room.game==="impostor"?"Impostor needs at least 3 players":"Invite at least one player before starting"},409);
   const impostor=room.game==="impostor"?players[Math.floor(Math.random()*players.length)].id:null;
   const {data:updated,error}=await db.from("mplace_live_rooms").update({status:"question",question_started_at:new Date().toISOString(),question_index:0,impostor_id:impostor}).eq("id",room.id).eq("status","lobby").select("id");
   if(error||!updated?.length)return send({error:"Unable to start this room"},409);
   return send({ok:true});
  }
  if(action==="reveal"&&room.status==="question"){
   const {data:updated,error}=await db.from("mplace_live_rooms").update({status:"results"}).eq("id",room.id).eq("status","question").select("id");
   if(error||!updated?.length)return send({error:"Unable to reveal answers"},409);
   return send({ok:true});
  }
  if(action==="next"&&room.status==="results"){
   const max=room.game==="impostor"?room.pack.words.length:room.pack.questions.length;
   const nextIndex=room.question_index+1;
   const finished=nextIndex>=max;
   const players=room.game==="impostor"&&!finished?await getPlayers(room.id):[];
   const impostor=room.game==="impostor"&&!finished?players[Math.floor(Math.random()*players.length)]?.id:null;
   const patch={status:finished?"finished":"question",question_index:finished?room.question_index:nextIndex,question_started_at:finished?null:new Date().toISOString(),impostor_id:impostor};
   const {data:updated,error}=await db.from("mplace_live_rooms").update(patch).eq("id",room.id).eq("status","results").eq("question_index",room.question_index).select("id");
   if(error||!updated?.length)return send({error:"Unable to advance game"},409);
   return send({ok:true});
  }
  return send({error:"That action is not available now"},409);
 }catch(e){if(e instanceof SyntaxError)return send({error:"Invalid JSON"},400);console.error("MPlace Live request error",e instanceof Error?e.message:String(e));return send({error:"Room service is temporarily unavailable"},503);}
});
