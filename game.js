(() => {
'use strict';
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d'),mini=document.getElementById('minimap'),mx=mini.getContext('2d');
let W=innerWidth,H=innerHeight,DPR=1;
function resize(){W=innerWidth;H=innerHeight;DPR=Math.min(devicePixelRatio||1,1.5);canvas.width=W*DPR;canvas.height=H*DPR;ctx.setTransform(DPR,0,0,DPR,0,0)}addEventListener('resize',resize);resize();
const WORLD=4480, GRID=320, ROAD=58, TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(x,y,a,b)=>Math.hypot(x-a,y-b),mix=(a,b,t)=>a+(b-a)*t;
const hash=(a,b)=>{let n=Math.sin(a*127.1+b*311.7)*43758.5453;return n-Math.floor(n)};
const player={x:1610,y:1870,a:0,v:0,steer:0,fuel:84,health:100,hand:false,cockpit:false,manual:false,gear:1,blink:0};
let camera={x:player.x,y:player.y},time=0,clock=18.7,wallet=2450,rain=0.4,missionStage=0,missionStart={x:1600,y:1536},missionEnd={x:3200,y:1920},toastTimer=0,collisionCooldown=0;
const keys=new Set();let held={w:false,a:false,s:false,d:false,space:false};
const names=[
 ['MG Road',1740,1670,'downtown'],['Brigade Road',1930,1660,'nightlife'],['Indiranagar',3220,1900,'urban'],['Koramangala',2750,2890,'urban'],['Whitefield',3710,1700,'tech'],['Electronic City',3400,3550,'tech'],['Hebbal',2730,660,'lake'],['Yeshwanthpur',750,680,'industrial'],['Majestic',1110,1840,'transit'],['KR Market',1100,2470,'market'],['Cubbon Park',1600,1340,'park'],['Lalbagh',1420,3270,'park'],['Vidhana Soudha',1770,1500,'civic'],['Bangalore Palace',2000,980,'palace'],['Kempegowda Airport',3890,570,'airport'],['Silk Board',2410,2600,'junction'],['Outer Ring Road',3210,2310,'tech'],['NICE Road',780,3580,'highway']
].map(([name,x,y,kind])=>({name,x,y,kind}));
const landmarks=[
 {x:1600,y:1340,w:240,h:255,type:'park',label:'CUBBON PARK'},
 {x:1420,y:3270,w:250,h:260,type:'garden',label:'LALBAGH'},
 {x:1770,y:1500,w:165,h:132,type:'civic',label:'VIDHANA SOUDHA'},
 {x:2000,y:980,w:190,h:150,type:'palace',label:'BANGALORE PALACE'},
 {x:3890,y:570,w:500,h:260,type:'airport',label:'KEMPEGOWDA INTERNATIONAL'},
 {x:1100,y:1840,w:200,h:140,type:'station',label:'MAJESTIC'},
 {x:1100,y:2470,w:195,h:165,type:'market',label:'KR MARKET'},
 {x:2410,y:2600,w:200,h:135,type:'junction',label:'SILK BOARD'}
];
const districts=[['CENTRAL BENGALURU',0,0,2240,2240],['WEST BENGALURU',0,2240,2240,2240],['EAST BENGALURU',2240,0,2240,2240],['SOUTH BENGALURU',2240,2240,2240,2240]];
function districtAt(x,y){let near=names.reduce((a,b)=>dist(x,y,a.x,a.y)<dist(x,y,b.x,b.y)?a:b);return near.name.toUpperCase()}
function rounded(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}}
function tree(x,y,s=1){ctx.fillStyle='#06110d55';ctx.beginPath();ctx.ellipse(x+3*s,y+5*s,8*s,5*s,0,0,TAU);ctx.fill();ctx.fillStyle='#263f32';ctx.beginPath();ctx.arc(x,y,8*s,0,TAU);ctx.fill();ctx.fillStyle='#42634a';ctx.beginPath();ctx.arc(x-2*s,y-2*s,5*s,0,TAU);ctx.fill();ctx.fillStyle='#71836566';ctx.beginPath();ctx.arc(x-3*s,y-4*s,2*s,0,TAU);ctx.fill()}
function drawGround(camX,camY){
 const left=camX-W/2-100,top=camY-H/2-100,right=camX+W/2+100,bottom=camY+H/2+100;
 ctx.fillStyle='#72816d';ctx.fillRect(left,top,right-left,bottom-top);
 // varied urban parcels and sidewalks
 for(let gx=Math.floor(left/GRID)-1;gx<=Math.ceil(right/GRID)+1;gx++)for(let gy=Math.floor(top/GRID)-1;gy<=Math.ceil(bottom/GRID)+1;gy++){
  const bx=gx*GRID+ROAD/2+7,by=gy*GRID+ROAD/2+7,bw=GRID-ROAD-14,bh=bw;
  if(bx>right||by>bottom||bx+bw<left||by+bh<top)continue;
  const cx=bx+bw/2,cy=by+bh/2;
  ctx.fillStyle='#8b9079';ctx.fillRect(bx,by,bw,bh);
  ctx.fillStyle='#b4a98e';ctx.fillRect(bx+4,by+4,bw-8,bh-8);
  const park=landmarks.find(l=>(l.type==='park'||l.type==='garden')&&dist(cx,cy,l.x,l.y)<155);
  if(park){drawPark(bx+8,by+8,bw-16,bh-16,park.type==='garden');continue}
  const landmark=landmarks.find(l=>Math.abs(cx-l.x)<GRID*.48&&Math.abs(cy-l.y)<GRID*.48);
  if(landmark){drawLandmark(landmark,bx+9,by+9,bw-18,bh-18);continue}
  // building footprints, varied by neighborhood and block seed
  const count=1+(hash(gx,gy)>.40?1:0)+(hash(gx+4,gy-7)>.83?1:0);
  for(let n=0;n<count;n++){
   const rand=hash(gx*4+n,gy*5-n),rw=count===1?bw-40:bw*.43+rand*17,rh=count===1?bh-37:bh*.45+hash(gy+n,gx)*18;
   const rx=bx+14+(count===1?0:(n===0?0:bw-rw-28)),ry=by+14+(count===1?0:(hash(n,gx)>.5?bh-rh-28:0));
   const tall=rand>.72,seed=Math.floor(hash(gx+n,gy+n)*6);
   const colors=['#8c826d','#a49982','#777f75','#9d8b72','#79857b','#aa9e86'];
   ctx.fillStyle='#22282055';ctx.fillRect(rx+5,ry+8,rw,rh);
   ctx.fillStyle='#665f51';ctx.fillRect(rx-2,ry+rh-5,rw+4,6);
   ctx.fillStyle=colors[seed];ctx.fillRect(rx,ry,rw,rh);
   ctx.fillStyle=tall?'#656f68':'#b4a78d';ctx.fillRect(rx+5,ry+5,rw-10,Math.max(4,rh*.12));
   // shaded roof, rooftop tanks, solar panels
   ctx.fillStyle='#4b5149';ctx.fillRect(rx+6,ry+rh*.2,rw-12,rh*.72);
   const winCols=Math.max(2,Math.floor(rw/19)),winRows=Math.max(1,Math.floor(rh/21));
   for(let c=0;c<winCols;c++)for(let r=0;r<winRows;r++){
    const wx=rx+10+c*(rw-20)/winCols,wy=ry+rh*.25+r*(rh*.62)/winRows;
    ctx.fillStyle=(hash(gx+c,gy+r)>.62&&clock>18)?'#d8b677':'#344944';ctx.fillRect(wx,wy,5,7);
   }
   if(rand>.38){ctx.fillStyle='#58665c';ctx.fillRect(rx+rw*.68,ry+rh*.27,Math.min(17,rw*.2),Math.min(15,rh*.18));ctx.fillStyle='#9eaa8f';ctx.fillRect(rx+rw*.72,ry+rh*.3,4,4)}
   if(rw>48&&rh>48){ctx.fillStyle='#b4ad94';ctx.fillRect(rx+rw*.18,ry+rh-12,rw*.64,5)}
  }
  // tiny curbside trees
  if(hash(gx,gy+9)>.45){tree(bx+10,by+bh*.34,.7);tree(bx+bw-11,by+bh*.68,.65)}
 }
 // Asphalt road grid with shoulders and medians
 for(let x=Math.floor(left/GRID)*GRID;x<=right;x+=GRID){
  ctx.fillStyle='#666c5f';ctx.fillRect(x-ROAD/2-5,top,ROAD+10,bottom-top);
  ctx.fillStyle='#333a39';ctx.fillRect(x-ROAD/2,top,ROAD,bottom-top);
  ctx.fillStyle='#414847';ctx.fillRect(x-ROAD/2+2,top,ROAD-4,bottom-top);
  ctx.strokeStyle='#c2b89155';ctx.lineWidth=1;ctx.setLineDash([12,13]);ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke();ctx.setLineDash([]);
 }
 for(let y=Math.floor(top/GRID)*GRID;y<=bottom;y+=GRID){
  ctx.fillStyle='#666c5f';ctx.fillRect(left,y-ROAD/2-5,right-left,ROAD+10);
  ctx.fillStyle='#333a39';ctx.fillRect(left,y-ROAD/2,right-left,ROAD);
  ctx.fillStyle='#414847';ctx.fillRect(left,y-ROAD/2+2,right-left,ROAD-4);
  ctx.strokeStyle='#c2b89155';ctx.lineWidth=1;ctx.setLineDash([12,13]);ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();ctx.setLineDash([]);
 }
 // a broad arterial, red bus-lane tint along eastern ORR
 const arterial=3200;
 if(arterial>left&&arterial<right){ctx.fillStyle='#5e5546';ctx.fillRect(arterial-36,top,72,bottom-top);ctx.fillStyle='#39403d';ctx.fillRect(arterial-29,top,58,bottom-top);ctx.strokeStyle='#c5aa6b77';ctx.setLineDash([17,14]);ctx.beginPath();ctx.moveTo(arterial,top);ctx.lineTo(arterial,bottom);ctx.stroke();ctx.setLineDash([])}
 // zebra crossings at intersections
 for(let x=Math.floor(left/GRID)*GRID;x<=right;x+=GRID)for(let y=Math.floor(top/GRID)*GRID;y<=bottom;y+=GRID){
  if(x+ROAD/2<left||x-ROAD/2>right||y+ROAD/2<top||y-ROAD/2>bottom)continue;
  ctx.fillStyle='#c2c3ad99';for(let i=-3;i<=3;i++){ctx.fillRect(x+i*7,y-ROAD/2-10,4,9);ctx.fillRect(x+i*7,y+ROAD/2+1,4,9);ctx.fillRect(x-ROAD/2-10,y+i*7,9,4);ctx.fillRect(x+ROAD/2+1,y+i*7,9,4)}
  // signal heads
  ctx.fillStyle='#202724';for(const [sx,sy] of [[-1,-1],[1,1]]){ctx.fillRect(x+sx*38-3,y+sy*38-3,6,6);ctx.fillStyle=(Math.floor(time/2)%2===0)?'#e0ad5a':'#5a4430';ctx.fillRect(x+sx*38-1,y+sy*38-1,3,3);ctx.fillStyle='#202724'}
 }
}
function drawPark(x,y,w,h,formal=false){
 ctx.fillStyle=formal?'#5c7552':'#4e7051';ctx.fillRect(x,y,w,h);
 ctx.fillStyle='#85916e';ctx.fillRect(x+5,y+5,w-10,h-10);
 // walking paths cross in a broad garden geometry
 ctx.strokeStyle='#c2b893';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(x+8,y+h*.52);ctx.lineTo(x+w-8,y+h*.48);ctx.moveTo(x+w*.48,y+8);ctx.lineTo(x+w*.53,y+h-8);ctx.stroke();
 ctx.strokeStyle='#d3c7a6';ctx.lineWidth=2;ctx.stroke();
 for(let i=0;i<18;i++){let tx=x+13+hash(i,x)* (w-26),ty=y+13+hash(y,i)* (h-26);tree(tx,ty,.75+hash(i+8,y)*.5)}
 if(formal){ctx.fillStyle='#d5c7a0';ctx.beginPath();ctx.arc(x+w/2,y+h/2,19,0,TAU);ctx.fill();ctx.fillStyle='#759173';ctx.beginPath();ctx.arc(x+w/2,y+h/2,12,0,TAU);ctx.fill()}
 ctx.fillStyle='#32463a';ctx.font='700 8px system-ui';ctx.textAlign='center';ctx.fillText(formal?'LALBAGH BOTANICAL GARDEN':'CUBBON PARK',x+w/2,y+14)
}
function drawLandmark(l,x,y,w,h){
 ctx.fillStyle='#b8ad8e';ctx.fillRect(x,y,w,h);
 if(l.type==='airport'){
  ctx.fillStyle='#5e6e66';ctx.fillRect(x+7,y+10,w-14,h-20);ctx.fillStyle='#aec3b4';ctx.fillRect(x+12,y+h*.28,w-24,h*.40);ctx.fillStyle='#52635b';ctx.fillRect(x+12,y+h*.68,w-24,h*.17);
  for(let i=0;i<9;i++){ctx.fillStyle='#d2c49f';ctx.fillRect(x+20+i*(w-40)/9,y+h*.35,5,h*.21)}
  ctx.fillStyle='#34423c';ctx.font='700 8px system-ui';ctx.textAlign='center';ctx.fillText('KEMPEGOWDA INTERNATIONAL',x+w/2,y+18);
 }else if(l.type==='civic'||l.type==='palace'){
  ctx.fillStyle=l.type==='civic'?'#d1b987':'#b29668';ctx.fillRect(x+w*.10,y+h*.29,w*.8,h*.59);
  ctx.fillStyle='#ede0bf';ctx.fillRect(x+w*.07,y+h*.24,w*.86,h*.1);
  for(let i=0;i<7;i++){let px=x+w*(.15+i*.115);ctx.fillStyle='#eee2c3';ctx.fillRect(px,y+h*.37,w*.055,h*.48);ctx.fillStyle='#806f53';ctx.fillRect(px+w*.018,y+h*.42,w*.019,h*.43)}
  ctx.fillStyle='#70583d';ctx.beginPath();ctx.moveTo(x+w*.08,y+h*.27);ctx.lineTo(x+w*.5,y+h*.08);ctx.lineTo(x+w*.92,y+h*.27);ctx.closePath();ctx.fill();
  ctx.fillStyle='#e3d8b8';ctx.fillRect(x+w*.45,y+h*.08,w*.1,h*.2);ctx.fillStyle='#776747';ctx.fillRect(x+w*.48,y+h*.12,w*.04,h*.1);
 }else if(l.type==='station'){
  ctx.fillStyle='#8c7560';ctx.fillRect(x+10,y+13,w-20,h-25);ctx.fillStyle='#c2ac82';ctx.fillRect(x+10,y+10,w-20,13);ctx.fillStyle='#374741';ctx.fillRect(x+16,y+29,w-32,h-45);
  for(let i=0;i<6;i++){ctx.fillStyle='#abb5a0';ctx.fillRect(x+19+i*(w-40)/6,y+34,8,h-58)}
 }else if(l.type==='market'){
  for(let i=0;i<4;i++){ctx.fillStyle=['#a85742','#c5a255','#758d70','#e0d1a8'][i];ctx.fillRect(x+12+i*w*.22,y+17,w*.19,h-32);ctx.fillStyle='#5d5547';ctx.fillRect(x+12+i*w*.22,y+17,w*.19,7)}
 }else if(l.type==='junction'){
  ctx.fillStyle='#383f3d';ctx.fillRect(x+5,y+h*.4,w-10,h*.25);ctx.fillRect(x+w*.4,y+5,w*.22,h-10);ctx.fillStyle='#d1b878';ctx.fillRect(x+w*.25,y+9,w*.5,7);ctx.fillRect(x+w*.25,y+h-16,w*.5,7);
 }else {ctx.fillStyle='#677e61';ctx.fillRect(x+8,y+8,w-16,h-16)}
 ctx.fillStyle='#1f2c26';ctx.font='700 7px system-ui';ctx.textAlign='center';ctx.fillText(l.label,x+w/2,y+h-5)
}
function createTraffic(){
 const types=['sedan','auto','bike','bus','delivery','truck','police','scooter','ksrtc'];const colors=['#d9d2b9','#9c463c','#e9c351','#657d71','#d8ddd1','#b38452','#e8e5d7','#60899a','#d7d0bc'];const arr=[];
 for(let i=0;i<42;i++){
  const vertical=hash(i,8)>.52,gx=Math.floor(hash(i,1)*13+1)*GRID,gy=Math.floor(hash(i,3)*13+1)*GRID;
  const dir=vertical?(hash(i,5)>.5?0:2):(hash(i,5)>.5?1:3),lane=dir===0||dir===1?9:-9;
  let x=vertical?gx+lane:gx+hash(i,4)*230-115,y=vertical?gy+hash(i,7)*240-120:gy+lane;
  const type=types[i%types.length];arr.push({x,y,dir,type,color:colors[i%colors.length],speed:type==='bus'?26+hash(i,9)*12:39+hash(i,9)*27,base:type==='bus'?26+hash(i,9)*12:39+hash(i,9)*27,phase:hash(i,2)*5,blink:0});
 }
 return arr
}
const traffic=createTraffic();
function wrapWorld(v){if(v<80)return WORLD-100;if(v>WORLD-80)return 100;return v}
function updateTraffic(dt){
 for(const c of traffic){
  c.blink-=dt;let a=c.dir*Math.PI/2;
  // Ease off for a red crossing light and slower lead traffic
  let desired=c.base;const nx=c.x+Math.sin(a)*58,ny=c.y-Math.cos(a)*58;
  const ix=Math.round(nx/GRID),iy=Math.round(ny/GRID),atSignal=Math.abs(nx-ix*GRID)<15&&Math.abs(ny-iy*GRID)<15;
  if(atSignal&&Math.floor(time/5+c.phase)%2===0)desired=0;
  for(const other of traffic){if(other===c)continue;if(Math.abs(other.x-c.x)<22&&Math.abs(other.y-c.y)<40&&Math.sin(a)*(other.x-c.x)-Math.cos(a)*(other.y-c.y)>0&&Math.abs(Math.sin(a)*(other.x-c.x)-Math.cos(a)*(other.y-c.y))<44)desired=Math.min(desired,Math.max(0,other.speed-10))}
  if(Math.abs(player.x-c.x)<24&&Math.abs(player.y-c.y)<42)desired=Math.min(desired,Math.max(0,Math.abs(player.v)*3.6-14));
  c.speed=mix(c.speed,desired,dt*1.8);c.x+=Math.sin(a)*c.speed*dt;c.y-=Math.cos(a)*c.speed*dt;
  // Choose a safe branch at street corners, obeying the flow of traffic
  const gx=Math.round(c.x/GRID)*GRID,gy=Math.round(c.y/GRID)*GRID;
  const atCorner=Math.abs(c.x-gx)<4&&Math.abs(c.y-gy)<4;
  if(atCorner&&c.blink<=0&&hash(Math.floor(time*2+c.phase),c.dir)>.965){c.dir=(c.dir+(hash(c.phase,time)>.48?1:3))%4;c.blink=2.2}
  if(c.x<70||c.x>WORLD-70||c.y<70||c.y>WORLD-70){c.dir=(c.dir+2)%4}
 }
}
function drawCar(x,y,a,type,color,playerCar=false){
 ctx.save();ctx.translate(x,y);ctx.rotate(a);
 const dims={bus:[51,20],ksrtc:[54,20],truck:[47,21],auto:[25,15],bike:[24,10],scooter:[22,9],sedan:[34,16],police:[35,17],delivery:[37,18],ambulance:[39,18]}[type]||[34,16],len=dims[0],wid=dims[1];
 // shadow and sculpted body
 ctx.fillStyle='#080d0c77';ctx.beginPath();ctx.roundRect(-wid/2+2,-len/2+4,wid,len,5);ctx.fill();
 ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(-wid/2,-len/2,wid,len,type==='auto'?4:5);ctx.fill();
 ctx.fillStyle=playerCar?'#d8e6d9':'#202f32';ctx.beginPath();ctx.roundRect(-wid*.36,-len*.24,wid*.72,len*.42,3);ctx.fill();
 ctx.fillStyle='#91b6b2';ctx.globalAlpha=.72;ctx.fillRect(-wid*.31,-len*.19,wid*.62,len*.14);ctx.globalAlpha=1;
 ctx.fillStyle='#364347';ctx.fillRect(-wid*.38,len*.19,wid*.76,len*.12);
 ctx.fillStyle='#f5e1a3';ctx.fillRect(-wid*.36,-len*.49,wid*.23,2.4);ctx.fillRect(wid*.13,-len*.49,wid*.23,2.4);
 ctx.fillStyle='#e65d42';ctx.fillRect(-wid*.36,len*.44,wid*.23,2.4);ctx.fillRect(wid*.13,len*.44,wid*.23,2.4);
 // side mirrors, wheels and roof highlights
 ctx.fillStyle='#171b1a';ctx.fillRect(-wid/2-2,-len*.29,3,5);ctx.fillRect(wid/2-1,-len*.29,3,5);ctx.fillRect(-wid/2-1,len*.26,3,5);ctx.fillRect(wid/2-1,len*.26,3,5);
 if(type==='auto'){ctx.fillStyle='#d5bc4f';ctx.fillRect(-wid/2+1,-len*.2,wid-2,len*.46);ctx.fillStyle='#2d3028';ctx.fillRect(-wid*.32,-len*.26,wid*.64,3)}
 if(type==='bus'||type==='ksrtc'){ctx.fillStyle='#385057';for(let i=0;i<4;i++)ctx.fillRect(-wid*.40,-len*.34+i*len*.17,wid*.8,4);ctx.fillStyle='#e9cf58';ctx.fillRect(-wid*.49,-len*.3,2,6)}
 if(type==='police'){ctx.fillStyle='#fb443e';ctx.fillRect(-4,-len*.02,4,3);ctx.fillStyle='#4786ee';ctx.fillRect(1,-len*.02,4,3)}
 if(type==='bike'||type==='scooter'){ctx.fillStyle='#101615';ctx.beginPath();ctx.arc(0,-len*.31,2,0,TAU);ctx.arc(0,len*.31,2,0,TAU);ctx.fill();ctx.fillStyle='#ba9c76';ctx.beginPath();ctx.arc(0,0,3.2,0,TAU);ctx.fill()}
 if(playerCar){ctx.fillStyle='#eff2ce';ctx.fillRect(-wid*.17,-len*.42,wid*.34,2);ctx.strokeStyle='#eaf3c6aa';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,-len*.62);ctx.lineTo(0,-len*.49);ctx.stroke()}
 ctx.restore()
}
function roadAt(x,y){const dx=Math.abs(x-Math.round(x/GRID)*GRID),dy=Math.abs(y-Math.round(y/GRID)*GRID);return dx<ROAD*.48||dy<ROAD*.48}
function say(text){const el=document.getElementById('toast');el.textContent=text;el.classList.add('show');toastTimer=3.2}
function resetCar(){player.x=1600;player.y=1880;player.a=0;player.v=0;player.steer=0;player.health=100;say('Back on the road. Take it easy out there.')}
function updatePlayer(dt){
 collisionCooldown=Math.max(0,collisionCooldown-dt);
 const throttle=held.w?1:0,brake=held.s?1:0,turn=(held.d?1:0)-(held.a?1:0);player.hand=held.space;
 const max=player.manual?[40,63,89,116,143][clamp(player.gear,0,4)]:143;
 if(throttle){let torque=player.manual&&player.gear>2?.9:1;player.v+=32*torque*dt}
 if(brake){if(player.v>0)player.v=Math.max(0,player.v-63*dt);else player.v=Math.max(-27,player.v-23*dt)}
 if(!throttle&&!brake)player.v*=Math.pow(player.hand?.91:.985,dt*60);
 if(player.hand)player.v*=Math.pow(.972,dt*60);
 player.v=clamp(player.v,-27,max/3.6);if(player.v>max/3.6)player.v=max/3.6;
 const steerSmooth=1-Math.exp(-dt*5);player.steer=mix(player.steer,turn,steerSmooth);
 const steeringFactor=clamp(Math.abs(player.v)/11,.18,1);player.a+=player.steer*steeringFactor*(player.v<0?-1:1)*1.62*dt;
 const nx=player.x+Math.sin(player.a)*player.v*dt,ny=player.y-Math.cos(player.a)*player.v*dt;
 if(nx<40||nx>WORLD-40||ny<40||ny>WORLD-40){player.v*=-.23;player.health=Math.max(0,player.health-4);say('City limits. Turn around.')}else if(!roadAt(nx,ny)&&Math.abs(player.v)>7){player.v*=Math.pow(.90,dt*60);player.health=Math.max(0,player.health-.002)}else{player.x=nx;player.y=ny}
 if(collisionCooldown===0)for(const c of traffic){if(dist(player.x,player.y,c.x,c.y)<22){player.v*=-.35;player.health=Math.max(0,player.health-6);wallet=Math.max(0,wallet-40);collisionCooldown=1.15;say('Collision · ₹40 repair contribution');player.x-=Math.sin(player.a)*16;player.y+=Math.cos(player.a)*16;break}}
 player.fuel=Math.max(0,player.fuel-Math.abs(player.v)*dt*.0007);if(player.fuel<=0)player.v*=.96;
 if(player.health<=0){player.health=100;wallet=Math.max(0,wallet-350);resetCar();say('Insurance tow · ₹350 deductible')}
 if(missionStage===0&&dist(player.x,player.y,missionStart.x,missionStart.y)<45){missionStage=1;document.getElementById('missionTitle').textContent='The parcel is onboard';document.getElementById('missionText').textContent='Cut across town to Indiranagar. Keep the delivery in one piece.';say('Parcel collected · Indiranagar is marked on your map.')}
 if(missionStage===1&&dist(player.x,player.y,missionEnd.x,missionEnd.y)<52){missionStage=2;wallet+=1800;document.getElementById('missionTitle').textContent='Delivered. Nice work.';document.getElementById('missionText').textContent='₹1,800 added. City work never sleeps — take another drive.';document.getElementById('objective').textContent='SHIFT COMPLETE · +₹1,800';say('Shift complete · ₹1,800 earned');}
 if(missionStage===2&&keys.has('e')&&dist(player.x,player.y,missionStart.x,missionStart.y)<75){missionStage=0;document.getElementById('missionTitle').textContent='A run across town';document.getElementById('missionText').textContent='Pick up the parcel near Cubbon Park. Get it to Indiranagar before the rain gets heavier.';document.getElementById('objective').textContent='PARCEL · 1.8 KM';say('New delivery posted. Go get it.')}
}
function target(){return missionStage===0?missionStart:missionStage===1?missionEnd:null}
function drawMarker(p,color,label){if(!p)return;const sx=p.x,sy=p.y;ctx.save();ctx.translate(sx,sy);const pulse=1+Math.sin(time*4)*.13;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.globalAlpha=.85;ctx.beginPath();ctx.arc(0,0,18*pulse,0,TAU);ctx.stroke();ctx.globalAlpha=.2;ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,14*pulse,0,TAU);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle='#f8eed3';ctx.font='800 9px system-ui';ctx.textAlign='center';ctx.fillText(label,0,-25);ctx.restore()}
function drawRain(){
 if(rain<.05)return;ctx.save();ctx.strokeStyle=`rgba(190,213,218,${.16*rain})`;ctx.lineWidth=1;
 for(let i=0;i<95*rain;i++){const x=(hash(i,Math.floor(time*8))*W+time*80)%W,y=(hash(i+6,Math.floor(time*7))*H+time*250)%H;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-3,y+10);ctx.stroke()}ctx.restore()
}
function renderMap(){
 const w=mini.width,h=mini.height,scale=.075;mx.clearRect(0,0,w,h);mx.fillStyle='#18221d';mx.fillRect(0,0,w,h);
 const ox=w/2-player.x*scale,oy=h/2-player.y*scale;
 mx.strokeStyle='#4e5e51';mx.lineWidth=ROAD*scale;for(let n=0;n<=WORLD;n+=GRID){mx.beginPath();mx.moveTo(ox+n*scale,0);mx.lineTo(ox+n*scale,h);mx.stroke();mx.beginPath();mx.moveTo(0,oy+n*scale);mx.lineTo(w,oy+n*scale);mx.stroke()}
 mx.strokeStyle='#c2b36a';mx.lineWidth=6;mx.beginPath();mx.moveTo(ox+3200*scale,0);mx.lineTo(ox+3200*scale,h);mx.stroke();
 for(const lm of landmarks){mx.fillStyle=lm.type==='park'||lm.type==='garden'?'#81bd7c':'#d7c698';mx.beginPath();mx.arc(ox+lm.x*scale,oy+lm.y*scale,2.1,0,TAU);mx.fill()}
 const t=target();if(t){mx.fillStyle='#ffbd68';mx.beginPath();mx.arc(ox+t.x*scale,oy+t.y*scale,4,0,TAU);mx.fill()}
 for(const c of traffic)if(dist(player.x,player.y,c.x,c.y)<700){mx.fillStyle='#e8eee1';mx.fillRect(ox+c.x*scale-1,oy+c.y*scale-1,2,2)}
 mx.save();mx.translate(w/2,h/2);mx.rotate(player.a);mx.fillStyle='#e7e9c2';mx.beginPath();mx.moveTo(0,-7);mx.lineTo(4,5);mx.lineTo(0,3);mx.lineTo(-4,5);mx.closePath();mx.fill();mx.restore();
}
function drawCockpit(){
 if(!player.cockpit)return;
 const g=ctx.createLinearGradient(0,H*.76,0,H);g.addColorStop(0,'#1c2829dd');g.addColorStop(.24,'#101819f2');g.addColorStop(1,'#080e10');ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,H*.82);ctx.lineTo(W*.24,H*.75);ctx.lineTo(W*.76,H*.75);ctx.lineTo(W,H*.82);ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.fill();
 ctx.fillStyle='#354449';ctx.fillRect(W*.48,H*.755,W*.04,H*.09);ctx.fillStyle='#adc9c6';ctx.fillRect(W*.485,H*.77,W*.03,H*.013);
 // wheel and minimal instrument cluster
 ctx.strokeStyle='#11191a';ctx.lineWidth=13;ctx.beginPath();ctx.arc(W*.5,H*.91,Math.min(W,H)*.095,Math.PI*1.08,Math.PI*1.92);ctx.stroke();ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(W*.5,H*.91);ctx.lineTo(W*.5,H*.84);ctx.moveTo(W*.5,H*.91);ctx.lineTo(W*.45,H*.96);ctx.moveTo(W*.5,H*.91);ctx.lineTo(W*.55,H*.96);ctx.stroke();
 ctx.fillStyle='#a5d6b3';ctx.font='700 9px system-ui';ctx.textAlign='center';ctx.fillText('CITY OF DREAMS  ·  COCKPIT',W/2,H*.989);
 const vignette=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.28,W/2,H/2,Math.max(W,H)*.68);vignette.addColorStop(0,'transparent');vignette.addColorStop(1,'#050a0b88');ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H)
}
function render(){
 const zoom=player.cockpit?1.12:1;const look=Math.min(105,Math.abs(player.v)*3.1),tx=player.x+Math.sin(player.a)*look,ty=player.y-Math.cos(player.a)*look;
 camera.x=mix(camera.x,tx,.085);camera.y=mix(camera.y,ty,.085);
 ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,W,H);ctx.save();ctx.translate(W/2-camera.x*zoom,H/2-camera.y*zoom);ctx.scale(zoom,zoom);
 drawGround(camera.x,camera.y);
 // nearby landmark glows and readable street plaques
 for(const lm of landmarks)if(dist(camera.x,camera.y,lm.x,lm.y)<420){ctx.fillStyle='#e3d2a8';ctx.font='700 9px system-ui';ctx.textAlign='center';ctx.fillText(lm.label,lm.x,lm.y+lm.h/2+17)}
 const t=target();if(t)drawMarker(t,'#f3bf6b',missionStage===0?'PARCEL':'DELIVERY');
 for(const c of traffic){if(dist(camera.x,camera.y,c.x,c.y)<Math.max(W,H)*.8){drawCar(c.x,c.y,c.dir*Math.PI/2,c.type,c.color)}}
 if(!player.cockpit)drawCar(player.x,player.y,player.a,'sedan','#b85c46',true);
 // headlamp pools and tiny wet-road reflections at night
 if(clock>19.1||clock<5.4){ctx.save();ctx.globalCompositeOperation='screen';for(const c of traffic){if(dist(camera.x,camera.y,c.x,c.y)<360){ctx.fillStyle='#e9dcaa16';ctx.beginPath();ctx.ellipse(c.x+Math.sin(c.dir*Math.PI/2)*28,c.y-Math.cos(c.dir*Math.PI/2)*28,13,22,c.dir*Math.PI/2,0,TAU);ctx.fill()}}ctx.restore()}
 ctx.restore();
 // warm sunset, rainy air, edge shade
 if(clock>17.8&&clock<19.2){ctx.fillStyle=`rgba(170,105,58,${.025+Math.sin(clock)*.012})`;ctx.fillRect(0,0,W,H)}
 if(rain>.1){ctx.fillStyle=`rgba(123,153,161,${rain*.035})`;ctx.fillRect(0,0,W,H)}drawRain();drawCockpit();
 const kmh=Math.round(Math.abs(player.v)*3.6);document.getElementById('speed').textContent=kmh;document.getElementById('gear').textContent=player.manual?(player.v<0?'R':player.gear):'D';document.getElementById('fuel').textContent=`FUEL ${Math.round(player.fuel)}%`;document.getElementById('wallet').textContent=`₹ ${wallet.toLocaleString('en-IN')}`;document.getElementById('condition').textContent=player.health<50?'VEHICLE DAMAGED':rain>.6?'HEAVY RAIN':'LIGHT RAIN';document.getElementById('mapDistrict').textContent=districtAt(player.x,player.y).replace(' BENGALURU','');
 const t2=target();if(t2){const km=(dist(player.x,player.y,t2.x,t2.y)/1000).toFixed(1);document.getElementById('objective').textContent=`${missionStage===0?'PARCEL':'DELIVERY'} · ${km} KM`}
 renderMap();
 const h=Math.floor(clock),m=Math.floor((clock-h)*60);document.querySelector('.eyebrow').textContent=`OPEN CITY • ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
 if(toastTimer>0){toastTimer-=1/60;if(toastTimer<=0)document.getElementById('toast').classList.remove('show')}
}
let audio=null;function horn(){try{audio??=new AudioContext();const now=audio.currentTime;for(const [freq,vol] of [[420,.14],[530,.10]]){const o=audio.createOscillator(),g=audio.createGain();o.type='sawtooth';o.frequency.value=freq;g.gain.setValueAtTime(vol,now);g.gain.exponentialRampToValueAtTime(.001,now+.42);o.connect(g);g.connect(audio.destination);o.start(now);o.stop(now+.43)}}catch{}}
function setKey(key,on){const k=key.toLowerCase();if(k==='w'||k==='arrowup')held.w=on;if(k==='s'||k==='arrowdown')held.s=on;if(k==='a'||k==='arrowleft')held.a=on;if(k==='d'||k==='arrowright')held.d=on;if(k===' '||k==='space')held.space=on;if(on)keys.add(k);else keys.delete(k)}
addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();setKey(k,true);if(e.repeat)return;if(k==='h')horn();if(k==='c'){player.cockpit=!player.cockpit;say(player.cockpit?'Cockpit view · C to return':'Chase camera')}if(k==='m'){player.manual=!player.manual;player.gear=1;say(player.manual?'Manual gearbox · Z/X shift gears':'Automatic transmission')}if(k==='z'&&player.manual)player.gear=Math.min(4,player.gear+1);if(k==='x'&&player.manual)player.gear=Math.max(0,player.gear-1);if(k==='r')resetCar();if(k==='e'&&missionStage===2&&dist(player.x,player.y,missionStart.x,missionStart.y)<75){missionStage=0;document.getElementById('missionTitle').textContent='A run across town';document.getElementById('missionText').textContent='Pick up the parcel near Cubbon Park. Get it to Indiranagar before the rain gets heavier.';document.getElementById('objective').textContent='PARCEL · 1.8 KM';say('New delivery posted. Go get it.')}});
addEventListener('keyup',e=>setKey(e.key,false));addEventListener('blur',()=>{held={w:false,a:false,s:false,d:false,space:false};keys.clear()});
for(const button of document.querySelectorAll('.mobile-controls button')){const k=button.dataset.key;button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);setKey(k,true);if(k==='h')horn()});for(const ev of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(ev,e=>{e.preventDefault();setKey(k,false)})}
let last=performance.now();function frame(now){const dt=Math.min(.04,(now-last)/1000);last=now;time+=dt;clock=(clock+dt*.006)%24;rain=.38+.2*Math.sin(time*.021);updateTraffic(dt);updatePlayer(dt);render();requestAnimationFrame(frame)}
requestAnimationFrame(frame);
})();
