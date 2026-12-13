const $ = id => document.getElementById(id);
const box = $('conversation'), input = $('prompt');
const CHAT_KEY = 'javis_chat_v02', MEMORY_KEY = 'javis_memory_v02';
let chat = JSON.parse(localStorage.getItem(CHAT_KEY) || '[]');
let memories = JSON.parse(localStorage.getItem(MEMORY_KEY) || '[]');
let voiceReplies = localStorage.getItem('javis_voice_replies') !== 'off';
let busy = false;

function persist(){ localStorage.setItem(CHAT_KEY, JSON.stringify(chat.slice(-40))); }
function addMessage(text, who, save=true){
  const el=document.createElement('div'); el.className='message '+who;
  const b=document.createElement('b'); b.textContent=who==='user'?'VOCÊ':'JAVIS';
  const p=document.createElement('p'); p.textContent=text; el.append(b,p); box.append(el); box.scrollTop=box.scrollHeight;
  if(save){ chat.push({role:who==='user'?'user':'model',text}); persist(); }
}
function renderHistory(){
  box.innerHTML='';
  if(!chat.length){addMessage('Olá. Sou o JAVIS. Minha inteligência artificial está pronta para ser conectada. Configure a chave da API no Netlify para começarmos a conversar.','javis'); return;}
  chat.forEach(m=>addMessage(m.text,m.role==='user'?'user':'javis',false));
}
function speak(text){
  if(!voiceReplies || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang='pt-BR'; utterance.rate=1.02; utterance.pitch=0.92;
  const voices=window.speechSynthesis.getVoices();
  const pt=voices.find(v=>v.lang && v.lang.toLowerCase().startsWith('pt-br')) || voices.find(v=>v.lang && v.lang.toLowerCase().startsWith('pt'));
  if(pt) utterance.voice=pt;
  window.speechSynthesis.speak(utterance);
}
function setBusy(value){busy=value;$('send').disabled=value;$('send').textContent=value?'Pensando…':'Enviar ➤';}
function rememberFromCommand(text){
  const match=text.match(/^(?:javis,?\s*)?(?:lembre-se|lembre|memorize|guarde)\s+(?:que\s+)?(.+)/i);
  if(!match) return false;
  const fact=match[1].trim().replace(/[.!?]+$/,'');
  if(fact && !memories.includes(fact)){memories.push(fact);localStorage.setItem(MEMORY_KEY,JSON.stringify(memories));}
  const response=fact?`Informação salva na memória deste dispositivo: ${fact}`:'Não consegui identificar o que devo guardar.';
  addMessage(response,'javis'); speak(response); return true;
}
async function send(){
  const value=input.value.trim(); if(!value||busy)return;
  addMessage(value,'user'); input.value='';
  if(rememberFromCommand(value)) return;
  if(/^\s*(?:limpar|apagar) (?:minha )?(?:conversa|histórico)\s*$/i.test(value)){
    chat=[];persist();box.innerHTML='';const msg='Histórico desta conversa apagado deste dispositivo.';addMessage(msg,'javis');speak(msg);return;
  }
  setBusy(true); $('voiceState').textContent='JAVIS está pensando…';
  try{
    const response=await fetch('/.netlify/functions/chat',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({messages:chat.slice(-20),memories})});
    const raw=await response.text();
    let data={};
    try { data=raw ? JSON.parse(raw) : {}; }
    catch { throw new Error(`O servidor retornou uma resposta inválida (HTTP ${response.status}). Verifique se a função chat foi publicada no Netlify.`); }
    if(!response.ok) throw new Error(data.error || `Erro HTTP ${response.status}`);
    if(!data.reply) throw new Error(data.error || 'A função respondeu, mas não enviou o texto da IA.');
    const answer=String(data.reply).trim();
    addMessage(answer,'javis'); speak(answer);
  }catch(err){
    const msg=err.message.includes('Failed to fetch')?'Não consegui acessar o servidor. Verifique sua conexão e se a função do Netlify foi publicada.':err.message;
    addMessage('Não consegui responder: '+msg,'javis');
  }finally{setBusy(false);$('voiceState').textContent='Toque no microfone para falar';}
}
$('send').addEventListener('click',send);
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}});
$('voiceToggle').classList.toggle('active',voiceReplies);
$('voiceToggle').addEventListener('click',()=>{voiceReplies=!voiceReplies;localStorage.setItem('javis_voice_replies',voiceReplies?'on':'off');$('voiceToggle').classList.toggle('active',voiceReplies);$('voiceToggle').textContent=voiceReplies?'🔊':'🔇';if(!voiceReplies&&'speechSynthesis'in window)window.speechSynthesis.cancel();});

let recognition=null;
const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
if(SpeechRecognition){
  recognition=new SpeechRecognition(); recognition.lang='pt-BR'; recognition.interimResults=false; recognition.continuous=false;
  recognition.onstart=()=>{$('voiceState').textContent='Estou ouvindo…';$('mic').classList.add('listening');};
  recognition.onend=()=>{$('voiceState').textContent='Toque no microfone para falar';$('mic').classList.remove('listening');};
  recognition.onresult=e=>{input.value=e.results[0][0].transcript;send();};
  recognition.onerror=e=>{$('voiceState').textContent=e.error==='not-allowed'?'Permita o acesso ao microfone.':'Não foi possível reconhecer a voz.';};
}
$('mic').addEventListener('click',()=>{if(!recognition){$('voiceState').textContent='Reconhecimento de voz não suportado. Use Chrome no Android.';return;}try{recognition.start();}catch(e){}});
$('tasks').onclick=()=>{const task=prompt('Qual tarefa deseja registrar?');if(task){const all=JSON.parse(localStorage.getItem('javis_tasks')||'[]');all.push({text:task,createdAt:new Date().toISOString(),done:false});localStorage.setItem('javis_tasks',JSON.stringify(all));addMessage('Tarefa registrada neste dispositivo: '+task,'javis');}};
$('apps').onclick=()=>document.querySelector('.shortcuts').scrollIntoView({behavior:'smooth'});
$('settings').onclick=()=>{const choice=prompt('Configurações JAVIS\n1 - Ver memórias salvas\n2 - Apagar memórias\n3 - Apagar histórico');if(choice==='1')alert(memories.length?memories.map((m,i)=>`${i+1}. ${m}`).join('\n'):'Nenhuma memória salva. Diga: “JAVIS, lembre que…”');if(choice==='2'){if(confirm('Apagar todas as memórias deste dispositivo?')){memories=[];localStorage.removeItem(MEMORY_KEY);alert('Memórias apagadas.');}}if(choice==='3'&&confirm('Apagar o histórico?')){chat=[];persist();renderHistory();}};
let deferredPrompt;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;$('installBtn').hidden=false;});
$('installBtn').onclick=async()=>{if(deferredPrompt){deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;$('installBtn').hidden=true;}};
if('serviceWorker'in navigator&&location.protocol!=='file:'){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}
renderHistory();
