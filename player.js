const $=id=>document.getElementById(id);

let compare=false,index=0,savedIndex=0,repeat=false,abRepeat=true;
let ctx,output,current=null,want=false,head=0,token=0,lastPaint=-1;
const cache=new Map();
const pool=()=>compare?data.ab:data.songs;
const track=()=>pool()[index];
const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const pad=n=>String(n).padStart(2,'0');
function bytes(s){return Uint8Array.from(atob(s),x=>x.charCodeAt(0))}
function download(kind,preset=track().voice){
 const m=track(),a=document.createElement('a');
 const [file,url,blob,type]={
   midi:[m.tag+'.mid','midi/'+m.tag+'.mid',m.mid,'audio/midi'],
   mp3:[m.stem+'.mp3','audio/'+m.stem+'.mp3',m.audio,'audio/mpeg'],
   preset:[preset+'.rgp','presets/'+preset+'.rgp',data.presets[preset].file,'application/octet-stream'],
   all:['Resonant-Grand-Presets.zip','Resonant-Grand-Presets.zip',data.bundle,'application/zip']
 }[kind];
 a.href=blob?URL.createObjectURL(new Blob([bytes(blob)],{type})):url;
 a.download=file;
 document.body.append(a);a.click();a.remove();
 if(blob)setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
function context(){
 if(!ctx){ctx=new AudioContext({sampleRate:48000});output=ctx.createGain();output.gain.value=$('vol').value/100;output.connect(ctx.destination)}
 if(ctx.state!=='running')ctx.resume();
}
function buffer(m){
 if(!cache.has(m.stem)){
  if(cache.size>=4)cache.delete(cache.keys().next().value);
  const raw=m.audio?Promise.resolve(bytes(m.audio).buffer):
    fetch('audio/'+m.stem+'.mp3').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.arrayBuffer()});
  const result=raw.then(b=>ctx.decodeAudioData(b));
  cache.set(m.stem,result);
  result.catch(()=>{if(cache.get(m.stem)===result)cache.delete(m.stem)})
 }
 return cache.get(m.stem)
}
function position(){return current?Math.max(0,ctx.currentTime-current.begin):head}
function fade(){
 if(!current)return;
 const t=ctx.currentTime,n=current;current=null;
 n.source.onended=null;n.gain.gain.cancelScheduledValues(t);
 n.gain.gain.setValueAtTime(n.gain.gain.value,t);n.gain.gain.linearRampToValueAtTime(0,t+.022);n.source.stop(t+.024);
}
function pause(){
 head=position();want=false;token++;fade();transport();
}
async function start(at=0,sync=false){
 const mine=++token,m=track();want=true;
 if(!sync){fade();head=at}
 $('error').textContent='';transport();
 try{
  context();
  const b=await buffer(m);
  if(mine!==token)return;
  let offset=sync?position():at;
  if(offset>=b.duration-.035)offset=0;
  const t=ctx.currentTime+.008;
  if(sync&&current)offset+=.008;
  fade();
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=b;source.connect(gain);gain.connect(output);
  gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+.018);
  current={source,gain,begin:t-offset};source.start(t,offset);transport();
  source.onended=()=>{
   if(!current||current.source!==source||token!==mine)return;
   current=null;head=0;
   if(compare?abRepeat:repeat)start();
   else if(!compare&&index+1<pool().length)choose(index+1,true,false);
   else{want=false;transport();paint()}
  }
 }catch(err){
  if(mine!==token)return;
  pause();$('error').textContent='Unable to play this track. Check the connection and try Play again.';
  console.error(err);
 }
}
function transport(){
 $('status').textContent=want?(current?'PLAYING':'LOADING'):(head?'PAUSED':'READY');
 if(!want)lightKeys(-1);
 $('icon').setAttribute('d',want?'M5 4h5v16H5zm9 0h5v16h-5z':'M6 3l15 9-15 9z');
 $('play').setAttribute('aria-label',want?'Pause':'Play');
 $('repeat').classList.toggle('on',compare?abRepeat:repeat);
 $('repeat').setAttribute('aria-pressed',String(compare?abRepeat:repeat));
 const active=document.querySelector('.entry.active .idx');
 if(active)active.textContent=want?'▶':pad(index+1);
 $('count').textContent=compare?track().voice:'18  /  '+clock(Math.round(data.songs.reduce((s,m)=>s+m.seconds,0)));
}
function seek(t,play){if(want||play)start(t);else{head=t;paint()}}
function paint(){
 const d=track().seconds,t=Math.min(position(),d),px=Math.floor(1040*t/d);
 if(want&&current)lightKeys(t);
 if(px===lastPaint)return;
 lastPaint=px;$('paint').setAttribute('width',px);$('cursor').setAttribute('x',px);
 $('seek').value=Math.round(1000*t/d);$('pos').textContent=clock(t)
}
function frame(){if(want)paint();requestAnimationFrame(frame)}
const keyboard=[];
let white=0;
for(let k=21;k<=108;k++){
 const key=document.createElement('div'),dark=[1,3,6,8,10].includes(k%12);
 key.style.left=(100*white/52)+'%';
 if(dark)key.className='dark';else white++;
 if(k%12===0)key.textContent='C'+(k/12-1);
 keyboard[k]=key;$('keys').append(key)
}
let illuminated=new Set();
function lightKeys(time){
 const down=new Set(),ms=time*1000;
 if(ms>=0)for(const [start,end,k] of data.performance[track().tag]){
   if(start>ms)break;
   if(ms<end)down.add(k)
 }
 for(const i of illuminated)if(!down.has(i))keyClass(i,false);
 for(const i of down)if(!illuminated.has(i))keyClass(i,true);
 illuminated=down
}
function keyClass(i,lit){
 if(i<0)$('ped'+(-i)).classList.toggle('lit',lit);
 else keyboard[i].classList.toggle('down',lit)
}
function route(m){return (m.id?'study/'+m.title:'compare/'+m.voice).toLowerCase().replaceAll(' ','-')}
function loadRoute(){
 const key=location.hash.slice(1).toLowerCase();
 compare=key.startsWith('compare');
 index=Math.max(0,pool().findIndex(m=>route(m)===key));
 if(compare)savedIndex=Math.max(0,data.songs.findIndex(m=>m.voice===track().voice));
 pause();head=0;ui()
}
function display(){
 const m=track(),dur=m.seconds;
 lastPaint=-1;
 $('number').textContent='№ '+pad(compare?m.ordinal:m.id)+'   /   '+data.presets[m.voice].family;
 $('noteCount').textContent=m.notes+' NOTES';
 $('rgp').title='Download '+m.voice+' (.rgp)';
 $('details').setAttribute('aria-label','Preset details for '+m.voice);
 if(location.protocol!=='file:'&&(location.hash||index||compare))history.replaceState(null,'','#'+route(m));
 $('title').textContent=compare?m.voice:m.title;document.title=$('title').textContent+' · Resonant Grand';
 $('sub').innerHTML=(compare?['Comparison','Near'+' '+(100-m.far)+'%','Far'+' '+m.far+'%','RT60 '+m.rt+' s']:[m.voice,m.style,m.meter,'♩ '+m.bpm]).map(x=>'<span>'+x+'</span>').join('');
 $('text').textContent=compare?'One performance, 18 presets. Switch as it plays. Compare the soft opening, the short notes off the pedal and the low chord. Loudness is matched.':m.en;
 $('dur').textContent=clock(Math.round(dur));
 const path=m.shape.map((v,i)=>'M'+(4*i+2)+' '+(50-v*.48)+'v'+(.96*v)).join('');
 $('wave').setAttribute('d',path);$('filled').setAttribute('d',path);
 $('marks').replaceChildren();
 for(const [s,en] of m.marks){
  const button=document.createElement('button');button.className='mark';
  button.innerHTML='<b>↗ '+clock(Math.round(s))+'</b>'+en;
  button.onclick=()=>seek(Math.max(0,s-.085),true);$('marks').append(button)
 }
 document.querySelectorAll('.entry').forEach((el,i)=>{
   el.querySelector('.idx').textContent=pad(i+1);el.classList.toggle('active',i===index);
   if(index===i)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current')
 });
 const active=document.querySelector('.entry.active');
 if(active&&innerWidth>760){
   const list=$('list'),top=active.offsetTop,btm=top+active.offsetHeight;
   if(top<list.scrollTop)list.scrollTop=top;
   if(btm>list.scrollTop+list.clientHeight)list.scrollTop=btm-list.clientHeight+1;
 }
 transport();paint()
}
function choose(i,play=true,fromList=true){
 const sync=compare&&want&&play;
 if(!sync){pause();head=0}
 index=(i+pool().length)%pool().length;display();if(play)start(0,sync);
 if(fromList&&!compare&&innerWidth<=760)window.scrollTo({top:0,behavior:'smooth'});
}
function ui(){
 $('songs').setAttribute('aria-pressed',String(!compare));$('ab').setAttribute('aria-pressed',String(compare));
 $('songs').classList.toggle('on',!compare);$('ab').classList.toggle('on',compare);
 $('heading').textContent=compare?'One phrase':'Tracklist';

 $('credit').textContent='Solo piano  ·  Physical modelling  ·  Stereo 48 kHz  ·  MP3 320 kbps';

 $('list').replaceChildren();
 pool().forEach((m,i)=>{
   if(compare&&i%6===0){
     const label=document.createElement('div');label.className='segment';label.textContent=['Grand','Intimate','Presence'][i/6];$('list').append(label)
   }
   const el=document.createElement('button');el.className='entry';
   el.innerHTML='<span class="idx">'+pad(i+1)+'</span><span class="tt">'+(compare?m.voice:m.title)+'<small>'+(compare?'Distant pair · '+m.far+'%':m.style)+'</small></span><em>'+(compare?'RT60 '+m.rt+' s':m.voice)+'</em>'+(compare?'':'<span class="len">'+clock(Math.round(m.seconds))+'</span>');
   el.onclick=()=>{if(i===index){if(want)pause();else start(head)}else choose(i)};$('list').append(el);
 });
 display()
}
function mode(v){
 if(compare===v)return;
 $('list').scrollTop=0;
 const was=want,name=track().voice;pause();head=0;
 if(v)savedIndex=index;
 compare=v;index=v?pool().findIndex(m=>m.voice===name):savedIndex;
 ui();if(was)start()
}
$('songs').onclick=()=>mode(false);$('ab').onclick=()=>mode(true);
$('seek').oninput=e=>seek(track().seconds*Number(e.target.value)/1000);
$('vol').oninput=e=>{$('level').value=e.target.value+'%';if(output)output.gain.setTargetAtTime(e.target.value/100,ctx.currentTime,.01)};
$('play').onclick=()=>want?pause():start(head);
$('next').onclick=()=>choose(index+1,true,false);$('prev').onclick=()=>choose(index-1,true,false);
$('repeat').onclick=()=>{if(compare)abRepeat=!abRepeat;else repeat=!repeat;transport()};
$('mp3').onclick=()=>download('mp3');$('midi').onclick=()=>download('midi');
$('rgp').onclick=()=>download('preset');$('all').onclick=()=>download('all');
document.addEventListener('keydown',e=>{
 if($('presetPanel').open||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input'))return;
 if(e.code==='Space'&&!e.repeat&&!e.target.matches('button:focus-visible')){e.preventDefault();$('play').click()}
 if(e.code==='ArrowRight'||e.code==='ArrowLeft'){e.preventDefault();choose(index+(e.code==='ArrowRight'?1:-1),true,false)}
});

const parameters=[
 ['Hammer hardness','Stiffer felt makes the start of a note brighter and more pronounced.'],
 ['Touch','Maps key velocity to hammer speed. Higher values leave more room for soft playing.'],
 ['Bridge coupling','Sets how strongly the strings exchange energy with the soundboard.'],
 ['Decay','Scales how long a freely vibrating string carries a tone.'],
 ['Unison','Spreads the tuning of the strings on each key, changing the beating between them.'],
 ['Action noise','Adjusts the mechanical sounds of keys and dampers.'],
 ['Distant pair','Blends the audience microphones with the close stereo pair.'],
 ['Underboard mic','Adds the sound beneath the soundboard to the close microphones.'],
 ['Reflections','Controls how much of the room returns to the microphone mix.'],
 ['Reverb time','Nominal time for the late field to fall by 60 dB.'],
 ['Treble','Sets the high-frequency sensitivity of the virtual microphones.'],
 ['Dampers','Sets how quickly the felt settles after touching a string.'],
 ['A4 pitch','Sets the concert pitch used to tune the instrument.'],
 ['Stretch tuning','Adjusts the widening of octaves to account for string stiffness.']
];
function value(i,v){
 if(i===6||i===8)return Math.round(100*v)+'%';
 if(i===9)return v.toFixed(2)+' s';
 if(i===11)return Math.round(1000*v)+' ms';
 if(i===12)return v+' Hz';
 return v.toFixed(2);
}
let inspected;
$('details').onclick=()=>{
 const name=track().voice,voice=data.presets[name];
 inspected=name;
 $('presetName').textContent=name;
 $('group').textContent='FACTORY  /  '+voice.family.toUpperCase();
 $('presetDescription').textContent=voice.note;
 $('parameters').innerHTML=[['Action',0,6],['Acoustics',6,12],['Setup',12,14]].map(([heading,a,b])=>
   '<h3>'+heading+'</h3><div class="param">'+parameters.slice(a,b).map(([label,info],j)=>
     '<div><b>'+label+'<i>'+value(a+j,voice.values[a+j])+'</i></b><small>'+info+'</small></div>'
   ).join('')+'</div>').join('');
 $('one').textContent='Download '+name+' ↓';
 $('presetPanel').showModal();document.querySelector('.dialogBody').scrollTop=0
};
$('close').onclick=()=>$('presetPanel').close();
$('presetPanel').onclick=e=>{
 if(e.target!==$('presetPanel'))return;
 const r=e.target.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()
};
$('one').onclick=()=>download('preset',inspected);
window.addEventListener('hashchange',loadRoute);
loadRoute();frame();
