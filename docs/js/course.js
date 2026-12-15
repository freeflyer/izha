"use strict";

// An air-jet table between two parallel panes. Coordinates and velocities
// are in centimetres. Physics is independent of both the camera and the HUD.
const Course=(()=>{
 const sin=Math.sin,cos=Math.cos,PI=Math.PI,TAU=2*PI,max=Math.max,min=Math.min,
  hypot=Math.hypot, clamp=(x,a,b)=>max(a,min(b,x)), sq=x=>x*x;
 const X=26.3,Y=12.52, radius=1.075;
 const sets=[
  ['Перший імпульс','ЗАПУСК','Відрив','Дві дуги','Каскад','Лови сніданок!'],
  ['Сонячна карусель','ОРБІТА','Розкрутка','Подвійна вісь','Вентилятор','Велике колесо'],
  ['Кришталева злива','СУТІНКИ','Скляний міст','Калейдоскоп','Соти','Ікра на волі'],
  ['Струни полярного сяйва','ПОЛЯРНА НІЧ','Бас','Арпеджіо','Світлова хвиля','Акорд'],
  ['Космічний пінбол','НА НІЧНОМУ БОЦІ','Дует','Слалом','Водоспад','Виделка-акробат'],
  ['Серце світанку','СВІТАНОК','Спіраль','Резонанс','Корона','Наднова']
 ];
 function build(index){
  const act=index>>2,w=index%4;
  let nodes=[],hubs=[],rotors=[];
  function node(x,y,opts={}){
   const a={x,y,ox:x,oy:y,r:1.17,hp:1,style:act,tone:nodes.length%5,blink:0,
    vx:0,vy:0,phase:0,move:null,...opts};
   a.dur=a.hp;a.id=nodes.length;nodes.push(a);return a
  }
  function bumper(x,y,r,move=null){
   const a={x,y,ox:x,oy:y,r,vx:0,vy:0,style:8,solid:true,hp:1,move,blink:0};hubs.push(a);return a
  }
  function wheel(x,y,rad,num,speed,phase=0,opts={}){
   const ring={x,y,rad,num,speed,phase,nodes:[],...opts};
   rotors.push(ring);
   for(let i=0;i<num;i++){
    const phi=TAU*i/num+phase;
    const motion=(t,m)=>{
     const a=phi+t*speed;
     m.x=x+rad*cos(a);m.y=y+rad*sin(a)
    };
    const a=node(x+rad*cos(phi),y+rad*sin(phi),{r:opts.r||1.24,move:motion,rotor:ring,phase:phi,hp:opts.hp||1,tone:opts.tone??i%3});
    ring.nodes.push(a)
   }
   return ring
  }
  function line(x,y,n,sx,sy,opts={}){
   for(let i=0;i<n;i++)node(x+sx*i,y+sy*i,opts)
  }
  if(act===0){
   if(!w){
    node(10,2,{r:1.92,tone:0});
    for(const [x,y] of [[-11,5],[-16,-5],[0,-7],[16,-5],[1,7]])node(x,y,{r:1.42,delay:true})
   }
   if(w===1){
    for(let i=0;i<7;i++)for(let s of [-1,1])node((i-3)*6.3,s*(4.4+3.7*cos((i-3)*.84)),{r:1.36,tone:s===1?1:0});
    bumper(0,0,2)
   }
   if(w===2)for(let s of [-1,1]){
    for(let j=0;j<4;j++)for(let i=0;i<4-j;i++)node(s*(7+j*4.65),(i-1.5+j*.5)*5.06,{tone:j%3,r:1.27});
    bumper(0,6*s,1.67)
   }
   if(w===3){
    for(let i=0;i<20;i++){
     const t=i*TAU/20;
     node(21*cos(t),9.58*sin(t),{tone:i%2,hp:i%4===0?2:1,r:1.12})
    }
    line(-9,0,5,4.5,0,{tone:2,r:1.33})
   }
  }
  if(act===1){
   if(w===0)for(let s of [-1,1]){
    wheel(s*12,0,8.48,9,s*.252,0,{hp:1,r:1.41});bumper(12*s,0,2.27)
   }
   if(w===1){
    for(let i=-1;i<=1;i++){
     wheel(i*16,0,6.35,7,(i===0?-.379:.28),i,{r:1.21,tone:i+1});
     bumper(i*16,0,1.93)
    }
    for(let s of [-1,1])line(-16,s*9.72,5,8,0,{tone:3,r:1.08})
   }
   if(w===2){
    for(let s of [-1,1]){
     wheel(s*14.24,0,7.87,8,-s*.373,.1,{hp:2,r:1.24,tone:0});bumper(s*14.24,0,2.1)
    }
    line(0,-8.5,5,0,4.25,{r:1.12,tone:2})
   }
   if(w===3){
    wheel(0,0,10.25,13,.34,0,{r:1.11});wheel(0,0,5.73,7,-.394,0,{r:1.22,hp:2,tone:1});
    bumper(0,0,1.78);
    for(let s of [-1,1])wheel(18.74*s,0,4.83,6,-s*.47,0,{r:1.19,tone:2})
   }
  }
  if(act===2){
   for(let i=-5;i<=5;i++)for(let j=-2;j<=2;j++){
    if(w===0&&(Math.abs(j)>1||(!j&&Math.abs(i)<3)))continue;
    if(w===1&&(Math.abs(i)+Math.abs(j)*1.4>5.72||(!i&&!j)))continue;
    if(w===2&&(Math.abs(i)<2||Math.abs(i)===5&&Math.abs(j)>1))continue;
    if(w===3&&(i+j)%3===0)continue;
    const x=i*4.05,y=j*4.24+((i+4)&1)*1.88-.94;
    node(x,y,{r:1.62,tone:(i+j+9)%5,hp:(i*7+j+20)%5===0?2:1,move:w===3?(t,m)=>{m.y=y+sin(t*1.73+x*.22)*.98}:null})
   }
   if(w===2){bumper(0,-4.3,2);bumper(0,4.3,2)}
  }
  if(act===3){
   const n=[10,11,12,13][w];
   for(let i=0;i<n;i++)for(let s of [-1,1]){
    const x=(i-(n-1)*.5)*43/(n-1),phase=i*(.61+.12*w)+s*.72;
    const move=(t,m)=>{m.y=s*(6.86+sin(phase+t*(.76+w*.187))*2.97)};
    node(x,s*7,{r:1.317,move,phase,side:s,hp:w===0?1:w===3?2:i%2===0?2:1,tone:i%5})
   }
   if(w===0||w===2)line(-16,0,5,8,0,{r:1.145,tone:2});else for(let i=-1;i<=1;i++)bumper(i*12,0,1.57)
  }
  if(act===4){
   const count=[5,6,7,8][w];
   for(let j=0;j<5;j++)for(let i=0;i<count;i++){
     const dx=35/(count-1),y=-9.28+4.64*j,x=(i-(count-1)*.5)*dx;
     if(w===1&&i===2)continue;
     const move=(t,m)=>{m.x=x+sin(t*(.428+w*.108)+j*1.71)*5.24;m.y=y+.64*cos(t*1.51+i)};
     node(x,y,{move,r:1.16,hp:(j+i+w)%3===0||w===3?2:1,tone:(j+i)%4})
   }
   if(w===1)for(const s of [-1,1])bumper(0,s*4.71,1.58)
  }
  if(act===5){
   if(w===0){
    for(let s of [-1,1]){wheel(12*s,0,9.53,12,s*.245,0,{r:1.12,hp:2});wheel(12*s,0,4.72,6,-s*.36,0,{r:1.17});bumper(12*s,0,1.22)}
   }
   if(w===1){
    for(let j=-1;j<=1;j++){
     wheel(j*16,0,6.76,8,(j?.39:-.325),j,{r:1.31,hp:2,tone:j+1});bumper(j*16,0,2.37)
    }
    for(const s of [-1,1])line(-19,s*10.37,7,6.33,0,{r:.98})
   }
   if(w===2){
    for(let j=-4;j<=4;j++){
     for(let i=0;i<5;i++){
      if(!j&&i===2)continue;
      let x=j*5.1,y=(i-2)*4.33;
      const move=(t,m)=>{m.x=x+1.23*cos(t*1.28+y*.31);m.y=y+1.22*sin(t*1.28+x*.24)};
      node(x,y,{r:1.16,hp:(j+i)%2?1:2,move,tone:(i+Math.abs(j))%5})
     }
    }
   }
   if(w===3){
    wheel(0,0,10.28,16,-.41,0,{r:1.13,hp:2});
    wheel(0,0,5.95,9,.47,.2,{r:1.21,hp:2,tone:2});
    for(const s of [-1,1])wheel(18.55*s,0,5.24,7,s*.36,.3,{r:1.4,tone:1});
    node(0,0,{r:2.75,hp:5,crown:true,tone:0})
   }
  }
  const all=nodes.concat(hubs);
  let total=0;for(const a of nodes)total+=a.hp;
  for(const a of all)if(a.move)a.move(0,a);
  return {nodes,hubs,all,rotors,total,act,w,index}
 }
 function make(index,notify=()=>{},random=Math.random){
  const field=build(index),{nodes,hubs,all,act,w}=field;
  const balls=[];let attempts=0,pilot=0,t=0,cool=0,elapsed=0,idle=0,help=0,hitCount=0,hits=field.total,chain=0,last=-30,streak=0,auto=0,waiting=null;
  const speed=23.8+act*1.19+w*.71;
  const refill=[1.44,1.58,1.52,1.49,1.42,1.38][act];
  const nballs=act<4?1:act===4&&w<3?2:3;
  function spawn(i){
   let x=i===1?21:-21,y=i===2?8:-8;
   if(index===0){x=-10;y=-2}
   else{
    let best=-5;
    for(let j=0;j<70;j++){
     const px=(i===1?1:-1)*(6+random()*18),py=(i===2?1:-1)*(random()*20-6);
     if(Math.abs(py)>10.41)continue;
     let d=20;for(const m of all.concat(balls))d=min(d,hypot(m.x-px,m.y-py)-m.r);
     if(d>best){x=px;y=py;best=d}
    }
   }
   const angle=.12+random()*2.43;
   const b={x,y,vx:0,vy:0,r:radius,i,spin:random()*3-1.5,trail:[],free:false};
   if(b.free){b.vx=cos(angle)*speed*.71;b.vy=sin(angle)*speed*.71}
   balls.push(b);return b
  }
  for(let i=0;i<nballs;i++)spawn(i);
  const isLit=m=>m.hp>0&&(!m.delay||hitCount>0);
  function closest(x,y,dist=Infinity){
   let found=null;
   for(const m of nodes){
    if(!isLit(m))continue;
    const d=hypot(m.x-x,m.y-y)-m.r;
    if(d<dist){dist=d;found=m}
   }
   return found
  }
  function predict(b,x,y,m){
   let tx=m?m.x:x,ty=m?m.y:y;
   if(m?.move){
    const point={x:tx,y:ty};
    for(let f=0;f<4;f++){
     const arrival=max(0,(hypot(tx-b.x,ty-b.y)-b.r-m.r*.3)/speed);
     m.move(t+arrival,point);tx=point.x;ty=point.y
    }
   }
   const angle=Math.atan2(ty-b.y,tx-b.x);
   return {vx:cos(angle)*speed,vy:sin(angle)*speed,tx,ty}
  }
  function fire(b,x,y,m,assist=false){
   if(!b||!hits)return;
   const aim=predict(b,x,y,m);
   b.vx=aim.vx;b.vy=aim.vy;b.free=true;
   b.spin=clamp(b.spin*.68+(random()-.5)*7,-11,11);
   notify('jet',b,assist);
  }
  function shortest(m){
   return balls.reduce((u,b)=>((b.drag||!b.free&&index!==0)?u:!u||sq(m.x-b.x)+sq(m.y-b.y)<sq(m.x-u.x)+sq(m.y-u.y)?b:u),null)||balls[0]
  }
  function launch(x,y,ball){
   if(!hits)return;
   if(!attempts){for(const orb of balls)if(!orb.drag){orb.free=true;orb.vx=Math.sign(-orb.x)*speed*.74;orb.vy=sin(orb.x)*speed*.37}}
   attempts++;pilot=elapsed;
   const m=closest(x,y,act>0?1.98:2.35),b=ball||(m&&shortest(m))||balls[0];
   if(cool>.03){waiting={x,y,m,b};return}
   fire(b,x,y,m);cool=refill;waiting=null
  }
  function strike(b,m,nx,ny){
   if(m.blink>.001||!isLit(m))return;
   if(m.solid){m.blink=.24;notify('bumper',m,b);return}
   m.hp--;m.blink=.264;hits--;hitCount++;idle=0;
   if(elapsed-last<2.84)streak++;else streak=1;
   last=elapsed;chain++;
   notify('hit',m,b,{nx,ny,streak,remaining:hits});
   if(!hits)return;
   if(chain>=7){
    chain=0;notify('peak',m,b);cool=0;
    for(const ball of balls){const a=closest(ball.x+ball.vx*.54,ball.y+ball.vy*.54);if(a&&ball!==b&&!ball.drag)fire(ball,a.x,a.y,a,true)}
   }
  }
  function reflect(b,m){
   if(!isLit(m))return;
   const dx=b.x-m.x,dy=b.y-m.y,rr=m.r+b.r;
   if(dx*dx+dy*dy>rr*rr)return;
   const d=hypot(dx,dy)||.0001,nx=dx/d,ny=dy/d;
   const vn=(b.vx-m.vx)*nx+(b.vy-m.vy)*ny;
   if(vn<0||!m.solid&&m.blink<=0){
    if(vn<0){
     const along=(b.vy-m.vy)*nx-(b.vx-m.vx)*ny;
     const tangent=clamp((along-b.spin*b.r)*.122,-2.24,2.24);
     b.vx-=(m.solid?2.17:1.94)*vn*nx-tangent*ny;
     b.vy-=(m.solid?2.17:1.94)*vn*ny+tangent*nx;
     b.spin+=tangent*1.32
    }
    strike(b,m,nx,ny)
   }
   if(m.hp>0){b.x+=nx*(rr-d+.003);b.y+=ny*(rr-d+.003)}
  }
  function tick(dt,real=dt,held=false){
   elapsed+=real;idle+=real;t+=dt;cool=max(0,cool-real);help=max(0,help-real);
   if(waiting&&!cool&&!held){
    const {x,y,m,b}=waiting;waiting=null;
    const target=m&&isLit(m)?m:closest(x,y,3.6);
    if(!m||target){fire(b,x,y,target);cool=refill}
   }
   if(attempts&&elapsed-pilot<6.5&&hits&&!held&&idle>4.7&&help<=0){
    const b=balls[auto++%balls.length],m=closest(b.x,b.y);
    if(m){fire(b,m.x,m.y,m,true);help=1.92}
   }
   // A strong gust helps with the last few contacts if a round runs long.
   if(attempts&&elapsed>32&&!held&&hits&&elapsed>field.gust){
    field.gust=elapsed+1.72;
    if(balls.length<3){const b=spawn(balls.length);b.free=true;notify('turbo',b)}
    if(elapsed>40)for(const m of hubs)m.hp=0;
    for(const b of balls){const m=closest(b.x,b.y);if(m)fire(b,m.x,m.y,m,true)}
   }
   for(const m of all){
    if(!m.hp)continue;
    if(m.move){const x=m.x,y=m.y;m.move(t,m);m.vx=(m.x-x)/dt;m.vy=(m.y-y)/dt}
    m.blink=max(0,m.blink-dt);
   }
   for(const b of balls){
    if(!b.free||b.drag)continue;
    b.x+=b.vx*dt;b.y+=b.vy*dt;
    for(const key of ['x','y']){
     const limit=(key==='x'?X:Y)-b.r;
     if(Math.abs(b[key])<=limit)continue;
     b[key]=Math.sign(b[key])*limit;
     const vel='v'+key,sign=Math.sign(b[key]);
     if(sign*b[vel]>0){
      b[vel]*=-.957;
      const a=key==='x'?'vy':'vx',delta=clamp(b[a]*.04-sign*b.spin*.03,-.8,.8);
      b[a]-=delta;b.spin+=sign*delta*.45;
      notify('side',b,key)
     }
    }
    for(const m of all)reflect(b,m);
    const vel=hypot(b.vx,b.vy);
    if(vel>0){const factor=clamp(vel,speed*.49,speed*1.331)/vel;b.vx*=factor;b.vy*=factor}
    b.spin*=Math.exp(-dt*.26)
   }
   for(let i=0;i<balls.length;i++)for(let j=0;j<i;j++){
    const a=balls[i],b=balls[j];if(!a.free||!b.free||a.drag||b.drag)continue;
    const dx=b.x-a.x,dy=b.y-a.y,d=hypot(dx,dy);if(!d||d>=radius*2)continue;
    const nx=dx/d,ny=dy/d,v=((b.vx-a.vx)*nx+(b.vy-a.vy)*ny)*.98;
    if(v<0){a.vx+=nx*v;a.vy+=ny*v;b.vx-=nx*v;b.vy-=ny*v;notify('side',b,'x')}
    const h=radius-d/2;
    a.x-=nx*h;a.y-=ny*h;b.x+=nx*h;b.y+=ny*h
   }
  }
  field.gust=32;
  return {field,balls,closest,predict,shortest,launch,tick,refill,isLit,get started(){return attempts>0},get remaining(){return hits},get time(){return t},get elapsed(){return elapsed},get idle(){return idle},get cool(){return cool},get waiting(){return waiting},get streak(){return streak},get hitCount(){return hitCount}}
 }
 return {sets,make,X,Y,radius}
})();
