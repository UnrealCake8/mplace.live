export type GameType = 'quiz' | 'closest' | 'impostor';
export type QuizQuestion = {question:string;options:[string,string,string,string];correctIndex:number;timeLimit:number;explanation?:string};
export type ClosestQuestion = {question:string;answer:number;unit?:string;timeLimit:number;explanation?:string};
export type ImpostorWord = {word:string;category:string};
export type Pack = {version:1;game:GameType;title:string;questions?:QuizQuestion[]|ClosestQuestion[];words?:ImpostorWord[]};
export const examplePack:Pack={version:1,game:'quiz',title:'The Ultimate General Knowledge Quiz',questions:[{question:'Which planet has the shortest day?',options:['Earth','Jupiter','Mars','Saturn'],correctIndex:1,timeLimit:20,explanation:'Jupiter rotates in approximately ten hours.'},{question:'Which ocean is the largest?',options:['Atlantic','Indian','Arctic','Pacific'],correctIndex:3,timeLimit:20},{question:'How many sides does a hexagon have?',options:['Five','Six','Seven','Eight'],correctIndex:1,timeLimit:20},{question:'What gas do plants absorb for photosynthesis?',options:['Oxygen','Nitrogen','Carbon dioxide','Hydrogen'],correctIndex:2,timeLimit:20}]};
const isObject=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function validatePack(raw:unknown):{pack:Pack|null;errors:string[]}{
 const errors:string[]=[];
 if(!isObject(raw))return {pack:null,errors:['The file must contain a JSON object.']};
 if(raw.version!==1)errors.push('version must be 1.');
 if(!['quiz','closest','impostor'].includes(String(raw.game)))errors.push('game must be quiz, closest, or impostor.');
 if(typeof raw.title!=='string'||raw.title.trim().length<2||raw.title.length>100)errors.push('title must be 2–100 characters.');
 const game=raw.game;
 if(game==='quiz'||game==='closest'){
  if(!Array.isArray(raw.questions)||raw.questions.length<1||raw.questions.length>50)errors.push('questions must contain 1–50 entries.');
  else raw.questions.forEach((q,i)=>{const p='Question '+(i+1)+': ';if(!isObject(q)){errors.push(p+'must be an object.');return;}
   if(typeof q.question!=='string'||q.question.trim().length<5||q.question.length>300)errors.push(p+'question must be 5–300 characters.');
   if(!Number.isInteger(q.timeLimit)||Number(q.timeLimit)<5||Number(q.timeLimit)>120)errors.push(p+'timeLimit must be 5–120 seconds.');
   if(game==='quiz'){
    if(!Array.isArray(q.options)||q.options.length!==4||q.options.some(v=>typeof v!=='string'||!v.trim()||v.length>120)||new Set(q.options.map(v=>typeof v==='string'?v.toLowerCase().trim():v)).size!==4)errors.push(p+'options must contain 4 different nonempty strings (max 120 characters).');
    if(!Number.isInteger(q.correctIndex)||Number(q.correctIndex)<0||Number(q.correctIndex)>3)errors.push(p+'correctIndex must be 0, 1, 2, or 3.');
   }else if(typeof q.answer!=='number'||!Number.isFinite(q.answer))errors.push(p+'answer must be a finite number.');
   if(q.explanation!==undefined&&(typeof q.explanation!=='string'||q.explanation.length>500))errors.push(p+'explanation must be a string under 500 characters.');
  });
 }else if(game==='impostor'){
  if(!Array.isArray(raw.words)||raw.words.length<1||raw.words.length>100)errors.push('words must contain 1–100 entries.');
  else raw.words.forEach((w,i)=>{if(!isObject(w)||typeof w.word!=='string'||!w.word.trim()||w.word.length>60||typeof w.category!=='string'||!w.category.trim()||w.category.length>60)errors.push('Word '+(i+1)+' must include a word and category (1–60 characters each).');});
 }
 return {pack:errors.length?null:raw as Pack,errors};
}
export function parsePack(text:string){const cleaned=text.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'');try{return validatePack(JSON.parse(cleaned));}catch{return {pack:null,errors:['Not valid JSON. Copy only the JSON object, without extra commentary.']};}}
export const aiInstructions=`You are creating MPlace Live game packs. MPlace Live is a private browser party game for classmates. The user will tell you the subject, audience, difficulty, style and game they want. Ask what they would like to create, then discuss their ideas conversationally. When asked to generate the finished pack, output ONLY one valid JSON object matching one of the formats below. No markdown fences, no commentary around JSON. All content must be age appropriate, factual when applicable, and contain no emojis or unsafe material. The host will review every pack before playing.

Common fields: version must be 1, game is "quiz", "closest", or "impostor", title is 2–100 characters.

QUIZ: { "version":1, "game":"quiz", "title":"Space Quiz", "questions":[{"question":"Which planet is the largest?","options":["Mars","Earth","Jupiter","Venus"],"correctIndex":2,"timeLimit":20,"explanation":"Jupiter is the largest planet."}] }
- 1–50 questions, four unique nonempty options per question, correctIndex is zero-based (0–3), timeLimit is 5–120 seconds, optional explanation. Mix correct-answer positions.

CLOSEST WINS: { "version":1, "game":"closest", "title":"Big Numbers", "questions":[{"question":"How many bones are in a typical adult human body?","answer":206,"unit":"bones","timeLimit":25,"explanation":"The typical adult skeleton contains 206 bones."}] }
- 1–50 questions; answer must be a finite number; timeLimit is 5–120 seconds; optional unit and explanation. Use clear, independently verifiable numerical answers.

THE IMPOSTOR: { "version":1, "game":"impostor", "title":"Food and Drinks", "words":[{"word":"Pizza","category":"Food"},{"word":"Pasta","category":"Food"}] }
- 1–100 entries. Each has a word and category, both 1–60 characters. Players communicate in person, one player doesn't know the word, and everyone else does.

Keep questions under 300 characters, options under 120 characters, explanations under 500 characters. After reading this instruction, acknowledge your understanding and ask: What MPlace Live game pack would you like to create?`;
