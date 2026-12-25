import {useCallback,useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,Clipboard,Play,RefreshCcw,ShieldCheck,Trophy,Users} from 'lucide-react';
import {readRoom,roomAction,type RoomSession,type RoomState} from './lib/live';
import './live.css';

const shape=['▲','◆','●','■'];
const classNames=['red','blue','yellow','green'];
function timerFor(room:RoomState,now:number){
 const duration=(room.question?.timeLimit||0)*1000;
 if(!duration||!room.questionStartedAt)return 0;
 return Math.max(0,Math.ceil((duration-(now-new Date(room.questionStartedAt).getTime()))/1000));
}
export default function LiveRoom({session,onExit}:{session:RoomSession;onExit:()=>void}){
 const [room,setRoom]=useState<RoomState|null>(null),[error,setError]=useState('');
 const [busy,setBusy]=useState(false),[guess,setGuess]=useState(''),[now,setNow]=useState(Date.now());
 const [copied,setCopied]=useState(false);
 const pending=useRef(false),mounted=useRef(true);
 const refresh=useCallback(async()=>{
  if(pending.current)return;pending.current=true;
  try{const latest=await readRoom(session);if(mounted.current){setRoom(latest);setError('');}}
  catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Cannot load this room');}
  finally{pending.current=false;}
 },[session]);
 useEffect(()=>{mounted.current=true;refresh();const interval=window.setInterval(refresh,1700);const clock=window.setInterval(()=>setNow(Date.now()),300);return()=>{mounted.current=false;window.clearInterval(interval);window.clearInterval(clock);}},[refresh]);
 async function action(a:'start'|'reveal'|'next'|'finish'|'submit',answer?:number){
  if(busy)return;setBusy(true);setError('');
  try{await roomAction(session,a,answer);await refresh();if(a==='next')setGuess('');}
  catch(e){setError(e instanceof Error?e.message:'Action failed');}
  finally{setBusy(false);}
 }
 const host=session.kind==='host';
 const finished=room?.status==='finished';
 const timer=room?timerFor(room,now):0;
 const myName=room?.players.find(p=>p.id===room.self?.id)?.nickname;
 const winner=room?.players.slice().sort((a,b)=>b.score-a.score)[0];
 async function copyPin(){try{await navigator.clipboard.writeText(session.pin);setCopied(true);setTimeout(()=>setCopied(false),1800);}catch{setError('Copy failed. Share the PIN shown on screen.');}}
 return <main className="live-room">
 <div className="live-top">
  <button className="back-light" onClick={onExit}><ArrowLeft size={18}/> Leave room</button>
  <span className="live-pill"><span className="live-dot"/> LIVE ROOM</span>
 </div>
 <div className="live-header">
  <div><div className="live-kicker">{host?'HOST DASHBOARD':'PLAYER VIEW'}</div><h1>{room?.title||'Connecting to room'}</h1><p>{host?'Control the round. Your players follow along on their own devices.':myName?'Playing as '+myName:'Connecting to the host…'}</p></div>
  <button className="pin-card" onClick={copyPin} title="Copy game PIN"><small>GAME PIN</small><strong>{session.pin.slice(0,3)} {session.pin.slice(3)}</strong><span>{copied?'Copied!':'Copy PIN'} <Clipboard size={14}/></span></button>
 </div>
 {error&&<div className="live-error" role="alert">{error} <button onClick={refresh} aria-label="Retry"><RefreshCcw size={16}/></button></div>}
 {!room?<div className="live-empty"><RefreshCcw size={28}/><h2>Connecting to your room…</h2><p>If the service is unavailable, check that the Supabase database migration and Edge Function are deployed.</p></div>:
 <div className="live-layout">
  <section className="live-main">
   {room.status==='lobby'&&<div className="live-stage"><Users size={42}/><h2>Waiting for players</h2><p>Share your PIN and ask friends to join from their phones or laptops.</p><div className="live-player-count">{room.players.length} {room.players.length===1?'player':'players'} connected</div>{host&&<button className="button button-white button-xl" disabled={busy||room.players.length<(room.game==='impostor'?3:1)} onClick={()=>action('start')}><Play size={19}/> Start game</button>}{host&&room.game==='impostor'&&room.players.length<3&&<p className="live-hint">The Impostor requires at least three players.</p>}</div>}
   {room.status==='question'&&<div className="live-stage playing">
    <div className="live-stage-top"><span>ROUND {room.questionIndex+1} / {room.total}</span>{room.game!=='impostor'&&<span className={'live-timer '+(timer<=5?'timer-low':'')}>{timer}s</span>}</div>
    {room.game==='impostor'?<><span className="live-kind">SECRET WORD</span><h2>{host?room.word?.word:room.self?.isImpostor?"YOU'RE THE IMPOSTOR":room.self?.word}</h2><p>{host?'Only non-impostors should know the word. Let the players discuss it aloud.':room.self?.isImpostor?'Blend in. Listen carefully and try to guess the word.':'Category: '+(room.category||'Secret')+'. Keep your word hidden from the impostor.'}</p>{host&&<button className="button button-white button-xl" disabled={busy} onClick={()=>action('reveal')}>Reveal impostor <ArrowRight size={19}/></button>}</>:
    <><span className="live-kind">{room.game==='quiz'?'QUIZ SHOW':'CLOSEST WINS'}</span><h2>{room.question?.question}</h2>
     {!host&&room.game==='quiz'&&<div className="live-answers">{room.question?.options?.map((opt,i)=><button key={i} className={'live-answer '+classNames[i]} disabled={busy||!!room.self?.answered||timer===0} onClick={()=>action('submit',i)}><span className="answer-symbol">{shape[i]}</span><span>{opt}</span>{room.self?.answered&&room.self.answer===i&&<Check size={19}/>}</button>)}</div>}
     {!host&&room.game==='closest'&&<div className="live-guess"><input type="number" placeholder="Your guess" value={guess} onChange={e=>setGuess(e.target.value)} disabled={!!room.self?.answered||timer===0}/><button className="button button-white" disabled={busy||!!room.self?.answered||timer===0||guess.trim()===''||!Number.isFinite(Number(guess))} onClick={()=>action('submit',Number(guess))}>Submit answer</button></div>}
     {!host&&room.self?.answered&&<p className="live-confirm"><Check size={18}/> Answer locked in. Watch the host screen!</p>}
     {host&&<><p>Players are answering on their devices.</p><div className="live-player-count">{room.players.filter(p=>p.answered).length} / {room.players.length} answers</div><button className="button button-white button-xl" disabled={busy} onClick={()=>action('reveal')}>Reveal results <ArrowRight size={19}/></button></>}
    </>}
   </div>}
   {room.status==='results'&&<div className="live-stage results"><span className="live-kind">ROUND RESULTS</span>{room.game==='impostor'?<><h2>The impostor was {room.impostor||'unknown'}!</h2><p>Secret word: <b>{room.word?.word||'—'}</b></p></>:<><h2>{room.game==='quiz'?'Answer revealed':'Closest answer'}</h2><p className="live-result-answer">{room.game==='quiz'?room.question?.options?.[room.question?.correctIndex??-1]:String(room.question?.answer??'')+' '+(room.question?.unit||'')}</p>{room.question?.explanation&&<p>{room.question.explanation}</p>}</>}{host?<button className="button button-white button-xl" disabled={busy} onClick={()=>action('next')}>{room.questionIndex+1===room.total?'Finish game':'Next round'} <ArrowRight size={19}/></button>:<p>Waiting for the host to continue…</p>}</div>}
   {finished&&<div className="live-stage results"><Trophy size={51}/><h2>Game over!</h2><p>{room.game==='impostor'?'Great detective work!':'Congratulations, '+(winner?.nickname||'everyone')+'!'}</p><h3>Final leaderboard</h3>{room.players.slice().sort((a,b)=>b.score-a.score).map((p,i)=><div className="winner-line" key={p.id}><b>#{i+1} {p.nickname}</b><strong>{p.score}</strong></div>)}</div>}
  </section>
  <aside className="live-sidebar"><div className="live-side-title"><Users size={20}/><h3>Players ({room.players.length})</h3></div>{room.players.length===0?<p>No one has joined yet.</p>:room.players.slice().sort((a,b)=>b.score-a.score).map((p,i)=><div className="live-player" key={p.id}><span className="live-rank">{i+1}</span><span className="live-player-name">{p.nickname}{p.id===room.self?.id&&' (you)'}</span><strong>{p.score}</strong>{room.status==='question'&&room.game!=='impostor'&&p.answered&&<Check size={17}/>}</div>)}{host&&room.status!=='finished'&&<button className="live-finish" disabled={busy} onClick={()=>{if(window.confirm('End the game for everybody?'))action('finish')}}>End game</button>}<p className="live-side-note"><ShieldCheck size={15}/> Only the host can change rounds. Scores are checked by the server.</p></aside>
 </div>}
 </main>;
}
