;(()=>{
"use strict";
const T=Lib, $=id=>document.getElementById(id), sin=Math.sin, cos=Math.cos, PI=Math.PI, tau=PI*2, abs=Math.abs, max=Math.max, min=Math.min, exp=Math.exp, sqrt=Math.sqrt, pow=Math.pow,
  clamp=(a,b=0,c=1)=>max(b,min(a,c)), mix=(a,b,t)=>a+(b-a)*t, smooth=t=>clamp(t)**2*(3-2*clamp(t)), ramp=(a,b,t)=>smooth((t-a)/(b-a)),
  v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), q=()=>new T.Quaternion(), rnd=Math.random;
let seed=87091;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function pick(arr){return arr[Math.floor(rnd()*arr.length)]}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,16/9,3,108),
  canvas=$('view'), render=new T.WebGLRenderer({canvas,alpha:false,powerPreference:'high-performance'});
render.setClearColor(0x392419);
const aim=v(0,1,0), distance=33.12, elevation=.7468, depth=sqrt(1-elevation**2);
camera.position.set(0,1+distance*elevation,distance*depth);camera.lookAt(aim);camera.updateMatrixWorld();
const plateX=-5.14, plateZ=-3.166, jarX=11.32, jarZ=.58;
function point(u,w,y) {
  const t=(w-540)/1725,z=(t*(distance-elevation*(y-1))+depth*(y-1))/(elevation+depth*t);
  return v((u-960)*(distance-z*depth-elevation*(y-1))/1725,y,z)
}
const buffer=new T.WebGLRenderTarget(1,1,{samples:4,depthTexture:new T.DepthTexture(1,1)});
const wrap=new T.Scene(), screenCam=new T.OrthographicCamera(-1,1,1,-1,0,1),
  photoShader=new T.ShaderMaterial({ uniforms:{frame:{value:buffer.texture}, zMap:{value:buffer.depthTexture},stepUV:{value:new T.Vector2()},pixels:{value:1}},
  vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform sampler2D frame,zMap;
uniform vec2 stepUV;
uniform float pixels;
varying vec2 u;
float distanceAt(vec2 st){
  float d=texture2D(zMap,st).r;
  return 324.0/(108.-105.*d);
}
float grain(vec2 a){return fract(52.982*fract(dot(a,vec2(.06711,.005837))));}
void main(){
 float z=distanceAt(u), g=grain(gl_FragCoord.xy);
 float occ=0.;
 vec2 dir=vec2(cos(g*6.283),sin(g*6.283));
 // Compare paired horizons so that sloped surfaces stay evenly lit.
 for(int i=0;i<9;i++){
   float k=(float(i)+g)*.11111;
   float r=.055+2.85*k*k;
   vec2 d=dir*stepUV*(r*pixels/z);
   float a=(z-distanceAt(u+d))/r;
   float b=(z-distanceAt(u-d))/r;
   vec2 h=vec2(a,b);
   vec2 ss=h*inversesqrt(1.+h*h);
   occ+=max(0.,(ss.x+ss.y-.125))*(1.-smoothstep(2.,7.5,max(a,b)*r));
   dir=mat2(-.737,.676,-.676,-.737)*dir;
 }
 vec3 rgb=texture2D(frame,u).rgb;
 float blur=clamp((abs(z-32.)-6.)*.21,0.,4.0);
 blur=max(blur,.56);if(blur>.01){
   vec3 s=rgb;
   for (int i=0;i<9;i++){
     vec2 d=dir*stepUV*sqrt(float(i)+.5)*.35*blur*pixels/1500.;
     s+=texture2D(frame,u+d).rgb;
     dir=mat2(-.737,.676,-.676,-.737)*dir;
   }
   rgb=s*.1;
 }
 rgb*=exp(-.054*occ);
 vec2 edge=(u-.5);
 rgb*=1.015-.18*dot(edge,edge);
 rgb+=(g-.5)*.022;
 gl_FragColor=vec4(rgb,1.);
}`});
wrap.add(new T.Mesh(new T.PlaneGeometry(2,2),photoShader));
let W,H,scalePX,zoom=1;
function resize(){
 W=innerWidth;H=innerHeight;
 const s=min(window.devicePixelRatio||1,1.45,Math.sqrt(2350000/(W*H)));
 const ww=Math.round(W*s),hh=Math.round(H*s);
 render.setSize(ww,hh,false); buffer.setSize(ww,hh);
 camera.aspect=W/H;
 scalePX=min(W/1920,H/1020);
 camera.fov=Math.atan(H/(2*scalePX*1725*zoom))*360/PI;
 camera.updateProjectionMatrix();
 photoShader.uniforms.stepUV.value.set(1/ww,1/hh);
 photoShader.uniforms.pixels.value=1725*s*scalePX*zoom;
 document.documentElement.style.setProperty('--p',scalePX+'px');
}
resize();
const samples=Array.from({length:34},()=>new T.Vector4(0,-55,0,0));
const glVertex=`
 varying vec3 P,N;
 varying vec2 st;
 varying float ao;
 uniform vec4 spheres[34];
 void main(){
  vec4 wp=modelMatrix*vec4(position,1.);
  P=wp.xyz; st=uv;
  N=normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));
  float shadow=0.;
  for(int i=0;i<34;i++){
    vec3 delta=spheres[i].xyz-P;
    float rad=spheres[i].w;
    float d2=dot(delta,delta)+.0001;
    float w=min(rad*rad/d2,1.);
    float dp=dot(N,delta)*inversesqrt(d2);
    float cone=max(0.,dp+.32*w);
    shadow+=w*cone*(.60+.32*max(0.,dot(delta,vec3(.55,.78,-.32))*inversesqrt(d2)));
  }
  ao=.13+.87*exp(-shadow*.87);
  gl_Position=projectionMatrix*viewMatrix*wp;
 }`;
const glFragment=`
 varying vec3 P,N;
 varying vec2 st;
 varying float ao;
 uniform vec3 base;
 uniform vec4 reflectance;
 uniform int kind;
 uniform sampler2D pattern;
 uniform float bump,glow;
 // Reflections from a pair of windows, ceiling and the dark furniture.
 vec3 studio(vec3 r,float blur){
   vec3 env=mix(vec3(.20,.13,.096),vec3(.38,.34,.315),smoothstep(-.6,.7,r.y));
   env+=vec3(.32,.30,.27)*smoothstep(.5,.9,r.y);
   float w=blur+.01;
   float k=dot(r,normalize(vec3(.93,.37,.03)));
   float panes=1.-smoothstep(.0,w*.8+.01,.038-abs(r.z+.09));
   env+=vec3(1.03,1.30,1.61)*smoothstep(.92-w,.96+w,k)*panes;
   vec3 q=abs(r-vec3(-.34,.83,-.47));
   float edge=max(max(q.x-.33,q.y-.22),q.z-.105);
   env+=vec3(1.12,1.07,.97)*(1.-smoothstep(-w,w,edge));
   env+=vec3(1.,.9,.8)*smoothstep(.955-w,.985+w,dot(r,vec3(-.90,.31,.31)));
   env*=1.-.7*(1.-smoothstep(.032,.08+blur,abs(r.y+.035)));
   return env;
 }
 void main(){
   vec3 albedo=base;
   vec3 n=normalize(N);
   vec3 view=normalize(cameraPosition-P);
   #ifdef PATTERN
     vec4 p=texture2D(pattern,st);
     albedo*=p.rgb;
     float h=dot(p.rgb,vec3(.35,.5,.15));
     vec3 dx=dFdx(P),dy=dFdy(P);
     vec3 a=cross(dy,n),b=cross(n,dx);
     float det=dot(dx,a);
     vec3 d=(dFdx(h)*a+dFdy(h)*b)*bump;
     n=normalize(max(abs(det),1e-7)*n-sign(det)*d);
   #endif
   vec3 r=reflect(-view,n);
   float fres=pow(1.-max(0.,dot(view,n)),3.8);
   vec3 key=normalize(vec3(.53,.78,-.32));
   float sky=.5+.5*n.y;
   float sun=max(0.,dot(key,n));
   float fill=max(0.,dot(normalize(vec3(-.42,.55,.65)),n));
   float diff=.37+.411*sky+.181*sun+.132*fill;
   float ambient=mix(ao,1.,reflectance.w);
   vec3 lighting=mix(vec3(1.03,.85,.76),vec3(1.,.99,.985),sky);
   vec3 rgb=albedo*lighting*diff*ambient;
   float spe=reflectance.x, strength=reflectance.y;
   if(kind==1){
     vec3 env=studio(r,.065);
     vec3 hot=mix(vec3(.7,.66,.62),vec3(1.),smoothstep(-.4,.7,r.y));
     rgb=(albedo*.13+env*.73*hot)*(.28+.72*ambient);
     rgb*=.735-.406*smoothstep(.55,.98,n.y);
     rgb+=vec3(.045,.041,.04)*smoothstep(.02,.14,r.y);
     rgb+=vec3(.14,.133,.128)*smoothstep(.08,.19,abs(n.x))*(1.-smoothstep(.26,.47,abs(n.x)));
   }else if(kind==2){
     rgb=albedo;
   }else {
     float light=pow(max(0.,dot(r,normalize(vec3(-.19,.87,.46)))),spe);
     light+=.62*pow(max(0.,dot(r,normalize(vec3(.74,.66,-.18)))),spe*.7);
     rgb+=(strength*light*vec3(1.,.96,.89)+(fres+.085)*reflectance.z*studio(r,reflectance.w*.3))*(.18+.82*ambient);
   }
   if(kind==3){
    float windowLight=pow(max(0.,dot(r,normalize(vec3(.563,.65,-.516)))),99.);
    float windowSide=pow(max(0.,dot(r,normalize(vec3(.142,.594,-.72)))),99.);
    float stripes=.61+.39*smoothstep(.08,.36,abs(sin((r.x+.5*r.z)*61.+.4)));
    rgb+=vec3(.11,.36,.54)*(windowLight+windowSide*.55)*stripes;
    rgb+=vec3(.40,.35,.45)*pow(max(0.,dot(r,normalize(vec3(-.38,.71,-.59)))),56.)*.29;
   }
   if(kind==4){
    rgb*=1.07-.143*smoothstep(-7.,9.,P.z);
    rgb+=vec3(.059,-.025,-.038)*exp(-.021*dot(P.xz-vec2(-7.,6.),P.xz-vec2(-7.,6.)));
    rgb+=vec3(.047)*smoothstep(.8,.94,dot(r,normalize(vec3(.27,.72,-.64))));
   }
   if(kind==5){
    rgb*=vec3(.97,.93,.90)*(.81+.25*smoothstep(-.79,.53,n.x));
    rgb+=vec3(.29,.229,.205)*pow(max(0.,dot(r,normalize(vec3(.17,.26,.95)))),19.)*.35;
   }
   if(kind==6||kind==5){
    float glassShine=smoothstep(-.46,-.08,r.x)*(1.-smoothstep(.05,.14,r.x));
    rgb+=(kind==6?.23:.075)*vec3(.97,.8,.67)*(glassShine+.8*smoothstep(.3,.9,r.x))*smoothstep(-.84,-.4,r.y);
   }
   if(kind==7)rgb*=vec3(.948,.963,.975)*(.925+.15*fill+.045*sun);
   rgb+=glow*vec3(.98,.63,.18)*(.3+fres);
   gl_FragColor=vec4(rgb,1.);
 }`;
function paint(color,opts={}){
 const m=new T.ShaderMaterial({uniforms:{base:{value:new T.Color().setHex(color,TColor)},pattern:{value:opts.map||null},bump:{value:opts.bump||0},
 reflectance:{value:new T.Vector4(opts.shine||40,opts.spec||0,opts.rim||0,opts.soft||0)},kind:{value:opts.kind||0},spheres:{value:samples},glow:{value:0}},
 vertexShader:glVertex,fragmentShader:glFragment,defines:opts.map?{PATTERN:1}:{},side:T.DoubleSide});
 return m
}
const TColor='srgb-linear';
function group(root=scene,x=0,y=0,z=0){const a=new T.Group(); root.add(a);a.position.set(x,y,z);return a}
function mesh(g,m,parent=scene,x=0,y=0,z=0){const a=new T.Mesh(g,m);parent.add(a);a.position.set(x,y,z);return a}
const ballG=new T.SphereGeometry(1,36,28), beadG=new T.SphereGeometry(1,12,8);
function ball(parent,m,x,y,z,rx,ry=rx,rz=rx,g=ballG){
 const b=mesh(g,m,parent,x,y,z);b.scale.set(rx,ry,rz);return b
}
function turn(parent,m,profile,segs=152){
 return mesh(new T.LatheGeometry(profile.map(p=>new T.Vector2(p[0],p[1])),segs),m,parent)
}
function grid(cols,rows,func,flip=false){
 const pos=[],uv=[],idx=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const u=i/cols,w=j/rows,a=func(u,w,i,j);
  pos.push(a[0],a[1],a[2]);uv.push(a[3]??u,a[4]??w);
  const k=j*(cols+1)+i,l=k+cols+1;
  if(i<cols&&j<rows){
   if(flip)idx.push(k,l,k+1,l,l+1,k+1);else idx.push(k,k+1,l,l,k+1,l+1)
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g
}
function tube(root,m,points,r){
 const line=new T.CatmullRomCurve3(points.map(p=>v(...p)));
 return mesh(new T.TubeGeometry(line,24,r,10,false),m,root)
}
function project(p){const a=p.clone().project(camera);return [(a.x+1)*W/2,(1-a.y)*H/2]}
function draw(){
 render.setRenderTarget(buffer);render.render(scene,camera);
 render.setRenderTarget(null);render.render(wrap,screenCam)
}

// All surface maps are generated locally at launch.
const field=Float32Array.from({length:256*256},()=>rand()-.5);
function noise(x,y) {
 const i=Math.floor(x),j=Math.floor(y),a=i&255,b=(i+1)&255,c=(j&255)*256,d=((j+1)&255)*256;
 x-=i;y-=j; x=x*x*(3-2*x);y=y*y*(3-2*y);
 return mix(mix(field[c+a],field[c+b],x),mix(field[d+a],field[d+b],x),y)
}
function tex(w,h,callback){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d',{willReadFrequently:true});
 callback(ctx,w,h);
 const t=new T.CanvasTexture(c);t.anisotropy=4;t.wrapS=t.wrapT=T.MirroredRepeatWrapping;return t
}
function paintPixels(ctx,w,h,fn){
 const img=ctx.createImageData(w,h),p=img.data;
 for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
  const rgb=fn(i,j,i/w,j/h);
  p[k]=rgb[0];p[k+1]=rgb[1];p[k+2]=rgb[2];p[k+3]=255
 }
 ctx.putImageData(img,0,0)
}
function toastMap(seedPos,dark){
 return tex(768,480,(ctx,w,h)=>{
  paintPixels(ctx,w,h,(i,j,u,a)=>{
   const x=i+seedPos, y=j+seedPos;
   const n1=noise(x*.008,y*.009),n2=noise(x*.024,y*.027),n3=noise(x*.09,y*.11),
      n4=noise(x*.23,y*.24),n5=noise(x*.41,y*.48),crumb=n3*.44+n4*.7+n5*.32,
      edge=min(min(i,w-i),min(j,h-j))+(n1*38+n2*27+n3*11),
      margin=ramp(40,-3,edge),
      heat=clamp(dark*(.67+.45*n1+.255*n2+.15*n3+.19*(1-a)+.19*(u-.5)+.42*ramp(91,-16,edge))+.22*margin),
      black=ramp(.76,1.13,heat+.06*n4),
      pores=clamp((-crumb-.17)*2.8),
      toasted=clamp(heat+.19*margin),
      roughness=clamp(1+n1*.31+n2*.24+crumb*.78+(rand()-.5)*.35-.45*pores,.21,1.55),
      k=(1-.86*black)*roughness;
   return [8+(213-143*toasted)*k,5+(165-133*toasted)*k,4+(111-100*toasted)*k]
  });
  // Ragged holes, high points and cracks in the crumb.
  for(let n=0;n<7600;n++){
   const x=rand()*w,y=rand()*h,r=.3+pow(rand(),5)*4.1;
   ctx.save();ctx.translate(x,y);ctx.rotate(rand()*3.14);ctx.scale(1,.36+rand()*.66);
   ctx.beginPath();
   for(let j=0;j<8;j++){const r2=r*(.65+rand()*.75);ctx.lineTo(cos(j*.7854)*r2,sin(j*.7854)*r2)}
   ctx.closePath();ctx.fillStyle='rgba(252,179,91,'+(.015+rand()*.13)+')';ctx.fill();
   ctx.translate(0,-.35*r);ctx.fillStyle='rgba(22,7,0,'+(.08+rand()*.41)+')';ctx.fill();ctx.restore()
  }
 })
}
const bark=tex(1024,112,(ctx,w,h)=>{
 paintPixels(ctx,w,h,(x,y,u,a)=>{
  const edge=ramp(.18,.02,min(a,1-a)+noise(x*.03,y*.05)*.17);
  const m=(.94+noise(x*.015,3+a)*.4+noise(x*.054,y*.051)*.55+noise(x*.22,y*.20)*.49+noise(x*.48,y*.47)*.34+(rand()-.5)*.46)*(1-.43*edge);
  return [181*m,110*m,58*m]
 })
});
const oak=tex(1280,1280,(ctx,w,h)=>{
 paintPixels(ctx,w,h,(x,y,u,a)=>{
  let d=x+19*noise(x/340,y/422)+7*noise(x/104,y/208)+3*noise(x/55,y/85)+noise(x*.03,y*.03)*2;
  const n=noise(d/99,y/195),n2=noise(d/20,y/184),f=noise(d*.52,y*.035),
   grain=sin(d*2.3+8*noise(d*.076,y*.01)+1.8*f),pore=max(0,.30-f*.75),
   base=1+.30*n+.27*n2+.14*noise(d*.13,y*.025)+.36*f+.28*noise(d*.9,y*.09)+.052*grain-.44*(pore**3)+(rand()-.5)*.16,
   patina= 7+7*noise(d*.02,y*.01);
  return [87*base+patina,42*base+patina,20*base+patina]
 })
 for(let i=0;i<5200;i++){
   const x=rand()*w,y=rand()*h;
   ctx.fillStyle=rand()<.6?'rgba(26,7,2,.21)':'rgba(255,193,117,.14)';
   ctx.fillRect(x,y,.3+rand()*.9,1+rand()**3*29)
 }
});
const skin=tex(384,256,(c,w,h)=>{
 paintPixels(c,w,h,(x,y,u,r)=>{
   const n=noise(x*.034,y*.04),a=1.02+n*.072+noise(x*.26,y*.26)*.042+(rand()-.5)*.061;
   const tip=ramp(.2,0,r+n*.03);
   return [151*a-16*tip,30*a+n*9+45*tip,22*a+5*tip]
 })
});
const cheddar=tex(256,256,(c,w,h)=>{
 paintPixels(c,w,h,(x,y,u,a)=>{
  const n1=noise(x*.017,y*.026),n2=noise(x*.117,y*.18),n3=noise(x*.35,y*.35);
  const f=1+n1*.06+n2*.034+n3*.055+(rand()-.5)*.051;
  return [250*f,218*f+n1*7,153*f+n1*15]
 });
 for(let j=0;j<70;j++){
  c.fillStyle='rgba(255,247,199,'+rand()*.5+')';c.fillRect(rand()*w,rand()*h,rand()*3,rand()*4);
 }
});
const roeSurface=tex(512,512,(c,w,h)=>{
 c.fillStyle='#d55244';c.fillRect(0,0,w,h);
 for(let i=0;i<36000;i++){
  let x=rand()*w,y=rand()*h;
  c.beginPath();c.arc(x,y,.7+rand()*2.3,0,tau);c.fillStyle=pick(['#a9262966','#eb514580','#fa796480','#fdaa85a1']);c.fill()
 }
});
const navy='#10173c';
function medallion(c,x,y,r,angle=0){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(r/100,r/100);
 function ring(radius,width,color,a=0,b=tau){
  c.beginPath();c.arc(0,0,radius,a,b);c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 c.beginPath();c.arc(0,0,100,0,tau);c.fillStyle='#fffafa';c.fill();
 ring(95,6,'#253e76');ring(95,6,'#f3d53d',.3,3.52);
 c.strokeStyle=navy;c.lineWidth=5;c.lineJoin='round';
 c.beginPath();c.moveTo(-51,-51);c.lineTo(-30,-44);
 c.bezierCurveTo(-13,-76,32,-74,43,-30);
 c.bezierCurveTo(23,-17,1,-14,-25,-31);
 c.lineTo(-55,-26);c.quadraticCurveTo(-51,-37,-51,-51);c.stroke();
 c.beginPath();c.moveTo(-13,-66);c.quadraticCurveTo(-8,-78,-18,-75);c.moveTo(-11,-66);c.quadraticCurveTo(-3,-78,1,-73);c.stroke();
 c.fillStyle=navy;c.beginPath();c.arc(17,-43,3.9,0,tau);c.fill();
 c.textAlign='center';c.font='italic 900 38px "Segoe UI",Arial';c.fillText('Водний',-1,14,158);c.fillText('світ',0,52);
 c.restore()
}
const topMap=tex(768,768,(c,w,h)=>{
 c.fillStyle='#141d57';c.fillRect(0,0,w,h);
 c.save();c.translate(w/2,h/2);c.rotate(-.34);
 medallion(c,0,0,216);
 c.fillStyle='#050d36';c.font='25px Consolas, monospace';
 c.fillText('12.2026',-58,-263);c.fillText('№ 0521',-58,-235);c.restore()
});
const bandMap=tex(2048,80,(c,w,h)=>{
 c.fillStyle='#101a56';c.fillRect(0,0,w,h);
 c.fillStyle='#f1e9de';c.font='39px Arial';c.textAlign='center';
 for(let i=0;i<17;i++)c.fillText('ІКРА',w*(i+.5)/17,56)
});
const label=tex(2048,444,(c,w,h)=>{
 const bg=c.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#bb3935');bg.addColorStop(.35,'#da4941');bg.addColorStop(1,'#cd4135');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 c.save();c.translate(1024,2);c.textAlign='center';
 for(let i=0;i<8;i++){
  c.strokeStyle='rgba(255,211,184,.62)';c.lineWidth=1.3;
  c.beginPath();c.moveTo(-720,405-i*6);c.bezierCurveTo(-280,315-i*5,105,520-i*3,560,115-i*5);c.stroke()
 }
 c.fillStyle='#181229';c.beginPath();c.roundRect(-197,100,394,295,49);c.fill();
 medallion(c,0,92,93);
 c.fillStyle='#fff2e3';c.font='bold 102px Georgia,serif';c.fillText('І К Р А',0,264,335);
 c.font='bold 82px Georgia,serif';c.fillText('МОЙВИ',0,341,346);
 c.fillStyle='#ffdfce';c.fillRect(-199,355,398,59);c.fillStyle='#271832';
 c.font='bold 29px "Segoe UI",Arial';c.fillText('З ЛОСОСЕМ',0,395,367);
 c.translate(232,258);c.rotate(.36);c.strokeStyle='#f3c4ab';c.lineWidth=3;c.strokeRect(-41,-53,82,106);
 c.fillStyle='#fbe0bf';c.font='21px Arial';c.fillText('180 г',0,9);
 c.restore()
});

const porcelain=paint(0xfffbf6,{kind:4,spec:.07,shine:32,rim:.43}), chrome=paint(0xb4aca1,{kind:1}),
 blue=paint(0x131c54,{kind:3,rim:.75,spec:.22,shine:56}),
 roe=paint(0xffffff,{map:roeSurface,soft:.12,spec:.13,shine:40,bump:.027,rim:.27}),
 glass=paint(0x962d26,{kind:6,rim:.91,spec:.37,shine:80}),
 clearEdge=paint(0x742422,{kind:6,rim:1.06,spec:.37,shine:65}),
 oakMat=paint(0xffffff,{map:oak,spec:.067,shine:12,bump:.043,rim:.15}),
 darkWood=paint(0x713c21,{spec:.05,shine:22});
const desk=group(scene,0,0,0);desk.rotation.y=.696;
mesh(grid(200,138,(u,a)=>[u*86-43,0,a*64-50.47,u*2.59,a*1.75],true),oakMat,desk);
const lip=mesh(new T.RoundedBoxGeometry(86,2.2,1.8,4,.17),darkWood,desk,0,-1.114,12.72);
mesh(new T.PlaneGeometry(230,190),paint(0x92542b,{map:oak}),scene,0,-12,0).rotation.x=-PI/2;
function floorY(r){return .76+2.24*pow(clamp((r-6.36)/6.64),1.73)}
const plate=group(scene,plateX,0,plateZ);
const shape=[[0,.32],[5.2,.32],[5.9,.19],[6.05,.03],[6.26,.03],[6.4,.09],[6.6,.23]];
for(let i=0;i<=25;i++){
 const r=6.73+i*.25;shape.push([r,floorY(r)-.52+(r-6.73)*.037])
}
shape.push([13.035,2.85],[13.057,2.925],[13.05,2.968],[13.025,2.995],[12.996,3.005]);
for(let i=0;i<=68;i++){
 const r=12.94-i*12.94/68;shape.push([r,floorY(r)])
}
turn(plate,porcelain,shape,216);
const jar=group(scene,jarX,0,jarZ), jarBase=group(jar), lid=group(jar,0,6.27,0);
turn(jarBase,clearEdge,[[0,.05],[3.23,.05],[3.43,.077],[3.62,.158],[3.70,.29],[3.755,.47],[3.76,.66],[3.76,.8]]);
turn(jarBase,glass,[[3.76,.5],[3.755,.55],[3.954,4.79],[3.983,4.85],[3.98,4.94],[3.96,5.01],[3.95,5.16],[3.919,5.24],[3.84,5.33],[3.81,5.39],[3.81,5.46],[3.88,5.54],[3.88,5.87],[3.8,5.9],[3.79,6.33],[3.74,6.49],[3.57,6.49],[3.49,6.42],[3.46,6.08],[0,6.08]]);
turn(jarBase,clearEdge,[[3.78,5.75],[3.88,5.8],[3.93,5.87],[3.935,5.94],[3.90,6.01],[3.8,6.035]]);
turn(jarBase,paint(0xffffff,{map:label,kind:5,rim:.33,spec:.045}),Array.from({length:25},(_,i)=>[3.78+.21*i/24,.57+i*4.22/24])).rotation.y=PI-.496;
turn(jarBase,roe,[[0,6.085],[3.48,6.1],[3.47,6.21],[3,6.17],[2.2,6.255],[1.3,6.29],[0,6.28]]);
turn(lid,blue,[[0,-.165],[3.978,-.165],[4.061,-.145],[4.11,-.093],[4.126,-.037],[4.088,.067],[4.038,.50],[4.027,.596],[3.981,.68],[3.91,.744],[3.79,.763],[3.674,.752],[3.625,.722],[3.577,.636],[3.489,.591],[3.348,.578],[3.277,.608],[3.16,.636],[0,.636]]);
turn(lid,paint(0xffffff,{map:bandMap,rim:.74,spec:.1}),[[4.127,-.067],[4.052,.476]]);
const topSeal=mesh(new T.CylinderGeometry(3.28,3.28,.009,144,1),paint(0xffffff,{map:topMap,kind:3,rim:.34,shine:60,spec:.065}),lid,0,.638,0);
// A few out-of-focus objects behind the dish.
const graphite=paint(0x343234,{spec:.06,shine:14}),black=paint(0x202023,{spec:.105,shine:18});
const pad=group(scene,-23,.15,-18.5);pad.rotation.y=.16;
mesh(new T.RoundedBoxGeometry(21,.27,18,4,.13),graphite,pad);
mesh(new T.BoxGeometry(20.98,.045,.024),paint(0xb39764),pad,0,-.047,8.995);
turn(pad,black,[[0,.148],[2.23,.148],[2.75,.3],[2.9,.8],[3,6.8],[2.77,6.82],[2.58,.49],[0,.49]],70).position.set(1.26,0,1.38);
const cream=paint(0xffedd4),coaster=group(scene,24.1,.09,-23);coaster.rotation.y=-.39;
mesh(new T.BoxGeometry(12,.17,8),cream,coaster);
mesh(new T.CylinderGeometry(3.9,3.9,1,80),oakMat,scene,11.9,.51,-23.6);
const rail=mesh(new T.RoundedBoxGeometry(18,.48,.82,3,.212),chrome,scene,12.47,.4,-14.38);rail.rotation.y=-.97;
const napkin=group(scene,-12,.4,-20);napkin.rotation.y=.4;
mesh(new T.RoundedBoxGeometry(10,.82,5,4,.35),paint(0xffeee1,{map:tex(256,256,(ctx,w,h)=>{
 ctx.fillStyle='#f4e4d1';ctx.fillRect(0,0,w,h);ctx.fillStyle='#b0643a';
 for(let i=0;i<57;i++){ctx.beginPath();ctx.ellipse(rand()*w,rand()*h,9,17,rand()*3,0,tau);ctx.fill()}
})}),napkin);

const fork=group(scene);
function strip(steps,curve) {
 // Four connected surfaces form a convex stamped steel cross section.
 const g=grid(40,steps,(u,w)=>{
  const [cx,y,cz,size,thickness,ridge]=curve(w);
  const theta=u*tau,l=sin(theta),s=Math.sign(l)*pow(abs(l),.65);
  const h=Math.sign(cos(theta))*pow(abs(cos(theta)),.86);
  return [cx+size*s*.888,y+thickness*h+ridge*Math.exp(-((abs(s)-.81)**2)*173),cz+size*s*.46]
 });
 return mesh(g,chrome,fork)
}
function interpolate(keys,t){
 let n=0;while(n<keys.length-2&&t>keys[n+1][0])n++;
 let a=keys[n],b=keys[n+1],h=(t-a[0])/(b[0]-a[0]),p=keys[max(0,n-1)],q=keys[min(keys.length-1,n+2)];
 return a.slice(1).map((_,k)=>{
   k++;const m0=(b[k]-p[k])/(b[0]-p[0])*(b[0]-a[0]),m1=(q[k]-a[k])/(q[0]-a[0])*(b[0]-a[0]);
   return mix(a[k],b[k],smooth(h))+h*(1-h)*((1-h)*m0-h*m1)
 })
}
const spine=[
 [0,-9.1,3.81,14.04,.02,.02,.0],[.027,-8.85,3.7,13.67,.96,.13,.022],
 [.13,-7.8,3.44,11.82,1.34,.185,.047],[.35,-5.66,3.72,8.71,.842,.165,.042],
 [.48,-4.51,4.54,6.46,.558,.138,.029],[.61,-3.69,4.785,4.99,.419,.121,.024],
 [.75,-2.07,3.58,1.97,.328,.107,.012],[.808,-1.11,2.51,.27,.55,.09,.0],
 [.87,-.74,1.595,-.95,1.044,.077,0],[.93,-.43,1.24,-1.45,1.293,.069,0],
 [1,-.21,1.10,-1.8,1.35,.06,0]];
strip(140,w=>interpolate(spine,w));
for(let i=0;i<4;i++){
 const off=i-1.5;
 strip(45,t=>{
   const lx=off*(.74-.085*t);
   const p=1-.73*t-.2*t*t;
   return [-.14+2.626*t+lx*.968,1.09+.064*lx*lx+.43*t*t,-1.76-4.09*t+lx*(.345-.079*t),(.25+.09*exp(-13*t))*(.5+.5*p)*(.13+.87*ramp(1,.93,t)),.063*(1-.38*t),0]
 })
}

// Each slice is a warped solid with a separate crust and crumb.
const slices=[];
const crumbMat=[0x643216,0x321703,0x895029,0x45200b].map(h=>paint(h));
const fleckG=new T.IcosahedronGeometry(1,0);
function bread(y,thick,points,dark,phase){
 const edges=points.map(([x,z,h])=>point(x,z,y+(h||0)));
 const mid=edges.reduce((a,b)=>a.add(b),v()).multiplyScalar(.25);
 const loaf=group(scene,mid.x,y-thick/2,mid.z), top=paint(0xffffff,{map:toastMap(phase,dark),bump:.074,spec:.007});
 function pos(u,t,f=1){
  const x=u*10,z=t*6.25,k=x+phase;
  const ex=abs(u-.5)*2,ez=abs(t-.5)*2,corner=pow(clamp((ex+ez-1.81)*5.25),2);
  const cr=corner*.30;
  let a=u+(2*u-1)*(.009*noise(z*1.44,k*.51)+.005*noise(z*8,k)-cr*.114+.008*sin(t*9.42+2))*(ex**6);
  let b=t+(2*t-1)*(.032*noise(k*.38,z*.4)+.013*noise(k*1.58,z)+.009*noise(k*5.32,z)-cr*.145)*(ez**5);
  const bevel=.009*(1-sin(f*PI));
  a=mix(bevel,1-bevel,a);b=mix(bevel,1-bevel,b);
  const p=edges[0].clone().lerp(edges[1],a).lerp(edges[2].clone().lerp(edges[3],a),b).sub(loaf.position);
  p.y+=-(1-f)*thick+(noise(k*.66,z*.69)*.11+noise(k*2,z*2)*.052+noise(k*9,z*9)*.063+noise(k*16,z*16)*.047)
   +(f-.5)*(-.19*(max(ex,ez)**30)+.07*sin(k*1.1+z*.6));
  return [p.x,p.y,p.z,u,1-t]
 }
 mesh(grid(152,92,(u,w)=>pos(u,w),true),top,loaf);
 const crust=paint(dark>.9?0xfff9fa:0xfff7f6,{map:bark,bump:.068});
 mesh(grid(58,30,(u,w)=>pos(u,w,0)),crust,loaf);
 for(let e=0;e<4;e++){
   function edge(u,w){
    return e===0?pos(u,0,w):e===1?pos(1,u,w):e===2?pos(1-u,1,w):pos(0,1-u,w)
   }
   mesh(grid(e%2?92:152,16,(u,t)=>[...edge(u,t).slice(0,3),u,t],true),crust,loaf);
   for(let j=0;j<27;j++){
    const p=edge(rand(),.93+rand()*.07),r=.018+.06*rand();
    ball(loaf,crumbMat[j%4],p[0],p[1],p[2],r*1.2,r*1.4,r,fleckG);
   }
 }
 loaf.userData={edges,thick,key:'bread',r:4.4};
 slices.push(loaf);return loaf
}
const bottom=bread(2.08,1.27,[[415,389],[936,261],[511,613],[1028,498]],1.14,831);
const middle=bread(3.35,1.25,[[525,211],[1084,325,-.17],[295,459,-.13],[838,529]],.42,323);
const toast=bread(4.63,1.255,[[339,222,-.046],[837,151],[409,454,.02],[996,304]],1.01,41);
const groceries=[],produce=group(scene);
function foodObject(root,key,r,whd){
 root.userData={key,r,whd,origin:root.position.clone(),homeQ:root.quaternion.clone()};
 groceries.push(root);return root
}
const knotMat=[paint(0xc06b27),paint(0x98532a),paint(0xebac54)];
function tomato(x,z,r,y,shade,angle){
 const root=group(produce,x,y,z);
 const m=paint(shade,{map:skin,shine:17,spec:.123,rim:.25,bump:.015,soft:.053});
 const geom=new T.SphereGeometry(r,72,48);
 const p=geom.attributes.position;
 for(let i=0;i<p.count;i++){
   const a=p.getX(i),b=p.getY(i),c=p.getZ(i),f=Math.atan2(c,a);
   const k=sqrt(a*a+c*c)/r;
   const curve=1+.014*cos(f*6)*(.5+b*b/(r*r))+.018*noise(a,c)+.021*sin(f*3);
   p.setXYZ(i,a*curve,b*.967-(b>0?.113:-.045)*r*exp(-k*k*19),c*curve)
 }
 geom.computeVertexNormals();mesh(geom,m,root);
 ball(root,knotMat[0],0,.866*r,0,.166*r,.043*r,.154*r);
 for(let i=0;i<7;i++){
  const f=tau*i/7;
  const n=ball(root,knotMat[i%3],cos(f)*r*.14,.874*r,sin(f)*r*.14,r*(.045+rand()*.064),r*.026,r*.048,beadG);
  n.rotation.y=-f
 }
 root.rotation.set(...angle);return foodObject(root,'tomato',r)
}
tomato(-9.24,2.33,1.78,2.14,0xffec80,[.64,-.05,-.15]);
tomato(-9.6,4.91,1.86,3.13,0xefdeec,[-.52,.31,1.32]);
tomato(-5.98,5.04,1.84,2.98,0xfedaa5,[.08,-.19,-1.08]);
tomato(-2.13,4.76,1.778,2.97,0xddae90,[-.9,-.32,.1]);
function cheese(x,y,z,w,h,d,a,b,c,shade=0xfff9eb){
 const root=group(produce,x,y,z);
 const m=paint(shade,{map:cheddar,bump:.032,spec:.061,shine:43,rim:.11,soft:.25,kind:7});
 const g=new T.RoundedBoxGeometry(w,h,d,5,min(.155,h*.145));
 const p=g.attributes.position;
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   p.setXYZ(i,x+.068*noise(z*3,y*3)+y*.075,y+.099*noise(x*1.3,z*2)+x*.051,z+.105*noise(x*2,y*2)+x*.041)
 }
 mesh(g,m,root);root.rotation.set(a,b,c);
 return foodObject(root,'cheese',max(w,d,h)/2,[w,h,d])
}
cheese(.1,2.01,2.6,2.09,2.05,2.2,.13,.12,.023);
cheese(1.59,2.40,4.13,2.89,.55,1.61,.04,.66,.1);
cheese(2.94,2.24,3.87,2.12,.44,1.62,-.04,.81,.24);
cheese(2.66,2.28,.73,2.71,.89,1.51,-.08,-.49,-.23);
cheese(-.24,3.37,.61,2.37,1.79,1.92,.04,-.08,-.036);
cheese(1.47,3.64,3.32,2.02,1.83,1.76,-.08,.12,.16);
cheese(-.28,2.82,5.98,2.62,1.93,1.79,.12,.465,.014);
cheese(-.076,4.42,3.995,2.18,2.04,1.93,.11,.64,.52,0xfffcee);
function pivot(part,x,y,z,key,r){
 const root=group(scene,x,y,z);
 root.attach(part);
 root.userData={key,r};
 return root
}
const handle=pivot(fork,-3.92,3.286,4.63,'fork',4.5);
const tin=pivot(jarBase,jarX,3.17,jarZ,'jar',3.89);
const cap=pivot(lid,jarX,6.644,jarZ,'lid',4.094);
const allTargets=[...groceries,...slices,handle,tin,cap];
function proxy(i,x,y,z,r){ samples[i].set(x,y,z,r) }
function occlusion(){
 const jp=tin.position;proxy(0,jp.x,jp.y,jp.z,3.885);
 proxy(1,plateX,0,plateZ,7.7);
 for(let i=0;i<4;i++){
  const x=i%2?2.8:-2.8,z=i<2?-1.36:1.36;
  const p=toast.localToWorld(v(x,0,z));
  proxy(2+i,p.x,p.y,p.z,1.98);
  const a=middle.localToWorld(v(x,0,z)), b=bottom.localToWorld(v(x,0,z));
  proxy(6+i,a.x,a.y,a.z,2.08);proxy(30+i,b.x,b.y,b.z,1.86);
 }
 groceries.forEach((m,i)=>{
  const p=m.position;
  proxy(i+10,p.x,p.y,p.z,m.visible?m.userData.r*(m.userData.whd?1.028:1)*m.scale.x:0)
 });
 for(let i=0;i<6;i++){
   const c=interpolate(spine,.253+i*.141);
   const p=fork.localToWorld(v(c[0],c[1],c[2]));
   proxy(22+i,p.x,p.y,p.z,c[3]*.96);
 }
 const b=tin.localToWorld(v(0,-1.52,0));proxy(28,b.x,b.y,b.z,2.86);
 const t=cap.position;proxy(29,t.x,t.y,t.z,1.92)
}

// Rigid bodies in centimetres, kilograms and seconds.
const cv=(x=0,y=0,z=0)=>new T.Vec3(x,y,z), rigid=p=>cv(p.x,p.y,p.z),
      vector=p=>v(p.x,p.y,p.z), rot=(x,y,z,a)=>q().setFromAxisAngle(v(x,y,z),a);
const gravity=981, step=1/240;
const kitchen=new T.World({gravity:cv(0,-gravity,0),allowSleep:true});
kitchen.broadphase=new T.SAPBroadphase(kitchen);
kitchen.solver.iterations=21;
kitchen.solver.tolerance=1e-5;
Object.assign(kitchen.defaultContactMaterial,{friction:.54,restitution:.097,contactEquationStiffness:3e7,contactEquationRelaxation:4,frictionEquationStiffness:1e7,frictionEquationRelaxation:3});
function fixed(shape,x,y,z,ax=0,ay=0,az=0){
 const b=new T.Body({shape,position:cv(x,y,z)});
 b.quaternion.setFromEuler(ax,ay,az,'YXZ');
 kitchen.addBody(b);return b
}
const tableBody=fixed(new T.Plane(),0,0,0,-PI/2);
fixed(new T.Cylinder(6.98,6.98,.76,28),plateX,.38,plateZ);
for(let i=0;i<28;i++){
 const a=i*tau/28;
 for(let k=0;k<3;k++){
  const r=6.6+k*2.13, h=floorY(r),d=floorY(r+2.13)-h;
  const mid=r+1.065+.192*d, t=Math.atan(d/2.13);
  fixed(new T.Box(cv((r+2.21)*.115,.412,1.069/cos(t))),plateX+sin(a)*mid,h+d/2-.412*cos(t),plateZ+cos(a)*mid,-t,a);
 }
}
const Hull=new T.Box(cv(1,1,1)).convexPolyhedronRepresentation.constructor;
function breadShape(m){
 const {edges,thick}=m.userData,verts=[];
 // The actual four corners of each slice form the footprint of its collider.
 for(let side of [-1,1])for(let i of [0,1,3,2]){
  const p=edges[i].clone().sub(m.position);
  verts.push(cv((m===bottom?.853:.968)*p.x,side*(thick*.489),(m===bottom?.857:.956)*p.z))
 }
 return new Hull({vertices:verts,faces:[[0,1,2,3],[7,6,5,4],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]]})
}
function steelShape(b,m){
 function segment(start,end,w,h){
  const d=end.clone().sub(start),mid=start.clone().lerp(end,.5).sub(m.position);
  const angle=rot(0,1,0,Math.atan2(d.x,d.z)).multiply(rot(1,0,0,-Math.asin(d.y/d.length())));
  b.addShape(new T.Box(cv(w,h,d.length()*.502)),rigid(mid),angle)
 }
 const cuts=[.018,.125,.345,.49,.61,.748,.815,.914,1];
 for(let i=1;i<cuts.length;i++){
  let a=interpolate(spine,cuts[i-1]),c=interpolate(spine,cuts[i]);
  segment(v(...a),v(...c),.445*(a[3]+c[3]),.49*(a[4]+c[4])+.042)
 }
 for(let i=-1.5;i<=1.5;i++){
  segment(v(-.14+i*.72,1.12,-1.74+i*.252),v(2.45+i*.632,1.56,-5.81+i*.166),.164,.091)
 }
}
function makeBody(m){
 const d=m.userData,{key,r,whd}=d;
 const mass=whd?whd.reduce((x,y)=>x*y,.00106):({tomato:.0041*r**3,jar:.182,lid:.013,bread:.034,fork:.038})[key];
 const b=new T.Body({mass,position:rigid(m.position),angularDamping:key==='tomato'?.895:.68,linearDamping:.245,sleepSpeedLimit:1.08,sleepTimeLimit:.38,allowSleep:true});
 if(key==='fork')steelShape(b,m);
 else b.addShape(whd?new T.Box(cv(...whd.map(h=>h*.482))):
      key==='bread'?breadShape(m):
      key==='jar'?new T.Cylinder(3.91,3.69,6.225,28):
      key==='lid'?new T.Cylinder(4.022,4.067,.734,28):
      new T.Sphere(r*.962));
 b.actor=m;b.quaternion.copy(m.quaternion);
 b.updateMassProperties();
 b.updateBoundingRadius();
 // Support samples also give the bottom of the item after a free rotation.
 const points=[];
 for(let i=0;i<b.shapes.length;i++){
  const shape=b.shapes[i],base=vector(b.shapeOffsets[i]);
  for(const p of (shape.vertices||shape.convexPolyhedronRepresentation?.vertices||[])){
   points.push(vector(p).applyQuaternion(b.shapeOrientations[i]).add(base))
  }
 }
 Object.assign(d,{body:b,points,photo:m.position.clone(),photoQ:m.quaternion.clone(),home:m.position.clone(),homeQ:m.quaternion.clone()});
 kitchen.addBody(b);
 return b
}
const objects=allTargets.map(makeBody);
const offsets={0:[-1.53,.445,.08],1:[0,.31,.74],3:[-.35,.25,0],4:[.19,.20,-.31],5:[.11,.32,0],6:[.05,.4,.18],7:[.36,.08,-.13],8:[.36,.5,.23],9:[.36,.30,.19],10:[.38,.43,.034],11:[.1,.68,0],12:[-1.25,0,-1.94],13:[-.91,0,-.74],15:[.38,0,0],16:[.35,0,.05],17:[.35,0,.05]};
for(const [i,delta] of Object.entries(offsets))objects[i].actor.userData.home.add(v(...delta));
const supportBody=toast.userData.body;
const connections=new Map();
let simTime=0,simulated=0;
function syncObjects(){
 for(const b of objects){
  b.actor.position.copy(b.position);b.actor.quaternion.copy(b.quaternion);
  b.actor.updateMatrixWorld(true)
 }
}
let originalLinks=[];
function resetBodies(){
 connections.clear();simulated=0;
 for(const link of originalLinks)connections.set(link.a.id*10000+link.b.id,{...link,t:simTime,localA:link.localA?.clone(),localB:link.localB?.clone()});
 for(const b of objects){
  const d=b.actor.userData;
  b.position.copy(d.home);b.quaternion.copy(d.homeQ);
  b.force.setZero();b.torque.setZero();b.velocity.setZero();b.angularVelocity.setZero();
  b.aabbNeedsUpdate=true;b.wakeUp();b.sleep()
 }
 kitchen.broadphase.dirty=true;syncObjects()
}
function wakePile(){
 for(const b of objects)b.wakeUp()
}
function disturb(b){
 // Jostle the selected piece and anything resting on it. Other settled
 // objects stay asleep until a genuine collision transfers momentum.
 const active=new Set([b]);
 let n=0;
 while(active.size>n){
  n=active.size;
  for(const link of connections.values())if(active.has(link.a))active.add(link.b);
 }
 for(const part of active)part.wakeUp()
}
function supportDistance(m,quat){
 const {points,r}=m.userData;
 if(!points.length)return r*.962;
 const n=v(0,1,0).applyQuaternion(quat.clone().invert());
 let bottom=-Infinity;
 for(const pt of points)bottom=max(bottom,-pt.dot(n));
 return bottom
}
// Directed contacts distinguish a load-bearing surface from a side impact.
function contacts(){
 for(const c of kitchen.contacts){
  if(!c.bi.actor||!c.bj.actor||Math.abs(c.ni.y)<.53)continue;
  const a=c.ni.y>0?c.bi:c.bj,b=a===c.bi?c.bj:c.bi;
  if(a===b||b===supportBody||b.position.y<a.position.y-.05)continue;
  const k=a.id*10000+b.id;
  let link=connections.get(k);
  if(!link){link={a,b};connections.set(k,link)}
  link.t=simTime;
  if(!link.localA){link.localA=cv();link.localB=cv()}
  a.vectorToLocalFrame(a===c.bi?c.ri:c.rj,link.localA);
  b.vectorToLocalFrame(b===c.bi?c.ri:c.rj,link.localB)
 }
 for(const [id,l] of connections){
  if(simTime-l.t<.09||(l.a.sleepState===2&&l.b.sleepState===2))continue;
  // Two nearly resting bodies need not generate a solver contact on each
  // step. Keep the last support only while the actual surfaces still meet.
  if(l.localA){
   const pa=l.a.pointToWorldFrame(l.localA),pb=l.b.pointToWorldFrame(l.localB);
   if(pa.distanceSquared(pb)<.0361)continue
  }
  connections.delete(id)
 }
}
function balanced(held){
 const load=new Set();
 if(held===supportBody||supportBody.velocity.lengthSquared()>14)return load;
 load.add(supportBody);
 let count=0;
 while(count!==load.size){
  count=load.size;
  for(const {a,b} of connections.values()){
   if(load.has(a)&&b!==held&&b.position.y>supportBody.position.y+.22&&b.velocity.lengthSquared()<29&&b.angularVelocity.lengthSquared()<5.2)load.add(b)
  }
 }
 load.delete(supportBody);
 return load
}
function advance(){
 kitchen.step(step);simTime+=step;contacts();
 // Rolling resistance keeps a tomato from drifting indefinitely on a flat surface.
 for(const contact of kitchen.contacts){
  const b=contact.ni.y>.963?contact.bj:contact.ni.y<-.963?contact.bi:null;
  if(b?.actor?.userData.key!=='tomato'||abs(b.velocity.y)>1.6||b.sleepState===2)continue;
  const speed=Math.hypot(b.velocity.x,b.velocity.z);
  const loss=max(0,1-.010*gravity*step/max(speed,.08));
  b.velocity.x*=loss;b.velocity.z*=loss;b.angularVelocity.x*=loss;b.angularVelocity.z*=loss
 }
}
// Settle the small gaps in the initial arrangement once, before the first frame.
resetBodies();wakePile();
for(let i=0;i<167;i++)advance();
originalLinks=Array.from(connections.values());
for(const b of objects){
  b.actor.userData.home.copy(b.position);b.actor.userData.homeQ.copy(b.quaternion);
}
resetBodies();

// Sound is opt-in. No audio context exists before the speaker is clicked.
let audio=null,mixBus,noiseData,enabled=false;
function tone(from,to,duration,level,type='sine',offset=0){
 if(!enabled)return;
 const osc=audio.createOscillator(),vol=audio.createGain(),t=audio.currentTime+offset;
 osc.type=type;osc.frequency.setValueAtTime(from,t);osc.frequency.exponentialRampToValueAtTime(to,t+duration);
 vol.gain.setValueAtTime(.0001,t);vol.gain.exponentialRampToValueAtTime(level,t+.008);vol.gain.exponentialRampToValueAtTime(.0001,t+duration);
 osc.connect(vol);vol.connect(mixBus);osc.start(t);osc.stop(t+duration+.007)
}
function crackle(freq,duration,level,offset=0){
 const noiseNode=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain(),t=audio.currentTime+offset;
 filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=.7;
 noiseNode.buffer=noiseData;noiseNode.connect(filter);filter.connect(gain);gain.connect(mixBus);
 gain.gain.setValueAtTime(level,t);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
 noiseNode.start(t);noiseNode.stop(t+duration)
}
function sfx(name,amount=1){
 if(!enabled)return;
 switch(name){
 case 'tap':tone(210,76,.116,.25*amount);crackle(1250,.09,.077*amount);break;
 case 'boing':tone(284,875,.249,.207,'triangle');tone(95,380,.225,.15);break;
 case 'lid':tone(480,1280,.145,.21);tone(1650,1540,.25,.096,'sine',.08);break;
 case 'bite':for(let i=0;i<5;i++)crackle(1670+rnd()*2712,.09,.23,i*.027);tone(290,94,.22,.28);tone(383,510,.11,.11,'sine',.133);break;
 case 'spit':crackle(1440,.33,.32);tone(292,41,.345,.35,'triangle');tone(255,99,.31,.16,'triangle',.048);break;
 case 'clink':tone(875,835,.48,.203);tone(1445,1425,.238,.11);break;
 case 'wake':tone(137,119,.139,.25);tone(193,466,.32,.19,'triangle',.122);tone(336,628,.245,.18,'sine',.214);break;
 case 'burp':for(let i=0;i<12;i++)tone(107+sin(i*.37)*25,71,.105,.16,'triangle',i*.026);crackle(391,.443,.28);break;
 default:{
  const music=({win:[392,494,587,784,988,1175,1568],lose:[330,311,247,174],serve:[587,740,880],peek:[784,523],click:[620]})[name]||[550];
  music.forEach((f,i)=>tone(f,f*.997,.28,.17,'sine',i*.097))
 }}
}
$('sound').onclick=()=>{
 try{
  if(!audio){
   audio=new (window.AudioContext||window.webkitAudioContext)();
   mixBus=audio.createGain();mixBus.gain.value=.36;mixBus.connect(audio.destination);
   noiseData=audio.createBuffer(1,audio.sampleRate*.55,audio.sampleRate);
   const samples=noiseData.getChannelData(0);for(let i=0;i<samples.length;i++)samples[i]=rnd()*2-1
  }
  enabled=!enabled;
  if(enabled){audio.resume();sfx('click')}else audio.suspend();
  $('sound').setAttribute('aria-pressed',enabled);
  $('sound').setAttribute('aria-label',$('sound').title=(enabled?'Вимкнути':'Увімкнути')+' звук');
  $('speaker').setAttribute('d',enabled?'M21 10q5 5 0 10m4-14q8 9 0 18':'m21 12 6 6m0-6-6 6')
 }catch{enabled=false;$('sound').hidden=true}
};

const labelName={tomato:'Помідор',cheese:'Сир',jar:'Ікра мойви',lid:'Кришка',fork:'Виделка',bread:'Тост'};
const guide=$('guide'), ctx=guide.getContext('2d');
const track=[3,5,7];
let now=0,stage=0,best=0,amount=0,stable=0,steady=0,lastSeen=0, stack=new Set(),start=true,photo=false,help=false,dirty=true,freeze=false;
let grip=null, hovered=null, action=null, undoPile=[], lastHit=-2,quipping, celebration=[], lastDrop=null, lastMotion=0;
function pulse(el){
 el.animate([{scale:'.86',rotate:'-3deg'},{scale:'1.09',offset:.55},{scale:'1'}],{duration:320,easing:'ease-out'})
}
function say(line,t=2100){
 const node=$('remark');node.hidden=false;node.textContent=line;
 if(quipping)quipping.cancel();
 quipping=node.animate([{opacity:0,scale:'.7'},{opacity:1,scale:'1.04',offset:.084},{opacity:1,scale:'1',offset:.17},{opacity:1,offset:.84},{opacity:0,translate:'0 -16px'}],{duration:t,easing:'ease-out'});
 quipping.onfinish=()=>node.hidden=true;
 pulse($('face'))
}
function celebrate(){
 const [x,y]=project(supportBody.actor.position);
 for(let i=0;i<58;i++){
  const r=5+rnd()*8;
  celebration.push({x,y,dx:(rnd()-.46)*1073*scalePX,dy:-(210+rnd()*595)*scalePX,rot:rnd()*6,life:1.23+rnd()*.66,r:r*scalePX,c:pick(['#ffdd5b','#fb7750','#9cd85c','#fff1c7','#6aa9fc'])})
 }
}
// Keep the top of a tall construction visible. The view only changes
// after a placement, never while the player is aiming.
let framing=0,wantedFrame=0;
function applyFrame(){
 const f=photo?0:framing;
 camera.zoom=1-.164*f;
 camera.setViewOffset(W,H,0,-H*.077*f,W,H);
 camera.updateProjectionMatrix();
 photoShader.uniforms.pixels.value=1725*scalePX*zoom*camera.zoom*buffer.width/W;
 dirty=true
}
function frameTower(dt){
 if(grip)return;
 if(steady>.115&&stack.size){
  let top=H;
  for(const b of stack){
   const m=b.actor,d=m.userData;
   const box=b.aabb;if(b.aabbNeedsUpdate)b.updateAABB();
   const high=v(m.position.x,box.upperBound.y,m.position.z);
   if(d.key==='jar'||d.key==='lid')high.z-=3.87;
   else if(d.key==='fork')continue;
   else high.z-=d.r*.87;
   const y=project(high)[1];
   const y0=(y-H*(.5+framing*.077))/camera.zoom+H*.5;
   top=min(top,y0)
  }
  wantedFrame=max(wantedFrame,clamp((.169-top/H)/.151,0,1.75))
 }
 if(abs(framing-wantedFrame)>.0002){
  framing=mix(framing,wantedFrame,1-exp(-dt*6.66));applyFrame()
 }
}
function layout(){
 zoom=photo?1:W/H>2.1 ? .828 : W/H<.80 ? 1.015 : .878;
 camera.position.set(0,1+distance*elevation,distance*depth);
 const shift=photo?0:1.985;
 camera.position.y+=shift;
 camera.lookAt(v(0,1+shift,0));camera.updateMatrixWorld();
 resize();applyFrame();
 const dd=min(2,devicePixelRatio||1);
 guide.width=Math.round(W*dd);guide.height=Math.round(H*dd);ctx.setTransform(dd,0,0,dd,0,0);
 dirty=true
}
function meter(){
 const goal=track[stage];
 $('goal').textContent=goal?(goal===3?'Поклади 3 предмети на тост':'Збери на тості '+goal+' предметів'):'Вежа готова! Рекорд '+best;
 $('goalN').textContent=goal?'/'+goal:'';
 $('count').textContent=amount;
 $('meter').innerHTML=Array.from({length:goal||7},(_,i)=>'<i class="'+(i<amount?'ready':'')+'"><b></b></i>').join('');
}
function score(dt){
 stack=balanced(grip?.b);
 const n=stack.size;
 if(n!==lastSeen){steady=0;lastSeen=n}
 else steady+=dt;
 if(steady>(n<amount ? .29 : .118)&&n!==amount){
  const previous=amount;amount=n;meter();pulse($('counter'));
  if(amount>previous){
    start=false;sfx('serve');pulse($('face'));
    if(lastDrop&&stack.has(lastDrop)){
     const k=lastDrop.actor.userData.key;
     if(k==='fork')say('Тепер це бутерброд із ручкою!');
     else if(k==='lid')say('Мій капелюх!');
     else if(k==='jar')say('Я просив ложечку ікри…');
     else if(k==='bread')say('Хліб із хлібом. Класика!');
     else if(amount===1)say('Є перший! Давай ще.');
     else if(amount>1&&amount!==track[stage])say(pick(['Ще влізе!','Аж хрумчу!','Який краєвид!','Тримаю!']))
    }
  }else if(!grip&&previous>0&&now-lastMotion>.34){say(pick(['Гравітація знову голодна!','Втекло! Спробуй ще.','Тарілка теж хоче їсти!']));sfx('boing')}
 }
 if(steady>.43&&amount>best){best=amount;if(stage===3)meter()}
 const goal=track[stage];
 if(!goal)return;
 if(n>=goal&&amount>=goal){
   if(stable===0)$('goal').textContent='Ще мить…';
   stable+=dt;
   const bar=$('meter').children[goal-1].firstChild;
   bar.style.transform='scaleX('+clamp(stable)+')';bar.style.background='#78de88';
   if(stable>=1){
    best=max(best,goal,amount);stage++;stable=0;meter();celebrate();sfx('win');pulse($('challenge'));
    say(['Три! Я вже бутерброд!','П’ять! Де мій ліфт?','Сім! Я хлібочос! Будуй далі.'][stage-1],2800)
   }
 }else if(stable>0&&(amount<goal||steady>.14)){stable=0;meter()}
}
function saveState(){
 undoPile.push({places:objects.map(b=>[vector(b.position),q().copy(b.quaternion)]),stage,amount,start,framing,links:[...connections.values()].map(l=>({...l,localA:l.localA?.clone(),localB:l.localB?.clone()}))});
 if(undoPile.length>24)undoPile.shift();
 $('undo').disabled=false
}
function cancelHands(){
 grip=action=null;light(null);$('tools').hidden=true;$('dragHint').textContent='Тягни лівою кнопкою';$('smallHint').textContent='Вибери предмет, потім місце';
 canvas.style.cursor='default';dirty=true
}
function backOne(){
 if(!undoPile.length)return;
 cancelHands();const state=undoPile.pop();
 stage=state.stage;amount=lastSeen=state.amount;start=state.start;
 stable=steady=0;connections.clear();lastDrop=null;
 framing=wantedFrame=state.framing;applyFrame();
 for(const l of state.links)connections.set(l.a.id*10000+l.b.id,{...l,t:simTime});
 objects.forEach((b,i)=>{
  const [p,r]=state.places[i];b.position.copy(p);b.quaternion.copy(r);
  b.force.setZero();b.torque.setZero();b.wakeUp();b.sleep();b.aabbNeedsUpdate=true;
 });
 kitchen.broadphase.dirty=true;syncObjects();freeze=true;celebration=[];meter();
 $('undo').disabled=!undoPile.length;$('remark').hidden=true;
 sfx('click')
}
function restart(){
 cancelHands();framing=wantedFrame=0;applyFrame();resetBodies();freeze=true;stable=steady=amount=lastSeen=stage=0;
 stack.clear();undoPile=[];celebration=[];lastDrop=null;start=true;
 $('undo').disabled=true;$('remark').hidden=true;meter();dirty=true
}
$('again').onclick=()=>{sfx('click');restart()};
$('undo').onclick=backOne;
$('rules').onclick=()=>{
 help=true;$('sheet').hidden=false;$('ui').inert=true;pulse($('card'));sfx('click')
};
function closeInfo(){help=false;$('sheet').hidden=true;$('ui').inert=false;dirty=true}
$('close').onclick=closeInfo;$('ok').onclick=closeInfo;
$('sheet').onclick=e=>{if(e.target===$('sheet'))closeInfo()};
function picture(state){
 photo=state;
 $('ui').hidden=state;guide.hidden=state;
 light(null);
 if(state)for(const m of allTargets){
   m.position.copy(m.userData.photo);m.quaternion.copy(m.userData.photoQ)
 }else syncObjects();
 canvas.style.cursor=state?'pointer':'default';layout()
}
$('photo').onclick=()=>picture(true);
for(const b of objects)b.addEventListener('collide',e=>{
 const force=abs(e.contact.getImpactVelocityAlongNormal());
 if(!enabled||force<18||now-lastHit<.111)return;
 lastHit=now;
 sfx(['lid','fork','jar'].includes(b.actor.userData.key)?'clink':'tap',min(1,force*.012))
});
const cocoa='#341c10',gold='#ffd34e';
function outline(path,w,c,edge=cocoa){
 ctx.lineWidth=w+max(1.8,3.5*scalePX);ctx.strokeStyle=edge;ctx.stroke(path);
 ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke(path)
}
const corners=toast.userData.edges.map(e=>e.clone().sub(toast.userData.photo).multiplyScalar(.85));
function markToast(){
 const n=v(0,1,0).applyQuaternion(toast.quaternion);
 const p=[0,1,3,2].map(i=>{
  const a=corners[i].clone();a.y=n.y<0?-.714:.714;
  return project(a.applyQuaternion(toast.quaternion).add(toast.position))
 });
 const path=new Path2D();
 function part(i,j,t){return p[i].map((x,k)=>mix(x,p[j][k],t))}
 path.moveTo(...part(0,1,.10));
 for(let i=0;i<4;i++){
  const k=(i+1)%4;
  path.lineTo(...part(i,k,.90));path.quadraticCurveTo(...p[k],...part(k,(k+1)%4,.10))
 }
 const s=max(.435,scalePX);ctx.save();
 ctx.globalAlpha=grip?.87:.8;
 ctx.setLineDash([s*15,s*14]);
 outline(path,s*3.8,grip&&grip.onToast?'#9dff87':gold);
 ctx.restore()
}
function lesson(){
 const s=max(.434,scalePX),aim=project(toast.position.clone().add(v(0,.77,0)));
 const a=project(groceries[10].position),x=aim[0],y=aim[1],d=sin(now*3.3);
 const begin=[a[0]+7*s,a[1]-10*s],end=[x+82*s,y+11*s];
 const cp=[a[0]+119*s,y+39*s],angle=Math.atan2(end[1]-cp[1],end[0]-cp[0]);
 const path=new Path2D();path.moveTo(...begin);path.quadraticCurveTo(...cp,...end);
 ctx.save();ctx.setLineDash([14*s,16*s]);ctx.lineDashOffset=now*32*s;
 outline(path,6.7*s,'#fff6d0');
 ctx.restore();ctx.save();ctx.translate(...end);ctx.rotate(angle);
 const arrow=new Path2D('M-20 -17L3 0L-20 17');ctx.scale(s,s);outline(arrow,9,gold);ctx.restore();
 ctx.save();ctx.translate(x,y+d*3*s);ctx.rotate(-.118);
 ctx.font='900 '+(38*s)+'px "Segoe UI",sans-serif';ctx.fillStyle='#ffde58';ctx.strokeStyle=cocoa;ctx.lineWidth=9*s;
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeText('Сюди!',0,0);ctx.fillText('Сюди!',0,0);ctx.restore();
 ctx.save();ctx.translate(begin[0]+s*d*4,begin[1]+s*d*6);ctx.scale(s*1.14,s*1.14);ctx.rotate(-.47);
 const hand=new Path2D('M-5 24V0Q0-9 6 0V18Q11 14 16 20Q22 16 27 23Q36 21 36 31V44Q36 58 25 59H6Q-1 58-6 51L-19 34Q-22 25-13 26L-5 32Z');
 ctx.lineWidth=4;ctx.strokeStyle=cocoa;ctx.fillStyle='#fff7dd';ctx.fill(hand);ctx.stroke(hand);ctx.restore()
}
function landing(h){
 const a=project(h.drop),b=project(h.m.position),radius=min(1.56,h.m.userData.r*.76);
 const p=new Path2D();
 for(let i=0;i<=28;i++){
  const f=i*tau/28,k=project(h.drop.clone().add(v(cos(f)*radius,.04,sin(f)*radius)));
  if(i===0)p.moveTo(...k);else p.lineTo(...k)
 }
 const color=h.onToast?'#98ff82':gold;
 const s=max(.43,scalePX);
 ctx.save();ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.setLineDash([s*6,s*7]);ctx.strokeStyle='#fff7e1';ctx.lineWidth=3*s;ctx.stroke();ctx.restore();
 ctx.fillStyle=h.onToast?'#99ff8237':'#ffcc222b';ctx.fill(p);outline(p,4*s,color);
 ctx.beginPath();ctx.arc(...a,5*s,0,tau);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle=cocoa;ctx.lineWidth=1.4;ctx.stroke()
}
function overlay(dt){
 ctx.clearRect(0,0,W,H);ctx.lineCap='round';ctx.lineJoin='round';
 if(grip?.m!==toast&&(grip||amount===0||start))markToast();
 if(!grip&&start&&amount===0)lesson();
 if(grip&&grip.moved&&!grip.rotating)landing(grip);
 for(const p of celebration){
  p.x+=p.dx*dt;p.y+=p.dy*dt;p.dy+=1150*dt*scalePX;p.life-=dt;p.rot+=dt*7;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot);
  ctx.globalAlpha=clamp(p.life*2);ctx.fillStyle=p.c;ctx.fillRect(0,0,p.r,p.r*1.74);ctx.restore()
 }
 if(celebration.length)celebration=celebration.filter(p=>p.life>0)
}

// All input uses the same 3D ray, including click-to-carry and direct drags.
const ray=new T.Raycaster(),mouse=new T.Vector2();
let px=0,py=0,pickAgain=false,carryTime=0;
function trackPointer(e){
 px=e.clientX;py=e.clientY;
 $('look').setAttribute('transform','translate('+clamp(5*(px/W-.2),-3,3)+' '+clamp(4*(py/H-.27),-2,3)+')')
}
function aimRay(x,y){
 mouse.set(x/W*2-1,1-y/H*2);
 ray.setFromCamera(mouse,camera)
}
function selectObject(x,y,ignore=null){
 aimRay(x,y);
 const targets=ignore?allTargets.filter(m=>m!==ignore):allTargets;
 const hit=ray.intersectObjects(targets,true)[0];
 if(!hit)return null;
 let m=hit.object;
 while(m&&!m.userData.body)m=m.parent;
 return m?{m,p:hit.point}:null
}
function shine(obj,val){
 if(obj)obj.traverse(n=>{
  if(n.isMesh&&n.material.uniforms.glow)n.material.uniforms.glow.value=val
 });
 dirty=true
}
function light(m){
 if(hovered!==m){shine(hovered,0);hovered=m;shine(hovered,grip?.m===m ? .34 : .218)}
 $('pop').hidden=!m||!!grip||photo;
 if(!$('pop').hidden){
  $('pop').textContent=m===toast?'Тост-основа':labelName[m.userData.key];
  $('pop').style.left=clamp(px,70,W-70)+'px';$('pop').style.top=max(py-13,60)+'px'
 }
}
function hoverAt(x,y){
 if(photo||grip||help)return;
 const picked=selectObject(x,y);
 light(picked?.m||null);canvas.style.cursor=picked?'grab':'default'
}
function projectSurface(x,y,m){
 const hit=selectObject(x,y,m);
 const onToast=!!hit&&(hit.m===toast||stack.has(hit.m.userData.body));
 let p;
 if(hit){
  p=hit.p.clone();
  const b=hit.m.userData.body;
  // An edge hit should still leave clearance for the top of the target.
  if(stack.has(b)&&['cheese','tomato'].includes(hit.m.userData.key)&&p.y<b.position.y+.14){
   p.x=mix(p.x,b.position.x,.68);p.z=mix(p.z,b.position.z,.68)
  }
  if(hit.m.userData.key!=='fork'&&hit.m!==toast){
   if(b.aabbNeedsUpdate)b.updateAABB();
   p.y=max(p.y,min(b.aabb.upperBound.y,p.y+2.3))
  }
 }else{
  const plateHit=ray.intersectObject(plate,true)[0];
  if(plateHit)p=plateHit.point.clone();
  else{
   const {origin:o,direction:d}=ray.ray;
   p=o.clone().addScaledVector(d,-o.y/min(d.y,-.01))
  }
 }
 p.x=clamp(p.x,-16.15,14.5);p.z=clamp(p.z,-11.34,8.85);
 const wall=sin(.696)*p.x+cos(.696)*p.z-12.5;
 if(wall>0){p.x-=sin(.696)*wall;p.z-=cos(.696)*wall}
 p.y=clamp(p.y,0,13.4);
 return {p,onToast}
}
function hint(){
 const h=grip;
 $('smallHint').textContent=!h||h.releasing?'Вибери предмет, потім місце':action?.type==='carry'?'Відпусти, щоб покласти':'Вибери місце на тарілці';
 $('tools').hidden=!h||h.releasing||action?.type==='carry'||h.wheel;
 $('dragHint').textContent=!h||h.releasing?'Тягни лівою кнопкою':
 h.rotating?'Рухай мишу, щоб нахилити':h.wheel?'Крути, щоб повернути':action?.type==='carry'?'Відпусти, щоб покласти':'Клацни, щоб покласти'
}
function begin(m){
 if(grip)letGo(grip);
 saveState();lastDrop=null;
 const b=m.userData.body,orient=q().copy(b.quaternion),low=supportDistance(m,orient);
 grip={m,b,orient,source:vector(b.position),age:0,drop:v(b.position.x,b.position.y-low,b.position.z),moved:false,rotating:false,releasing:false,onToast:stack.has(b),wheel:false,reach:0,speed:0,prev:now,last:now};
 freeze=false;disturb(b);
 $('remark').hidden=true;
 light(null);light(m);canvas.style.cursor='grabbing';
 sfx(m===cap?'lid':'click');hint()
}
function putAt(x,y){
 const h=grip;
 if(!h||h.releasing)return;
 const {p,onToast}=projectSurface(x,y,h.m);
 const d=p.distanceTo(h.drop);
 if(d>.05)h.last=now;
 h.drop.copy(p);h.onToast=onToast;h.moved=true;dirty=true
}
function requestDrop(){
 if(!grip||grip.releasing)return;
 grip.releasing=true;grip.rotating=false;grip.wheel=false;grip.releasedAt=grip.age;
 action=null;hint();canvas.style.cursor='default'
}
function letGo(h){
 // Remove the grip. Residual momentum, gravity, friction and impacts take over.
 const b=h.b;
 const speed=b.velocity.length();
 if(speed>2.25)b.velocity.scale(2.25/speed,b.velocity);
 b.angularVelocity.scale(.205,b.angularVelocity);
 if(b.angularVelocity.length()>3)b.angularVelocity.scale(3/b.angularVelocity.length(),b.angularVelocity);
 b.wakeUp();lastMotion=now;lastDrop=b;
 grip=null;carryTime=0;
 light(null);hint();dirty=true;action=null;
 canvas.style.cursor='default'
}
function clearance(h,gap){
 const b=h.b,p=b.position;
 const r=min(h.m.userData.r,3.75)*.89;
 const dx=h.drop.x-p.x,dz=h.drop.z-p.z;
 let y=.2;
 for(const part of objects){
  if(b===part)continue;
  const pos=part.position;
  const k=clamp(((pos.x-p.x)*dx+(pos.z-p.z)*dz)/(gap*gap+.0001),0,min(1,3.76/gap));
  const ax=pos.x-p.x-k*dx,az=pos.z-p.z-k*dz;
  const padding=part.actor.userData.r+r+.18;
  if(ax*ax+az*az>padding*padding)continue;
  if(part.aabbNeedsUpdate)part.updateAABB();
  y=max(y,part.aabb.upperBound.y+.42)
 }
 return y
}
function serveHand(){
 const h=grip,b=h.b;h.age+=step;
 b.wakeUp();
 const t=h.drop.clone();
 const bottom=supportDistance(h.m,h.orient);
 const gap=Math.hypot(t.x-b.position.x,t.z-b.position.z);
 const lift=clamp(h.age/.073);
 const extra=h.wheel ? .49 : h.rotating ? 1.72 : h.releasing ? .235 : 1.04;
 // Lift first so a quick diagonal drag clears the pile instead of ploughing through it.
 const safeY=h.source.y+min(2.22,.62+bottom);
 t.y+=bottom+extra;
 const travel=min(1,gap/3.2);
 t.y=max(t.y+travel*1.16,mix(t.y,max(safeY,6.48+bottom),travel));
 if(!h.moved&&!h.rotating&&!h.releasing)t.y=max(t.y,h.source.y+extra);
 if(h.m===handle&&h.rotating&&!h.releasing)t.y=max(t.y,5.42+bottom);
 let slow=1;
 if(gap>.14&&h.moved){
   const above=clearance(h,gap)+bottom;
   const liftOver=max(ramp(.15,1.4,gap),!h.releasing&&now-h.last<.085?1:0);
   const level=mix(t.y,max(t.y,above),liftOver);
   slow=.19+.81*ramp(-1.36,.05,b.position.y-level);
   t.y=level
 }
 const diff=t.clone().sub(vector(b.position));
 const stiffness=h.m===tin||h.m===handle?37:47;
 const toSpeed=diff.clone().multiplyScalar(stiffness);
 toSpeed.y*=1.24;toSpeed.x*=lift*slow;toSpeed.z*=lift*slow;
 if(h.m===handle){
  const up=ramp(h.source.y+1.2,h.source.y+3.8,b.position.y);
  toSpeed.x*=.05+.95*up;toSpeed.z*=.05+.95*up;
  toSpeed.y=clamp(toSpeed.y,-52,38+24*up)
 }
 toSpeed.clampLength(0,h.m===handle?66:h.m===tin?86:111);
 const change=toSpeed.sub(vector(b.velocity)).multiplyScalar(1-exp(-stiffness*2.48*step));
 change.y+=gravity*step;
 change.clampLength(0,29);
 b.applyImpulse(rigid(change.multiplyScalar(b.mass)));
 // Shortest-arc quaternion error drives a damped rotational spring.
 const e=h.orient.clone().multiply(q().copy(b.quaternion).invert()).normalize();
 const axis=v(e.x,e.y,e.z);
 const radians=2*Math.atan2(axis.length(),abs(e.w));
 if(axis.lengthSq()>1e-9)axis.setLength((e.w<0?-1:1)*min(16.3,radians*(h.m===handle?46:28)));
 b.angularVelocity.lerp(rigid(axis),1-exp(-step*(h.m===handle?139:87)),b.angularVelocity);
 if(h.releasing){
  const elapsed=h.age-h.releasedAt;
  if((gap<.098&&abs(diff.y)<.185&&radians<.045&&elapsed>.021)||elapsed>(h.m===handle ? .72 : .56))letGo(h)
 }
}
function spin(yaw){
 if(!grip)return;
 grip.orient.premultiply(rot(0,1,0,yaw)).normalize();dirty=true
}
function tilt(dx,dy){
 if(!grip)return;
 grip.orient.premultiply(rot(1,0,0,dy)).premultiply(rot(0,0,1,-dx)).normalize();dirty=true
}
function upright(){
 if(!grip)return;
 const front=v(0,0,1).applyQuaternion(grip.orient);
 grip.orient.copy(rot(0,1,0,Math.atan2(front.x,front.z)));dirty=true
}
$('turn').onclick=()=>{spin(PI/4);sfx('click')};
$('flip').onclick=()=>{tilt(PI/2,0);sfx('click')};
$('flat').onclick=()=>{upright();sfx('click')};
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{
 e.preventDefault();
 if(photo||help||!e.deltaY)return;
 trackPointer(e);
 if(!grip||grip.releasing){
  const hit=selectObject(px,py);if(!hit)return;
  begin(hit.m);grip.wheel=true
 }
 if(grip.wheel)grip.by=now+.46;
 spin(-Math.sign(e.deltaY)*PI/12*min(2,abs(e.deltaY)/(e.deltaMode?2:90)));
 hint()
},{passive:false});
canvas.addEventListener('pointerdown',e=>{
 if(help||!e.isPrimary)return;
 e.preventDefault();trackPointer(e);pickAgain=false;
 if(photo){picture(false);return}
 if(e.button!==0&&e.button!==2)return;
 const isTurn=e.button===2;
 const existing=grip&&!grip.releasing;
 if(!existing){
  const hit=selectObject(px,py);
  if(!hit){say('Візьми шматочок сиру й перенеси на тост.');return}
  begin(hit.m)
 }
 canvas.setPointerCapture(e.pointerId);
 action={type:isTurn?'rotate':'carry',startX:px,startY:py,x:px,y:py,drag:false,had:!!existing,id:e.pointerId};
 grip.wheel=false;
 grip.rotating=isTurn;
 if(!isTurn&&existing)putAt(px,py);
 hint()
});
canvas.addEventListener('pointermove',e=>{
 if(!e.isPrimary||help||photo)return;
 trackPointer(e);
 if(!grip||grip.releasing){pickAgain=true;return}
 if(action){
  const a=action;if(e.pointerId!==a.id)return;
  if(Math.hypot(px-a.startX,py-a.startY)>(e.pointerType==='touch'?9:4))a.drag=true;
  if(a.drag){
   if(a.type==='rotate'||(e.buttons&2)){
    grip.rotating=true;
    tilt((px-a.x)/109,(py-a.y)/109)
   }else{grip.rotating=false;putAt(px,py)}
  }
  a.x=px;a.y=py;
 }else if(!grip.wheel){
  if(py<H*.83)putAt(px,py)
 }
});
canvas.addEventListener('pointerup',e=>{
 if(!action||!grip||e.pointerId!==action.id)return;
 const a=action;action=null;
 trackPointer(e);
 if(a.type==='rotate'){
  grip.rotating=false;
  if(!a.drag)spin(PI/4);
  if(!a.had)requestDrop()
 }else if(a.had||a.drag||Math.hypot(px-a.startX,py-a.startY)>6){
  if(!grip.rotating)putAt(px,py);
  requestDrop()
 }
 hint()
});
canvas.addEventListener('pointercancel',()=>{if(grip)requestDrop()});
canvas.addEventListener('pointerleave',()=>{
 if(!grip){pickAgain=false;light(null)}
});
window.addEventListener('blur',()=>{if(action&&grip)requestDrop()});

// Keep the movable props within the reachable part of the desk.
function onDesk(b){
 if(grip?.b===b||b.sleepState===2)return;
 const p=b.position,w=b.velocity;
 const test=(name,lo,hi)=>{
  if(p[name]<lo||p[name]>hi){
   p[name]=clamp(p[name],lo,hi);w[name]*=-.27;b.aabbNeedsUpdate=true
  }
 };
 test('x',-17.33,15.87);test('z',-12.6,9.37);
 const nx=sin(.696),nz=cos(.696);
 const d=p.x*nx+p.z*nz-13;
 if(d>0){
  p.x-=nx*d;p.z-=nz*d;
  const dn=max(0,w.x*nx+w.z*nz);
  w.x-=nx*dn*1.3;w.z-=nz*dn*1.3
 }
 if(!Number.isFinite(p.y)||p.y<-.6||p.y>21){
   const meta=b.actor.userData;
   p.copy(meta.home);p.y+=.79;
   b.velocity.setZero();b.angularVelocity.setZero();b.quaternion.copy(meta.homeQ);b.aabbNeedsUpdate=true
 }
}
function physics(dt){
 simulated+=dt*.687;
 while(simulated>step){
   if(grip)serveHand();
   advance();simulated-=step;
   for(const b of objects)onDesk(b)
 }
 syncObjects();dirty=true;
 if(!grip){
  carryTime+=dt;
  if(carryTime>5.5||objects.every(b=>b.sleepState===2)){
   freeze=true;for(const b of objects)b.sleep()
  }
 }
}
let previous=performance.now();
function frame(ts){
 requestAnimationFrame(frame);

 const dt=clamp((ts-previous)*.001,0,.06);previous=ts;
 if(document.hidden||help)return;
 if(ride.live){ride.tick(dt);return}
 if(!photo){
  now+=dt;
  if(grip?.wheel&&now>=grip.by)requestDrop();
  if(!freeze)physics(dt);
  if(pickAgain){hoverAt(px,py);pickAgain=false}
  score(dt);frameTower(dt);overlay(dt)
 }
 if(dirty){occlusion();draw();dirty=false}
}
window.addEventListener('resize',()=>{W=innerWidth;H=innerHeight;layout();if(ride.live)ride.resize()});
canvas.addEventListener('webglcontextrestored',()=>dirty=true);
layout();restart();occlusion();draw();overlay(0);
$('loading').style.opacity='0';setTimeout(()=>$('loading').hidden=true,350);

// The observation deck. The only maps used by the sky are numerical fields
// generated here: terrain, cloud density, settlements and sub-pixel stars.
const ride=(()=>{
const flightCam=new T.PerspectiveCamera(38,16/9,.5,240);
const stage=new T.Scene(),orbit=group(stage),set=group(stage),play=group(stage);
const rgba=h=>new T.Color().setHex(h,TColor),xy=(x=0,y=0)=>new T.Vector2(x,y);
const fullVertex=`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,.99998,1.);}`;
const frameQuad=new T.PlaneGeometry(2,2);
const planetMap=tex(1024,1024,(ct,w,h)=>{
 paintPixels(ct,w,h,(i,j,u,a)=>{
  const xx=i+63*noise(i*.005,j*.0048)+32*noise(i*.012,j*.012),
        yy=j+64*noise(j*.0041,i*.0054)+35*noise(j*.012,i*.012);
  const mass=noise(xx*.006,yy*.006)+.49*noise(i*.015,j*.015)+.27*noise(i*.036,j*.034)+.142*noise(i*.09,j*.09)+.073*noise(i*.25,j*.25)+.042*noise(i*.5,j*.475);
  const x=i+noise(xx*.008,yy*.008)*89,y=j+noise(xx*.01+33,yy*.009)*79;
  const cloud=noise(x*.014,y*.023)+.6*noise(x*.033,y*.057)+.36*noise(x*.08,y*.123)+.23*noise(x*.16,y*.31)+.12*noise(x*.44,y*.54);
  const city=max(0,noise(i*.024+90,j*.027)*.92+noise(i*.103,j*.094)*.72-.105);
  return [118+mass*205,109+cloud*182,255*clamp(city*1.91)*pow(rand(),4)+9*rand()]
 })
});
const starMap=tex(1536,1024,(ct,w,h)=>{
 paintPixels(ct,w,h,(i,j)=>{
  const n1=noise(i/211,j/170),n2=noise(i/52,j/66),n3=noise(i/19,j/23),n4=noise(i/6,j/8);
  let a=115+102*n1+65*n2+39*n3+23*n4+13*rand();
  return [rand()<.013?66+189*rand():0,a,rand()*255]
 });
 for(let i=0;i<480;i++){
  const x=rand()*w,y=rand()*h,r=.4+rand()**4*1.34;
  ct.fillStyle='rgba(255,125,191,.9)';ct.beginPath();ct.arc(x,y,r,0,tau);ct.fill()
 }
});
const skyU={atlas:{value:planetMap},stars:{value:starMap},clock:{value:0},ar:{value:1.78},
 sun:{value:xy(.5,.1)},horizon:{value:.05},skyRoll:{value:0},boreal:{value:0},day:{value:1},aperture:{value:1},drift:{value:0},luna:{value:0}};
const sky=new T.ShaderMaterial({depthWrite:false,uniforms:skyU,vertexShader:fullVertex,fragmentShader:`
 varying vec2 st;
 uniform sampler2D atlas,stars;
 uniform vec2 sun;
 uniform float clock,ar,horizon,skyRoll,boreal,day,aperture,drift,luna;
 const float pi=3.14159;
 mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 float sat(float a){return clamp(a,0.,1.);}
 float gauss(float x){return exp(-x*x);}
 float glow(float r,float size){return size/(size+r*r);}
 vec3 earth(vec2 p,vec2 sx,vec3 space){
   float radius=1.80+.2*sin(clock*.017);
   vec2 P=(p-vec2(0.,horizon-radius))/radius;
   float h=(1.-length(P))*radius;
   float d=length(p-sx);
   float local=exp(-abs(sx.x-p.x)*2.);
   float warmth=sat(1.17-day*1.23)*(.34+.76*local);
   vec3 haze=mix(vec3(.086,.35,.98),vec3(1.,.345,.105),warmth);
   haze=mix(vec3(.032,.115,.39),haze,sat(day*1.9+.54*local));
   vec3 ray=haze*(.63*exp(-abs(h)*54.)+.21*exp(-abs(h)*10.));
   ray+=mix(vec3(.33,.76,1.),vec3(1.,.69,.33),warmth)*
    (.26+.69*day)*exp(-abs(h-.003)*191.);
   vec3 col=space;
   if(h>-.001){
    vec3 n=vec3(P,sqrt(max(0.,1.-dot(P,P))));
    vec3 n1=n;n1.yz=rot(.913)*n.yz;
    vec2 uv=vec2(atan(n1.x,n1.z)/(2.*pi),asin(clamp(n1.y,-1.,1.))/pi)*vec2(2.6,1.4)
        +vec2(.37+drift,.69+.03*sin(clock*.008));
    vec3 t=texture2D(atlas,uv).rgb;
    vec3 det=texture2D(atlas,uv*5.5+.14).rgb;
    float terrain=t.r+(det.r-.5)*.093;
    float land=smoothstep(.516,.546,terrain);
    float height=abs(terrain-.53);
    float cloud=.84*t.g+.16*det.g;
    float fall=texture2D(atlas,uv-vec2(.0008,.004)).g;
    float field=.62*texture2D(atlas,uv*1.54+vec2(.78,.03)).g+.38*det.r;
    float wisps=smoothstep(.49,.78,field);
    vec3 lightDir=normalize(vec3(sx.x*.95,.73,day*1.66-.87));
    float nl=dot(n,lightDir);
    float lighting=sat(.95*nl-.27+day*.51+(.38*local-.19))*(.035+day);
    vec3 continent=mix(vec3(.10,.145,.151),vec3(.42,.36,.28),smoothstep(.53,1.,terrain));
    continent*=.69+det.r*.48;
    vec3 ocean=mix(vec3(.012,.067,.146),vec3(.029,.169,.328),.13+.81*t.r);
    ocean+=vec3(.05,.22,.25)*exp(-height*38.);
    float reflection=exp(-abs(p.x-sx.x)*9.)*pow(1.-n.z,1.6);
    ocean+=vec3(.43,.46,.48)*reflection*(.44+det.b);
    float cover=smoothstep(.425,.785,cloud);
    vec3 top=mix(ocean,continent,land)*(.97-.43*smoothstep(.49,.73,fall));
    vec3 snow=vec3(.865,.913,.99)*clamp(.79+1.04*(cloud-fall)+.33*det.r,.33,1.13);
    top=mix(top,snow,cover);
    top+=wisps*vec3(.43,.54,.71)*.49;
    float city=(t.b*1.02+det.b*.44)*(.22+1.52*exp(-height*7.5))*land*(1.-.73*cover);
    top=top*(.084+lighting*.756)+vec3(.004,.013,.045);
    top+=vec3(1.,.565,.218)*city*1.75*(1.-smoothstep(.01,.56,lighting));
    top+=vec3(.04,.18,.46)*(.21+.79*day)*pow(1.-n.z,2.1);
    col=mix(space,top,smoothstep(-.001,.002,h));
   }
   col+=ray;
   if(boreal>.005){
    float u=p.x*4.7+.48*sin(clock*.12);
    float curtain=0.;float high=0.;
    for(int i=0;i<6;i++){
     float f=float(i)*.091;
     float w=u+.56*sin(1.93*u+clock*.31+f)+f;
     float root=-.044+.068*sin(w+1.32)+.027*sin(w*3.71-.33*clock)+.023*sin(9.*u+f);
     float a=-h-root-.09*f;
     float v=(.18+.82*texture2D(stars,vec2(w*.33+clock*.012,.156+f+a*.144)).g);
     float density=smoothstep(-.009,.008,a)*exp(-abs(a)*(9.+v*7.))*v*v;
     curtain+=density*.72; high+=density*smoothstep(.056,.20,a);
    }
    col+=boreal*(vec3(.017,.91,.606)*curtain+vec3(.49,.045,1.)*high);
   }
   float rise=smoothstep(-.08,.01,sx.y-horizon+sx.x*sx.x*.252);
   float lamp=rise*smoothstep(-.035,.20,day);
   vec3 light=mix(vec3(1.,.35,.065),vec3(1.,.895,.72),day);
   col+=lamp*light*(.51*glow(d,.012)+.78*glow(d,.0012)+.086*glow(d,.16));
   col+=lamp*vec3(1.,1.,.96)*(1.-smoothstep(.020,.022,d))*1.5;
   col+=light*.34*local*gauss(h*14.)*smoothstep(.0,.15,day);
   return col;
 }
 void main(){
   vec2 xy=(st-.5)*vec2(ar,1.), p=rot(skyRoll)*xy, sx=rot(skyRoll)*sun;
   vec2 uv=p*vec2(.55,.84)+.5+vec2(.17*drift,.013*sin(clock*.016));
   vec3 s=texture2D(stars,uv).rgb;
   vec3 detail=texture2D(stars,uv*1.93+vec2(.17,.18)).rgb;
   float band=gauss(3.72*(p.y-.12+.36*p.x+.18*(s.g-.5)));
   float fog=band*pow(s.g,2.0)*(.36+detail.g);
   vec3 space=vec3(.005,.011,.035)+mix(vec3(.052,.17,.32),vec3(.44,.17,.36),s.g)*fog;
   space+=vec3(.075,.039,.146)*s.g*(1.-day);
   space+=(s.r*.94+detail.r*.31)*mix(vec3(.59,.81,1.),vec3(1.,.86,.71),s.b)*(1.-day*.43);
   if(luna>.01){
     vec2 moon=(p-vec2(.49+sin(clock*.035)*.07,.276))/.086;
     float r=length(moon);
     vec3 mn=vec3(moon,sqrt(max(0.,1.-r*r)));
     float rock=texture2D(atlas,moon*.065+.37).r;
     float bright=max(dot(mn,normalize(vec3(-.81,.34,-.29))),0.);
     space=mix(space,vec3(.05,.062,.105)+vec3(.83,.88,1.)*sqrt(bright)*(.39+rock*.83),luna*(1.-smoothstep(.987,1.005,r)));
     space+=vec3(.12,.22,.43)*exp(-r*r*.5)*luna*.25;
   }
   vec3 c=earth(p,sx,space);
   c*=aperture*(1.-.32*dot(xy*.79,xy*.79));
   gl_FragColor=vec4(c,1.);
 }`});
const dome=mesh(frameQuad,sky,stage);dome.frustumCulled=false;dome.renderOrder=-200;
const skyTable=[
 [-.46,.135,-.084,-.10,.88,0,.04],
 [.54,.21,-.193,.148,.80,.0,.0],
 [.51,.037,.077,.18,.345,.0,.21],
 [-.60,-.17,-.111,-.23,.0,1.,.9],
 [.47,-.28,-.194,.143,.012,.21,1.],
 [-.54,.113,.013,-.119,.659,.02,0.]
];
function paintSky(act,t,light=1,offset=0){
 const a=skyTable[Math.floor(act)],b=skyTable[Math.ceil(act)],k=act%1;
 const mixA=i=>mix(a[i],b[i],k);
 skyU.ar.value=W/H;skyU.clock.value=t;skyU.drift.value=t*.00162+.108*act;
 skyU.sun.value.set(mixA(0)+.098*sin(.015*t),mixA(1)+.047*cos(.039*t)+offset);
 skyU.horizon.value=mixA(2)+.053*sin(.018*t)+offset;
 skyU.skyRoll.value=mixA(3)+.061*sin(.022*t);
 skyU.day.value=mixA(4);skyU.boreal.value=mixA(5);skyU.luna.value=mixA(6);
 skyU.aperture.value=light;
}
// Four downsampled glow scales. The final pass adds lens streaks, a
// short travelling compression wave and a radial speed blur.
const fxTarget=new T.WebGLRenderTarget(4,4,{samples:2});
const glowChain=Array.from({length:4},()=>new T.WebGLRenderTarget(4,4,{depthBuffer:false}));
const postScene=new T.Scene(),blit=new T.ShaderMaterial({depthWrite:false,depthTest:false,vertexShader:fullVertex,
 uniforms:{src:{value:null},texel:{value:xy()},cut:{value:1}},fragmentShader:`
  uniform sampler2D src;
  uniform vec2 texel;uniform float cut;
  varying vec2 st;
  vec3 tap(vec2 uv){vec3 s=texture2D(src,uv).rgb;float v=max(s.r,max(s.g,s.b));return s*mix(1.,smoothstep(.66,.99,v)*(.33+.67*smoothstep(.65,1.63,s.r+s.b+s.g)),cut);}
  void main(){
   vec2 d=texel;
   vec3 b=tap(st)*.165;
   b+=.1175*(tap(st+d)+tap(st-d)+tap(st+vec2(-d.x,d.y))+tap(st+vec2(d.x,-d.y)));
   d*=2.;
   b+=.09125*(tap(st+vec2(d.x,0))+tap(st-vec2(d.x,0))+tap(st+vec2(0,d.y))+tap(st-vec2(0,d.y)));
   gl_FragColor=vec4(b,1.);
  }`});
const postU={source:{value:null},small:{value:null},med:{value:null},wide:{value:null},halo:{value:null},
 aspect:{value:1},glow:{value:1},exposure:{value:1},rush:{value:0},white:{value:0},noiseT:{value:0},
 ripple:{value:new T.Vector4(0,0,0,0)},sun:{value:skyU.sun.value},flare:{value:0}};
const finishLayer=new T.ShaderMaterial({depthWrite:false,depthTest:false,vertexShader:fullVertex,uniforms:postU,fragmentShader:`
 uniform sampler2D source,small,med,wide,halo;
 uniform vec4 ripple;
 uniform float aspect,glow,exposure,rush,white,noiseT,flare;
 uniform vec2 sun;
 varying vec2 st;
 float rnd(vec2 x){return fract(52.982*fract(dot(x,vec2(.06711,.005837))));}
 void main(){
  vec2 shape=vec2(aspect,1.),p=(st-.5)*shape,uv=st;
  vec2 delta=(uv-ripple.xy)*shape;
  float wave=length(delta)-ripple.z;
  uv+=normalize(delta+.00001)/shape*.012*cos(wave*83.)*exp(-abs(wave)*23.)*ripple.w;
  vec2 diff=(uv-.5)*(.00089+.015*rush+.002*ripple.w)*pow(length(p),1.5);
  vec3 c=vec3(texture2D(source,uv+diff).r,texture2D(source,uv).g,texture2D(source,uv-diff).b);
  if(rush>.01){
   for(int i=1;i<8;i++)c+=texture2D(source,uv-(uv-.5)*float(i)*.024*rush).rgb;
   c*=.125;
  }
  vec3 b=texture2D(small,uv).rgb*.21+texture2D(med,uv).rgb*.37+texture2D(wide,uv).rgb*.515+texture2D(halo,uv).rgb*.6;
  vec3 streak=vec3(0.);
  for(int i=1;i<=5;i++){
   vec2 d=vec2(float(i)*.024,0.);
   streak+=.021*(texture2D(med,uv+d).rgb+texture2D(med,uv-d).rgb);
  }
  c+=(b+streak*vec3(.57,.91,1.6))*glow;
  if(flare>.001){
   vec2 s=p-sun;float f=exp(-abs(s.y)*181.)*exp(-abs(s.x)*3.4);
   float r=length(p+sun*.56);
   vec3 g=vec3(.22,.32,.72)*f+vec3(1.,.57,.24)*pow(max(0.,1.-r*6.),5.)*.23;
   g+=vec3(.12,.44,.30)*exp(-abs(length(p+sun*1.06)-.129)*76.)*.14;
   g+=vec3(.76,.12,.08)*exp(-length(p+sun*.18)*28.)*.26;
   c+=g*flare;
  }
  c=1.055*c*exposure-.011;
  c=vec3(1.)-(1.-c)*(1.-white);
  c*=1.-.51*dot(st-.5,st-.5);
  c+=(rnd(gl_FragCoord.xy+noiseT)-.5)*.018;
  gl_FragColor=vec4(c,1.);
 }`});
const panel=mesh(frameQuad,blit,postScene);panel.frustumCulled=false;
let quality=1;
function sizeFX(){
 const factor=Math.min(1.34,devicePixelRatio||1,Math.sqrt(1810000/(W*H)))*quality;
 const width=Math.round(W*factor),height=Math.round(H*factor);
 fxTarget.setSize(width,height);
 glowChain.forEach((rt,i)=>rt.setSize(max(2,width>>(i+1)),max(2,height>>(i+1))));
 postU.aspect.value=W/H
}
function film(t){
 render.setRenderTarget(fxTarget);render.render(stage,flightCam);
 let src=fxTarget;
 panel.material=blit;
 for(const rt of glowChain){
   blit.uniforms.cut.value=src===fxTarget?1:0;
   blit.uniforms.src.value=src.texture;blit.uniforms.texel.value.set(1/src.width,1/src.height);
   render.setRenderTarget(rt);render.render(postScene,screenCam);src=rt
 }
 const u=postU;
 u.source.value=fxTarget.texture;u.small.value=glowChain[0].texture;u.med.value=glowChain[1].texture;
 u.wide.value=glowChain[2].texture;u.halo.value=glowChain[3].texture;
 u.noiseT.value=t;
 panel.material=finishLayer;render.setRenderTarget(null);render.render(postScene,screenCam)
}

const unity=new T.Vector3(1,1,1),clockU={value:0}, hueU={value:rgba(0x2df3fe)}, cabinU={value:1};
const palette=[
 [0x59eeff,0xffc156,0xfd6472,0x61f4ba,0xbb93ff],
 [0xffad35,0x5dfaf2,0xff6656,0xffdc67,0xff80b6],
 [0x5ce9ff,0x6d93ff,0xff7dbe,0xc88aff,0xffcf63],
 [0xff55bb,0x40f9d8,0xbc7aff,0x4bb2ff,0xffad53],
 [0x9cff43,0x44d9ff,0xff668f,0xffbd38,0xbd80ff],
 [0xff9d3d,0x78ecff,0xff4360,0x71d7ff,0xffdf7a]
];
function technology(base=0x293042,gloss=1,emit=0){
 const c=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{dye:{value:rgba(base)},accent:hueU,shiny:{value:gloss},lit:{value:emit},light:cabinU},
 vertexShader:`varying vec3 pos,n;void main(){pos=(modelMatrix*vec4(position,1.)).xyz;n=normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
 fragmentShader:`uniform vec3 dye,accent;uniform float shiny,lit,light;varying vec3 pos,n;
 void main(){
 vec3 N=normalize(n),eye=normalize(cameraPosition-pos),R=reflect(-eye,N);
 float G=pow(1.-abs(dot(eye,N)),3.);
 float w=abs(R.y+.14+.19*sin(R.x*5.));
 float b=pow(max(0.,dot(R,normalize(vec3(-.55,.7,.52)))),18.);
 vec3 cold=mix(vec3(.41,.66,1.),accent,.4);
 vec3 surface=dye*(.38+.39*max(0.,N.y)+.36*max(0.,dot(N,normalize(vec3(-.7,.33,.57))))+.15*N.z);
 surface+=shiny*(cold*G*.43+vec3(.93,.75,.59)*b*.62+cold*pow(max(0.,R.x),12.)*.38);
 surface+=shiny*vec3(.36,.43,.5)*(1.-smoothstep(.005,.045,w))*.35;
 surface+=accent*max(0.,-N.y)*.11;
 gl_FragColor=vec4(mix(surface*light,dye,lit),1.);
 }`});
 return c
}
const metal=technology(0x292f40,1.13),wall=technology(0x111726,.54),carbon=technology(0x080e18,.29),
 steel=technology(0x728199,1.24), whiteShell=technology(0xb8bec5,.92),copper=technology(0xac511d,1.1),
 goldMetal=technology(0xcb752d,1.12),bright=technology(0xffebb9,.21,1), hot=technology(0xff5021,.2,1),
lightStrip=technology(0x80eeff,.2,1),blueLamp=technology(0x388aed,.2,1);
lightStrip.uniforms.dye=hueU;
const cube=new T.BoxGeometry(1,1,1),bevel=new T.RoundedBoxGeometry(1,1,1,2,.086),circle=new T.CylinderGeometry(1,1,1,40,1);
function block(parent,m,x,y,z,w,h,d,rounded=false){
 const a=mesh(rounded?bevel:cube,m,parent,x,y,z);a.scale.set(w,h,d);return a
}
function disc(parent,m,x,y,z,r,l){
 const a=mesh(circle,m,parent,x,y,z);a.rotation.x=PI*.5;a.scale.set(r,l,r);return a
}
const toruses=new Map();
function rim(parent,m,r,h,z=0,n=64){
 const key=r+':'+h+':'+n;
 if(!toruses.has(key))toruses.set(key,new T.TorusGeometry(r,h,10,n));
 return mesh(toruses.get(key),m,parent,0,0,z)
}
function syncHue(act){
 const i=Math.floor(act),j=Math.ceil(act);
 hueU.value.copy(rgba(palette[i][0])).lerp(rgba(palette[j][0]),act-i)
}
const rootY=15.85;
for(const g of [set,orbit,play])g.position.set(0,rootY,-2);
const shutter=group(set,0,0,-23.2), doors=[],frame=group(set);
function decal(parent,m,x,y,z,w,h){
 const a=mesh(frameQuad,m,parent,x,y,z);a.scale.set(w/2,h/2,1);return a
}
function stencil(text,top,base,w=512,h=256){
 const map=tex(w,h,(c,w,h)=>{
   c.fillStyle=base;c.fillRect(0,0,w,h);
   c.textAlign='center';c.textBaseline='middle';c.fillStyle=top;c.font='900 '+h*.827+'px "Segoe UI",Arial';
   c.fillText(text,w*.5,h*.446,w*.957)
 });
 return paint(0xffffff,{kind:2,map})
}
shutter.scale.setScalar(1.26);
const hatchNumber=stencil('07','#717d8e','#0b101c',384,256);
for(const s of [-1,1]){
 const g=group(shutter);doors.push(g);
 block(g,wall,26*s,0,0,52,57,1.6,true);
 block(g,metal,21*s,0,1,40,40,.92,true);
 block(g,wall,21*s,0,1.37,36.1,36.3,.56,true);
 block(g,carbon,3.62*s,0,1.42,7.16,51,1.37,true);
 block(g,steel,.53*s,0,2.18,.35,50,.22);
 block(g,bright,.14*s,0,2.22,.128,50,.094);
 for(let i=-7;i<=7;i++){
  block(g,metal,3.79*s,i*3.61,2.31,3.86,2.69,.39,true);
  block(g,hot,3.79*s,i*3.61,2.535,2.42,.18,.101);
 }
 for(const h of [-1,1]){
  block(g,carbon,24*s,13.71*h,1.72,34,3.75,.5);
  for(let i=0;i<57;i++){
   const plate=block(g,i%2===0?copper:metal,(7.5+i*.565)*s,13.69*h,2.12,.39,2.9,.38);
   plate.rotation.z=-.43
  }
  block(g,steel,23*s,11.52*h,1.82,32,.092,.18)
 }
 decal(g,hatchNumber,20*s,0,1.68,16,10.5);
}
// Optical window, recessed rails, illuminated latches and fasteners.
for(let i=0;i<4;i++){
 const horizontal=i%2===0, s=i<2?1:-1;
 const l=horizontal?53.95:25.41;
 const p=group(frame,horizontal?0:s*26.88,horizontal?s*13.04:0,-.28);
 p.rotation.z=[0,-PI/2,PI,PI/2][i];
 block(p,carbon,0,1.53,-.5,l+.81,4.18,2.42,true);
 block(p,metal,0,.87,.31,l,2.41,1.13,true);
 block(p,steel,0,-.346,.14,l,.293,1.02,true);
 block(p,carbon,0,.287,.87,l,.677,.18);
 block(p,lightStrip,0,-.165,.705,l,.067,.178);
 block(p,metal,0,1.78,1.03,l,1.22,.52,true);
 for(let j=0;j<(horizontal?10:5);j++){
  const n=horizontal?10:5,len=l/n,x=(j+.5)*len-l/2;
  block(p,wall,x,.814,.956,len-.084,.806,.33,true);
  block(p,j%3?lightStrip:bright,x,.082,.976,len*.77,.075,.152);
  for(let k=0;k<3;k++)block(p,steel,x-1.8+k*.283,.805,1.12,.1,.276,.096).rotation.z=.27;
  disc(p,steel,x+1.871,.86,1.172,.108,.041);
  disc(p,wall,x+1.871,.86,1.196,.052,.051)
 }
}
for(let i=0;i<4;i++){
 const g=group(frame,26.37*(i%2?1:-1),12.51*(i>1?1:-1),.2);
 disc(g,carbon,0,0,0,1.61,1.64);disc(g,steel,0,0,.81,1.36,.26);disc(g,metal,0,0,1,1.14,.35);
 disc(g,carbon,0,0,1.2,.72,.36);rim(g,lightStrip,.794,.058,1.34);
 disc(g,hot,0,0,1.46,.16,.24)
}
const rails=group(set,0,0,-9);
for(let s of [-1,1]){
 const g=group(rails,s*35.4,0,0);
 block(g,carbon,0,0,0,6.3,49,8.53,true);
 for(const h of [-1,1]){
  block(g,steel,-2.12*s,h*12,3.37,3,19.4,3.3,true);
  const arm=block(g,metal,-3.68*s,h*16.96,2,14.8,3.5,4.38,true);arm.rotation.z=h*s*.68;
  block(g,lightStrip,-2.3*s,h*11.4,5.1,.12,10.6,.166)
 }
}
const panelCells=tex(256,128,(c,w,h)=>{
 c.fillStyle='#152143';c.fillRect(0,0,w,h);c.strokeStyle='#536692';c.lineWidth=1;
 for(let x=0;x<16;x++)for(let y=0;y<8;y++){
  c.fillStyle='hsl('+(211+rand()*24)+',48%,'+(rand()*10+14)+'%)';
  c.fillRect(x*16+1,y*16+1,14,14);c.strokeRect(x*16,y*16,16,16)
 }
});
function satellite(){
 const g=group(orbit);
 for(let s of [-1,1]){
  block(g,steel,7.3*s,0,0,12.6,.27,.21);
  for(let i=0;i<3;i++){
   block(g,metal,s*(4.2+i*3.747),0,0,3.66,6.4,.28);
   decal(g,paint(0xffffff,{map:panelCells,spec:.072}),s*(4.2+i*3.747),0,.16,3.49,6.27)
  }
 }
 block(g,metal,0,0,0,3.76,3.72,3.19,true);disc(g,whiteShell,0,.12,.85,1.584,2.58);
 disc(g,copper,0,0,2.08,1.124,1);rim(g,steel,1.366,.132,2.27);disc(g,hot,0,.61,2.74,.14,.22);
 const dish=group(g,0,3.5,0);dish.rotation.x=-.92;
 ball(dish,steel,0,0,0,1.8,1.8,.49);disc(dish,metal,0,0,.93,.081,1.874);
 block(g,whiteShell,0,2.31,0,.45,1.89,.45);
 return g
}
const sat=satellite();
function flyBy(t){
 const time=(t+18)%76;
 sat.position.set(-89+2.34*time,19+sin(t*.092)*7,-80);
 sat.rotation.set(.22+.44*cos(t*.043),sin(t*.11)*.43,t*.068)
}
function cameraAt(dist=54,y=rootY,targetY=rootY,roll=0,lens=1){
 const half=max(17.22,30.58*H/W);
 flightCam.fov=Math.atan(half/(54*lens))*360/PI;flightCam.aspect=W/H;
 flightCam.position.set(0,y,dist-2);
 flightCam.lookAt(v(0,targetY,-2));flightCam.rotateZ(roll);
 flightCam.updateMatrixWorld();flightCam.updateProjectionMatrix()
}
function resizeAperture(a){
 for(let i=0;i<2;i++)doors[i].position.x=(i?1:-1)*a*45;
 shutter.visible=a<.996
}
const homeCam=v(0,1+distance*elevation,distance*depth);
function viewFilm(introTime,closing){
 const u=closing?1-smooth((introTime-1.32)/5.78):smooth((introTime-1.72)/6.2);
 flightCam.position.copy(homeCam).lerp(v(0,rootY,52),u);
 flightCam.position.x=sin(PI*u)*(closing?-5.3:5.3);
 const target=v(0,1,0).lerp(v(0,rootY,-2),u);
 const focus=closing?0:sin(PI*clamp(introTime/3.12));
 target.x+=focus*3.6;
 const jig=closing?.0:exp(-abs(introTime-1.697)*2.16)*.21;
 flightCam.position.x+=jig*sin(introTime*87);
 flightCam.position.z-=focus*2.27;
 flightCam.position.y+=jig*cos(introTime*81)+2.83*sin(u*PI);
 flightCam.lookAt(target);
 flightCam.rotateZ((closing?.115:-.164)*sin(u*PI)+jig*.061*sin(39*introTime));
 flightCam.aspect=W/H;
 flightCam.fov=mix(Math.atan(H/(2*scalePX*1725))*360/PI,Math.atan(max(17.22,30.58*H/W)/54)*360/PI,u);
 flightCam.updateMatrixWorld();flightCam.updateProjectionMatrix();
 const open=closing?1-ramp(.1,4.17,introTime):smooth((introTime-5.22)/3.45);
 resizeAperture(open);frame.visible=true;
 frame.position.z=mix(-5.3,0,open);
 return u
}
// The service platform and its shaker are separate from the eighteen loose bodies.
const platform=group(scene);
for(const c of scene.children.slice()){
 if(c!==platform&&c!==produce&&!allTargets.includes(c))platform.attach(c)
}
const spinAxes=objects.map((b,i)=>cv(1.8*sin(i*12.45),2.1*cos(i*8.97),1.73*sin(i*6.11)));
let microAcc=0;
function resetTableau(){
 platform.position.set(0,0,0);scene.visible=true;
 for(const m of allTargets){
  m.position.copy(m.userData.photo);m.quaternion.copy(m.userData.photoQ);m.visible=true;m.scale.setScalar(1)
 }
 occlusion()
}
function jolt(){
 resetBodies();kitchen.gravity.setZero();microAcc=0;
 for(let i=0;i<objects.length;i++){
  const b=objects[i],p=b.position;
  b.wakeUp();
  b.velocity.set(.284*p.x+cos(i*2.7)*1.12,2.15+1.8*rand(),sin(i*2.88)*2.65+.23*p.z);
  b.angularVelocity.copy(spinAxes[i]).scale(.44,b.angularVelocity);b.linearDamping=.01;b.angularDamping=.057
 }
 const l=cap.userData.body;l.position.y+=1.07;l.quaternion.setFromEuler(.046,-1.5,.11);l.angularVelocity.set(.64,-2.74,.57);l.velocity.set(-1.19,3.8,-.72);
 const b=objects[1];b.velocity.set(.929,2.885,1.686);b.angularVelocity.set(.74,2.46,.51)
}
function floatFood(t,dt){
 microAcc+=dt*.706;
 while(microAcc>=step){
  kitchen.step(step);microAcc-=step;
  for(const b of objects){
   const p=b.position;
   if(t>9.3&&b!==objects[1]){
    const dx=p.x+(b.id%2?2:-2),dy=p.y-rootY;
    b.velocity.x+=(dx>0?1:-1)*step*11;
    b.velocity.y+=clamp(dy,-1,1)*step*6
   }
  }
 }
 syncObjects();
 platform.position.y=-23.8*smooth((t-3.84)/5.21);
 occlusion()
}
function disperse(){
 stage.remove(scene);scene.visible=true;
 kitchen.gravity.set(0,-gravity,0);
 for(const b of objects){
  b.linearDamping=.245;b.angularDamping=b.actor.userData.key==='tomato'?.895:.68;
  b.actor.visible=true;b.actor.scale.setScalar(1)
 }
 platform.position.set(0,0,0);resetBodies()
}
function worldPixel(x,y,z=0){
 const p=v(x,rootY+y,z-2).project(flightCam);
 return [(p.x+1)*W*.5,(1-p.y)*H*.5]
}
function screenWorld(x,y){
 const o=flightCam.position,d=v(x/W*2-1,1-y/H*2,.1).unproject(flightCam).sub(o);
 const p=d.multiplyScalar((-2-o.z)/d.z).add(o);
 return {x:clamp(p.x,-26.25,26.25),y:clamp(p.y-rootY,-12.52,12.52)}
}

// Contact lights have their own depth and moving internal reflections.
// The face is shaded procedurally so every lit bumper stays readable at speed.
const capGeometry=new T.CylinderGeometry(1,1,.565,48,1);
capGeometry.rotateX(PI*.5);
const crystalGeometry=new T.CylinderGeometry(1,.906,.91,6,1);
crystalGeometry.rotateX(PI*.5);
function beacon(a,color){
 const uniforms={dye:{value:rgba(color)},clock:clockU,hot:{value:0},phase:{value:a.id*.383||0},kind:{value:a.crown?6:a.style},life:{value:a.hp}};
 return new T.ShaderMaterial({uniforms,vertexShader:`
 varying vec3 p,n,world;
 void main(){p=position;n=normalize(normalMatrix*normal);world=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
 varying vec3 p,n,world;
 uniform vec3 dye;
 uniform int kind;
 uniform float hot,clock,phase,life;
 float line(float d,float r,float thickness){return 1.-smoothstep(thickness,thickness+.018,abs(d-r));}
 void main(){
  vec3 eye=normalize(cameraPosition-world);
  vec2 uv=p.xy;
  float r=length(uv),a=atan(uv.y,uv.x),time=clock+phase;
  vec3 c=vec3(.014,.029,.053);
  vec3 bright=mix(dye,vec3(1.),.6);
  if(kind==8){
    c+=vec3(.07,.08,.12)*(.6+.4*sin(a*5.+time));
    c+=vec3(.5,.65,.78)*(line(r,.803,.035)+.24*line(r,.968,.023));
    c+=vec3(1.,.48,.12)*line(r,.655,.024)*smoothstep(-.1,.1,sin(6.*a-time*2.));
    c+=vec3(.31,.39,.46)*line(r,.21,.045);
    c+=vec3(.7,.93,1.)*hot;
  }else if(kind==2){
    vec3 q=normalize(vec3(uv,max(.05,1.-r)));
    float side=floor(a*1.91);
    vec2 bez=vec2(cos(side*.5236),sin(side*.5236));
    float g=abs(sin(side*5.+.83*time+1.2*q.z));
    float cut=smoothstep(.22,.28,dot(bez,uv)-.3*q.z);
    c+=dye*(.19+.22*g+.12*cut)+bright*.147*pow(g,6.);
    c+=.36*bright*line(r,.68+.085*sin(6.*a),.012);
    c+=.65*bright*line(abs(uv.x)+abs(uv.y),.303,.038);
    c+=.36*dye*smoothstep(.6,.94,r);
  }else{
    float rot=a+time*(.8+.07*sin(phase));
    float scan=smoothstep(-.88,-.73,cos(3.*rot));
    c+=dye*(.154+.178*cos(r*4.+.56*sin(time)))+.05*bright*max(0.,sin(5.*rot-8.*r));
    c+=dye*.42*exp(-abs(r-.74)*8.);
    c+=bright*line(r,.758,.054);
    c+=dye*line(r,.929,.041)*scan;
    c+=dye*.51*line(r,.588,.014);
    c+=dye*.39*line(r,.496,.037)*smoothstep(-.45,.01,sin(rot*9.-time*3.));
    float middle=kind==3?max(abs(uv.x),abs(uv.y)):(kind==1||kind==5?abs(uv.x)+abs(uv.y):r);
    c+=bright*(.64+.2*sin(time*3.))*(1.-smoothstep(.195,.237,middle));
    c+=dye*.21*exp(-middle*4.);
    if(kind==6)c+=dye*.5*max(0.,sin(a*13.-time*3.))*line(r,.36,.12);
  }
  if(life>1.5){
   float ticks=(1.-smoothstep(.07,.2,abs(uv.y-.347)))*(1.-smoothstep(.06,.09,abs(abs(uv.x)-.139)));
   c+=ticks*vec3(1.);
  }
  if(n.z<.77)c=vec3(.071,.098,.135)+dye*(.37+.27*max(0.,n.y))+.47*pow(max(0.,n.x),9.);
  c+=bright*hot;
  gl_FragColor=vec4(c,1.);
 }`})
}
const ringG=new T.TorusGeometry(1,.086,9,48);
const auraG=new T.PlaneGeometry(2,2);
function aura(parent,size,c,z=-.3){
 const mat=new T.ShaderMaterial({uniforms:{color:{value:rgba(c)},alpha:{value:1}},vertexShader:`
 varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
 uniform vec3 color; uniform float alpha;varying vec2 v;void main(){
 float d=length(v);
 gl_FragColor=vec4(color*alpha*(.54*exp(-7.*d*d)+.49*exp(-abs(d-.42)*23.)),1.);
 }`,transparent:true,blending:2,depthWrite:false});
 const m=mesh(auraG,mat,parent,0,0,z);m.scale.setScalar(size);return m
}
const pods=group(play),motors=group(play),wheels=[],targets=[];
const liquid=technology(0x181828,.9);
function clearField(){
 for(const t of targets){
  t.material.dispose();if(t.ambient)t.ambient.material.dispose();
  if(t.band)t.band.material.dispose()
 }
 targets.length=0;wheels.length=0;pods.clear();motors.clear()
}
function mount(field){
 clearField();
 const colors=palette[field.act];
 for(const rotor of field.rotors){
  const g=group(motors,rotor.x,rotor.y,-.95);
  disc(g,metal,0,0,0,1.02,.98);disc(g,steel,0,0,.56,.78,.23);
  rim(g,lightStrip,.55,.041,.71);
  rim(g,wall,rotor.rad,.153,-.13,90);
  rim(g,steel,rotor.rad-.24,.051,-.07,90);
  rim(g,metal,rotor.rad*.67,.19,-.19);
  for(let i=0;i<rotor.num;i++){
    const arm=group(g);
    arm.rotation.z=tau*i/rotor.num+rotor.phase;
    const r=rotor.rad;
    block(arm,metal,r*.477,0,-.24,r*.975,.412,.18,true);
    block(arm,steel,r*.532,.114,-.092,r*.682,.087,.089);
    block(arm,lightStrip,r*.689,0,-.057,r*.231,.068,.09);
    block(arm,copper,r-.68,0,-.046,.74,.65,.28,true);
    disc(arm,wall,r,0,.015,.61,.325);disc(arm,steel,r,0,.20,.24,.095)
  }
  wheels.push({rotor,g})
 }
 for(const a of field.all){
  const g=group(pods),color=a.solid?0xc1d8f9:colors[a.tone];
  const m=beacon(a,color), crystal=a.style===2;
  const body=mesh(crystal?crystalGeometry:capGeometry,m,g);
  if(!crystal){
   disc(g,metal,0,0,-.31,1.091,.601);
   const bezel=mesh(ringG,a.solid?steel:a.hp>1?goldMetal:steel,g,0,0,.12);bezel.scale.setScalar(1.018)
  }else{
   const base=mesh(crystalGeometry,steel,g,0,0,-.28);base.scale.setScalar(1.052)
  }
  if(a.crown){rim(g,bright,1.016,.052,.23);rim(g,goldMetal,1.11,.07,.1)}
  const ambient=aura(g,2.48,color,.021);
  let band=null;
  if(a.side){
   const m=technology(color,.12,.32);
   band=block(motors,a.x,0,-1,1.75,1,.49,true);band.material=m
  }
  targets.push({a,g,color,body,material:m,ambient,band})
 }
}
function turnMachines(sim,t,rise){
 for(const {g,rotor} of wheels){
  g.rotation.z=rotor.speed*sim.time;
  g.scale.setScalar(max(.001,rise))
 }
 for(const n of targets){
  const {a,g,ambient,material,band}=n;
  const up=ramp(.028*max(0,(a.id||0)%11),.57+.028*((a.id||0)%11),rise);
  const active=sim.isLit(a);
  g.visible=active&&up>.001;
  if(band)band.visible=g.visible;
  if(!g.visible)continue;
  g.position.set(a.x,a.y,-.18-(1.-up)*5.8);
  g.scale.setScalar(a.r*up*(1+a.blink*.33));
  if(a.style===2)g.rotation.z=.07*sin(t+a.id)+.524;
  if(a.crown)g.rotation.z=t;
  material.uniforms.hot.value=a.blink*2.61;
  material.uniforms.life.value=a.hp;
  ambient.material.uniforms.alpha.value=(a.solid?.047:a.style===2?.157:.247)+a.blink*1.03;
  if(band){
    const length=12.65-Math.abs(a.y);
    band.position.set(a.x,a.y+a.side*length*.5,-1);
    band.scale.y=length;
    band.material.uniforms.lit.value=.23+.24*Math.pow(sin(t*3+a.phase),4)
  }
 }
}
// A tomato in a polished reaction collar. The collar is lit at the point
// the jet fires, and remains visible when the skin turns into shadow.
const cherries=[];
for(let i=0;i<3;i++){
 const g=group(play),body=group(g);
 for(const child of groceries[1].children)body.add(child.clone(true));
 body.scale.setScalar(Course.radius/1.86);body.rotation.set(.74,0,.6);
 const halo=group(g);rim(halo,bright,1.187,.041,.01,52);rim(halo,copper,1.114,.063,0,52);
 const lens=aura(g,2.86,0xee4713,-.17);
 for(let j=0;j<4;j++){
  const c=group(halo);c.rotation.z=j*PI/2;
  block(c,metal,-1.17,0,.079,.225,.466,.29,true);
  block(c,bright,-1.265,0,.137,.118,.26,.27)
 }
 const m=body.children[0].material=body.children[0].material.clone();
 m.uniforms.spheres.value=samples;
 m.uniforms.base.value.setRGB(1.45,1.72,1.34);m.uniforms.glow.value=.235;
 g.visible=false;cherries.push({g,halo,body,lens})
}
function moveBalls(sim,t,dt){
 cherries.forEach(({g,halo,body,lens},i)=>{
   const b=sim.balls[i];g.visible=!!b;
   if(!b)return;
   g.position.set(b.x,b.y,.29);
   body.rotation.x-=dt*(b.vy||0)*.305;body.rotation.y+=dt*(b.vx||0)*.276;body.rotation.z+=dt*b.spin;
   halo.rotation.z=t*.43+b.spin*.075;
   lens.material.uniforms.alpha.value=.47+.19*sin(t*4+.53*i);
 })
}
// Instanced, depth-tested fragments with momentum, angular velocity,
// specular edges and independent lifetimes.
function swarm(geo,count,add){
 const shader=new T.ShaderMaterial({transparent:add,blending:add?2:1,depthWrite:!add,side:T.DoubleSide,vertexShader:`
   varying vec3 col,n;
   void main(){
    vec4 world=instanceMatrix*vec4(position,1.);
    n=normalize(mat3(instanceMatrix)*normal);
    col=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*world;
   }`,fragmentShader:`
   varying vec3 col,n;void main(){
    vec3 a=abs(normalize(n));
    gl_FragColor=vec4(col*(.52+.46*a.y+.44*a.z)+pow(a.x,18.)*.43,1.);
   }`});
 const bat=new T.InstancedMesh(geo,shader,count);
 bat.frustumCulled=false;bat.count=0;bat.setColorAt(0,rgba(0xffffff));
 play.add(bat);
 const particles=Array.from({length:count},()=>({ttl:0,p:v(),spd:v(),q:q(),turn:q(),scale:v(),c:rgba(0xffffff)}));
 let cursor=0;
 const mx=new T.Matrix4(),tmp=v(),tint=rgba(0xffffff);
 function addOne(x,y,z,dx,dy,dz,r,len,shade,lifetime){
   const b=particles[cursor++%count];
   b.p.set(x,y,z);b.spd.set(dx,dy,dz);
   if(add)b.q.setFromUnitVectors(v(1,0,0),b.spd.clone().normalize());
   else b.q.set(rnd()-.5,rnd()-.5,rnd()-.5,rnd()-.5).normalize();
   b.turn.set(rnd()-.5,rnd()-.5,rnd()-.5,rnd()-.5).normalize();
   b.scale.set(len,r,add?r:r*.34);b.c.copy(shade);b.ttl=b.full=lifetime
 }
 function update(dt){
   let k=0;
   for(const b of particles){
    b.ttl-=dt;if(b.ttl<=0)continue;
    b.p.addScaledVector(b.spd,dt);b.spd.multiplyScalar(exp(-(add?2.4:1.15)*dt));
    if(!add)b.q.multiply(q().slerp(b.turn,dt*5));
    const f=clamp(b.ttl/b.full);
    tmp.copy(b.scale).multiplyScalar(ramp(0,.36,f));
    mx.compose(b.p,b.q,tmp);bat.setMatrixAt(k,mx);
    bat.setColorAt(k++,tint.copy(b.c).multiplyScalar(.39+.79*f))
   }
   bat.count=k;bat.instanceMatrix.needsUpdate=true;bat.instanceColor.needsUpdate=true
 }
 return {addOne,update,clear:()=>{for(const a of particles)a.ttl=0;bat.count=0}}
}
const sparks=swarm(cube,986,true),shards=swarm(fleckG,436,false);
function burst(x,y,c,amount=1,prisms=false,z=.47){
 const tint=rgba(c),gold=rgba(0xffd65a);
 for(let i=0;i<amount*37;i++){
   const a=rnd()*tau,s=5+rnd()**1.7*33.6,dz=rnd()*12-4;
   sparks.addOne(x,y,z,cos(a)*s,sin(a)*s,dz,.026+rnd()*.047,s*.063,i%5===0?gold:tint,.24+rnd()*.79)
 }
 for(let i=0;i<amount*(prisms?29:14);i++){
   const a=rnd()*tau,s=2+rnd()*10.25,w=.076+rnd()*(prisms?.37:.25);
   shards.addOne(x,y,z,s*cos(a),s*sin(a),(rnd()-.36)*16,w,w*(.7+rnd()*1.4),i%4?tint:gold,.48+rnd()*.85)
 }
}
const pulses=[];
function ringBurst(x,y,c,r=1){
 pulses.push({x,y,c,r,t:0});
 if(pulses.length>53)pulses.shift()
}
function hitShock(x,y,multiplier){
 const p=worldPixel(x,y);
 postU.ripple.value.set(p[0]/W,1-p[1]/H,.004,multiplier)
}

// Three short interludes. The service mechanisms use bounded accelerations,
// and every catch is decided by motion across the receiving surface.
const hypot=Math.hypot;
const bonusIds=[3,11,19],spares=group(play);
let bonus=null;
function modelCopy(source){
 const o=group(spares);
 for(const child of source.children)o.add(child.clone(true));
 return o
}
const receiver=modelCopy(plate),vacuum=modelCopy(tin),racket=modelCopy(handle);
receiver.scale.setScalar(.505);receiver.rotation.x=.385;
receiver.children[0].material=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:`
 varying vec3 p,n;void main(){p=position;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 p,n;
 void main(){
 float r=length(p.xz);
 vec3 q=normalize(n);
 float base=.46+.2*q.y+.145*q.z-.219*smoothstep(8.,12.92,r);
 vec3 c=vec3(.93,.946,1.)*base;
 c+=vec3(.17,.21,.25)*pow(abs(q.z),6.);
 c+=vec3(.32,.25,.15)*smoothstep(12.72,13.,r);
 c+=vec3(.067,.154,.15)*exp(-pow((r-6.3)*6.,2.));
 if(q.y<-.2)c*=.376;
 gl_FragColor=vec4(c,1.);
 }`});
const plateTrim=rim(receiver,lightStrip,12.98,.13,.01,128);
plateTrim.rotation.x=PI/2;plateTrim.position.y=2.79;
const rimBase=rim(receiver,metal,12.9,.21,0,128);rimBase.rotation.x=PI/2;rimBase.position.y=2.48;
vacuum.scale.setScalar(.627);vacuum.rotation.x=.426;
racket.scale.setScalar(.58);racket.rotation.set(.874,-1.06,0);
const handleMetal=technology(0xaebed2,1.11,.348);
racket.traverse(o=>{if(o.isMesh)o.material=handleMetal});
const blade=group(spares);
block(blade,metal,0,-.13,-.67,14.09,.44,.69,true);
block(blade,lightStrip,0,.09,-.296,13.39,.081,.127);
for(const s of [-1,1]){
 block(blade,metal,s*6.67,0,.14,.7,.94,1.05,true);
 block(blade,lightStrip,s*6.72,.06,.748,.22,.558,.084)
}
const lipGlow=rim(vacuum,bright,3.58,.067,0);lipGlow.rotation.x=PI/2;lipGlow.position.y=3.33;
const snacks=Array.from({length:17},(_,i)=>{
 const item=modelCopy(groceries[i%3===0?1:10]);
 item.scale.setScalar(i%3===0?.76:.962);item.visible=false;
 return item
});
const beatLights=Array.from({length:11},(_,j)=>{
 const g=group(spares);
 disc(g,metal,0,0,0,1.58,.336);
 rim(g,lightStrip,1.34,.119,.21);
 disc(g,carbon,0,0,.21,1.121,.079);disc(g,bright,0,0,.36,.55,.21);
 return g
});
const roeLight=new T.ShaderMaterial({vertexShader:`
 varying vec3 norm,tint;void main(){
  norm=normalMatrix*normal;tint=instanceColor;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }`,fragmentShader:`
 varying vec3 norm,tint;void main(){
   vec3 n=normalize(norm);float s=pow(max(0.,dot(n,normalize(vec3(-.44,.55,.69)))),15.);
   gl_FragColor=vec4(tint*(.73+.32*n.y)+vec3(1.,.92,.59)*s+vec3(.56,.246,.099)*pow(1.-max(0.,n.z),2.),1.);
 }`});
const beads=new T.InstancedMesh(beadG,roeLight,360);beads.frustumCulled=false;
beads.setColorAt(0,rgba(0xee461a));spares.add(beads);spares.visible=false;
const m4=new T.Matrix4();
function stopBonus(){spares.visible=false;bonus=null}
function stunt(index){
 const kind=bonusIds.indexOf(index),duration=[28,32,31][kind];
 const tagline=['Рухай тарілкою й лови сніданок','Збирай ікринки банкою','Відбивай помідори виделкою'][kind];
 const actor=[receiver,vacuum,racket][kind];
 spares.visible=true;
 for(const c of spares.children)c.visible=false;
 actor.visible=true;beads.visible=kind===1;blade.visible=kind===2;
 let x=0,y=-9.36,vx=0,vy=0,score=0,time=0,started=false,items=[],tx=0,ty=-9,spawn=.34,next=0,flash=0,secs=-1;
 const hits=Array(11).fill(0);
 function take(p,init){
  if(init&&!started){started=true;secs=-1}
  tx=clamp(p.x,kind===1?-23:-20.01,kind===1?23:20.01);ty=kind===1?clamp(p.y-2.16,-10.14,8.23):-9.36
 }
 function addScore(x,y,k=1,big=true){
  score++;totalHits++;points+=k*100;
  if(big){
   flightAudio('bell',score%8);ringBurst(x,y,palette[chapter][0],1.18);burst(x,y,0xffbf43,.75);
   callout(x,y,'+'+k*100,0xffcf58);kick=max(.1,kick)
  }else if(score%7===1){
   flightAudio('bell',Math.floor(score/7)%9);ringBurst(x,y,0xff9744,.81)
  }
 }
 function spawnSnack(){
   const i=next++%snacks.length,rate=.847-.246*time/duration;
   const hit=-17.9+rnd()*35.8;
   const side=(rnd()-.5)*8;
   items.push({i,x:clamp(hit-side*1.6,-21,21),y:13.23,vx:side,vy:-3-3*rnd(),spin:rnd()*7-3,used:false});
   spawn+=rate
 }
 if(kind===0)spawnSnack();
 if(kind===1){
  for(let i=0;i<332;i++){
   const a=i*.196,u=(i%51)/51,r=3+u*21;
   items.push({x:cos(a)*r,y:sin(a)*r*.48,dx:-sin(a)*(3+rnd()*3),dy:cos(a)*3.3,z:-1-rnd()*.83,r:.13+rnd()**2*.23,id:i});
   beads.setColorAt(i,rgba([0xff7841,0xffad37,0xf3411f,0xffdc65][i%4]))
  }
 }
 if(kind===2){
  beatLights.forEach((g,i)=>{g.visible=true;g.position.set(-22.3+i*4.46,8.02+1.9*sin(i*.894),0)});
  for(let i=0;i<3;i++){
    items.push({x:i? -16+i*10:0,y:i?6:2,dx:8.4*(i-1),dy:1,vx:0,vy:0,r:Course.radius,i,free:true,trail:[],spin:1});
    cherries[i].g.visible=true
  }
 }
 function body(dt){
   const target=kind===1?114:93;
   vx=clamp(vx+(tx-x)*410*dt-vx*34*dt,-target,target);x+=vx*dt;
   vy=clamp(vy+(ty-y)*410*dt-vy*34*dt,-98,98);y+=vy*dt
 }
 function catchScene(dt){
   if(time>=spawn)spawnSnack();
   for(const a of items){
    const old=a.y;
    a.vy-=15.19*dt;a.y+=a.vy*dt;a.x+=a.vx*dt;
    if(abs(a.x)>24.46){a.x=clamp(a.x,-24.4,24.4);a.vx*=-.78}
    const surface=y+2.03+.076*abs(x-a.x);
    if(!a.used&&old>=surface-.13&&a.y<=surface&&a.vy<0&&abs(x-a.x)<=6.63){
      a.used=true;a.vy*=-.37;a.vx=a.vx*.27+vx*.267;a.spin+=vx*.053;
      a.until=time+.89;addScore(a.x,a.y,a.i%3===0?5:3)
    }
    const o=snacks[a.i];o.visible=true;o.position.set(a.x,a.y,a.used?1.61:.32);
    o.rotateZ(a.spin*dt);o.rotateX(dt*1.76);
    o.scale.setScalar((a.i%3===0?.764:.96)*(a.used?ramp(0,.49,a.until-time):1)*ramp(14,11,a.y));
    if(a.y<-14.5||a.until<time){o.visible=false;a.dead=true}
   }
   items=items.filter(a=>!a.dead);
 }
 function suction(dt){
  const h=y+2.14;
  for(const a of items){
   let dx=x-a.x,dy=h-a.y,d=hypot(dx,dy);
   if(d<1.88){
    addScore(x,h,1,false);
    const q=(rnd()-.5)*2.61+Math.atan2(-h,-x);
    a.x=cos(q)*24;a.y=sin(q)*10.76;a.dx=-sin(q)*8;a.dy=cos(q)*4.7;
    dx=x-a.x;dy=h-a.y;d=hypot(dx,dy)
   }
   const pull=clamp(1-d/11.73)*(.6+.4*ramp(-2,3,a.y-y));
   const ax=-a.x*.091-a.y*.18+.4*sin(a.id+time)+dx*pull*34;
   const ay=-a.y*.196+a.x*.041+.3*cos(a.id+time)+dy*pull*34;
   a.dx+=dt*(ax-(.076+pull*3)*a.dx);a.dy+=dt*(ay-(.076+pull*3)*a.dy);
   a.x+=dt*a.dx;a.y+=dt*a.dy;
   if(abs(a.x)>25.5){a.dx*=-.91;a.x=clamp(a.x,-25.5,25.5)}
   if(abs(a.y)>11.95){a.dy*=-.91;a.y=clamp(a.y,-11.95,11.95)}
  }
 }
 function rebound(dt){
  for(let i=0;i<hits.length;i++){
   hits[i]=max(0,hits[i]-dt);
   beatLights[i].scale.setScalar(max(.034,1-ramp(0,.38,hits[i])));
   beatLights[i].position.y=7.76+2.07*sin(i*.89+time*1.16)
  }
  for(const b of items){
   b.dy-=19.75*dt;
   b.y+=b.dy*dt;b.x+=b.dx*dt;
   if(abs(b.x)>25.1){b.x=clamp(b.x,-25.1,25.1);b.dx*=-.983}
   if(b.y>11.28){b.y=11.27;b.dy=-abs(b.dy)}
   if(b.y<y+1.97&&b.y>y+.17&&abs(x-b.x)<7.1&&b.dy<0){
    b.dy=30.6;b.dx=clamp(b.dx*.5+vx*.19+(b.x-x)*1.89,-24,24);
    b.spin+=.064*vx;addScore(b.x,b.y,2)
   }
   if(b.y<-13.8){
    b.x=clamp(x+2.1*(b.i-1),-21,21);b.y=-11;b.dy=29.6;b.dx=(b.i-1)*11.65;b.trail=[];ringBurst(b.x,b.y,0xffb91a,.86)
   }
   beatLights.forEach((lamp,j)=>{
    if(hits[j]>0)return;
    const dx=b.x-lamp.position.x,dy=b.y-lamp.position.y,d=hypot(dx,dy);
    if(d>2.56||d<.01)return;
    const a=(b.dx*dx+b.dy*dy)/d;
    if(a<0){b.dx-=1.87*dx*a/d;b.dy-=1.89*dy*a/d}
    addScore(b.x,b.y,4);hits[j]=1.94
   });
   b.vx=b.dx;b.vy=b.dy
  }
 }
 function drawScene(dt){
  actor.position.set(x,y,1.04);
  if(kind===0)actor.rotation.z=clamp(-vx*.0019,-.13,.13);
  if(kind===1){
   actor.rotation.z=clamp(-vx*.00137,-.144,.144);
   for(const a of items){
    const r=a.r*ramp(.03,2.65,hypot(a.x-x,a.y-y-2.09));
    m4.makeScale(r,r,r);m4.setPosition(a.x,a.y,a.z);beads.setMatrixAt(a.id,m4)
   }
   beads.count=items.length;beads.instanceMatrix.needsUpdate=true
  }
  if(kind===2){blade.position.set(x,y+.015,1.25);moveBalls({balls:items},clock,dt)}
 }
 function label(){
  const left=Math.ceil(duration-time);
  if(left!==secs){
   secs=left;$('points').textContent='0:'+num(left);
   $('instruction').textContent=started?tagline:'Клацни, щоб почати  •  '+tagline;
   $('ready').textContent='Бонус';
   $('charge').firstElementChild.style.transform='scaleX('+(left/duration)+')'
  }
  $('hits').textContent=points.toLocaleString('uk-UA')+' оч.';
  $('upperProgress').firstElementChild.style.transform='scaleX('+(index+time/duration)/24+')'
 }
 function stepBonus(dt){
  if(started){
   const n=Math.ceil(dt*144)||1;
   for(let j=0;j<n;j++){
    time+=dt/n;body(dt/n);
    if(kind===0)catchScene(dt/n);
    else if(kind===1)suction(dt/n);
    else rebound(dt/n)
   }
  }
  drawScene(dt);label();
  if(time>=duration){
   uiMode('release');setCaption('Бонус','Упіймано '+score,'');flightAudio('gate');
   burst(x,y,0xffbd52,3);ringBurst(x,y,0x8efbff,3)
  }
 }
 const balls=kind===2?items:[];
 return {kind,duration,take,stepBonus,tagline,balls,get started(){return started}}
}

// A point-light show choreographed around the whale on the tin.
const constellation=group(play);const lights=[];
const deepBlue=0x438cff,aqua=0x52e8ff,ice=0xcdfaff;
function dot(x,y,z,size,color,fin=0){
 lights.push({x,y,z,size,c:color,fin})
}
function profileAt(t){
 const spine=-.43+sin(t*PI)*.92+cos(PI*2*t)*.22;
 const cap=sqrt(max(0,1-((t-.718)/.282)**2));
 return [spine,t>.718?6.51*cap:.64+5.87*sin(pow(t/.718,1.46)*PI*.5)]
}
for(let j=0;j<148;j++){
 const t=(j+.12)/148,x=t*33.2-14.15,[sp,r]=profileAt(t);
 const n=Math.floor(r*10+13);
 for(let i=0;i<n;i++){
  const a=tau*i/n+j*.046,up=cos(a),u=sin(a),y=sp+up*r,z=.778*r*u;
  const seam=-.98-.58*sin((t-.664)*9.25);
  const under=t>.425&&y<seam+(t<.632?(t-.632)*26:0);
  const bright=i%11===0||j%8===0;
  const k=bright?.083:.043+rand()*.044;
  if(x>10&&abs(y-seam)<.29)continue;
  if(x>8.16&&x<11.55&&abs(y-.51)<.98&&z>0)continue;
  dot(x,y,z,k,under?(bright?0xffffff:0x89d6ed):bright?0x71e9ff:rand()<.27?0x535eff:0x068bc9)
 }
 for(const s of [-1,1]){
  dot(x,sp+s*r,0,.073+rand()*.031,s<0?ice:0x6ee8ff);
  if(j>=105&&s>0){
   const low=-1.15-.57*sin((t-.664)*9.25);
   const side=sqrt(max(0,r*r-(low-sp)**2));
   dot(x,low-.22,s*(side*.78+.13),.085,0xf8dc98)
  }
 }
}
for(let j=0;j<17;j++){
 const a=PI*(.635+.024*j);
 for(let i=0;i<85;i++){
  const t=.51+i*.00565,[cy,ry]=profileAt(t);
  if(cy+ry*cos(a)<-1.62)dot(t*33.2-14.15,cy+ry*cos(a),.78*ry*sin(a),.043,0xc0eeff)
 }
}
for(const side of [-1,1]){
 for(let j=0;j<69;j++){
  const t=j/68;
  for(let i=0;i<20;i++){
   const f=i/19,edge=i===0||i===19;
   const x=-13.87-5.55*t-4.84*sin(t*PI)*f;
   dot(x,side*(t*5.24+t*t*1.36)+.6*f+.36,t*side*4+f,.059+rand()*.036,edge?0xedffff:j%8===0?aqua:deepBlue,1)
  }
 }
 for(let j=0;j<92;j++){
  const t=j/91;
  for(let i=0;i<19;i++){
   const f=i/18;
   const x=7.41-t*13.1+3.47*sin(t*PI)*f;
   dot(x,-1.286-7.3*t+1.54*t*t-sin(t*PI)*f*1.7,side*(4.6+6.8*t+.49*sin(t*PI)*f),.07,side<0?0x0d3d71:i===18||i===0?ice:i%4===0?aqua:0x2c89c1,2)
  }
 }
 if(side>0)for(let j=0;j<58;j++){
  const a=j*tau/58;
  dot(10.07+.47*cos(a),.51+.51*sin(a),side*5.23,.085,0xffd16d);
  dot(10.2+.108*cos(a),.63+.118*sin(a),side*5.33,.077,0xfaffff)
 }
}
for(let i=0;i<68;i++){
 const t=i/67;
 for(let j=0;j<12;j++)dot(-5.22+4.69*t,3.64+t*1.68+cos(t*PI/2)*sin(t*PI)*2.57*(j/12),.07*j,.063,j===11?ice:aqua)
}
const whaleTime={value:0};
const holoMaterial=new T.ShaderMaterial({
 transparent:true,depthWrite:false,blending:2,uniforms:{age:whaleTime},
 vertexShader:`uniform float age; varying vec3 tint;varying vec2 u;varying float strength;
 float rand(float x){return fract(sin(x*17.319)*43271.312);}
 void main(){
  u=uv*2.-1.;
  vec3 p=instanceMatrix[3].xyz;
  float sz=instanceMatrix[0][0],mode=instanceMatrix[1][1],seed=instanceMatrix[2][2];
  float t=age;
  float a=sin(1.82*t+.156*p.x),b=cos(1.53*t+.143*p.x);
  float tail=1.-smoothstep(-22.,4.,p.x);
  p.y+=a*(.51+3.59*tail);
  p.z+=1.58*b*tail;
  if(mode>1.5){p.y+=max(0.,6.-p.x)*.21*cos(1.41*t);p.x+=.53*sin(t+seed*.025);}
  float k=smoothstep(.21+seed*.91,2.9+seed*.56,t)*(1.-smoothstep(7.84+seed*.33,10.14,t));
  float end=smoothstep(7.84,10.1,t);
  float phi=6.283185*seed+.1*age+(1.-k)*4.;
  vec3 p1=vec3(cos(phi),sin(phi),cos(4.*phi));
  vec3 origin=mix(p1*(10.+20.*rand(seed+3.3)),p1*vec3(3.,3.,1.),end);
  p=mix(origin,p,k);
  tint=instanceColor;
  strength=(.52+.36*sin(7.*t+seed*154.)+.23*sin(9.*p.x+t))*(.5+.5*smoothstep(-4.,3.,p.z));
  strength=(.25+strength)*smoothstep(.03,.89,t)*(1.-smoothstep(9.49,10.38,t));
  vec4 pos=modelViewMatrix*vec4(p,1.);
  pos.xy+=position.xy*sz*2.3;
  gl_Position=projectionMatrix*pos;
 }`,
 fragmentShader:`varying vec3 tint;varying vec2 u;varying float strength;
 void main(){float f=dot(u,u);gl_FragColor=vec4(tint*(exp(-16.*f)+.36*exp(-4.9*f)),strength);}`
});
const whale=new T.InstancedMesh(frameQuad,holoMaterial,lights.length);
for(let i=0;i<lights.length;i++){
 const l=lights[i];m4.makeScale(l.size,l.fin,rand());m4.setPosition(l.x,l.y,l.z);
 whale.setColorAt(i,rgba(l.c));whale.setMatrixAt(i,m4)
}
whale.frustumCulled=false;constellation.add(whale);constellation.visible=false;
const token=modelCopy(cap);play.attach(token);token.visible=false;
function bow(){
 clearFX();clearField();sim=null;uiMode('whale');resizeAperture(1);
 constellation.visible=true;visible('skipScene',true);flightAudio('drop');
}
function bowStep(t,dt){
 whaleTime.value=t;paintSky(3.43,clock,.51,-.156);
 postU.glow.value=1.14;postU.exposure.value=1.13;
 postU.flare.value=.03;
 cameraAt(54,rootY,rootY,-.05*sin(t*.59),1+.08*sin(t*.68));
 constellation.position.set((t-5)*.97,.61+1.12*cos(t*.66),0);
 constellation.rotation.set(-.18+.157*cos(t*.74),-.377+.436*sin(t*.6),.154*sin(t*.674));
 frame.position.z=-4*sin(t*.29);
 if(t>2&&t-dt<=2)flightAudio('gate');
 if(t>3.16&&t<7.34){
  if(enabled&&Math.floor(t*3)!==Math.floor((t-dt)*3))tone(note(Math.floor(t*3)%7,1),note(Math.floor(t*3)%7,1)*1.002,.68,.104);
 }
 if(t>8.66&&t-dt<=8.66){flightAudio('air');burst(0,0,0x36deff,4.7,false)}
 token.visible=t>8.88;
 if(token.visible){
  token.position.set(0,0,3.26);
  const turn=1-ramp(8.87,10.28,t);
  token.rotation.set(1.402+turn*5.27,.336+turn*1.32+.182*(t-10),-.12);
  constellation.position.set((t-5)*.97*turn,.3*turn,-2.16);
  token.scale.setScalar(.001+1.989*smooth((t-8.89)/1.446));
 }
 if(t>10.37){
  postU.rush.value=ramp(10.37,11.67,t);
  whiteout=ramp(10.99,11.61,t)
 }
 if(t>11.64)homebound()
}

const dom=$('voyage'), controls=$('glass'),fx=$('fxInk'), c=fx.getContext('2d');
const sceneNames=Course.sets;
const asHex=n=>'#'+n.toString(16).padStart(6,'0');
const num=n=>String(n).padStart(2,'0');
let mode='cover',live=true,paused=false,local=0,clock=0,chapter=0,wave=0,theme=0,previousTheme=0;
let sim=null,cut=0,points=0,totalHits=0,best=0,runTime=0,manual=0,begun=false,micro=false;
let focus=null,mouseP=null,shock=0,freezeHit=0,kick=0,whiteout=0,rocket=0,cinema=false,lastHUD='',nextBeat=0,beat=0;
let lastBell=-1;
let stories=[],trajectories=[],lastShake=0,decels=0,oldDelta=0,renderCount=0,average=0,attract=true;
const heading=$('caption'), font='"Segoe UI",Arial,sans-serif';
function visible(id,a){$(id).hidden=!a}
function uiMode(name){
 mode=name;local=0;
 const movie=name==='intro'||name==='return'||name==='whale', flight=name==='game'||name==='release'||name==='brief';
 visible('openTitle',name==='cover');
 visible('pauseRun',movie||flight);
 visible('flightUI',name==='game'||name==='release');
 visible('skipScene',movie||name==='brief');visible('quiet',name==='intro');
 visible('outro',name==='end');
 controls.style.cursor=name==='cover'?'pointer':name==='game'?'crosshair':'default';
 visible('caption',false);
 if(mode!=='game'){focus=null;mouseP=null}
}
function setCaption(kicker,title,sub='',alpha=1,scale=1){
 const key=kicker+title+sub;
 if(key!==lastHUD){
  $('filmTag').textContent=kicker;$('filmName').textContent=title;$('filmNote').textContent=sub;lastHUD=key
 }
 heading.hidden=alpha<=0;heading.style.opacity=clamp(alpha);heading.style.transform='scale('+scale+')'
}
function resizeShow(){
 const d=min(devicePixelRatio||1.2,1.68,Math.sqrt(3024000/(W*H)));
 fx.width=Math.round(W*d);fx.height=Math.round(H*d);c.setTransform(d,0,0,d,0,0);
 sizeFX();
 if(mode==='cover'||mode==='end'){
  const p=project(v(jarX,7.04,jarZ));
  $('touchCap').style.left=p[0]+'px';$('touchCap').style.top=p[1]+'px';occlusion();draw()
 }
}
function cover(){
 live=true;paused=false;focus=null;help=false;photo=false;
 disperse();cancelHands();clearFX();clearField();
 $('ui').hidden=true;guide.hidden=true;dom.hidden=false;visible('freezeSheet',false);visible('vControls',true);
 photo=true;layout();photo=false;resetTableau();uiMode('cover');resizeShow();
 c.clearRect(0,0,W,H);setSoundIcon()
}
function oldGame(){
 live=false;paused=false;disperse();dom.hidden=true;visible('freezeSheet',false);
 $('ui').hidden=guide.hidden=false;photo=false;restart();layout();occlusion();draw()
}
$('fromTable').onclick=cover;
$('stackChoice').onclick=oldGame;$('goTable').onclick=oldGame;
function clearStats(){points=0;totalHits=0;best=0;runTime=0;manual=0;decels=0;beat=0;nextBeat=clock}
function clearFX(){
 constellation.visible=false;token.visible=false;frame.position.z=0;stopBonus();
 sparks.clear();shards.clear();pulses.length=0;stories=[];trajectories=[];kick=shock=whiteout=freezeHit=0;postU.ripple.value.w=0;
 for(const {g} of cherries)g.visible=false
}
function startFilm(){
 clearStats();clearFX();clearField();
 chapter=wave=theme=previousTheme=0;micro=false;sim=null;
 resetTableau();stage.add(scene);uiMode('intro');
 dom.style.setProperty('--accent','#ffe493');
 pods.visible=motors.visible=false;frame.visible=false;orbit.visible=false;
 resizeAperture(0);sfx('lid')
}
$('opening').onclick=startFilm;$('onceMore').onclick=startFilm;
function setSoundIcon(){
 $('vWave').setAttribute('d',enabled?'M21 10q5 5 0 10m4-14q8 9 0 18':'m21 12 6 6m0-6-6 6');
 $('volume').setAttribute('aria-label',$('volume').title=(enabled?'Вимкнути':'Увімкнути')+' звук');
 $('volume').setAttribute('aria-pressed',enabled)
}
$('volume').onclick=()=>{$('sound').click();setSoundIcon();nextBeat=clock};
$('expand').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{$('expand').hidden=true}
};
document.addEventListener('fullscreenchange',()=>{
 $('expand').setAttribute('aria-label',$('expand').title=document.fullscreenElement?'Вийти з повноекранного режиму':'На весь екран')
});
const scaleNotes=[0,3,5,7,10,12,15,17,19,22,24];
function note(k,octave=0){return 110*pow(2,(scaleNotes[k%scaleNotes.length]+octave*12+[0,5,3,-2,0,7][chapter])/12)}
function flightAudio(sound,n=0){
 if(!enabled)return;
 if(sound==='jet'){crackle(1280,.18,.139);tone(293,83,.134,.127,'triangle')}
 if(sound==='bell'){
  if(clock-lastBell<.058)return;
  lastBell=clock;
  const a=note(n%8,1);
  tone(a*1.03,a,.386,.162);tone(a*2.01,a*2,.23,.034);tone(a*1.5,a*1.5,.26,.026,'triangle',.055);
  crackle(4221,.064,.09)
 }
 if(sound==='air'){crackle(623,1.27,.29);tone(134,31,.84,.226);tone(246,571,.81,.05,'triangle')}
 if(sound==='drop'){tone(211,29,1.29,.33);crackle(99,1.24,.25);crackle(3400,.443,.097)}
 if(sound==='gate')for(let i=0;i<5;i++)tone(note(i+1,1),note(i+1,1),.73,.098,'sine',i*.079)
}
function music(){
 if(!enabled||clock<nextBeat||mode!=='game')return;
 const unit=30/[98,112,118,125,131,136][chapter];
 nextBeat=clock+unit;
 const n=beat++,bar=Math.floor(n/16)%4,base=[0,2,4,1][bar],volume=focus?.58:1;
 if(n%4===0||chapter>2&&n%2===0)tone(121,38,.29,.208*volume);
 if(n%8===4){crackle(1512,.179,.106*volume);tone(190,82,.17,.076)}
 if(n%2)crackle(7600,.07,.047*volume);
 if(n%4===0||n%8===7){
  const hz=note(base,-1);tone(hz,hz*.994,.69,.12*volume,'triangle');
  if(n%8===0)for(const a of [0,2,4])tone(note(base+a),note(base+a)*1.004,1.62,.037*volume,'sine',.04*a)
 }
 if(chapter===3||n%4===2){
  const a=note([0,2,3,2,4,2,3,2][n%8]+base);
  tone(a,a,.29,.049*volume,'sine',.023)
 }
}
function notifyHit(type,what,other,stats){
 if(type==='turbo'){
  burst(what.x,what.y,0xff8833,1.65);ringBurst(what.x,what.y,0xffcb5f,2);
  callout(what.x,what.y,'ТУРБО',0xffdb69,1.3);flightAudio('gate');
  return
 }
 if(type==='jet'){
  const a=what,angle=Math.atan2(-a.vy,-a.vx),color=rgba(0x9ceaff);
  for(let i=0;i<18;i++){
   const dir=angle+(rnd()-.5)*.643,speed=8+18*rnd();
   sparks.addOne(a.x+cos(dir)*1.1,a.y+sin(dir)*1.1,.42,speed*cos(dir),speed*sin(dir),rnd()*4,.041,.7,color,.17+rnd()*.32)
  }
  ringBurst(a.x,a.y,0xb2fcff,.718);
  if(!other){kick=max(kick,.097);flightAudio('jet')}
  else if(sim.idle>=4.6)callout(a.x,a.y,'Автопідхват',0x7aefff,.73);
  return
 }
 if(type==='side'){
  if(clock-lastShake>.112){ringBurst(what.x,what.y,palette[chapter][0],.64);lastShake=clock}
  return
 }
 if(type==='bumper'){
  kick=max(kick,.12);burst(what.x,what.y,0xbadfff,.36);ringBurst(what.x,what.y,0xffb844,1.14);
  if(enabled)tone(220,99,.16,.1,'triangle');
  return
 }
 if(type==='peak'){
  kick=max(kick,.17);ringBurst(what.x,what.y,0xffdfa7,1.88);return
 }
 const m=what,clr=palette[chapter][m.tone],h=stats.streak;
 totalHits++;best=max(best,h);
 const score=100*min(8,h)*(m.crown?3:1);points+=score;
 const big=!stats.remaining,strong=m.hp===0;
 const strength=big?2.47:strong?.97:.58;
 burst(m.x,m.y,clr,strength,chapter===2||big);ringBurst(m.x,m.y,clr,big?3.63:strong?1.09:.72);
 if(big){
  kick=.55;whiteout=.25;freezeHit=.155;flightAudio('gate');
  burst(m.x,m.y,0xffcb74,2.53,true);cut=1;
 }else{
  if(strong)freezeHit=max(freezeHit,chapter>3?.015:.035);
  kick=max(kick,strong?.14:.075);
  if(h===1||h%5===0)callout(m.x,m.y,h===1?'+100':'×'+min(h,8),clr,h>1?1.07:.79)
 }
 hitShock(m.x,m.y,big?.96:.368);
 flightAudio('bell',m.id+h);
}
function callout(x,y,text,color,size=1){stories.push({x,y,text,color,size,t:0})}
function hud(){
 $('phaseNo').textContent=num(chapter+1);
 $('actName').textContent=sceneNames[chapter][0];
 $('dots').innerHTML=[0,1,2,3].map(i=>'<i class="'+(i<wave%4?'done':i===wave%4?'live':'')+'"></i>').join('');
 dom.style.setProperty('--accent',asHex(palette[chapter][0]));
}
function textHUD(){
 const done=sim.hitCount,total=sim.field.total;
 if($('points').dataset.value!==done+'-'+total){
  $('points').dataset.value=done+'-'+total;$('points').innerHTML=done+'<b> / '+total+'</b>';
  $('upperProgress').firstElementChild.style.transform='scaleX('+(wave+(done/total))/24+')';
  $('hits').textContent=points.toLocaleString('uk-UA')+' оч.'
 }
 const ratio=clamp(1-sim.cool/sim.refill);
 $('charge').firstElementChild.style.transform='scaleX('+ratio+')';
 const label=sim.waiting?'У черзі':sim.cool>0?'Заряд':'Імпульс';
 if($('ready').textContent!==label)$('ready').textContent=label;
 const tip=focus?'Відпусти для імпульсу':!done&&!wave?'Клацни по світному кільцю':sim.idle>3.78?'Клацни по мішені, що світиться':!sim.started?'Клацни по світній мішені':wave<2?'Клацай по кільцях  •  Утримуй для сповільнення':
   chapter===2?'Влучай у кристали':chapter===3?'Кожен удар додає ноту':chapter>=4?'Клацай по цілях  •  Летить найближчий помідор':'Цілься у світні кільця';
 if($('instruction').textContent!==tip)$('instruction').textContent=tip
}
const blurbs=[
 ['Натисни на кільце','Імпульс повітря спрямує помідор'],
 ['Прицілься в русі','Затисни кнопку миші, щоб сповільнити час'],
 ['Розбий кристали','Подвійні позначки — два удари'],
 ['Зіграй на орбіті','Влучай у світні клавіші'],
 ['Подвійна тяга','До цілі летить найближчий помідор'],
 ['Фінальний оберт','Три помідори. Один світанок.']
];
function cue(n,short=false){
 if(n>23){bow();return}
 focus=null;previousTheme=theme;wave=n;chapter=Math.floor(n/4);cut=0;
 clearFX();disperse();resizeAperture(1);frame.visible=orbit.visible=true;frame.position.z=0;
 if(bonusIds.includes(n)){
  bonus=stunt(n);sim=null;motors.visible=pods.visible=false
 }else{
  sim=Course.make(n,notifyHit);mount(sim.field);motors.visible=pods.visible=true
 }
 hud();
 cinema=!short&&n%4===0;
 uiMode('brief');flightAudio(cinema?'drop':'air');
}
function commence(){
 if(!sim&&!bonus)return;
 theme=chapter;cut=0;uiMode('game');nextBeat=clock;begun=true;
 if(!bonus){turnMachines(sim,clock,1);moveBalls(sim,clock,0)}
}
function homebound(){
 clearFX();clearField();sim=null;
 resizeAperture(1);resetTableau();stage.add(scene);uiMode('return');flightAudio('drop');
}
function goEnd(){
 disperse();resetTableau();clearFX();
 photo=true;layout();photo=false;
 uiMode('end');c.clearRect(0,0,W,H);occlusion();draw();
 $('flightLog').textContent='РЕЙС 07  /  '+points.toLocaleString('uk-UA')+' ОЧ.  /  '+totalHits+' ВЛУЧАНЬ';
 $('lastLine').textContent='Якщо хтось спитає, ти просто відкрив банку.';
 $('outro').animate([{opacity:0,translate:'0 24px'},{opacity:1,translate:'0 0'}],{duration:760});
 sfx('win')
}
function skip(){
 if(mode==='intro'){cue(0,true);commence()}
 else if(mode==='return')goEnd();
 else if(mode==='whale')homebound();
 else if(mode==='brief')commence()
}
$('skipScene').onclick=skip;
function releasePause(){
 paused=false;visible('freezeSheet',false);visible('vControls',true);nextBeat=clock
}
function pauseShow(){
 if(paused||!live||mode==='cover')return;
 if(focus?.grab){focus.grab.drag=false;focus.grab.free=true}
 focus=null;paused=true;visible('freezeSheet',true);visible('vControls',false);
 $('acts').innerHTML=sceneNames.map((a,i)=>'<button class="'+(chapter===i?'chosen':'')+'" data-scene="'+i+'"><b style="color:'+asHex(palette[i][0])+'">'+num(i+1)+'</b>'+a[0]+'</button>').join('');
 $('pauseHeading').textContent=mode==='end'?'Повторити сцену':'Політ на паузі';
 visible('newWave',mode==='game'||mode==='brief'||mode==='release');
}
$('acts').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const n=Number(b.dataset.scene);
 releasePause();clearStats();previousTheme=theme=n;cue(n*4)
};
$('goHome').onclick=cover;$('resumeShow').onclick=releasePause;
$('pauseRun').onclick=pauseShow;$('chapters').onclick=pauseShow;
$('newWave').onclick=()=>{releasePause();cue(wave+1)};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode!=='end')pauseShow()});

function eventPoint(e){return screenWorld(e.clientX,e.clientY)}
function underBall(p){
 if(!sim)return;
 return sim.balls.find(b=>Math.hypot(p.x-b.x,p.y-b.y)<1.65)
}
controls.addEventListener('pointerdown',e=>{
 if(paused||!live||e.button!==0||!e.isPrimary)return;
 if(mode==='cover'){startFilm();return}
 if(mode!=='game')return;
 e.preventDefault();controls.setPointerCapture(e.pointerId);
 if(bonus){bonus.take(eventPoint(e),true);return}
 mouseP=eventPoint(e);
 const grab=underBall(mouseP);
 focus={p:mouseP,id:e.pointerId,t:clock,grab,history:[],old:clock};
 if(grab){
  grab.drag=true;grab.free=true;grab.vx=grab.vy=0;
  sim.tick(1/240,0,true);
  focus.history.push({x:grab.x,y:grab.y,t:clock});
  controls.style.cursor='grabbing'
 }
});
controls.addEventListener('pointermove',e=>{
 if(paused||mode!=='game')return;
 mouseP=eventPoint(e);
 if(bonus){bonus.take(mouseP,false);return}
 if(focus){
  focus.p=mouseP;
  if(focus.grab){
   focus.history.push({...mouseP,t:clock});
   if(focus.history.length>7)focus.history.shift()
  }
 }else controls.style.cursor=underBall(mouseP)?'grab':'crosshair'
});
controls.addEventListener('pointerleave',()=>{if(!focus)mouseP=null});
function pointerUp(e){
 if(!focus||mode!=='game'||paused)return;
 const p=eventPoint(e),held=focus.grab;
 if(held){
  held.drag=false;
  const old=focus.history.find(a=>clock-a.t<.126)||focus.history[0];
  const vx=p.x-old.x,vy=p.y-old.y,len=Math.hypot(vx,vy);
  if(len>.33){
   held.vx=vx/len*28;held.vy=vy/len*28;
   sim.launch(held.x+vx*6,held.y+vy*6,held)
  }else{
   const m=sim.closest(p.x,p.y);
   if(m)sim.launch(m.x,m.y,held)
  }
 }else sim.launch(p.x,p.y);
 manual++;focus=null;controls.style.cursor='crosshair'
}
controls.addEventListener('pointerup',pointerUp);
controls.addEventListener('pointercancel',()=>{if(focus?.grab)focus.grab.drag=false;focus=null});
controls.addEventListener('wheel',e=>{
 e.preventDefault();if(mode!=='game'||paused||bonus)return;
 const b=focus?.grab||underBall(eventPoint(e))||sim.balls[0];
 b.spin=clamp(b.spin-Math.sign(e.deltaY)*4,-19,19);ringBurst(b.x,b.y,0xffd673,.47)
},{passive:false});
function circleLine(x,y,r,hue,width,opacity=1){
 c.globalAlpha=clamp(opacity);c.strokeStyle=hue;c.lineWidth=width;
 c.beginPath();c.arc(x,y,max(.01,r),0,tau);c.stroke()
}
function label2d(text,x,y,h,color='#fff'){
 c.font='900 '+Math.round(h)+'px '+font;
 c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(text,x,y)
}
function worldUnit(){return min(W/61.16,H/34.44)}
function sight(dt){
 if(mode!=='game'||!sim)return;
 const s=worldUnit(),p=focus?.p||mouseP,aim=p&&sim.closest(p.x,p.y,2.2),waiting=sim.waiting;
 if(focus&&!focus.grab){
  const b=aim?sim.shortest(aim):sim.balls[0];
  const aimAt=sim.predict(b,p.x,p.y,aim);
  let dx=aimAt.vx/26,dy=aimAt.vy/26,x=b.x,y=b.y;
  for(let i=0;i<45;i++){
   x+=dx*.92;y+=dy*.92;
   if(Math.abs(x)>Course.X-b.r){dx=-dx;x=clamp(x,-Course.X+b.r,Course.X-b.r)}
   if(Math.abs(y)>Course.Y-b.r){dy=-dy;y=clamp(y,-Course.Y+b.r,Course.Y-b.r)}
   const a=worldPixel(x,y);
   c.globalAlpha=(1-i*.017)*.94;c.fillStyle=aim?'#fff8be':'#c1ecff';c.beginPath();
   c.arc(...a,max(1.45,s*.102)*(1-i*.012),0,tau);c.fill();
   if(i>0&&sim.closest(x,y,b.r))break
  }
 }
 if(aim||waiting?.m){
   const target=aim||waiting.m;
   const [x,y]=worldPixel(target.x,target.y),size=(target.r+.493)*s;
   c.save();c.translate(x,y);c.rotate(clock*.7);c.strokeStyle='#fff';c.lineWidth=max(1,s*.081);c.globalAlpha=.89;
   for(let i=0;i<4;i++){
    c.beginPath();c.arc(0,0,size,i*PI/2,i*PI/2+.655);c.stroke()
   }
   c.restore()
 }
 if(!sim.started&&wave===0){
  const m=sim.field.nodes[0],[x,y]=worldPixel(m.x,m.y);
  const phase=(clock%1.55)/1.55;
  circleLine(x,y,(2.6+phase*2)*s,'#9affff',2.25,(1-phase)*.87);
  const offset=sin(clock*3)*.31;
  c.globalAlpha=1;c.fillStyle='#fff';c.beginPath();
  c.moveTo(x,y-(2.55+offset)*s);c.lineTo(x-.47*s,y-(3.12+offset)*s);
  c.lineTo(x+.47*s,y-(3.12+offset)*s);c.fill();
  label2d('Клацни сюди',x,y-4.14*s,max(13,s*1.16))
 }else if(!sim.started||sim.idle>3.1){
  const a=sim.closest(sim.balls[0].x,sim.balls[0].y);
  if(a)circleLine(...worldPixel(a.x,a.y),s*(a.r+.86+.31*sin(clock*6)),'#fff',1.97,.67)
 }
 if(waiting&&!waiting.m){
  circleLine(...worldPixel(waiting.x,waiting.y),.56*s,'#fff2b6',2,.68)
 }
 c.globalAlpha=1
}
function ribbons(dt){
 const unit=worldUnit();
 if(mode==='game'||mode==='release')for(const b of (bonus||sim).balls){
   if(!b.free)continue;
   if(!b.trail.length||Math.hypot(b.x-b.trail[0].x,b.y-b.trail[0].y)>.156)b.trail.unshift({x:b.x,y:b.y});
   if(b.trail.length>21)b.trail.length=21;
   const path=b.trail.map(p=>worldPixel(p.x,p.y,.32));
   c.lineCap='round';
   for(let j=path.length-1;j>0;j--){
    const k=1-j/path.length;
    c.beginPath();c.moveTo(...path[j]);c.lineTo(...path[j-1]);
    c.strokeStyle=['#ff7833','#33ecff','#ff499a'][b.i];
    c.globalAlpha=.27*k;c.lineWidth=max(.25,unit*1.62*k);c.stroke();
    c.globalAlpha=.81*k;c.lineWidth=max(.25,unit*.23*k);c.stroke();
    c.globalAlpha=.67*k;c.lineWidth=max(.25,unit*.083*k);c.strokeStyle='#ffedb4';c.stroke()
   }
 }
 for(let i=pulses.length-1;i>=0;i--){
  const s=pulses[i];s.t+=dt*2.3;
  if(s.t>1){pulses.splice(i,1);continue}
  const a=worldPixel(s.x,s.y,.13),r=(1-(1-s.t)**3)*s.r*unit*3.98;
  circleLine(...a,r,asHex(s.c),max(.45,(1-s.t)*unit*.194),1-s.t);
  circleLine(...a,r*.84,'#fff',max(.3,(1-s.t)*unit*.067),.43*(1-s.t))
 }
 for(const a of stories){
   a.t+=dt*1.53;
   if(a.t>1)continue;
   const p=worldPixel(a.x,a.y+1+2.23*a.t);
   c.globalAlpha=clamp(1.26-a.t*1.34);label2d(a.text,p[0],p[1],a.size*max(14,unit*1.25),asHex(a.color))
 }
 if(stories.length)stories=stories.filter(a=>a.t<1);
 c.globalAlpha=1
}
function makeProgress(dt){
 const slow=focus?mix(1,.28,ramp(.066,.28,clock-focus.t)):1;
 if(focus&&clock-focus.t>4.5){if(focus.grab)focus.grab.drag=false;focus=null}
 const factor=freezeHit>0?.21:slow;
 const n=max(1,Math.ceil(dt*147)),speed=dt*factor/n;
 for(let i=0;i<n;i++){
  if(!sim.started||!sim.remaining)break;
  if(focus?.grab){
    const b=focus.grab,p=focus.p;
    b.x=clamp(mix(b.x,p.x,1-exp(-39*dt/n)),-25,25);
    b.y=clamp(mix(b.y,p.y,1-exp(-39*dt/n)),-11.36,11.36)
  }
  sim.tick(max(.000001,speed),dt/n,!!focus)
 }
 turnMachines(sim,clock,1);moveBalls(sim,clock,dt*factor);
 textHUD();runTime+=dt;
 if(!sim.remaining){uiMode('release');sfx('serve')}
}
function setFlightCamera(dt){
 let roll=.0064*sin(clock*.45);
 let scale=1;
 if(mode==='brief'){
   const blend=smooth(local/(cinema?3.91:1.67));
   theme=mix(previousTheme,chapter,blend);
   scale=1+.126*sin(blend*PI);
   roll+=(chapter%2?1:-1)*.129*sin(blend*PI);
   postU.rush.value=.692*sin(blend*PI)
 }
 if(mode==='release'){
  scale=1+.092*smooth(local/1.1);roll+=.032*local;
  postU.rush.value=.266*smooth(local/1.17)
 }
 const vibration=kick;
 cameraAt(54,rootY+vibration*sin(clock*87),rootY,roll+vibration*.011*sin(clock*59),scale);
 flightCam.position.x+=vibration*sin(clock*112.67);
 flightCam.updateMatrixWorld()
}
function filmScene(dt){
 const time=local,isIntro=mode==='intro';
 const u=viewFilm(time,!isIntro);
 orbit.visible=u>.67;set.visible=u>.045;frame.visible=u>.723;
 const fade=isIntro?ramp(4.96,8.35,time):1-ramp(.9,3.26,time);
 paintSky(isIntro?0:5,clock,.69+.27*fade,.0);
 postU.flare.value=fade*.83;postU.glow.value=.123+fade*.603;
 cabinU.value=.69+fade*.47;
 postU.exposure.value=.996-.492*sin(u*PI)+.021*cos(15*time);
 if(isIntro){
  if(time<1.7){
   cap.position.copy(cap.userData.photo);
   cap.quaternion.copy(rot(0,1,0,-1.53*smooth(time/1.54)));
   cap.position.y+=.12*min(1,time*1.27)+.19*sin(time*17)*smooth(time/1.68)
  }else{
   if(!micro){micro=true;jolt();flightAudio('air');whiteout=.35;kick=.32}
   floatFood(time,dt);
  }
  if(time>=5.24&&time-dt<5.24)flightAudio('drop');
  if(time>7.11&&time-dt<=7.11){whiteout=.76;flightAudio('gate')}
  $('gravity').textContent=(1-ramp(1.12,2.7,time)).toFixed(2).replace('.',',')+' g';
  if(time>8.52){
    const a=ramp(8.52,9.33,time)*ramp(12.45,11.81,time);
    setCaption('Рейс 07   /   408 км над Землею','Невагомість','Сніданок вийшов на орбіту',a,1.074-.11*ramp(8.52,12.45,time))
  }
  if(time>12.04){postU.rush.value=ramp(12.04,13,time);whiteout=ramp(12.59,13,time)}
  if(time>=13.01){cue(0);whiteout=1}
 }else{
  if(time<1.27){postU.rush.value=ramp(1.32,.17,time);whiteout=ramp(1.11,.201,time)}
  platform.position.y=-17.7*u;
  for(const m of allTargets){
    m.position.copy(m.userData.photo);
    const i=allTargets.indexOf(m),k=ramp(.087,1.14,u);
    m.position.y+=k*(11+sin(i*4.6)*4.22);
    m.position.x+=k*6.3*cos(i*5);
    m.quaternion.copy(m.userData.photoQ);m.rotateZ(k*sin(i)*2.9)
  }
  occlusion();
  if(time<4.97)setCaption('Рейс 07 завершено','Посадка','Гравітацію відновлено',ramp(.62,1.2,time)*ramp(4.71,4.1,time));
  if(time>7.82)goEnd()
 }
}
function tick(dt){
 if(!live||paused||mode==='cover'||mode==='end')return;
 local+=dt;clock+=dt;clockU.value=clock;
 freezeHit=max(0,freezeHit-dt);whiteout=max(0,whiteout-dt*2.76);
 kick*=exp(-dt*8.2);postU.rush.value=0;
 c.clearRect(0,0,W,H);flyBy(clock);
 if(mode==='intro'||mode==='return')filmScene(dt);
 else if(mode==='whale')bowStep(local,dt);
 else{
  set.visible=orbit.visible=true;
  setFlightCamera(dt);
  syncHue(theme);
  const phase=mode==='brief'?local/(cinema?4.92:2.45):0;
  paintSky(theme,clock,mode==='brief'?.88:.702);
  postU.glow.value=mode==='brief'?.68:.77;
  postU.flare.value=skyU.day.value*.763;postU.exposure.value=.995;
  cabinU.value=.86;
  if(mode==='brief'){
   const title=cinema?sceneNames[chapter][0]:sceneNames[chapter][2+wave%4];
   const over=cinema?num(chapter+1)+'   /   '+sceneNames[chapter][1]:'Хвиля '+(wave%4+1)+' з 4';
   const note=bonus?bonus.tagline:cinema?blurbs[chapter][1]:'';
   setCaption(over,title,note,ramp(0,.142,phase)*ramp(.87,.714,phase),1.09-.12*phase);
   if(!bonus)turnMachines(sim,clock,ramp(.68,1,phase));
   if(phase>=1)commence()
  }else if(mode==='game'){music();if(bonus)bonus.stepBonus(dt);else makeProgress(dt)}
  else if(mode==='release'&&local>1.48){
   if(wave===23){bow();whiteout=.47;return}
   cue(wave+1)
  }
 }
 if(mode==='end')return;
 const ripple=postU.ripple.value;ripple.z+=dt*.92;ripple.w*=exp(-dt*4.76);
 const k=dt*(freezeHit>0?.284:mode==='release'?.534:1);
 sparks.update(k);shards.update(k);postU.white.value=clamp(whiteout);
 film(clock);ribbons(k);sight(dt);
 renderCount++;average+=dt;
 if(renderCount===85&&average>3.33&&quality>.75){quality=.714;sizeFX()}
}
cover();
return {get live(){return live},tick,resize:resizeShow}
})();
requestAnimationFrame(frame);

})();
