import {useCallback,useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,Clipboard,Play,RefreshCcw,Trophy,Users,Maximize2} from 'lucide-react';
import {readRoom,roomAction,type RoomSession,type RoomState} from './lib/live';
import './live.css';

const answerClasses=['red','blue','yellow','green'];
function AnswerGlyph({index}:{index:number}){
 return <svg className="kahoot-glyph" viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">{index===0?<path fill="currentColor" d="M20 2 39 37H1Z"/>:index===1?<path fill="currentColor" d="M20 1 39 20 20 39 1 20Z"/>:index===2?<circle cx="20" cy="20" r="18" fill="currentColor"/>:<rect x="3" y="3" width="34" height="34" fill="currentColor"/>}</svg>;
}
function remaining(room:RoomState,now:number){
 const duration=(room.question?.timeLimit||0)*1000;
 if(!duration||!room.questionStartedAt)return 0;
 return Math.max(0,Math.ceil((duration-(now-new Date(room.questionStartedAt).getTime()))/1000));
}
export default function LiveRoom({session,onExit}:{session:RoomSession;onExit:()=>void}){
 const [room,setRoom]=useState<RoomState|null>(null),[error,setError]=useState('');
 const [busy,setBusy]=useState(false),[guess,setGuess]=useState(''),[now,setNow]=useState(Date.now()),[copied,setCopied]=useState(false);
 const pending=useRef(false),mounted=useRef(true);
 const refresh=useCallback(async()=>{
  if(pending.current)return;pending.current=true;
  try{const latest=await readRoom(session);if(mounted.current){setRoom(latest);setError('');}}
  catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Cannot load this room');}
  finally{pending.current=false;}
 },[session]);
 useEffect(()=>{mounted.current=true;refresh();const poll=window.setInterval(refresh,1700);const clock=window.setInterval(()=>setNow(Date.now()),300);return()=>{mounted.current=false;window.clearInterval(poll);window.clearInterval(clock);}},[refresh]);
 async function action(a:'start'|'reveal'|'next'|'finish'|'submit',answer?:number){
  if(busy)return;setBusy(true);setError('');
  try{await roomAction(session,a,answer);await refresh();if(a==='next')setGuess('');}
  catch(e){setError(e instanceof Error?e.message:'Action failed');}
  finally{setBusy(false);}
 }
 async function copyPin(){
  try{await navigator.clipboard.writeText(session.pin);setCopied(true);window.setTimeout(()=>setCopied(false),1700);}
  catch{setError('Copy failed. Share the PIN shown on screen.');}
 }
 const host=session.kind==='host';
 const time=room?remaining(room,now):0;
 const sorted=(room?.players||[]).slice().sort((a,b)=>b.score-a.score);
 const myName=room?.players.find(p=>p.id===room.self?.id)?.nickname;
 const answered=room?.players.filter(p=>p.answered).length||0;
 const question=room?.question;
 const showAnswer=room?.status==='results'||room?.status==='finished';
 const gameTitle=room?.game==='quiz'?'Quiz Show':room?.game==='closest'?'Closest Wins':'The Impostor';
 const fullScreen=()=>{const e=document.querySelector('.live-room') as HTMLElement|null;if(e?.requestFullscreen)e.requestFullscreen().catch(()=>{});};
 return <main className={'live-room live-state-'+(room?.status||'loading')+' '+(host?'live-is-host':'live-is-player')}>
  <nav className="live-toolbar" aria-label="Game navigation"><button className="live-exit" onClick={onExit}><ArrowLeft size={17}/> Exit</button><div className="live-toolbar-center"><span className="live-logo">mplace<span>!</span></span><span className="live-toolbar-title">{gameTitle}</span></div><div className="live-toolbar-right"><span className="live-online"><i/> Live</span><button title="Full screen" aria-label="Full screen" className="live-icon-btn" onClick={fullScreen}><Maximize2 size={19}/></button></div></nav>
  {error&&<div className="live-error" role="alert">{error}<button onClick={refresh} aria-label="Retry"><RefreshCcw size={17}/></button></div>}
  {!room?<section className="live-splash"><h1>Connecting to your game</h1><p>Getting the room ready…</p><RefreshCcw className="live-spin" size={31}/></section>:
  <>
   {room.status==='lobby'&&<section className="kahoot-lobby">
    {host?<><div className="kahoot-invite"><div className="kahoot-join-instruction">Join at <strong>{window.location.host}</strong></div><button className="kahoot-pin" onClick={copyPin} title="Copy game PIN"><span>GAME PIN</span><strong>{session.pin.slice(0,3)} {session.pin.slice(3)}</strong><small>{copied?'Copied':'Click to copy'} <Clipboard size={15}/></small></button></div><div className="kahoot-lobby-heading"><h1>You're in!</h1><p>Waiting for everyone to join…</p></div></>:<div className="kahoot-player-wait"><div className="kahoot-player-label">YOU'RE IN!</div><h1>{myName||'Player'}</h1><p>You're on the list. Look at the host screen and get ready to play.</p><span className="kahoot-wait-dots"><i/><i/><i/></span></div>}
    {host&&<><div className="kahoot-lobby-players"><div className="kahoot-count"><Users size={19}/><strong>{room.players.length}</strong> {room.players.length===1?'player':'players'}</div><div className="kahoot-name-cloud">{room.players.map(p=><span key={p.id} className="kahoot-nameplate">{p.nickname}</span>)}</div>{room.players.length===0&&<p className="kahoot-no-players">Player nicknames appear here as soon as they join.</p>}</div><div className="kahoot-lobby-bottom"><span>Ready when you are</span><button className="button button-dark button-xl" disabled={busy||room.players.length<(room.game==='impostor'?3:1)} onClick={()=>action('start')}><Play size={18} fill="currentColor"/> Start</button></div>{room.game==='impostor'&&room.players.length<3&&<div className="kahoot-note">The Impostor needs at least three players.</div>}</>}
   </section>}
   {room.status==='question'&&<section className="kahoot-play">
     <div className="kahoot-question-top"><span className="kahoot-progress">{room.questionIndex+1} / {room.total}</span><span className="kahoot-question-category">{gameTitle}</span><span className="kahoot-question-timer">{room.game==='impostor'?'LIVE':time+'s'}</span></div>
     {room.game==='impostor'?<div className="kahoot-impostor"><div className="kahoot-stage-eyebrow">SECRET WORD</div><h1>{host?room.word?.word:room.self?.isImpostor?"YOU'RE THE IMPOSTOR":room.self?.word}</h1><p>{host?'Give your players time to give clues and discuss the word out loud.':room.self?.isImpostor?'Blend in. Listen carefully and figure out the secret word.':'Category: '+(room.category||'Secret')+'. Keep your word hidden from the impostor.'}</p>{host&&<button className="button button-dark button-xl" disabled={busy} onClick={()=>action('reveal')}>Reveal impostor <ArrowRight size={20}/></button>}</div>:
       <><div className="kahoot-question-card"><h1>{question?.question}</h1></div>
       {room.game==='quiz'?host?<div className="kahoot-host-answers">{question?.options?.map((opt,i)=><div key={i} className={'kahoot-answer '+answerClasses[i]}><AnswerGlyph index={i}/><strong>{opt}</strong></div>)}</div>:
       <div className="kahoot-player-answers">{question?.options?.map((opt,i)=><button key={i} className={'kahoot-answer '+answerClasses[i]+(room.self?.answered&&room.self.answer===i?' selected':'')} onClick={()=>action('submit',i)} disabled={busy||!!room.self?.answered||time===0}><AnswerGlyph index={i}/><strong>{opt}</strong>{room.self?.answered&&room.self.answer===i&&<Check size={22}/>}</button>)}</div>:
       <div className="kahoot-numeric">{host?<div><h2>Make your best guess</h2><p>Players answer on their own devices.</p></div>:<><label htmlFor="guess">Your best guess</label><input id="guess" type="number" inputMode="decimal" value={guess} placeholder="Enter a number" onChange={e=>setGuess(e.target.value)} disabled={!!room.self?.answered||time===0}/><button className="button button-dark button-xl" disabled={busy||!!room.self?.answered||time===0||guess.trim()===''||!Number.isFinite(Number(guess))} onClick={()=>action('submit',Number(guess))}>Submit <ArrowRight size={18}/></button></>}</div>}
       <div className="kahoot-question-footer">{host?<><div className="kahoot-answered-count"><strong>{answered}</strong> of {room.players.length} answered</div><button className="button button-dark" disabled={busy} onClick={()=>action('reveal')}>Reveal answers <ArrowRight size={18}/></button></>:<div className="kahoot-answered-count">{room.self?.answered?<><Check size={19}/> Answer locked in</>:time===0?'Time is up!':'Choose your answer'}</div>}</div>
       </>}
   </section>}
   {room.status==='results'&&<section className="kahoot-results">
    <div className="kahoot-results-head"><div className="kahoot-stage-eyebrow">ROUND {room.questionIndex+1} RESULTS</div><h1>{room.game==='impostor'?'Impostor revealed!':'And the answer is…'}</h1></div>
    {room.game==='impostor'?<div className="kahoot-reveal"><h2>{room.impostor||'Unknown'}</h2><p>Secret word: <strong>{room.word?.word||'—'}</strong></p></div>:<><div className="kahoot-reveal"><h2>{room.game==='quiz'?question?.options?.[question.correctIndex??-1]:String(question?.answer??'')+' '+(question?.unit||'')}</h2>{question?.explanation&&<p>{question.explanation}</p>}</div><div className="kahoot-scoreboard"><div className="kahoot-board-title">Leaderboard</div>{sorted.slice(0,5).map((p,i)=><div key={p.id} className="kahoot-board-row"><span>{i+1}</span><strong>{p.nickname}</strong><b>{p.score.toLocaleString()}</b></div>)}</div></>}
    <div className="kahoot-results-footer">{host?<button className="button button-dark button-xl" disabled={busy} onClick={()=>action('next')}>{room.questionIndex+1===room.total?'Finish game':'Next question'} <ArrowRight size={18}/></button>:<p>Waiting for the host to continue…</p>}</div>
   </section>}
   {room.status==='finished'&&<section className="kahoot-final"><div className="kahoot-stage-eyebrow">FINAL RESULTS</div><h1>Game over!</h1><div className="kahoot-podium">{[1,0,2].map((place)=>{const p=sorted[place];return <div key={place} className={'kahoot-podium-position place-'+place}><strong className="kahoot-podium-name">{p?.nickname||'—'}</strong><span className="kahoot-podium-points">{p?p.score.toLocaleString():'0'} pts</span><div className="kahoot-podium-column"><Trophy size={29}/><b>{place+1}</b></div></div>})}</div><div className="kahoot-final-all">{sorted.slice(3).map((p,i)=><div key={p.id}><span>{i+4}. {p.nickname}</span><b>{p.score.toLocaleString()}</b></div>)}</div><button className="button button-white" onClick={onExit}>Back to MPlace Live <ArrowRight size={18}/></button></section>}
   {host&&room.status!=='finished'&&room.status!=='lobby'&&<button className="kahoot-end-game" disabled={busy} onClick={()=>{if(window.confirm('End this game for everybody?'))action('finish')}}>End game</button>}
  </>}
 </main>;
}
