(() => {
  "use strict";
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const $ = id => document.getElementById(id);
  const keys = Object.create(null);

  const state = {
    running:false, paused:false, level:1, time:90, sorted:0, target:6,
    power:0, carried:0, spin:0, message:"Collect ore and load the centrifuge.",
    last:0, accumulator:0, player:{x:105,y:300,r:13,speed:205},
    ores:[], particles:[], trail:[], shadow:{x:105,y:300,active:false,trailIndex:0},
    drum:{x:480,y:300,r:74}, collectors:[], obstacles:[], spawnCount:0
  };

  function setLevel(level) {
    state.level = level;
    state.time = level === 1 ? 90 : 75;
    state.sorted = 0; state.target = level === 1 ? 6 : 10;
    state.power = 0; state.carried = 0; state.spin = 0;
    state.player = {x:105,y:300,r:13,speed:205};
    state.trail = []; state.shadow = {x:105,y:300,active:false,trailIndex:0};
    state.ores = []; state.particles = []; state.spawnCount = 0;
    state.obstacles = level === 1
      ? [{x:280,y:155,w:34,h:90},{x:280,y:355,w:34,h:90}]
      : [{x:255,y:90,w:32,h:130},{x:255,y:380,w:32,h:130},{x:650,y:80,w:30,h:145},{x:650,y:375,w:30,h:145},{x:455,y:70,w:28,h:80},{x:455,y:450,w:28,h:80}];
    state.collectors = level === 1
      ? [{x:480,y:300,r:112,type:"amber"},{x:480,y:300,r:137,type:"teal"}]
      : [{x:480,y:300,r:112,type:"amber"},{x:480,y:300,r:137,type:"teal"},{x:755,y:300,r:62,type:"amber"},{x:755,y:300,r:85,type:"teal"}];
    for(let i=0;i<(level===1?8:14);i++) spawnOre();
    $("levelLabel").textContent = level===1 ? "LEVEL 1 · TRAINING" : "LEVEL 2 · SPLIT-LANE";
    $("overlay").classList.add("hidden");
    state.running = true; state.paused = false;
    $("pauseBtn").textContent = "PAUSE";
    state.message = level===1 ? "Find the glowing ore chunks." : "Two collector stations. Watch the shadow.";
    updateHud();
  }

  function spawnOre() {
    let x,y,tries=0;
    do { x=55+Math.random()*850; y=55+Math.random()*490; tries++; }
    while(tries<50 && (Math.hypot(x-state.drum.x,y-state.drum.y)<155 || state.obstacles.some(o=>x>o.x-20&&x<o.x+o.w+20&&y>o.y-20&&y<o.y+o.h+20)));
    state.ores.push({x,y,r:9,kind:Math.random()<.5?"amber":"teal",taken:false,phase:Math.random()*6.28});
  }

  function near(a,b,d) { return Math.hypot(a.x-b.x,a.y-b.y)<d; }
  function circleRect(cx,cy,r,o) {
    const nx=Math.max(o.x,Math.min(cx,o.x+o.w)), ny=Math.max(o.y,Math.min(cy,o.y+o.h));
    return (cx-nx)**2+(cy-ny)**2<r*r;
  }

  function movePlayer(dt) {
    const p=state.player;
    let dx=0,dy=0;
    if(keys.ArrowLeft||keys.a||keys.A)dx--;
    if(keys.ArrowRight||keys.d||keys.D)dx++;
    if(keys.ArrowUp||keys.w||keys.W)dy--;
    if(keys.ArrowDown||keys.s||keys.S)dy++;
    const len=Math.hypot(dx,dy)||1;
    const nx=Math.max(p.r,Math.min(W-p.r,p.x+dx/len*p.speed*dt));
    const ny=Math.max(p.r,Math.min(H-p.r,p.y+dy/len*p.speed*dt));
    let blocked=state.obstacles.some(o=>circleRect(nx,ny,p.r,o));
    if(!blocked){p.x=nx;p.y=ny;}
    if(dx||dy){
      state.trail.push({x:p.x,y:p.y,t:performance.now()});
      if(state.trail.length>500)state.trail.shift();
    }
  }

  function interact() {
    const p=state.player;
    if(state.carried>0 && near(p,state.drum,115)) {
      state.message="Ore loaded. Hold SPACE to spin the density drum.";
      state.loaded=true; return;
    }
    if(state.carried===0) {
      const ore=state.ores.find(o=>!o.taken&&near(p,o,25));
      if(ore){ore.taken=true;state.carried=1;state.loaded=false;state.message="Ore collected. Take it to the centrifuge.";return;}
    }
    if(state.carried>0 && state.loaded && near(p,state.drum,115)) {
      state.message="Keep the drum spinning to separate the ore.";
    }
  }

  function spin(dt) {
    if(keys[" "] && state.carried>0 && near(state.player,state.drum,120)) {
      state.power=Math.min(100,state.power+dt*42);
      state.spin+=dt*8;
      if(state.power>=100) {
        const lane=state.level===2 && state.sorted%2===1 ? 1:0;
        const target=state.level===2 && lane===1 ? {x:755,y:300}:state.drum;
        const kind=(state.sorted%2===0)?"amber":"teal";
        burst(target.x,target.y,kind);
        state.sorted++;state.carried=0;state.loaded=false;state.power=0;
        state.message=kind.toUpperCase()+" ore separated into the outer collector ring!";
        if(state.ores.filter(o=>!o.taken).length<5)spawnOre();
        if(state.sorted>=state.target) finish(true);
      }
    } else if(!keys[" "]) state.power=Math.max(0,state.power-dt*12);
  }

  function burst(x,y,kind) {
    for(let i=0;i<22;i++){
      const a=Math.random()*Math.PI*2, s=40+Math.random()*160;
      state.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.65,max:.65,color:kind==="amber"?"#ffad5d":"#64eee0"});
    }
  }

  function updateShadow(now) {
    const cutoff=now-3000;
    const old=state.trail.find(t=>t.t>=cutoff);
    if(old){
      state.shadow.active=true;
      state.shadow.x=old.x;state.shadow.y=old.y;
      if(Math.hypot(state.player.x-old.x,state.player.y-old.y)<24){
        state.message="The shadow caught up! Keep moving to break away.";
        state.time=Math.max(0,state.time-.7);
      }
    } else state.shadow.active=false;
  }

  function update(dt,now) {
    if(!state.running||state.paused)return;
    state.time-=dt;
    movePlayer(dt);spin(dt);updateShadow(now);
    state.ores.forEach(o=>o.phase+=dt*2);
    state.particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;p.vx*=.97;p.vy*=.97;});
    state.particles=state.particles.filter(p=>p.life>0);
    if(state.time<=0)finish(false);
    updateHud();
  }

  function finish(win) {
    state.running=false;
    $("overlay").classList.remove("hidden");
    $("overlayTitle").textContent=win?"Quarry mastered!":"Time is up!";
    $("overlayText").textContent=win
      ? `You separated ${state.sorted} ore loads. ${state.level===1?"Try Level 2 for split lanes and a faster shadow.":"You completed both collector challenges!"}`
      : `You separated ${state.sorted} of ${state.target} loads. Restart the level and keep the drum moving.`;
    $("startBtn").textContent=win&&state.level===1?"START LEVEL 2":"PLAY AGAIN";
    $("startBtn").onclick=()=>setLevel(win&&state.level===1?2:state.level);
  }

  function updateHud() {
    $("sorted").textContent=`${state.sorted} / ${state.target}`;
    $("timer").textContent=Math.max(0,Math.ceil(state.time));
    $("power").textContent=`${Math.round(state.power)}%`;
    $("shadowStatus").textContent=state.shadow.active?"TRAILING":"DORMANT";
    $("tip").textContent=state.message;
  }

  function drawBackground() {
    const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,"#26323a");g.addColorStop(.5,"#17232b");g.addColorStop(1,"#101820");
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.strokeStyle="#91a6a322";ctx.lineWidth=1;
    for(let x=0;x<W;x+=48){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
    for(let y=0;y<H;y+=48){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
    // Glass shards and lava fissures
    for(let i=0;i<18;i++){
      const x=(i*173+35)%W,y=(i*97+42)%H;
      ctx.fillStyle=i%3===0?"#ff74401b":"#9be9e51a";
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+20,y-11);ctx.lineTo(x+33,y+13);ctx.lineTo(x+7,y+20);ctx.closePath();ctx.fill();
    }
    ctx.strokeStyle="#e56e4538";ctx.lineWidth=3;
    for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(i*210+30,0);ctx.lineTo(i*210+90,70);ctx.lineTo(i*210+55,140);ctx.stroke();}
  }

  function drawDrum() {
    const d=state.drum;
    ctx.save();ctx.translate(d.x,d.y);ctx.rotate(state.spin);
    ctx.fillStyle="#0c171e";ctx.beginPath();ctx.arc(0,0,82,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#8daeb0";ctx.lineWidth=8;ctx.beginPath();ctx.arc(0,0,75,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle="#ff9b5c";ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,57,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<8;i++){ctx.rotate(Math.PI/4);ctx.fillStyle="#47636a";ctx.fillRect(24,-5,28,10);}
    ctx.fillStyle="#b7d4d1";ctx.beginPath();ctx.arc(0,0,19,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#16252c";ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2);ctx.fill();
    ctx.restore();
    ctx.fillStyle="#c8e5df";ctx.font="bold 12px Rajdhani";ctx.textAlign="center";ctx.fillText("VITRIC CENTRIFUGE",d.x,d.y+101);
    if(state.carried){ctx.fillStyle="#ffb06b";ctx.fillText(state.loaded?"ORE LOADED":"ORE IN HAND",d.x,d.y+117);}
  }

  function drawCollectors() {
    state.collectors.forEach((c,i)=>{
      ctx.beginPath();ctx.arc(c.x,c.y,c.r,0,Math.PI*2);
      ctx.strokeStyle=c.type==="amber"?"#ffad5d":"#64e9df";ctx.lineWidth=i<2?3:2;ctx.setLineDash(i%2?[7,8]:[]);
      ctx.stroke();ctx.setLineDash([]);
    });
    if(state.level===2){ctx.fillStyle="#d9f3ed";ctx.font="bold 11px Rajdhani";ctx.textAlign="center";ctx.fillText("SECONDARY RING",755,205);}
  }

  function draw() {
    drawBackground();drawCollectors();drawDrum();
    state.obstacles.forEach(o=>{ctx.fillStyle="#50616a";ctx.fillRect(o.x,o.y,o.w,o.h);ctx.strokeStyle="#9bd8d2";ctx.lineWidth=2;ctx.strokeRect(o.x+4,o.y+4,o.w-8,o.h-8);});
    state.ores.forEach(o=>{if(o.taken)return;const pulse=Math.sin(o.phase)*2;
      ctx.save();ctx.translate(o.x,o.y);ctx.rotate(o.phase*.25);
      ctx.fillStyle=o.kind==="amber"?"#ffad5d":"#66eee1";ctx.shadowBlur=16;ctx.shadowColor=ctx.fillStyle;
      ctx.beginPath();ctx.moveTo(0,-11-pulse);ctx.lineTo(9,0);ctx.lineTo(2,11);ctx.lineTo(-9,5);ctx.lineTo(-7,-5);ctx.closePath();ctx.fill();ctx.restore();
    });
    state.particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,4,4);});ctx.globalAlpha=1;
    if(state.shadow.active){ctx.fillStyle="#bd8bff88";ctx.shadowBlur=22;ctx.shadowColor="#b78cff";ctx.beginPath();ctx.arc(state.shadow.x,state.shadow.y,15,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle="#e1caff";ctx.lineWidth=2;ctx.beginPath();ctx.arc(state.shadow.x,state.shadow.y,20,0,Math.PI*2);ctx.stroke();}
    const p=state.player;
    ctx.fillStyle="#eaf9f4";ctx.shadowBlur=15;ctx.shadowColor="#6df4e4";ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    ctx.fillStyle="#17323a";ctx.beginPath();ctx.arc(p.x+4,p.y-3,3,0,Math.PI*2);ctx.fill();
    if(state.carried){ctx.fillStyle="#ffb16b";ctx.beginPath();ctx.arc(p.x,p.y-22,7,0,Math.PI*2);ctx.fill();}
    // progress strip
    ctx.fillStyle="#0b141c";ctx.fillRect(15,15,180,9);ctx.fillStyle="#67e7dc";ctx.fillRect(15,15,180*state.power/100,9);
    ctx.strokeStyle="#8ba6a8";ctx.strokeRect(15,15,180,9);
    ctx.fillStyle="#d7e9e5";ctx.font="12px Rajdhani";ctx.textAlign="left";ctx.fillText("DRUM CHARGE",15,39);
    ctx.fillStyle="#d4e5e2";ctx.textAlign="right";ctx.fillText(state.paused?"PAUSED":state.message, W-18,25);
  }

  function loop(now) {
    const dt=Math.min(.035,(now-state.last)/1000||0);state.last=now;
    update(dt,now);draw();requestAnimationFrame(loop);
  }

  window.addEventListener("keydown",e=>{
    if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key))e.preventDefault();
    keys[e.key]=true;
    if(e.repeat)return;
    if(e.key.toLowerCase()==="e")interact();
    if(e.key==="1")setLevel(1);
    if(e.key==="2")setLevel(2);
    if(e.key==="Escape"||e.key.toLowerCase()==="p")togglePause();
  });
  window.addEventListener("keyup",e=>keys[e.key]=false);
  function togglePause(){if(!state.running)return;state.paused=!state.paused;$("pauseBtn").textContent=state.paused?"RESUME":"PAUSE";}
  $("pauseBtn").addEventListener("click",togglePause);
  $("restartBtn").addEventListener("click",()=>setLevel(state.level));
  $("startBtn").addEventListener("click",()=>setLevel(1));
  setLevel(1);state.running=false;$("overlay").classList.remove("hidden");
  requestAnimationFrame(loop);
})();