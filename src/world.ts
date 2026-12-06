// The world renderer is intentionally one module: its state is tightly
// coupled (camera, player, stations, sparks, loop). It is side-effect-free at
// import time; bootWorld() performs all DOM and WebGL work after main.ts has
// captured the pristine document clone.
import * as THREE from "three";
import { gsap } from "gsap";
import { C } from "./content";
import { $, E, hx, U, lightbox } from "./dom";
import { openPlain } from "./plain";

export function bootWorld() {
const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let finaleShown = false;
const FN=Object.assign({title:'THE END',sub:'…or the start of something we build together.',cta:'Say hello',again:'Keep exploring'},C.world.finale||{});
$('#ui').innerHTML=`<div id="quest" class="hud"><div id="qt">Discover stations 0/4</div><div id="qbar"><div id="qfill"></div></div><div id="sparks">Sparks 0/${C.facts.length}</div><div id="sh" class="note"></div></div>
<button id="plain" class="hud">${E(C.world.plainButton)}</button>
<div id="views" class="hud" role="group" aria-label="Camera view"><button data-v="chase" aria-pressed="true">Chase</button><button data-v="top" aria-pressed="false">From above</button><button data-v="side" aria-pressed="false">Side</button><button data-s="1" aria-pressed="true" title="Walk toward your cursor without clicking">Cursor steer</button><div class="rot"><button data-r="-1" aria-label="Rotate view left">↺</button><button data-r="1" aria-label="Rotate view right">↻</button></div></div>
<div id="panel" class="hud" role="region" aria-live="polite"></div>
<div id="toast" role="status"></div>
<div id="joy"><div id="knob"></div></div><button id="jump" aria-label="Jump">Jump</button><div id="lbt" class="bar"></div><div id="lbb" class="bar"></div><div id="finale" role="dialog" aria-label="World complete"><div><h2>${E(FN.title)}</h2><p>${E(FN.sub)}</p><button class="btn" id="fcta">${E(FN.cta)}</button><button class="alt" id="fagain">${E(FN.again)}</button></div></div>
<div id="pv"></div>
<div id="start"><div><h1>${E(C.world.intro.title).replace(/\n/g,"<br>")}</h1><p>${E(C.world.intro.text)}</p><button class="btn" id="go">${E(C.world.intro.start)}</button><p class="note" style="color:#C9CEF5">${E(C.world.intro.note)}</p><button class="alt" id="alt">${E(C.world.intro.alt)}</button></div></div>

`;
if(window.gsap){gsap.from('#start h1',{y:70,opacity:0,duration:1,ease:'power4.out',clearProps:'all'});gsap.from('#start p,#start button',{y:24,opacity:0,duration:.7,stagger:.12,delay:.35,ease:'power3.out',clearProps:'all'});if(rm)gsap.globalTimeline.timeScale(60)}
/* ---------- content ---------- */
const PR=C.work.projects.map(p=>({t:p.t,s:p.s,c1:p.g1,g1:p.g1,g2:p.g2,im:(p.images||[]).filter(s=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s)),x:['Context',p.ctx],p:['Problem',p.problem],r:['Process',p.process],o:['My role',p.role],m:['Outcome',p.outcome],l:p.link||'#',ll:p.linkLabel||'See the project'}));
const SK=C.skills.items.map(s=>[s.n,+s.v||0,hx(s.color)]),FACTS=C.facts,W=C.world.stations,A=C.world.avatar;
const strip=p=>p.im.length?`<div class="strip">${p.im.map((s,k)=>`<img src="${s}" alt="${E(p.t)} image ${k+1}">`).join('')}</div>`:`<div class="strip ph" style="background:linear-gradient(135deg,${E(p.g1||'#7C9CFF')},${E(p.g2||'#171A44')})"></div>`;
const D=[
{id:'about',n:W.about,c:'#171A44',h:()=>`<h2>${E(W.about)}</h2>${C.world.about.map(p=>`<p>${E(p)}</p>`).join('')}`},
{id:'work',n:W.work,c:'#4B63D8',h:()=>`<h2>${E(W.work)}</h2><p>${E(C.world.workHint)}</p>${PR.map((p,i)=>`<button class="chip" data-p="${i}">${E(p.t)}</button>`).join('')}<div id="pd" class="note">${E(C.world.workNote)}</div>`},
{id:'skills',n:W.skills,c:'#B58CFF',h:()=>`<h2>${E(W.skills)}</h2><p>${E(C.skills.note)}</p>${SK.map(s=>`<p><b>${E(s[0])}</b> ${s[1]}</p>`).join('')}`},
{id:'proof',n:W.proof,c:'#D99A00',h:()=>`<h2>${E(W.proof)}</h2><p>${C.proof.creds.map(x=>E(x)).join('<br>')}</p>${C.proof.quotes.map(q=>`<p class="note">${E(q)}</p>`).join('')}<p><a class="chip" href="${E(U(C.proof.resumeUrl))}" target="_blank" rel="noopener">${E(C.proof.resumeLabel)}</a></p>`},
{id:'contact',n:W.contact,c:'#171A44',h:()=>open4()?`<h2>${E(C.world.found)}</h2><p>${E(C.contact.text)}</p><p><a class="chip" href="mailto:${E(C.contact.email)}">${E(C.contact.email)}</a>${C.contact.links.map(l=>`<a class="chip" href="${E(U(l.url))}" target="_blank" rel="noopener">${E(l.label)}</a>`).join('')}</p>`:`<h2 class="lock">Locked</h2><p class="lock">${E(C.world.locked)} ${4-stationsSeen()} to go.</p>`}];
/* ---------- state ---------- */
const disc=new Set();let sparks=0,started=false,openId=null,target=null,jx=0,jz=0;
const stationsSeen=()=>[...disc].filter(x=>x!=='contact').length,open4=()=>stationsSeen()>=4;
let tid;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tid);tid=setTimeout(()=>t.classList.remove('show'),3000)}
function hud(){const n=stationsSeen();$('#qt').textContent=disc.has('contact')?'World complete ✓':n<4?`Discover stations ${n}/4`:'Beacon unlocked. Find the light.';$('#qfill').style.width=((n+(disc.has('contact')?1:0))/5*100)+'%';const s=$('#sparks');s.textContent=`Sparks ${sparks}/${FACTS.length}`;s.classList.remove('pop');void s.offsetWidth;s.classList.add('pop')}
/* ---------- three ---------- */
const R=new THREE.WebGLRenderer({antialias:true,alpha:true});R.setPixelRatio(Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches?1.5:2));document.body.prepend(R.domElement);
const S=new THREE.Scene();S.fog=new THREE.Fog(0xdce4ff,50,110);
const cam=new THREE.PerspectiveCamera(50,1,.1,220);
S.add(new THREE.HemisphereLight(0xffffff,0x8899ee,1));const dl=new THREE.DirectionalLight(0xffffff,.8);dl.position.set(10,20,8);S.add(dl);
function size(){R.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}addEventListener('resize',size);size();
const M=c=>new THREE.MeshLambertMaterial({color:c});
function B(w,h,d,c,x,y,z,p?){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),M(c));m.position.set(x,y,z);(p||S).add(m);return m}
const cv=document.createElement('canvas');cv.width=cv.height=64;const g=cv.getContext('2d');g.fillStyle='#6F8CFF';g.fillRect(0,0,64,64);g.fillStyle='#8FA6FF';g.beginPath();g.arc(32,32,16,0,7);g.fill();g.strokeStyle='#5875F0';g.lineWidth=2;g.strokeRect(0,0,64,64);
const tx=new THREE.CanvasTexture(cv);tx.wrapS=tx.wrapT=THREE.RepeatWrapping;tx.repeat.set(24,24);
const ground=new THREE.Mesh(new THREE.CylinderGeometry(40,40,2,48),[M(0x4B63D8),new THREE.MeshLambertMaterial({map:tx}),M(0x4B63D8)]);ground.position.y=-1;S.add(ground);
function label(t,c){const k=document.createElement('canvas');k.width=512;k.height=128;const x=k.getContext('2d');x.fillStyle=c;x.beginPath();x.roundRect?x.roundRect(8,16,496,96,40):x.rect(8,16,496,96);x.fill();x.fillStyle='#fff';x.font='800 54px Bricolage Grotesque, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(t,256,66);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(k)}));s.scale.set(7,1.75,1);return s}
const okImg=s=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s),HQ=((C.world.hq||{}).images||[]).filter(okImg);
function phTex(){const c=document.createElement('canvas');c.width=256;c.height=176;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,256,176);g.addColorStop(0,'#7C9CFF');g.addColorStop(1,'#F2B705');x.fillStyle=g;x.fillRect(0,0,256,176);x.fillStyle='rgba(255,255,255,.85)';x.beginPath();x.arc(128,66,28,0,7);x.fill();x.beginPath();x.ellipse(128,140,52,40,0,Math.PI,0);x.fill();x.fillStyle='#171A44';x.font='800 20px Bricolage Grotesque, sans-serif';x.textAlign='center';x.fillText('Your photo here',128,168);return new THREE.CanvasTexture(c)}
function winTex(col){const c=document.createElement('canvas');c.width=64;c.height=128;const x=c.getContext('2d');x.fillStyle=col;x.fillRect(0,0,64,128);x.fillStyle='rgba(255,255,255,.34)';for(let r=0;r<8;r++)for(let k=0;k<2;k++)x.fillRect(10+k*28,8+r*15,18,9);return new THREE.CanvasTexture(c)}
function numTag(n){const k=document.createElement('canvas');k.width=128;k.height=64;const x=k.getContext('2d');x.fillStyle='#171A44';x.beginPath();x.roundRect?x.roundRect(4,8,120,48,24):x.rect(4,8,120,48);x.fill();x.fillStyle='#fff';x.font='800 34px Bricolage Grotesque, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(String(n),64,34);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(k)}));s.scale.set(1.4,.7,1);return s}
/* player */
let hy=0,hv=0;
const P=new THREE.Group(),sk=hx(A.skin),hr=hx(A.hair),bz=hx(A.top),shc=hx(A.shoes),lip=hx(A.lips||'#B5647A'),inn=hx(A.inner||'#3A2F4A'),sil=0xD8DCE8;
B(1.2,1.4,.7,bz,0,2.1,0,P);B(.5,1.1,.05,inn,0,2.15,.36,P);B(.2,.95,.06,bz,-.42,2.2,.37,P);B(.2,.95,.06,bz,.42,2.2,.37,P);
B(.03,.5,.03,sil,0,2.5,.4,P);B(.08,.2,.05,sil,0,2.2,.4,P);
B(1.15,.95,.72,hx(A.bottom),0,1.2,0,P);
B(1,1,1,sk,0,3.3,0,P);
B(1.1,.4,1.1,hr,0,3.92,0,P);const fr=B(.8,.2,.2,hr,.15,3.74,.52,P);fr.rotation.z=-.3;
B(1.15,1.7,.35,hr,0,2.95,-.52,P);B(.2,.9,.7,hr,-.58,3.3,-.1,P);
for(let i=0;i<6;i++){const c=new THREE.Mesh(new THREE.SphereGeometry(.3-.01*i,10,10),M(hr));c.position.set(.7+(i%2)*.13,3.5-i*.34,.05+(i%2)*.15);P.add(c)}
B(.14,.18,.05,0x171A44,-.22,3.4,.51,P);B(.14,.18,.05,0x171A44,.22,3.4,.51,P);
B(.24,.06,.04,0xB98098,-.22,3.52,.51,P);B(.24,.06,.04,0xB98098,.22,3.52,.51,P);B(.24,.05,.04,0x2A1A1A,-.22,3.64,.51,P);B(.24,.05,.04,0x2A1A1A,.22,3.64,.51,P);
B(.34,.07,.05,lip,0,3,.51,P);B(.08,.08,.05,lip,-.2,3.06,.51,P);B(.08,.08,.05,lip,.2,3.06,.51,P);
const st=new THREE.Mesh(new THREE.SphereGeometry(.08,8,8),M(sil));st.position.set(-.52,3.2,.42);P.add(st);
const mkArm=x=>{const a=new THREE.Group();a.position.set(x,2.7,0);B(.35,1,.35,bz,0,-.5,0,a);B(.3,.3,.3,sk,0,-1.12,0,a);P.add(a);return a},aL=mkArm(-.78),aR=mkArm(.78);
const lL=B(.38,.8,.38,sk,-.28,.4,0,P),lR=B(.38,.8,.38,sk,.28,.4,0,P);B(.45,.25,.62,shc,0,-.4,.08,lL);B(.45,.25,.62,shc,0,-.4,.08,lR);
S.add(P);
/* stations */
const towers=[];let beam;const ST=[];
const build={
about(g){B(7,1,7,0x171A44,0,.5,0,g);B(4,3,4,0x7C9CFF,0,2.5,0,g);const t1=B(3,3,3,0xF2B705,0,5.5,0,g),t2=B(2,2,2,0xffffff,0,8,0,g);if(window.gsap){gsap.to(t1.rotation,{y:.35,duration:2.2,yoyo:true,repeat:-1,ease:'sine.inOut'});gsap.to(t2.rotation,{y:-.6,duration:1.6,yoyo:true,repeat:-1,ease:'sine.inOut'})}const fr=B(2.7,1.95,.14,0x171A44,0,2.6,2.05,g),hm=new THREE.MeshBasicMaterial({map:phTex()}),pic=new THREE.Mesh(new THREE.PlaneGeometry(2.4,1.65),hm);pic.position.set(0,2.6,2.14);g.add(pic);
 if(HQ.length){const tl=new THREE.TextureLoader(),texs=[];HQ.forEach((s,k)=>tl.load(s,t=>{texs[k]=t;if(k===0){hm.map=t;hm.needsUpdate=true}}));if(HQ.length>1){let k=0;setInterval(()=>{k=(k+1)%HQ.length;if(texs[k]){hm.map=texs[k];hm.needsUpdate=true;if(window.gsap)gsap.fromTo(pic.scale,{x:.9,y:.9},{x:1,y:1,duration:.4,ease:'back.out(2)'})}},3500)}}
 [-.7,.7].forEach(x=>B(.5,.7,.06,0xFFE9A0,x,5.6,1.53,g));B(.08,1.4,.08,0xffffff,0,9.7,0,g);const ball=new THREE.Mesh(new THREE.SphereGeometry(.2,12,12),M(0xFF7A90));ball.position.y=10.5;g.add(ball);if(window.gsap)gsap.to(ball.scale,{x:1.6,y:1.6,z:1.6,duration:.7,yoyo:true,repeat:-1,ease:'sine.inOut'});
 return 12.5},
work(g){const n=Math.min(PR.length,5)||1;B(Math.max(10,n*3.2+2),.6,5,0x171A44,0,.3,0,g);PR.slice(0,5).forEach((p,i)=>{const x=(i-(n-1)/2)*3.2;B(2,1.4,2,0xffffff,x,1.3,0,g);const m=B(1.4,1.4,1.4,hx(p.c1),x,3.4,0,g);m.userData.f=1;if(window.gsap)gsap.to(m.position,{y:'+=.6',duration:1.4+i*.25,yoyo:true,repeat:-1,ease:'sine.inOut'});if(p.im[0])new THREE.TextureLoader().load(p.im[0],t=>{m.material=new THREE.MeshLambertMaterial({map:t})})});return 7},
skills(g){B(Math.max(10.5,SK.length*1.7+1),.6,5,0x171A44,0,.3,0,g);
 SK.forEach((s,i)=>{const x=(i-(SK.length-1)/2)*1.7,col='#'+s[2].toString(16).padStart(6,'0'),side=new THREE.MeshLambertMaterial({map:winTex(col)}),plain=M(s[2]);
  const m=new THREE.Mesh(new THREE.BoxGeometry(1.1,1,1.1),[side,side,plain,plain,side,side]);m.position.set(x,.6,0);g.add(m);
  const pad=new THREE.Mesh(new THREE.CylinderGeometry(.95,.95,.12,20),M(s[2]));pad.position.set(x,.66,0);g.add(pad);
  const cap=B(1.4,.2,1.4,0x171A44,x,.8,0,g),gem=new THREE.Mesh(new THREE.OctahedronGeometry(.34),M(0xffffff));gem.position.set(x,1.4,0);g.add(gem);
  const val=numTag(s[1]);val.position.set(x,2.2,0);g.add(val);
  m.userData={h:s[1]/100*7,cur:.1,v:0,k:i,cap,gem,val};m.scale.y=.1;towers.push(m)});return 11},
proof(g){B(10,1,4,0x171A44,0,.5,0,g);[-3,0,3].forEach((x,i)=>{B(.6,1.6,.6,0xF2B705,x,1.8,0,g);const c=B(1.8,1.2,1.8,0xFFD54A,x,3.2,0,g);if(window.gsap){gsap.to(c.rotation,{y:Math.PI*2,duration:5+i,repeat:-1,ease:'none'});gsap.to(c.position,{y:'+=.4',duration:1.2+i*.3,yoyo:true,repeat:-1,ease:'sine.inOut'})}});return 7},
contact(g){B(5,.6,5,0x171A44,0,.3,0,g);beam=new THREE.Mesh(new THREE.CylinderGeometry(.7,.7,16,16),new THREE.MeshBasicMaterial({color:0x8A8FB5,transparent:true,opacity:.5}));beam.position.y=8.5;g.add(beam);return 10}};
D.forEach((d,i)=>{const a=i/5*Math.PI*2-Math.PI/2,x=Math.cos(a)*20,z=Math.sin(a)*20,gr=new THREE.Group();gr.position.set(x,0,z);S.add(gr);const h=build[d.id](gr);
const l=label(d.n,d.c);l.position.y=h;gr.add(l);const ring=new THREE.Mesh(new THREE.RingGeometry(6.2,7,40),new THREE.MeshBasicMaterial({color:0xF2B705,transparent:true,opacity:.9,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.06;gr.add(ring);ST.push({d,x,z,g:gr,ring,l})});
/* sparks, trees, clouds */
const free=m=>ST.forEach(s=>{const dx=m.position.x-s.x,dz=m.position.z-s.z,d=Math.hypot(dx,dz)||1;if(d<8){m.position.x=s.x+dx/d*8;m.position.z=s.z+dz/d*8}});
const T=Object.assign({start:'Follow the glowing rings. They’re friendly.',discovered:'{n}: discovered. Smooth.',awake:'The beacon just woke up. Go find the light.',complete:'World complete. You beautiful explorer.',appeared:'Something just appeared…',allSparks:'All sparks found. Thorough. I like that.'},C.world.toasts||{});
const HINTS=C.world.sparkHints||{},KT=['walk','flee','jump','gate','timed','still','blink'];
const SPK=FACTS.map((f,i)=>{const a=i*.9+.4,r=9+(i*4.3)%22,m=new THREE.Mesh(new THREE.OctahedronGeometry(.6),M(0xF2B705)),ty=i<7?KT[i]:KT[1+(i-1)%6];m.position.set(Math.cos(a)*r,1.8,Math.sin(a)*r);
 if(ty==='gate')m.position.set(ST[1].x+6.5,1.8,ST[1].z+4);if(ty==='still')m.position.set(4,1.8,3);free(m);
 S.add(m);m.visible=i===0;m.userData={f,type:ty,by:ty==='jump'?4.2:1.8,n:0,timer:null,stillT:0};return m});
for(let i=0;i<22;i++){const a=i*2.4,r=31+(i%5)*1.3,gr=new THREE.Group();gr.position.set(Math.cos(a)*r,0,Math.sin(a)*r);S.add(gr);B(.8,2.2,.8,0x7A4B2A,0,1.1,0,gr);B(2.8,2.8,2.8,0x57D38C,0,3.4,0,gr)}
for(let i=0;i<8;i++)B(8+i%3*3,1.5,5,0xffffff,Math.cos(i*.8)*(58+i*3),-9+(i%3)*3,Math.sin(i*.8)*(58+i*3));
/* tap marker */
const mark=new THREE.Mesh(new THREE.RingGeometry(.5,.8,24),new THREE.MeshBasicMaterial({color:0xF2B705,side:THREE.DoubleSide}));mark.rotation.x=-Math.PI/2;mark.visible=false;S.add(mark);
const bgeo=new THREE.OctahedronGeometry(.18);
function sparkBurst(pos,col?){if(!window.gsap)return;for(let k=0;k<14;k++){const m=new THREE.Mesh(bgeo,new THREE.MeshBasicMaterial({color:col||0xF2B705}));m.position.copy(pos);S.add(m);const a=k/14*Math.PI*2,r=2+Math.random()*2.5;gsap.to(m.position,{x:pos.x+Math.cos(a)*r,z:pos.z+Math.sin(a)*r,y:pos.y+1+Math.random()*2.5,duration:.9,ease:'power3.out'});gsap.to(m.scale,{x:0,y:0,z:0,duration:.9,ease:'power2.in',onComplete:()=>{S.remove(m);m.material.dispose()}})}}
function ringBurst(x,z,col){if(!window.gsap)return;const m=new THREE.Mesh(new THREE.RingGeometry(6.2,7,40),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.9,side:THREE.DoubleSide}));m.rotation.x=-Math.PI/2;m.position.set(x,.1,z);S.add(m);gsap.to(m.scale,{x:2.4,y:2.4,duration:1,ease:'power2.out'});gsap.to(m.material,{opacity:0,duration:1,ease:'power2.out',onComplete:()=>{S.remove(m);m.geometry.dispose();m.material.dispose()}})}
const Zm={v:1};
function cine(){if(!window.gsap||rm)return;gsap.timeline().to(['#lbt','#lbb'],{height:'8vh',duration:.45,ease:'power3.out'}).to(['#lbt','#lbb'],{height:0,duration:.6,ease:'power3.inOut'},'+=.9');Zm.v=zoom;gsap.fromTo(Zm,{v:zoom},{v:Math.max(.5,zoom*.78),duration:.7,yoyo:true,repeat:1,ease:'power2.inOut',onUpdate:()=>{zoom=Zm.v}})}
function confetti(){if(!window.gsap||rm)return;const cols=['#F2B705','#7C9CFF','#FF7A90','#5CD6A4','#B58CFF'];for(let k=0;k<70;k++){const d=document.createElement('i');d.style.cssText='position:fixed;z-index:25;top:-20px;left:'+Math.random()*100+'vw;width:'+(6+Math.random()*8)+'px;height:'+(10+Math.random()*10)+'px;background:'+cols[k%5]+';pointer-events:none;border-radius:2px';$('#ui').append(d);gsap.to(d,{y:innerHeight+60,x:(Math.random()-.5)*300,rotation:Math.random()*720,duration:2.2+Math.random()*1.6,delay:Math.random()*.6,ease:'power1.in',onComplete:()=>d.remove()})}}
function showFinale(){if(finaleShown)return;finaleShown=true;const f=$('#finale');f.style.display='grid';if(window.gsap&&!rm){gsap.fromTo(f,{opacity:0},{opacity:1,duration:.6});gsap.from('#finale h2',{scale:1.6,y:40,opacity:0,duration:.9,ease:'back.out(1.6)',delay:.2});gsap.from('#finale p,#finale button',{y:24,opacity:0,stagger:.12,delay:.7,duration:.6,ease:'power3.out',clearProps:'all'})}confetti();$('#fcta').onclick=()=>{f.style.display='none';openPlain('contact')};$('#fagain').onclick=()=>{f.style.display='none'}}
/* ---------- panel ---------- */
const panel=$('#panel');
function openPanel(s){openId=s.d.id;panel.innerHTML=`<button class="x" aria-label="Close">✕</button>${s.d.h()}`;panel.classList.add('open');if(window.gsap)gsap.from(panel.children,{y:14,opacity:0,duration:.45,stagger:.05,ease:'power3.out',clearProps:'all'});
 const id=s.d.id;if(!disc.has(id)&&(id!=='contact'||open4())){disc.add(id);hv=7;ringBurst(s.x,s.z,0x5CD6A4);cine();sparkBurst(new THREE.Vector3(s.x,2,s.z),0x5CD6A4);if(window.gsap)gsap.fromTo(s.l.scale,{x:7,y:1.75},{x:8.6,y:2.15,duration:.3,yoyo:true,repeat:1,ease:'power2.out'});s.ring.material.color.set(0x5CD6A4);if(id==='contact'){toast(T.complete);beam.material.color.set(0xF2B705);sparkBurst(new THREE.Vector3(s.x,3,s.z),0xF2B705);setTimeout(showFinale,1400)}else{toast(T.discovered.replace('{n}',s.d.n));if(open4()){setTimeout(()=>toast(T.awake),1800);beam.material.color.set(0xF2B705);beam.material.opacity=.8;if(window.gsap)gsap.fromTo(beam.scale,{x:1,z:1},{x:3,z:3,duration:.5,yoyo:true,repeat:1,ease:'power2.out'})}}hud()}}
function closePanel(){panel.classList.remove('open');openId=null}
panel.addEventListener('click',e=>{if(e.target.closest('.x'))closePanel();if(e.target.matches('.strip img'))lightbox(e.target.src);const o=e.target.closest('[data-open]');if(o)openPlain(+o.dataset.open);const b=e.target.closest('[data-p]');if(b){const p=PR[b.dataset.p];$('#pd').innerHTML=`<h2 style="font-size:1.3rem;margin-top:.8rem">${E(p.t)}</h2>`+strip(p)+[p.x,p.p,p.r,p.o,p.m].map(r=>`<p><b>${r[0]}.</b> ${E(r[1])}</p>`).join('')+`<p><button class="chip" data-open="${b.dataset.p}">Open project page</button><a class="chip" href="${E(U(p.l))}" target="_blank" rel="noopener">${E(p.ll)} →</a></p>`}});
/* ---------- input ---------- */
const keys: Record<string, number>={};addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=1;if(started)target=null;if(e.key==='Escape')closePanel()});addEventListener('keyup',e=>keys[e.key.toLowerCase()]=0);
const rc=new THREE.Raycaster(),mv=new THREE.Vector2();
const tapTo=(x,y)=>{mv.set(x/innerWidth*2-1,-(y/innerHeight)*2+1);rc.setFromCamera(mv,cam);const h=rc.intersectObject(ground)[0];if(h){target=h.point.clone();target.y=0;mark.position.set(target.x,.08,target.z);mark.visible=true}};
const ptr=new Map();let g0=null,tap=null;
const gest=()=>{const[p,q]=[...ptr.values()];return{d:Math.hypot(p[0]-q[0],p[1]-q[1])||1,mx:(p[0]+q[0])/2,my:(p[1]+q[1])/2}};
R.domElement.addEventListener('pointerdown',e=>{if(!started)return;if(e.pointerType==='mouse'){tapTo(e.clientX,e.clientY);return}
 R.domElement.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);if(ptr.size===1)tap={x:e.clientX,y:e.clientY,t:performance.now()};else{tap=null;g0=gest()}});
R.domElement.addEventListener('pointermove',e=>{if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,[e.clientX,e.clientY]);if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>12)tap=null;
 if(ptr.size===2&&g0){const g=gest();zoom=Math.min(1.8,Math.max(.45,zoom*g0.d/g.d));yaw-=(g.mx-g0.mx)*.006;tiltT=Math.min(1,Math.max(0,tiltT-(g.my-g0.my)*.004));g0=g;document.querySelectorAll('#views [data-v]').forEach(b=>b.setAttribute('aria-pressed','false'))}});
const pup=e=>{if(!ptr.has(e.pointerId))return;ptr.delete(e.pointerId);if(tap&&e.type==='pointerup'&&performance.now()-tap.t<350)tapTo(tap.x,tap.y);tap=null;g0=null};
R.domElement.addEventListener('pointerup',pup);R.domElement.addEventListener('pointercancel',pup);
if(matchMedia('(pointer:coarse)').matches){const j=$('#joy'),kn=$('#knob');j.style.display='block';let on=false;const m=e=>{const r=j.getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/(r.width/2),y=(e.clientY-r.top-r.height/2)/(r.height/2);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}jx=l<.12?0:x;jz=l<.12?0:y;kn.style.transform=`translate(${x*30}px,${y*30}px)`;target=null;mark.visible=false};j.onpointerdown=e=>{on=true;j.setPointerCapture(e.pointerId);m(e)};j.onpointermove=e=>on&&m(e);j.onpointerup=j.onpointercancel=()=>{on=false;jx=jz=0;kn.style.transform=''}}
R.domElement.addEventListener('wheel',e=>{e.preventDefault();if(!started)return;if(e.ctrlKey)zoom=Math.min(1.8,Math.max(.45,zoom*Math.exp(e.deltaY*.01)));else{yaw+=e.deltaX*.004;tiltT=Math.min(1,Math.max(0,tiltT+e.deltaY*.002))}document.querySelectorAll('#views [data-v]').forEach(b=>b.setAttribute('aria-pressed','false'))},{passive:false});
R.domElement.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||!steer||!started)return;mv.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);rc.setFromCamera(mv,cam);const h=rc.intersectObject(ground)[0];hover=h?h.point:null});
R.domElement.addEventListener('pointerleave',()=>hover=null);
$('#jump').addEventListener('pointerdown',e=>{e.preventDefault();if(started&&hy===0)hv=9.5});
/* ---------- loop ---------- */
const V={chase:[13,15],top:[36,6],side:[5,25]};let mode='chase',yaw=0,tm=0,tilt=.5,tiltT=.5,zoom=1,steer=true,hover=null;const lerp=(a,b,t)=>a+(b-a)*t,camV=t=>t<.5?[lerp(V.side[0],V.chase[0],t*2),lerp(V.side[1],V.chase[1],t*2)]:[lerp(V.chase[0],V.top[0],(t-.5)*2),lerp(V.chase[1],V.top[1],(t-.5)*2)];
const Y={v:0};function spin(d){if(!window.gsap){yaw+=d;return}Y.v=yaw;gsap.killTweensOf(Y);gsap.to(Y,{v:yaw+d,duration:.7,ease:'power3.out',onUpdate:()=>{yaw=Y.v}})}
function setView(m){mode=m;tiltT={side:0,chase:.5,top:1}[m];document.querySelectorAll('#views [data-v]').forEach(b=>(b as HTMLElement).setAttribute('aria-pressed',String((b as HTMLElement).dataset.v===m)))}
$('#views').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.v)setView(b.dataset.v);if(b.dataset.r)spin(b.dataset.r*Math.PI/4);if(b.dataset.s){steer=!steer;hover=null;b.setAttribute('aria-pressed',String(steer))}});
addEventListener('keydown',e=>{if(e.key==='1')setView('chase');if(e.key==='2')setView('top');if(e.key==='3')setView('side');if(e.key===' '&&started){e.preventDefault();if(hy===0)hv=9.5}});
let last=performance.now(),t=0;const tmp=new THREE.Vector3();
function loop(now){requestAnimationFrame(loop);const dt=Math.min((now-last)/1000,.05);last=now;t+=dt;
 let vx=((keys.d||keys.arrowright)?1:0)-((keys.a||keys.arrowleft)?1:0)+jx,vz=((keys.s||keys.arrowdown)?1:0)-((keys.w||keys.arrowup)?1:0)+jz;
 if(!started){vx=vz=0}else if(!vx&&!vz&&target){const dx=target.x-P.position.x,dz=target.z-P.position.z,l=Math.hypot(dx,dz);if(l<.4){target=null;mark.visible=false}else{vx=dx/l;vz=dz/l;tm=1}}else if(!vx&&!vz&&steer&&hover){const dx=hover.x-P.position.x,dz=hover.z-P.position.z,l=Math.hypot(dx,dz);if(l>3){vx=dx/l;vz=dz/l;tm=1}}
 const l=Math.hypot(vx,vz),moving=l>.05;if(l>1){vx/=l;vz/=l}
 if(keys.q)yaw-=dt*1.8;if(keys.e)yaw+=dt*1.8;
 if(!tm){const c=Math.cos(yaw),s=Math.sin(yaw),wx=vx*c+vz*s;vz=-vx*s+vz*c;vx=wx}tm=0;
 if(moving){P.position.x+=vx*9*dt;P.position.z+=vz*9*dt;const a=Math.atan2(vx,vz),da=((a-P.rotation.y+Math.PI*3)%(Math.PI*2))-Math.PI;P.rotation.y+=da*Math.min(1,dt*12)}
 const r=Math.hypot(P.position.x,P.position.z);if(r>37){P.position.x*=37/r;P.position.z*=37/r}
 ST.forEach(s=>{const dx=P.position.x-s.x,dz=P.position.z-s.z,d=Math.hypot(dx,dz);if(d<5.2){P.position.x=s.x+dx/d*5.2;P.position.z=s.z+dz/d*5.2}});
 const sw=moving?Math.sin(t*12)*.35:0;lL.position.z=sw;lR.position.z=-sw;
 hv-=22*dt;hy=Math.max(0,hy+hv*dt);if(hy===0&&hv<0)hv=0;
 const pst=!moving&&openId&&started;
 if(pst){const s=ST.find(x=>x.d.id===openId);if(s){const a=Math.atan2(s.x-P.position.x,s.z-P.position.z),da=((a-P.rotation.y+Math.PI*3)%(Math.PI*2))-Math.PI;P.rotation.y+=da*Math.min(1,dt*6)}}
 const kk=Math.min(1,dt*10);aR.rotation.x+=((pst?-1.45+Math.sin(t*2.2)*.12:moving?-sw*2.2:.05)-aR.rotation.x)*kk;aL.rotation.x+=((pst?-.55:moving?sw*2.2:-.05)-aL.rotation.x)*kk;aR.rotation.z+=((pst?-.25:0)-aR.rotation.z)*kk;
 P.position.y=(moving?Math.abs(Math.sin(t*12))*.12:Math.sin(t*3)*.03)+hy;
 const k=innerWidth<innerHeight?1.5:1;{tilt+=(tiltT-tilt)*Math.min(1,dt*6);const v=camV(tilt),kz=k*zoom;tmp.set(P.position.x+Math.sin(yaw)*v[1]*kz,v[0]*kz,P.position.z+Math.cos(yaw)*v[1]*kz)}cam.position.lerp(tmp,rm?1:1-Math.pow(.002,dt));cam.lookAt(P.position.x,1.5,P.position.z);
 /* stations */
 let near=null;ST.forEach(s=>{const d=Math.hypot(P.position.x-s.x,P.position.z-s.z);if(d<9)near=s;if(!disc.has(s.d.id)&&!rm){s.ring.scale.setScalar(1+Math.sin(t*3)*.05);s.ring.material.opacity=.55+Math.sin(t*3)*.35}else s.ring.material.opacity=disc.has(s.d.id)?.5:.9});
 if(started){if(near&&openId!==near.d.id)openPanel(near);if(openId&&!near){const s=ST.find(x=>x.d.id===openId);if(Math.hypot(P.position.x-s.x,P.position.z-s.z)>13)closePanel()}}
 towers.forEach(m=>{const u=m.userData,near2=disc.has('skills')||Math.hypot(P.position.x-ST[2].x,P.position.z-ST[2].z)<14;u.on=near2?(u.on||0)+dt:0;const goal=(near2&&u.on>u.k*.12)?u.h:.1;u.v+=(goal-u.cur)*90*dt;u.v*=Math.exp(-7*dt);u.cur=Math.max(.1,u.cur+u.v*dt);m.scale.y=u.cur;m.position.y=.6+u.cur/2;const top=.6+u.cur;u.cap.position.y=top+.1;u.gem.position.y=top+.75+Math.sin(t*2+u.k)*.12;u.gem.rotation.y=t*2;u.val.position.y=top+1.7;u.val.visible=u.cur>1});
 S.traverse(o=>{if(o.userData.f&&(o as THREE.Mesh).isMesh&&!rm){o.rotation.y=t;}});
  const act=SPK[sparks];
 if(act&&act.userData.type==='still'&&!act.userData.rev){const u=act.userData;if(!moving&&Math.hypot(P.position.x,P.position.z)<12){u.stillT+=dt;if(u.stillT>4){u.rev=true;toast(T.appeared)}}else u.stillT=0}
 SPK.forEach((m,i)=>{const u=m.userData;if(u.done){m.visible=false;return}
  m.visible=i===sparks&&(u.type!=='gate'||disc.has('work'))&&(u.type!=='still'||!!u.rev);if(!m.visible)return;
  m.rotation.y=t*2;const px=P.position.x,pz=P.position.z,d=Math.hypot(px-m.position.x,pz-m.position.z);
  if(u.type==='flee'&&d<7){const l=d||1;m.position.x+=(m.position.x-px)/l*6.5*dt;m.position.z+=(m.position.z-pz)/l*6.5*dt;const r=Math.hypot(m.position.x,m.position.z);if(r>36){m.position.x*=36/r;m.position.z*=36/r}free(m)}
  if(u.type==='blink'&&u.n<3&&d<3){const a=Math.random()*6.28,r=10+Math.random()*22;m.position.x=Math.cos(a)*r;m.position.z=Math.sin(a)*r;free(m);u.n++}
  if(u.type==='timed'){if(u.timer==null&&d<18)u.timer=2.8;if(u.timer!=null){u.timer-=dt;if(u.timer<=0){const a=Math.random()*6.28,r=14+Math.random()*18;m.position.x=Math.cos(a)*r;m.position.z=Math.sin(a)*r;free(m);u.timer=null}}}
  m.position.y=u.by+Math.sin(t*2+i)*.3;
  if(started&&d<1.8&&Math.abs(P.position.y+2.2-m.position.y)<1.6){u.done=true;m.visible=false;hv=6;sparkBurst(m.position);sparks++;hud();toast('Spark: '+u.f);if(sparks===FACTS.length)setTimeout(()=>{toast(T.allSparks);confetti()},3200)}});
 {const sh=$('#sh');let h='';if(act){const u=act.userData;h=HINTS[u.type]||'';if(u.type==='timed'&&u.timer!=null)h='Hurry! '+Math.max(0,u.timer).toFixed(1)+'s';if(u.type==='still'&&!u.rev&&u.stillT>0)h+=' …';h='Spark '+(sparks+1)+': '+h}else if(FACTS.length)h='All sparks found.';if(sh.textContent!==h)sh.textContent=h}
 R.render(S,cam)}
requestAnimationFrame(loop);
/* ---------- start & plain page ---------- */
$('#go').onclick=()=>{started=true;$('#start').style.display='none';toast(T.start)};
$('#plain').onclick=openPlain;$('#alt').onclick=openPlain;
/* Test-build-only observer. Production builds fold this branch away and
   check-dist rejects the identifier. It is read-only: tests still drive the
   player with real keyboard input. */
if(import.meta.env.MODE==='test'&&new URLSearchParams(location.search).has('__world')){
  window.__WORLD__={get x(){return P.position.x},get z(){return P.position.z},get discovered(){return [...disc] as string[]},get openId(){return openId},get finale(){return finaleShown}};
}
}
