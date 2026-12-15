;(()=>{
"use strict";
const T=Lib, $=id=>document.getElementById(id), sin=Math.sin, cos=Math.cos, PI=Math.PI, tau=PI*2, abs=Math.abs, max=Math.max, min=Math.min, exp=Math.exp, sqrt=Math.sqrt, pow=Math.pow,
  clamp=(a,b=0,c=1)=>max(b,min(a,c)), mix=(a,b,t)=>a+(b-a)*t, smooth=t=>clamp(t)**2*(3-2*clamp(t)), ramp=(a,b,t)=>smooth((t-a)/(b-a)),
  v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), q=()=>new T.Quaternion(), rnd=Math.random;
let seed=87091;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function pick(arr){return arr[Math.floor(rnd()*arr.length)]}
const lightRig={mix:{value:0}, light:{value:new T.Vector3(1,.87,.77)}, sheen:{value:new T.Vector3(.2,.67,1)},pulse:{value:0},direction:{value:new T.Vector3(.36,.8,-.47)}};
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
  photoShader=new T.ShaderMaterial({ uniforms:{frame:{value:buffer.texture}, zMap:{value:buffer.depthTexture},stepUV:{value:new T.Vector2()},focus:{value:32},pixels:{value:1}},
  vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform sampler2D frame,zMap;
uniform vec2 stepUV;
uniform float pixels,focus;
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
 float blur=clamp((abs(z-focus)-9.)*.165,0.,2.2);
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
 const s=min(window.devicePixelRatio||1,1.36,Math.sqrt(1920000/(W*H)));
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
    if(i!=1&&i!=28&&rad>.1&&delta.y>0.&&P.y<12.){
     vec2 o=delta.xz-vec2(.28,-.36)*delta.y;
     float spread=rad+.23*delta.y;
     shadow+=.46*max(N.y,0.)*max(0.,1.-dot(o,o)/(1.52*spread*spread))*(rad/spread);
    }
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
 uniform float bump,glow,lightingMix,strobe;
 uniform vec3 lampHue,rimHue,sunDir;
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
   if(lightingMix>0.){
    vec3 L=normalize(sunDir);
    float sunlit=clamp(dot(L,n),0.,1.);
    float glint=pow(max(dot(r,L),0.),(kind==1||kind==3)?32.:14.);
    float edge=pow(1.-max(0.,dot(view,n)),2.28);
    vec3 ambientColor=mix(vec3(.54,.59,.69),vec3(.72,.73,.78),sky);
    vec3 tint=ambientColor+lampHue*(.18+.29*sunlit)+rimHue*.13*clamp(-n.x,0.,1.);
    vec3 refl=lampHue*glint*((kind==1||kind==6||kind==3)?.6:.064);
    refl+=rimHue*(edge*.38+.025*sunlit)*(kind==4?.55:1.);
    vec3 projected=rgb*tint+refl*ambient+strobe*rimHue*(.016+.087*edge);
    rgb=mix(rgb,projected,lightingMix);
   }
   rgb+=glow*vec3(.98,.63,.18)*(.3+fres);
   gl_FragColor=vec4(rgb,1.);
 }`;
function paint(color,opts={}){
 const m=new T.ShaderMaterial({uniforms:{lightingMix:lightRig.mix,strobe:lightRig.pulse,lampHue:lightRig.light,rimHue:lightRig.sheen,sunDir:lightRig.direction,base:{value:new T.Color().setHex(color,TColor)},pattern:{value:opts.map||null},bump:{value:opts.bump||0},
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
const apartment=group(scene);
apartment.attach(desk);
mesh(new T.PlaneGeometry(230,190),paint(0x92542b,{map:oak}),apartment,0,-12,0).rotation.x=-PI/2;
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
turn(jarBase,glass,[[3.76,.5],[3.755,.55],[3.954,4.79],[3.983,4.85],[3.98,4.94],[3.96,5.01],[3.95,5.16],[3.919,5.24],[3.84,5.33],[3.81,5.39],[3.81,5.46],[3.88,5.54],[3.88,5.87],[3.8,5.9],[3.79,6.33],[3.74,6.49],[3.57,6.49],[3.49,6.42],[3.46,5.56],[0,5.56]]);
turn(jarBase,clearEdge,[[3.78,5.75],[3.88,5.8],[3.93,5.87],[3.935,5.94],[3.90,6.01],[3.8,6.035]]);
turn(jarBase,paint(0xffffff,{map:label,kind:5,rim:.33,spec:.045}),Array.from({length:25},(_,i)=>[3.78+.21*i/24,.57+i*4.22/24])).rotation.y=PI-.496;
const surfaceRoe=turn(jarBase,roe,[[0,5.56],[3.48,5.584],[3.45,5.722],[2.51,5.69],[.2,5.716],[0,5.694]]);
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

for(const p of [pad,coaster,rail,napkin])apartment.attach(p);
for(const p of scene.children.slice())if(p.material===oakMat)apartment.attach(p);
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
 proxy(1,plate.position.x,plate.position.y-.38,plate.position.z,7.7);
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
kitchen.solver.iterations=17;
kitchen.solver.tolerance=1e-5;
Object.assign(kitchen.defaultContactMaterial,{friction:.54,restitution:.097,contactEquationStiffness:3e7,contactEquationRelaxation:4,frictionEquationStiffness:1e7,frictionEquationRelaxation:3});
function fixed(shape,x,y,z,ax=0,ay=0,az=0){
 const b=new T.Body({shape,position:cv(x,y,z)});
 b.quaternion.setFromEuler(ax,ay,az,'YXZ');
 kitchen.addBody(b);return b
}
const tableBody=fixed(new T.Plane(),0,0,0,-PI/2);
// Table coordinates in centimetres. Its four raised sides and glass canopy
// are contact surfaces, so objects can rebound without teleporting.
const edges={left:-21.8,right:21.8,far:-18.35,near:14.87,ceiling:16.2};
const shellBodies=[
 fixed(new T.Box(cv(1,12,20)),edges.left-1,7,-2),
 fixed(new T.Box(cv(1,12,20)),edges.right+1,7,-2),
 fixed(new T.Box(cv(24,12,1)),0,7,edges.far-1),
 fixed(new T.Box(cv(24,12,1)),0,7,edges.near+1),
 fixed(new T.Box(cv(24,1,19)),0,edges.ceiling+1,-2)
];
const platter=new T.Body({type:T.Body.KINEMATIC,mass:0,position:cv(plateX,0,plateZ),allowSleep:false});
plate.userData={key:'plate',body:platter,r:13};platter.actor=plate;
platter.addShape(new T.Cylinder(6.98,6.98,.76,28),cv(0,.38,0));
for(let i=0;i<24;i++){
 const a=i*tau/24;
 for(let k=0;k<3;k++){
  const r=6.6+k*2.13,h=floorY(r),d=floorY(r+2.13)-h;
  const mid=r+1.065+.192*d,t=Math.atan(d/2.13);
  const orientation=rot(0,1,0,a).multiply(rot(1,0,0,-t));
  platter.addShape(new T.Box(cv((r+2.21)*.136,.412,1.069/cos(t))),cv(sin(a)*mid,h+d/2-.412*cos(t),cos(a)*mid),orientation)
 }
}
kitchen.addBody(platter);
// The unloaded assembly is parked while establishing the initial layout.
// In play a spring-mounted 430g bowl is a dynamic body like the food.
function enableSuspension(){
 platter.type=T.Body.DYNAMIC;platter.mass=.43;
 platter.updateMassProperties();platter.updateInertiaWorld(true);platter.wakeUp()
}
const mountPose={x:plateX,z:plateZ,vx:0,vz:0,pitch:0,roll:0,yaw:0,omega:0};
function resetMount(){
 Object.assign(mountPose,{x:plateX,z:plateZ,vx:0,vz:0,pitch:0,roll:0,yaw:0,omega:0});
 platter.position.set(plateX,0,plateZ);platter.quaternion.set(0,0,0,1);
 platter.velocity.setZero();platter.angularVelocity.setZero();platter.aabbNeedsUpdate=true;
 mountPose.lastY=0;platter.force.setZero();platter.torque.setZero();enableSuspension();
 plate.position.copy(platter.position);plate.quaternion.copy(platter.quaternion)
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
 const b=new T.Body({mass,position:rigid(m.position),angularDamping:key==='tomato'?.68:.59,linearDamping:.13,sleepSpeedLimit:1.08,sleepTimeLimit:.47,allowSleep:true});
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
  if(!c.bi.actor||!c.bj.actor||Math.abs(c.ni.y)<.43)continue;
  const a=c.ni.y>0?c.bi:c.bj,b=a===c.bi?c.bj:c.bi;
  if(a===b||b===platter)continue;
  // The handle can be higher than food resting on the tips. Evaluate
  // support at the contact patch, not at the centre of the utensil.
  const surfaceY=a.position.y+(a===c.bi?c.ri.y:c.rj.y);
  if(b.actor!==handle&&b.position.y<surfaceY-.14)continue;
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
function advance(){
 kitchen.step(step);simTime+=step;contacts();
 // Rolling resistance keeps a tomato from drifting indefinitely on a flat surface.
 for(const contact of kitchen.contacts){
  const b=contact.ni.y>.963?contact.bj:contact.ni.y<-.963?contact.bi:null;
  if(b?.actor?.userData.key!=='tomato'||abs(b.velocity.y)>1.6||b.sleepState===2)continue;
  const speed=Math.hypot(b.velocity.x,b.velocity.z);
  const loss=max(0,1-.010*abs(kitchen.gravity.y)*step/max(speed,.08));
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



function pulse(el){
 el.animate([{scale:'.86',rotate:'-3deg'},{scale:'1.09',offset:.55},{scale:'1'}],{duration:320,easing:'ease-out'})
}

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
const dome=mesh(frameQuad,sky,scene);dome.frustumCulled=false;dome.renderOrder=-200;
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
const hueU={value:rgba(0x2df3fe)}, cabinU={value:1};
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
const orbit=group(scene);
function decal(parent,m,x,y,z,w,h){
 const a=mesh(frameQuad,m,parent,x,y,z);a.scale.set(w/2,h/2,1);return a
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

const m4=new T.Matrix4(),play=group(scene);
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


// Real time, simulation time and flight progress are independent. Only the
// timetable speeds up when the player requests an earlier manoeuvre.
let t=0,progress=0,landed=false,started=false,paused=false,photo=false,fast=false,scaleTime=1;
let current=FlightPlan.sample(0),chapter=0,cue=0,knockIndex=0,runScore=0,medals=0,challengeWon=false;
let highlight=null,grip=null,plateGrip=null,orbitGrip=null,action=null,mouseX=-999,mouseY=-999;
let cockpitRoll=0,manualKick=false,strokeTime=1,strokeAmp=0,justBumped=-90,lastGrab=-99,winTime=-6;
let zoomOut=0,camYaw=0,camPitch=0,camZoom=1,camShake=0,rumble=0,stagger=0,bestHeight=0,topSpeed=0;
const TAU=2*PI,sq=x=>x*x,foodBodies=objects.slice(0,15);
const byKind=(body,k)=>body?.actor?.userData?.key===k;
const trace=new Map(),foodOnPlate=new Set(),caught=new Set(),report={};
const rng=()=>rnd()*2-1;
const labelName={tomato:'Помідор',cheese:'Сир',jar:'Ікра мойви',lid:'Кришка',fork:'Виделка',bread:'Тост',plate:'Тарілка'};
const guide=$('guide'),ctx=guide.getContext('2d');
let sparkTime=-10,lastImpact=-10,groundCharge=0,quickestGrab=0;
enableSuspension();mountPose.lastY=0;
let bedStrength=0,deckRise=0;
function mat(f,r){return new T.Material({friction:f,restitution:r})}
const ceramic=mat(.65,.58),timber=mat(.77,.48),shield=mat(.39,.78);
platter.material=ceramic;tableBody.material=timber;
for(const b of shellBodies)b.material=shield;
const surfaces={cheese:mat(.88,.18),tomato:mat(.64,.52),fork:mat(.41,.42),bread:mat(.92,.19),jar:mat(.62,.26),lid:mat(.49,.46)};
for(const b of objects){
 const meta=b.actor.userData,kind=meta.key;
 b.material=surfaces[kind];
 const volume=meta.whd;
 meta.area=kind==='tomato'?PI*meta.r*meta.r:kind==='bread'?54:kind==='fork'?20:kind==='jar'?49:kind==='lid'?52:volume[0]*volume[2];
 meta.mass=b.mass;
 trace.set(b,{air:0,flight:0,trail:[],supported:false,bounce:0,caught:false,lastSpeed:0});
}
// A pivot under the porcelain plate tracks the hand through springs.
// Its acceleration is applied through moving colliders, not by setting the
// velocities of objects resting on it.
function bump(manual=false,force=1,bed=false){
 if(strokeTime<.28)return;
 strokeTime=0;manualKick=manual;justBumped=t;
 const airborne=1-ramp(.025,.43,current.normal);
 strokeAmp=force*mix(3.71,.98,airborne);
 bedStrength=bed?mix(2.26,.46,airborne):0;
 wakePile();camShake=max(camShake,.072);
 if(manual){
  sfx('clink');credit('plateKick');
  if(current.normal<.18)credit('floatAll')
 }else if(enabled){tone(104,41,.25,.156);crackle(470,.183,.062)}
}
function mountUpdate(){
 const a=mountPose;
 strokeTime+=step;
 const punch=strokeAmp*(ramp(0,.077,strokeTime)-ramp(.077,.361,strokeTime));
 const speed=plateGrip?.move?536:150;
 const ctrl=plateGrip;
 const targetX=ctrl?.move?ctrl.x:a.x,targetZ=ctrl?.move?ctrl.z:a.z;
 a.vx+=((targetX-a.x)*speed-a.vx*(ctrl?.move?35:15))*step;
 a.vz+=((targetZ-a.z)*speed-a.vz*(ctrl?.move?35:15))*step;
 a.vx=clamp(a.vx,-52,52);a.vz=clamp(a.vz,-46,46);
 a.x=clamp(a.x+step*a.vx,-8.25,8.25);a.z=clamp(a.z+step*a.vz,-4.92,1.55);
 const targetRoll=ctrl?.lean?ctrl.roll:0,targetPitch=ctrl?.lean?ctrl.pitch:0;
 const ring=ramp(3,28,progress)*ramp(855,833,progress);
 const r=targetRoll+ring*(.052*current.tilt+.008*sin(t*5.4)*current.chop);
 const p=targetPitch-ring*.057*current.lateral;
 a.roll+=clamp((r-a.roll)*12,-2.34,2.34)*step;
 a.pitch+=clamp((p-a.pitch)*12,-2.34,2.34)*step;
 a.omega*=exp(-step*1.87);a.yaw+=a.omega*step;
 const quat=rot(0,0,1,a.roll).multiply(rot(1,0,0,a.pitch)).multiply(rot(0,1,0,a.yaw));
 const normal=v(0,1,0).applyQuaternion(quat);
 const slope=sqrt(max(0,1-normal.y*normal.y));
 const high=max(6.76*slope,13.2*slope-2.46*normal.y);
 const h=high+punch;
 const pos=platter.position,d=quat.multiply(q().copy(platter.quaternion).invert()).normalize();
 const sign=d.w<0?-1:1;
 const angular=cv(sign*2*d.x*41,sign*2*d.y*41,sign*2*d.z*41);
 if(angular.length()>10)angular.scale(10/angular.length(),angular);
 const change=angular.vsub(platter.angularVelocity);
 if(change.length()>1.49)change.scale(1.49/change.length(),change);
 change.scale(.48,change);
 platter.angularVelocity.vadd(change,platter.angularVelocity);
 const climb=(h-a.lastY)/step;
 a.lastY=h;
 const velocity=platter.velocity;
 const dv=cv(
   (a.vx+(a.x-pos.x)*26-velocity.x)*.28-kitchen.gravity.x*step,
   (clamp(climb+(h-pos.y)*54,-37,99)-velocity.y)*.446-kitchen.gravity.y*step,
   (a.vz+(a.z-pos.z)*26-velocity.z)*.28-kitchen.gravity.z*step);
 // A downward stroke cannot crush a tomato between two fixed surfaces.
 dv.y=max(dv.y,-1.36);
 if(dv.length()>14.32)dv.scale(14.32/dv.length(),dv);
 platter.applyImpulse(dv.scale(platter.mass));
 if(ctrl?.lean&&slope>.14)credit('tilt');
 if(abs(a.omega)>1.4)credit('heel')
}
function airflow(x,y,z,env,tt,out){
 const whirl=env.whirl,r=1/Math.sqrt(x*x+(z+2)*(z+2)+42);
 const swing=sin(tt*1.57)*.75+.25*cos(tt*3.7);
 const tangent=env.wind*(1+.27*sin(tt*3.82));
 out.x=tangent*mix(swing,-(z+2)*r,whirl);
 out.z=tangent*mix(.56*cos(tt*1.17),x*r,whirl);
 out.y=tangent*((.34+.34*whirl)*cos(tt*2.7+x*.31-z*.12)+whirl*(.74-y*.089));
 return out
}
const air=cv(),rel=cv();
function acceleration(env){
 const g=kitchen.gravity;
 // The cabin follows a shallow parabolic path. During the weightless
 // section the suspension changes acceleration, so floating objects drift
 // off the wood as well as off the porcelain. There is no velocity reset.
 const zero=ramp(447,481,progress)*ramp(806,786,progress);
 const cycle=sin(simTime*1.93)+.42*cos(simTime*3.76+.7);
 // The observation capsule banks slowly around its long axis. As its
 // load direction turns, particles push against different glass panels.
 cockpitRoll=TAU*(ramp(505,562,progress)+ramp(630,676,progress)+ramp(748,786,progress));
 const vert=zero*(env.normal*.86+(.032+.023*env.whirl)*cycle+.028*(1-cos(cockpitRoll)));
 const lateral=zero*(.011*sin(simTime*.937)+.042*sin(cockpitRoll));
 // A push on the console also drives a 160 ms stroke of the worktop.
 // Gravity in table coordinates includes minus the cabin acceleration.
 const omega=TAU/.16;
 const cam=strokeTime<.16?cos(strokeTime*omega):1;
 const actuator=strokeTime<.16?bedStrength*cam:0;
 deckRise=bedStrength*gravity*(1-cam)/sq(omega);
 g.set(gravity*(env.ax+lateral),gravity*(env.ay+vert-actuator),gravity*(env.az-.012*zero*cos(simTime*1.23)));
 const orbit=1-ramp(.02,.36,env.normal);
 for(const b of objects){
  const kind=b.actor.userData.key,p=b.position,w=b.velocity;
  if(b.sleepState===2)continue;
  b.linearDamping=.006+.048*(1-orbit);b.angularDamping=.036+(kind==='tomato'?.43:.36)*(1-orbit);
  airflow(p.x,p.y,p.z,env,simTime,air);
  air.vsub(w,rel);
  const speed=rel.length();
  if(speed<.8)continue;
  const u=b.quaternion;
  let area=b.actor.userData.area;
  if(kind==='lid'||kind==='bread'){
    const nx=2*(u.x*u.y-u.z*u.w),ny=1-2*(u.x*u.x+u.z*u.z),nz=2*(u.y*u.z+u.x*u.w);
    area*=.165+.83*abs(rel.x*nx+rel.y*ny+rel.z*nz)/speed
  }
  // Quadratic aerodynamic drag in cm, s, kg using cabin air density.
  const f=.5*1.218e-6*area*(kind==='tomato'?.47:1.11)*speed;
  b.force.x+=rel.x*f;b.force.y+=rel.y*f;b.force.z+=rel.z*f;
  if(kind==='bread'||kind==='fork'||kind==='lid'){
   const arm=kind==='fork'?1.53:.47;
   b.torque.x+=rel.z*f*arm;b.torque.z-=rel.x*f*arm*.83;b.torque.y+=rel.x*f*arm*.54
  }
 }
}
function contactChain(root){
 const load=new Set([root]);
 for(let i=0;i<objects.length;i++){
   const prev=load.size;
   for(const {a,b} of connections.values()){
    if(load.has(a)&&b!==grip?.b)load.add(b)
   }
   if(prev===load.size)break
 }
 load.delete(root);return load
}
function touched(a,b){
 for(const c of kitchen.contacts)if(c.bi===a&&c.bj===b||c.bi===b&&c.bj===a)return true;
 return connections.has(a.id*10000+b.id)||connections.has(b.id*10000+a.id)
}
function watchContacts(dt){
 const p=plate.position,inv=plate.quaternion.clone().invert();
 foodOnPlate.clear();
 const carried=contactChain(platter);
 for(const b of foodBodies){
   const d=vector(b.position).sub(p).applyQuaternion(inv);
   const record=trace.get(b),rad=Math.hypot(d.x,d.z);
   if(carried.has(b))record.heldUntil=simTime+.147;
   if(b!==grip?.b&&rad<13.06&&d.y>=floorY(rad)-.1&&record.heldUntil>simTime)foodOnPlate.add(b)
 }
 const airborne=new Set(objects);
 for(const c of kitchen.contacts){
   if(c.ni.y>.18)airborne.delete(c.bj);
   if(c.ni.y<-.18)airborne.delete(c.bi)
 }
 for(const b of objects){
   const stat=trace.get(b),v0=b.velocity.length();
   const flying=airborne.has(b)&&b.sleepState!==2&&b!==grip?.b;
   stat.air=flying?stat.air+dt:0;
   if(flying){
     stat.flight=max(b.position.y,stat.flight);bestHeight=max(bestHeight,b.position.y);
     topSpeed=max(topSpeed,v0)
   }
   stat.lastSpeed=v0;stat.supported=carried.has(b);
   if(simTime-(stat.lastSample||-1)>.025){
    if(flying&&v0>17)stat.trail.push({p:vector(b.position),ts:simTime});
    stat.lastSample=simTime
   }
   while(stat.trail.length&&stat.trail[0].ts<simTime-.19)stat.trail.shift()
 }
}
// Finite solver iterations can leave a thin slice slightly embedded
// between two heavier objects. Project that residual contact error along
// the actual surface normal using the oriented support vertices.
const boundsNormal=v(),boundsRotation=q();
const hullPlanes=[['y',1,0],['y',-1,-edges.ceiling],['x',1,edges.left],['x',-1,-edges.right],['z',1,edges.far],['z',-1,-edges.near]];
function polishContacts(){
 for(const b of objects){
  if(b.sleepState===2)continue;
  const {points,r}=b.actor.userData;
  const p=b.position;
  let rotation=false;
  for(const [axis,sign,bound] of hullPlanes){
   const d=sign*p[axis]-bound;
   if(d>b.boundingRadius)continue;
   let extent=r*.962;
   if(points.length){
    if(!rotation){boundsRotation.copy(b.quaternion).invert();rotation=true}
    boundsNormal.set(0,0,0);boundsNormal[axis]=sign;boundsNormal.applyQuaternion(boundsRotation);
    extent=-Infinity;
    for(const pt of points)extent=max(extent,-pt.dot(boundsNormal))
   }
   const overlap=extent-d-.014;
   if(overlap<=0)continue;
   p[axis]+=sign*overlap;b.aabbNeedsUpdate=true;
   if(b.velocity[axis]*sign<0&&overlap>.036)b.velocity[axis]*=-.085
  }
 }
}
function stepWorld(dt){
 simulated+=dt*scaleTime;
 const env=current;
 while(simulated>=step){
   if(strokeTime<.4||plateGrip||grip||current.side>.036||current.normal<.89||abs(mountPose.omega)>.12){
    for(const b of objects)if(b.sleepState!==0)b.wakeUp()
   }
   mountUpdate();acceleration(env);
   if(grip)pullHand();
   advance();polishContacts();
   stepRoe();
   simulated-=step
 }
 plate.position.copy(platter.position);plate.quaternion.copy(platter.quaternion);plate.updateMatrixWorld(true);
 syncObjects();watchContacts(dt)
}


// The spread is thick. Its loose upper layer is a finite set of grains.
// A separate small-particle solver uses the same accelerations, moving
// contact surfaces and 3D frames as the rigid bodies.
const grainCount=192,grainRad=.182;
const grains=[],grainMat=new T.ShaderMaterial({
 vertexShader:`varying vec3 n,b;void main(){
  n=normalMatrix*normal;b=instanceColor;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }`,fragmentShader:`varying vec3 n,b;
 void main(){
   vec3 N=normalize(n);
   float s=pow(max(0.,dot(N,normalize(vec3(-.31,.54,.81)))),17.);
   gl_FragColor=vec4(b*(.72+.27*N.y+.12*N.z)+s*vec3(.98,.86,.63)+pow(1.-max(0.,N.z),1.94)*vec3(.35,.18,.047),1.);
 }`
});
const grainMesh=new T.InstancedMesh(beadG,grainMat,grainCount),grainMX=new T.Matrix4();
grainMesh.frustumCulled=false;scene.add(grainMesh);
let spilled=0;
for(let i=0;i<grainCount;i++){
 const a=i*2.39996,r=sqrt((i+.14)/grainCount)*3.222;
 const shade=[0xee5a2e,0xfa7043,0xfe8747,0xff9c42,0xe44522][i%5];
 grains.push({origin:v(cos(a)*r,2.741,sin(a)*r),p:v(),vel:v(),inside:true,escaped:false});
 grainMesh.setColorAt(i,new T.Color().setHex(shade,TColor))
}
function resetGrains(){
 spilled=0;for(const a of grains){
  a.p.copy(a.origin).applyQuaternion(tin.quaternion).add(tin.position);
  a.vel.set(0,0,0);a.inside=true;a.escaped=false
 }
}
const particleLocal=v(),particleNormal=v(),surfaceSpeed=v(),radial=v(),tmpForce=v(),tmpOffset=v(),spinSpeed=v();
const jarInv=q(),trayInv=q(),lidInv=q();
const grainBoxes=objects.slice(0,16).map(b=>({b,q:q(),p:v(),extent:Math.max(...b.actor.userData.points.map(a=>a.length()),b.actor.userData.r)}));
function deflect(a,n,depth,b,restitution=.26,drag=.13){
 if(depth<=0)return;
 a.p.addScaledVector(n,depth);
 if(b){
  radial.copy(a.p).sub(b.position);
  surfaceSpeed.crossVectors(b.angularVelocity,radial).add(b.velocity);
 }else surfaceSpeed.set(0,0,0);
 a.vel.sub(surfaceSpeed);const vn=a.vel.dot(n);
 if(vn<0){
  a.vel.addScaledVector(n,-vn).multiplyScalar(1-drag);
  if(vn<-2.25)a.vel.addScaledVector(n,-restitution*vn)
 }
 a.vel.add(surfaceSpeed)
}
function grainJar(a,b,u){
 const p=particleLocal.copy(a.p).sub(b.position).applyQuaternion(u);
 const n=particleNormal,r=Math.hypot(p.x,p.z)||.00001;
 if(a.inside){
  if(p.y>3.42&&r<3.65){
    a.inside=false;if(!a.escaped){a.escaped=true;spilled++}
  }else{
   deflect(a,n.set(0,1,0).applyQuaternion(b.quaternion),2.535+grainRad-p.y,b,.17,.07);
   deflect(a,n.set(-p.x/r,0,-p.z/r).applyQuaternion(b.quaternion),r+grainRad-3.43,b,.17,.064);
  }
 }else{
  if(r<3.28&&p.y>2.76&&p.y<3.45){a.inside=true;return}
  if(r>4.13||p.y>3.58||p.y< -3.32)return;
  const side=3.88+grainRad-r,lo=p.y+3.105+grainRad,hi=3.29+grainRad-p.y;
  if(side<min(lo,hi))n.set(p.x/r,0,p.z/r);
  else n.set(0,hi<lo?1:-1,0);
  deflect(a,n.applyQuaternion(b.quaternion),min(side,lo,hi),b)
 }
}
function grainLid(a,b,u){
 const p=particleLocal.copy(a.p).sub(b.position).applyQuaternion(u),r=Math.hypot(p.x,p.z)||.0001;
 if(r>4.29||abs(p.y)>.66)return;
 const n=particleNormal,side=4.04+grainRad-r,top=.378+grainRad-abs(p.y);
 if(a.inside&&p.y>0&&r<3.66){n.set(0,-1,0);deflect(a,n.applyQuaternion(b.quaternion),.378+grainRad+p.y,b,.23);return}
 if(side<top)n.set(p.x/r,0,p.z/r);else n.set(0,p.y>=0?1:-1,0);
 deflect(a,n.applyQuaternion(b.quaternion),min(side,top),b,.44)
}
function grainPlate(a){
 const p=particleLocal.copy(a.p).sub(platter.position).applyQuaternion(trayInv);
 const r=Math.hypot(p.x,p.z)||.0001;
 if(r>13.08)return;
 const y=floorY(r);
 if(p.y>y+grainRad+.1)return;
 const slope=r<6.36?0:.5836*pow(clamp((r-6.36)/6.64),.73);
 const n=particleNormal.set(-slope*p.x/r,1,-slope*p.z/r).normalize();
 if(p.y>y-.494||r<6.68)deflect(a,n.applyQuaternion(platter.quaternion),y+grainRad-p.y,platter,.345,.067)
}
function grainOther(a,rec){
 const {b,q:u,extent}=rec;
 const p=particleLocal.copy(a.p).sub(b.position),n=particleNormal;
 if(p.lengthSq()>sq(extent+grainRad))return;
 if(byKind(b,'tomato')){
  const r=p.length()||.0001;
  deflect(a,n.copy(p).multiplyScalar(1/r),b.actor.userData.r*.966+grainRad-r,b);return
 }
 p.applyQuaternion(u);
 const isFork=b.actor===handle;
 const dims=b.actor.userData.whd;
 if(!isFork){
  if(!dims)p.applyAxisAngle(v(0,1,0),b.actor===middle?.216:-.304);
  const hw=dims?dims[0]*.49:4.65,hh=dims?dims[1]*.49:.59,hd=dims?dims[2]*.49:2.63;
  if(abs(p.x)>hw+grainRad||abs(p.y)>hh+grainRad||abs(p.z)>hd+grainRad)return;
  n.set(p.x-clamp(p.x,-hw,hw),p.y-clamp(p.y,-hh,hh),p.z-clamp(p.z,-hd,hd));
  const d=n.length();
  if(d<1e-6)n.set(0,p.y>0?1:-1,0);else n.multiplyScalar(1/d);
  if(!dims)n.applyAxisAngle(v(0,1,0),b.actor===middle?-.216:.304);
  deflect(a,n.applyQuaternion(b.quaternion),grainRad-d,b);return
 }
 for(let j=0;j<b.shapes.length;j++){
  const h=b.shapes[j].halfExtents;
  const q0=b.shapeOrientations[j];
  tmpOffset.copy(p).sub(b.shapeOffsets[j]).applyQuaternion(rec.inverses[j]);
  const {x,y,z}=tmpOffset;
  if(abs(x)>h.x+grainRad||abs(y)>h.y+grainRad||abs(z)>h.z+grainRad)continue;
  n.set(x-clamp(x,-h.x,h.x),y-clamp(y,-h.y,h.y),z-clamp(z,-h.z,h.z));
  const d=n.length();n.normalize().applyQuaternion(q0).applyQuaternion(b.quaternion);deflect(a,n,grainRad-d,b,.32);break
 }
}
grainBoxes.at(-1).inverses=handle.userData.body.shapeOrientations.map(r=>q().copy(r).invert());
let grainPhase=0;
const grainGrid=new Map();
const grainLinks=new Int16Array(grainCount);
const cellOffsets=[];
for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)cellOffsets.push(x+(y+z*128)*128);
function solveGrainPairs(){
 grainGrid.clear();
 for(let i=0;i<grains.length;i++){
  const a=grains[i],p=a.p;
  const key=Math.floor(p.x*2)+Math.floor(p.y*2)*128+Math.floor(p.z*2)*16384;
  for(let k=0;k<27;k++){
   let j=grainGrid.get(key+cellOffsets[k]);
   while(j>=0){
    const b=grains[j];j=grainLinks[j];
    if(b.inside!==a.inside)continue;
    const n=particleNormal.copy(p).sub(b.p);
    const d2=n.lengthSq();
    if(d2<1e-11||d2>sq(grainRad*2))continue;
    const dist=sqrt(d2);n.multiplyScalar(1/dist);
    const overlap=.47*(2*grainRad-dist);
    p.addScaledVector(n,overlap);b.p.addScaledVector(n,-overlap);
    const approach=(a.vel.dot(n)-b.vel.dot(n))*.57;
    if(approach<0){a.vel.addScaledVector(n,-approach);b.vel.addScaledVector(n,approach)}
   }
  }
  grainLinks[i]=grainGrid.get(key)??-1;grainGrid.set(key,i)
 }
}
function stepRoe(){
 if(++grainPhase%2)return;
 const dt=step*2,b=tin.userData.body,l=cap.userData.body;
 jarInv.copy(b.quaternion).invert();lidInv.copy(l.quaternion).invert();trayInv.copy(platter.quaternion).invert();
 for(const m of grainBoxes)m.q.copy(m.b.quaternion).invert();
 grainGrid.clear();
 for(const a of grains){
  const p=a.p,v0=a.vel;
  v0.addScaledVector(kitchen.gravity,dt);
  if(!a.inside){
   airflow(p.x,p.y,p.z,current,simTime,tmpForce).sub(v0);
   v0.addScaledVector(tmpForce,dt*min(3.32,tmpForce.length()*.00207))
  }
  v0.clampLength(0,227);p.addScaledVector(v0,dt);
  grainJar(a,b,jarInv);grainLid(a,l,lidInv);
  if(a.inside)continue;
  grainPlate(a);
  for(const rec of grainBoxes)grainOther(a,rec);
  const n=particleNormal;
  deflect(a,n.set(0,1,0),grainRad-p.y,null,.34,.064);
  deflect(a,n.set(0,-1,0),p.y+grainRad-edges.ceiling,null,.54);
  deflect(a,n.set(1,0,0),edges.left+grainRad-p.x,null);
  deflect(a,n.set(-1,0,0),p.x+grainRad-edges.right,null);
  deflect(a,n.set(0,0,1),edges.far+grainRad-p.z,null);
  deflect(a,n.set(0,0,-1),p.z+grainRad-edges.near,null);
 }
 solveGrainPairs();
}
function drawGrains(){
 let i=0;
 grainMX.makeScale(grainRad,grainRad,grainRad);
 for(const a of grains){
  grainMX.setPosition(a.p);grainMesh.setMatrixAt(i++,grainMX)
 }
 grainMesh.instanceMatrix.needsUpdate=true
}


// All scenery is drawn behind the very same tabletop. There is no second
// camera, target board, cross-fade, room swap, or duplicate set of food.
const machine=group(scene),table=group(scene);
const tableX=(edges.right+edges.left)/2,tableZ=(edges.near+edges.far)/2;
const tw=edges.right-edges.left,td=edges.near-edges.far;
mesh(grid(150,120,(u,w)=>{
 const x=(u-.5)*tw,z=edges.far+w*td;
 const a=x*cos(.696)-z*sin(.696),b=x*sin(.696)+z*cos(.696);
 return [x,.012,z,(a+43)*2.59/86,(b+50.47)*1.75/64]
},true),oakMat,table);
block(table,darkWood,tableX,-.85,tableZ,tw,1.68,td,true);
block(machine,metal,tableX,-1.24,tableZ,tw+1.41,1.83,td+1.31,true);
const brightEdge=technology(0xffb758,.26,1);
const marine=technology(0x46526b,1.1),silver=technology(0x969997,.71);
const band=group(machine);
for(let i=0;i<4;i++){
 const along=i%2===0;
 const p=group(band,[0,edges.right+.42,0,edges.left-.42][i],.18,[edges.far-.43,tableZ,edges.near+.43,tableZ][i]);
 p.rotation.y=i===1?-PI/2:i===3?PI/2:i===2?PI:0;
 const l=along?tw+1.63:td;
 block(p,metal,0,-.02,0,l,1.47,.86,true);
 block(p,steel,0,.636,-.176,l,.14,.32,true);
 block(p,lightStrip,0,.766,.102,l-.34,.05,.095);
 block(p,carbon,0,.413,.426,l-.62,.304,.064);
 for(let b=0;b<4;b++){
  const x=(b-1.5)*(l-2.71)*.25;
  block(p,marine,x,.765,-.234,3.75,.12,.48,true);
  for(let j=0;j<5;j++)block(p,carbon,x-.91+.44*j,.837,-.22,.218,.032,.282).rotation.y=.35;
  block(p,b%2?lightStrip:brightEdge,x,.423,.472,2.03,.115,.06)
 }
}
const roots=[];
for(const x of [-1,1])for(const z of [-1,1]){
 const a=group(machine,x*(tw*.5+.36),.25,tableZ+z*(td*.5+.38));
 block(a,wall,0,0,0,1.9,1.85,1.93,true);
 const b=group(a,0,.95,0);b.rotation.x=-PI/2;
 disc(b,steel,0,0,0,.734,.18);disc(b,carbon,0,0,.084,.553,.098);
 rim(b,lightStrip,.468,.063,.18,28);
 disc(b,copper,0,0,.18,.213,.17);roots.push(a);
}
const cabinRail=group(scene);
for(const s of [-1,1]){
 const panel=group(cabinRail,s*28,3.16,-26);
 panel.rotation.z=-s*.21;
 block(panel,wall,0,0,0,3.98,26,5,true);
 block(panel,marine,-s*.52,1.55,1.3,2.75,24,3.05,true);
 block(panel,lightStrip,-s*1.48,1.76,2.87,.13,22,.106);
 for(let j=0;j<5;j++)block(panel,metal,0,1+j*2.42,2.81,2.53,1.81,.74,true);
 const beam=group(cabinRail,s*23.74,-3,-6.85);
 block(beam,wall,0,0,0,1.9,4.71,37,true);
 block(beam,steel,0,2.28,0,1.153,.46,36.5,true);
 block(beam,lightStrip,0,2.592,0,.21,.08,35)
}
block(cabinRail,wall,0,-.44,-21.04,56,3.78,3,true);
block(cabinRail,marine,0,1.43,-21.04,54,.47,1.64,true);
block(cabinRail,lightStrip,0,1.731,-21.04,53.44,.1,.2);
for(let i=-6;i<=6;i++){
 block(cabinRail,carbon,i*3.82,1.53,-20.56,1.24,.536,1.24,true);
 block(cabinRail,steel,i*3.82,1.845,-20.56,.66,.123,.82,true)
}
// A spring-supported turntable. Its silhouette remains attached to the
// bowl even while pitching and rotating.
const piston=group(scene);
const cylinder=(m,r,h,y)=>mesh(new T.CylinderGeometry(r,r,h,72),m,piston,0,y,0);
const baseFoot=cylinder(metal,4.36,.09,.016);
const glowing=group(piston,0,.084,0);glowing.rotation.x=PI/2;rim(glowing,lightStrip,3.62,.075,0,68);
const deckLights=[];
for(let n=0;n<3;n++){
 const hoop=group(piston,0,.3,0);hoop.rotation.x=PI/2;
 const light=rim(hoop,n===1?brightEdge:lightStrip,2.71,.058,0,48);deckLights.push(hoop)
}
// A thin physical glass boundary catches runaway pieces. It only lights
// at the impact location; the rest of the pane stays transparent.
const streaks=[],ripples=[],dustFX=[];
function collisionGlint(point,n,energy){
 ripples.push({point:point.clone(),n:n.clone(),energy,t:0});
 if(ripples.length>12)ripples.shift()
}
const aerosols=new T.InstancedMesh(fleckG,new T.ShaderMaterial({
 transparent:true,depthWrite:false,side:T.DoubleSide,blending:2,
 vertexShader:`varying vec3 hue;void main(){
  hue=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }`,fragmentShader:`varying vec3 hue;void main(){gl_FragColor=vec4(hue,1.);}`
}),380);aerosols.frustumCulled=false;scene.add(aerosols);aerosols.count=0;
aerosols.setColorAt(0,rgba(0x369fff));
const flecks=Array.from({length:330},()=>({p:v(rng()*22,randomY(),rng()*15),f:rnd(),a:rnd()*PI*2}));
function randomY(){return 16*rnd()}
const spinMX=new T.Matrix4(),dustRotation=q(),dustScale=v(),haze=v(),tint=rgba(0xffffff);
function dustStep(dt){
 let index=0;
 const airPower=clamp(current.wind/161),flight=current.day;
 if(flight<.004){aerosols.count=0;return}
 for(let i=0;i<flecks.length;i++){
   const o=flecks[i],p=o.p;
   airflow(p.x,p.y,p.z,current,simTime,haze);
   haze.multiplyScalar(.06+.063*o.f);
   haze.y+=.64*sin(o.a+t*1.7)+.214;
   p.addScaledVector(haze,dt);
   if(p.x<edges.left||p.x>edges.right)p.x=-p.x*.98;
   if(p.z<edges.far)p.z=edges.near-.1;if(p.z>edges.near)p.z=edges.far+.1;
   if(p.y<.34)p.y=15.77;if(p.y>16)p.y=.54;
   const l=.01+.008*o.f;dustScale.set(.018+min(.71,haze.length()*.012),l,l);
   if(haze.lengthSq()>.003)dustRotation.setFromUnitVectors(unitX,haze.normalize());
   spinMX.compose(p,dustRotation,dustScale);
   const k=flight*(.07+.22*airPower)*(.63+.32*cos(t*2.4+o.a));
   tint.copy(hueU.value).lerp(neutral,.38+o.f*.35).multiplyScalar(k);
   aerosols.setColorAt(index,tint);aerosols.setMatrixAt(index++,spinMX)
 }
 aerosols.count=index;aerosols.instanceMatrix.needsUpdate=aerosols.instanceColor.needsUpdate=true
}
const unitX=v(1,0,0),neutral=rgba(0xfffbde);
const starfield=group(scene);
const comets=[];
for(let j=0;j<22;j++){
 const g=group(starfield),h=j%3?lightStrip:bright;
 block(g,h,0,0,0,.051,.044,3.38+j%7);
 g.rotation.set(.16,1.357,-.26);comets.push(g)
}
const lenses=lightRig;
function recenter(){camYaw=0;camPitch=0;camZoom=1}
let dolly=0,airZoom=0,lensZoom=1;
function setCamera(dt){
 const establish=ramp(0,16,progress)*(1-.19*ramp(820,855,progress)),inFlight=1-ramp(.07,.42,current.normal);
 const target=clamp((max(...objects.map(b=>b.position.y))-6)/8);
 const response=1-exp(-1.82*dt);
 if(!grip&&!action){
  dolly=mix(dolly,establish,response);
  airZoom=mix(airZoom,max(inFlight,target*.81),1-exp(-dt*(target>airZoom?2.37:.57)))
 }
 const lean=mix(.817,.607,dolly)+camPitch-.19*airZoom;
 const vert=clamp(lean,.318,1.341);
 const extra=abs(sin(camYaw));
 const framing=mix(34.65,51.4,dolly)+6.1*airZoom+extra*6.5;

 const rock=.044*sin(cockpitRoll)+.052*current.tilt+.03*current.lateral+.024*current.whirl*sin(t*.63);
 const dx=camShake*sin(t*98),dy=camShake*cos(t*85);
 const center=v(mix(-.64,0,dolly),mix(1.77,4.28,dolly)+3.65*airZoom-.28*deckRise,mix(-.89,-.2,dolly));
 camera.position.copy(center).add(v(sin(camYaw)*cos(vert)*framing+dx,sin(vert)*framing+dy,cos(camYaw)*cos(vert)*framing));
 camera.lookAt(center);
 camera.rotateZ(rock+camShake*.014*sin(t*58));
 camera.aspect=W/H;
 lensZoom=mix(lensZoom,camZoom,clamp(dt*11));
 const lens=1725*scalePX*(W/H<.8?1.015:1)*mix(.951,.908,dolly)*lensZoom/(1+extra*.076+.057*airZoom);
 camera.fov=Math.atan(H/(2*lens))*360/PI;
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
 photoShader.uniforms.focus.value=framing;
 photoShader.uniforms.pixels.value=lens*buffer.width/W;
 camShake*=exp(-dt*11);rumble*=exp(-dt*4)
}
function placeScenery(dt){
 const rise=current.day;
 // The oak worktop remains fixed in the cabin. The surround retracts.
 apartment.position.y=-65*smooth(rise);
 apartment.visible=rise<.999;
 machine.position.y=-1.52*(1-rise);
 cabinRail.position.y=-18*(1-rise);
 cabinRail.visible=rise>.1;machine.visible=rise>.015;
 const c=clamp(current.sky,0,5);syncHue(c);
 const accent=hueU.value;
 const beat=clamp((1-strokeTime*2.95),0,1);
 const flash=rumble*.054+beat*.18;
 accent.lerp(neutral,flash*.83);
 cabinU.value=.91+flash;
 lenses.mix.value=rise;
 lenses.sheen.value.set(accent.r,accent.g,accent.b);
 lenses.light.value.set(1,.847-.21*current.chop,.672).lerp(lenses.sheen.value,.52*current.whirl);
 lenses.direction.value.set(.35*sin(progress*.018+1),.53+.245*sin(t*.031),-.657).normalize();
 lenses.pulse.value=flash;
 piston.position.set(plate.position.x,0,plate.position.z);
 piston.visible=plate.position.y>.042;
 baseFoot.scale.y=clamp(plate.position.y/.4,.04,1);
 deckLights.forEach((r,i)=>r.position.y=plate.position.y*(i+1)*.26);
 dome.visible=rise>.008||W/H<1.15;
 paintSky(c,t,.14+rise*.94,.299+airZoom*.018);
 skyU.skyRoll.value+=cockpitRoll+.141*current.tilt+current.whirl*.157*sin(t*.42)+.38*camYaw;
 skyU.sun.value.x+=.37*camYaw;
 skyU.sun.value.y=clamp(skyU.sun.value.y,.041,.388);
 const sx=skyU.sun.value.x,sy=skyU.sun.value.y;
 skyU.sun.value.set(sx*cos(cockpitRoll)-sy*sin(cockpitRoll),sx*sin(cockpitRoll)+sy*cos(cockpitRoll));
 skyU.horizon.value=clamp(.264+.038*cos(progress*.021)+.026*airZoom,.215,.345);
 skyU.boreal.value=max(skyU.boreal.value,.85*ramp(650,704,progress)*ramp(797,780,progress));
 skyU.day.value*=1-.89*ramp(662,724,progress)*ramp(796,774,progress);
 sat.visible=rise>.4;
 const u=(t+3)%84;
 sat.position.set(-61+u*1.52,-7.3+7*camPitch-sin(u*.084)*3.6,-39);
 sat.rotation.set(.22+.44*cos(t*.043),sin(t*.11)*.43,t*.068);
 starfield.visible=progress>175;
 if(starfield.visible)comets.forEach((o,i)=>{
  const f=(t*(.12+.016*(i%5))+.193*i)%1;
  o.visible=f<.18&&sin(t*.161+i*.013)>.51;
  if(o.visible)o.position.set(63-676*f,-14+((i*3)%17)-81*f,-47-4*(i%6))
 });
 const finale=ramp(700,733,progress)*ramp(818,793,progress);
 constellation.visible=finale>.002;
 if(constellation.visible){
  whaleTime.value=finale<.952?(progress<751?finale*3.3:10.26-finale*2.99):3.14+4.15*(.5+.5*sin(.48*t));
  constellation.position.set(6*sin(t*.14),7.02+sin(t*.79)*.78,-30.5);
  constellation.rotation.set(-.215+.11*sin(t*.637),.541*cos(t*.32),.181*sin(.4*t));
  constellation.scale.setScalar(.941)
 }
 dustStep(dt)
}


// Stunts are optional. This director can change the cabin load and
// actuators, but never assigns a pose to a moving breakfast item.
const plan=FlightPlan, flags=plan.list;
const hex=n=>'#'+n.toString(16).padStart(6,'0'),digits=n=>String(n).padStart(2,'0');
const noteColors=['#ffcf5f','#83e9ff','#ffa568','#fc97b2','#7ef8db','#82e9ff','#cbaaff','#ffcc65'];
let quipAnim,messageAnim,passengers=15,oldG=-999,scoreClock=0,lastSecond=-1;
let motes=[],scoring=[],stageTick=-1,beatIndex=0,nextBeat=0;
function quip(text,duration=2430){
 const node=$('quip');
 if(quipAnim)quipAnim.cancel();
 node.hidden=false;node.textContent=text;
 quipAnim=node.animate([{opacity:0,scale:'.7'},{opacity:1,scale:'1.05',offset:.096},{opacity:1,scale:'1',offset:.19},{opacity:1,offset:.82},{opacity:0,translate:'0 -12px'}],{duration});
 quipAnim.onfinish=()=>node.hidden=true;
 pulse($('face'))
}
function title(text){
 const el=$('announce');
 if(messageAnim)messageAnim.cancel();el.textContent=text;el.hidden=false;
 messageAnim=el.animate([{opacity:0,scale:'.82'},{opacity:1,scale:'1.06',offset:.19},{opacity:1,scale:'1',offset:.69},{opacity:0,translate:'0 -29px'}],{duration:2200,easing:'ease-out'});
 messageAnim.onfinish=()=>el.hidden=true
}
function updateGoal(){
 const name=plan.chapters[chapter][1];
 const seconds=Math.ceil(plan.end-progress);
 $('phase').textContent='РЕЙС 07  /  '+name.toUpperCase()+'  ·  '+digits(Math.floor(seconds/60))+':'+digits(seconds%60);
 const [time,code,prompt]=flags[cue];
 const spill=(code==='spill'||code==='airJar');
 const words=spill&&spilled>grainCount-8?'Переверни банку':prompt;
 $('goal').textContent=challengeWon?'Зберігай їжу на тарілці':words;
 $('goal').style.color=challengeWon?'#aef6a6':'';
 document.documentElement.style.setProperty('--accent',noteColors[chapter])
}
function reward(text,delta,b=null){
 if(landed)return;
 runScore+=delta;
 const p=b?vector(b.position):vector(platter.position).add(v(0,4,0));
 scoring.push({p,text,delta,age:0});
 if(scoring.length>4)scoring.shift();
 pulse($('points'))
}
function credit(code){
 if(challengeWon||!started||landed||flags[cue][1]!==code)return;
 challengeWon=true;medals++;updateGoal();
 reward('Трюк!',250);
 const phrases={open:'Кришка отримала дозвіл на виліт.',plateKick:'Зліт дозволено!',throw:'Чері полетів бізнес-класом!',forkLift:'Бортовий навантажувач у дії!',spill:'Ікра оголосила незалежність.',cheeseBread:'Бутерброд готовий до зльоту!',spinFork:'Тепер це гелікоптер!',catch:'Спіймано за хвіст!',reunite:'Банку пристебнуто!',tilt:'Курс на холодильник!',cherryHigh:'Вище тільки ціни на ікру!'};
 quip(phrases[code]||pick(['Оце подача!','Тости аплодують!','Такого в меню не було!','Пілоте, ще раз!']));
 sfx('serve')
}
function engage(){
 if(started)return;
 started=true;wakePile();nextBeat=simTime+.34;
 updateGoal();
}
function newGoal(i){
 cue=i;challengeWon=false;caught.clear();
 for(const key of Object.keys(report))delete report[key];
 report.spilled=spilled;report.lifted=false;report.opened=false;
 updateGoal();pulse($('pilot'))
}
function assess(dt){
 if(landed){$('safe').textContent=foodOnPlate.size;return}
 const id=flags[cue][1];
 let valid=false;
 const is=k=>b=>byKind(b,k);
 const handsOff=b=>grip?.b!==b;
 const open=vector(tin.position).add(v(0,3.32,0).applyQuaternion(tin.quaternion)).distanceTo(cap.position)>4.6;
 const onBread=()=>{const s=new Set();for(const m of slices)for(const b of contactChain(m.userData.body))if(foodBodies.slice(0,12).includes(b))s.add(b);return Array.from(s)};
 switch(id){
  case 'cheeseBread':valid=onBread().some(is('cheese'));break;
  case 'twoBread':valid=onBread().length>=2;break;
  case 'open':valid=open;break;
  case 'saveCherry':valid=Array.from(foodOnPlate).filter(is('tomato')).length>=3&&lastGrab>=stageTick;break;
  case 'saveCheese':valid=Array.from(foodOnPlate).filter(is('cheese')).length>=5&&lastGrab>=stageTick;break;
  case 'rescue':valid=foodOnPlate.size>=7;break;
  case 'throw':valid=report.tossed&&objects.slice(0,4).some(b=>trace.get(b).air>.045&&b.position.y>4);break;
  case 'capTop':valid=contactChain(cap.userData.body).size>0&&Array.from(contactChain(cap.userData.body)).some(is('cheese'));break;
  case 'forkLift':valid=handle.position.y>3.3&&report.fork&&foodBodies.some(b=>touched(b,handle.userData.body));break;
  case 'kickAir':valid=manualKick&&t-justBumped<1.4&&foodBodies.filter(b=>trace.get(b).air>.025&&b.position.y>2.6).length>=3;break;
  case 'flip':valid=slices.some(m=>v(0,1,0).applyQuaternion(m.quaternion).y<.26)&&lastGrab>=stageTick;break;
  case 'flipLid':valid=v(0,1,0).applyQuaternion(cap.quaternion).y<-.24&&lastGrab>=stageTick;break;
  case 'spill':case 'airJar':valid=spilled>=report.spilled+1||open&&v(0,1,0).applyQuaternion(tin.quaternion).y<.28&&report.pouring;break;
  case 'reunite':valid=!open&&touched(cap.userData.body,tin.userData.body)&&handsOff(cap.userData.body);break;
  case 'cherryHigh':valid=objects.slice(0,4).some(b=>b.position.y>11&&handsOff(b))&&lastGrab>=stageTick;break
 }
 if(valid&&!challengeWon)credit(id);
 let n=foodOnPlate.size;
 if(passengers!==n){passengers=n;$('safe').textContent=n}
 scoreClock+=dt;
 if(scoreClock>1){scoreClock-=1;runScore+=n}
 const score=String(runScore);
 if($('points').textContent!==score)$('points').textContent=score;
 const g=Math.round(kitchen.gravity.length()/gravity*100);
 if(g!==oldG){oldG=g;$('force').textContent=(g/100).toFixed(2).replace('.',',')+' g'}
}
function timeline(dt){
 // Time compression interpolates loads; the solver itself always uses 240 Hz.
 const target=fast?9:1;
 scaleTime=mix(scaleTime,slow?.31:1,1-exp(-dt*8));
 progress=min(plan.end,progress+dt*scaleTime*target);
 current=plan.sample(progress);
 const prev=chapter;
 if(Math.floor(progress)!==lastSecond){lastSecond=Math.floor(progress);updateGoal()}
 while(chapter<plan.chapters.length-1&&progress>=plan.chapters[chapter+1][0])chapter++;
 if(chapter!==prev){
  title(plan.chapters[chapter][1]);quip(plan.chapters[chapter][2],3380);sfx('wake');
  rumble=.65;updateGoal()
 }
 let i=cue;
 while(i<flags.length-1&&progress>=flags[i+1][0])i++;
 if(i!==cue){stageTick=t;newGoal(i)}
 if(knockIndex<plan.knocks.length&&progress>=plan.knocks[knockIndex]){
   knockIndex++;
   bump(false,.72+.28*current.chop+.29*(1-current.normal)+min(.28,progress/460))
 }
 $('way').firstElementChild.style.transform='scaleX('+progress/plan.end+')';
 if(enabled&&simTime>nextBeat&&progress>8){
  const delta=60/(79+min(63,progress*.084));nextBeat=simTime+delta*.5;
  const b=beatIndex++%32;
  const scale=[0,3,5,7,10,12,15,17,19,22],root=110*pow(2,[0,0,-2,5,0,3,7,0][chapter]/12);
  if(b%4===0)tone(112,37,.29,.104);
  if(b%8===4)crackle(1200,.17,.048);
  if(b%2&&chapter>0)crackle(6230,.068,.019);
  if(b%8===0){
   for(const j of [0,2,4]){const f=root*pow(2,scale[(j+(b>>3))%9]/12);tone(f,f*1.006,1.4,.025)}
  }
  if(b%3===0&&chapter>=3){
   const f=2*root*pow(2,scale[(b+chapter)%10]/12);tone(f,f,.28,.031,'triangle')
  }
 }
}
for(const b of objects)b.addEventListener('collide',e=>{
 if(!started)return;
 const force=abs(e.contact.getImpactVelocityAlongNormal());
 if(force<16)return;
 const br=trace.get(b);
 if(simTime-br.bounce<.11)return;
 br.bounce=simTime;
 const p=vector(b.position).add(vector(e.contact.bi===b?e.contact.ri:e.contact.rj));
 const n=vector(e.contact.ni);if(e.contact.bi===b)n.negate();
 if(shellBodies.includes(e.body))collisionGlint(p,n,clamp(force/95));
 if(force>48)camShake=max(camShake,min(.132,.041*b.mass*force));
 if(force>31&&t-lastImpact>.083){
  lastImpact=t;rumble=max(rumble,min(1,force/123));
  if(enabled){
   const k=clamp(force*.009,.1,.91);
   if(['fork','lid','jar'].includes(b.actor.userData.key)||byKind(e.body,'fork')){
    const f=(b===cap.userData.body?1343:733)+110*k;
    tone(f,f*.994,.286,.108*k);tone(f*1.774,f*1.758,.19,.048*k);
    crackle(6701,.077,.052*k)
   }else sfx('tap',k)
  }
 }
 if(force>36&&byKind(b,'bread')&&motes.length<84){
  for(let j=0;j<6;j++){
    const vel=v(12*rng(),rnd()*26,12*rng()).addScaledVector(n,11);
    motes.push({p:p.clone(),v:vel,angle:rng()*2,age:0})
  }
 }
});
function worldCircle(p,n,r,alpha,color,width){
 const side=v().crossVectors(n,abs(n.y)>.8?unitX:v(0,1,0)).normalize();
 const up=v().crossVectors(side,n).normalize();
 ctx.beginPath();
 for(let j=0;j<=32;j++){
  const a=j*PI/16;
  const pt=p.clone().addScaledVector(side,r*cos(a)).addScaledVector(up,r*sin(a));
  const xy=project(pt);if(!j)ctx.moveTo(...xy);else ctx.lineTo(...xy)
 }
 ctx.strokeStyle=color;ctx.globalAlpha=clamp(alpha);ctx.lineWidth=width;ctx.stroke();ctx.globalAlpha=1
}
function labelAt(p,text,alpha,color,size){
 const xy=project(p);ctx.save();ctx.lineJoin='round';ctx.lineWidth=size*.18;ctx.font='900 '+size+'px "Segoe UI",Arial,sans-serif';
 ctx.textAlign='center';ctx.globalAlpha=clamp(alpha);ctx.strokeStyle='#180e09';ctx.strokeText(text,...xy);ctx.fillStyle=color;
 ctx.fillText(text,...xy);ctx.restore()
}
let hintSource=null,hintDest=null,recheck=0,oldCue=-1;
function visibleItem(kind,preferred){
 const options=allTargets.filter(m=>m.userData.key===kind);
 if(preferred)options.unshift(preferred);
 for(const m of options){
  const [x,y]=project(m.position);
  if(x<10||x>W-10||y<65||y>H*.84)continue;
  if(pickSurface(x,y)?.m===m)return m
 }
 return null
}
function aimLine(){
 if(challengeWon||landed||grip||action)return;
 const [at,code,words,source,dest]=flags[cue];
 if(started&&progress-at>6&&(t%8)>2.63)return;
 if(t>=recheck||oldCue!==cue){
  hintSource=source==='plate'?plate:source==='air'?objects.find(b=>trace.get(b).air>.06)?.actor:source==='fork'?handle:visibleItem(source,source==='cheese'?groceries[10]:source==='tomato'?groceries[1]:null);
  hintDest=dest==='toast'?visibleItem('bread',toast):dest==='plate'?plate:dest==='lid'?visibleItem('lid'):dest==='jar'?visibleItem('jar'):null;
  recheck=t+.32;oldCue=cue
 }
 const m=hintSource;
 if(!m)return;
 const point=m===plate?plate.localToWorld(v(-11.9,2.93,.34)):m.position;
 const a=project(point),s=max(.395,scalePX);
 const target=hintDest;
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 if(target){
  const b=project(target.localToWorld(v(0,target===plate?1.8:target===tin?3.32:.74,0)));
  const d=Math.hypot(a[0]-b[0],a[1]-b[1]),right=a[0]>b[0]?1:-1;
  if(d>100*s){
   const x=b[0]+right*40*s,y=b[1],control=[a[0]+s*91*right,b[1]-.04*d];
   const path=new Path2D();path.moveTo(...a);path.quadraticCurveTo(...control,x,y);
   ctx.setLineDash([12*s,15*s]);ctx.lineDashOffset=t*29*s;
   ctx.strokeStyle='#2a1a13';ctx.lineWidth=8.4*s;ctx.stroke(path);ctx.strokeStyle='#fff9e1';ctx.lineWidth=4.6*s;ctx.stroke(path);ctx.setLineDash([]);
   const arrow=new Path2D();arrow.moveTo(x+17*s*right,y-13*s);arrow.lineTo(x,y);arrow.lineTo(x+17*s*right,y+13*s);
   ctx.lineWidth=12*s;ctx.strokeStyle='#2a1a13';ctx.stroke(arrow);ctx.lineWidth=7*s;ctx.strokeStyle='#ffce54';ctx.stroke(arrow);
  }
 }
 ctx.translate(...a);
 ctx.beginPath();ctx.arc(0,0,(31+4*sin(t*4))*s,0,tau);ctx.strokeStyle='#ffca46';ctx.lineWidth=3*s;ctx.stroke();
 if(!started){
  ctx.rotate(-.435);ctx.scale(s,s);
  const hand=new Path2D('M-5 24V0Q0-9 6 0V18Q11 14 16 20Q22 16 27 23Q36 21 36 31V44Q36 58 25 59H6Q-1 58-6 51L-19 34Q-22 25-13 26L-5 32Z');
  ctx.lineWidth=4;ctx.strokeStyle='#281914';ctx.fillStyle='#fff9d7';ctx.fill(hand);ctx.stroke(hand)
 }
 ctx.restore()
}
function drawOverlay(dt){
 ctx.clearRect(0,0,W,H);if(photo)return;
 aimLine();
 const s=max(.47,scalePX);
 if(grip?.moved&&!grip.releasing){
  const start=project(grip.m.position),end=project(grip.drop);
  ctx.save();ctx.beginPath();ctx.moveTo(...start);ctx.lineTo(...end);ctx.setLineDash([6*s,7*s]);ctx.lineWidth=s*3;ctx.strokeStyle='#fff9debf';ctx.stroke();ctx.restore();
  worldCircle(grip.drop,v(0,1,0),min(1.66,grip.m.userData.r*.77),.96,'#311e12',6*s);
  worldCircle(grip.drop,v(0,1,0),min(1.66,grip.m.userData.r*.77),.96,'#ffd24f',3.74*s);
 }
 for(const r of ripples){
  r.t+=dt;
  if(r.t>.48)continue;
  const a=1-r.t/.48;worldCircle(r.point,r.n,1+4.09*(1-a*a),a*r.energy,'#afe7fa',2.15*s);
  worldCircle(r.point,r.n,.66+3.09*(1-a*a),a*.6*r.energy,'#fff5e2',1.12*s)
 }
 if(ripples.length)ripples.splice(0,ripples.filter(a=>a.t>.48).length);
 for(const b of objects){
  const p=trace.get(b).trail;if(p.length<3)continue;
  ctx.save();ctx.lineCap='round';ctx.globalCompositeOperation='lighter';
  for(let i=1;i<p.length;i++){
   const k=i/p.length,a=project(p[i-1].p),c=project(p[i].p);
   ctx.globalAlpha=k*.36*current.day;ctx.strokeStyle=byKind(b,'tomato')?'#ff7744':byKind(b,'cheese')?'#ffda66':'#79ebff';
   ctx.lineWidth=.65+4*s*k;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...c);ctx.stroke()
  }
  ctx.restore()
 }
 for(const a of motes){
  a.age+=dt;
  a.v.addScaledVector(kitchen.gravity,dt);
  a.p.addScaledVector(a.v,dt);a.angle+=dt*17;
  if(a.p.y<.024){a.p.y=.024;a.v.y=abs(a.v.y)*.23;a.v.x*=.41;a.v.z*=.41}
  ctx.save();ctx.translate(...project(a.p));ctx.rotate(a.angle);ctx.fillStyle='#c57b3f';
  ctx.globalAlpha=clamp(1-a.age);ctx.fillRect(-2*s,-1*s,5*s,3*s);ctx.restore()
 }
 motes=motes.filter(a=>a.age<1);
 for(const r of scoring){
  r.age+=dt;
  labelAt(r.p.clone().add(v(0,2+2*r.age,0)),r.text+'  +'+r.delta,clamp((1.06-r.age)*3),'#ffda68',max(17,34*s))
 }
 scoring=scoring.filter(a=>a.age<1.07)
}


// One continuous grab model. No target selection, auto-aim, body snap,
// or post-release correction. Only a hand force acts while the grip is held.
const ray=new T.Raycaster(),ndc=new T.Vector2();
const handles=allTargets.concat(plate);
let pendingPointer=false,savedClick=null,dropMark=null;
function aimRay(x,y){
 ndc.set(x/W*2-1,1-y/H*2);ray.setFromCamera(ndc,camera);
}
function planeAt(x,y,h){
 aimRay(x,y);
 const {origin:o,direction:d}=ray.ray;
 return o.clone().addScaledVector(d,(h-o.y)/min(d.y,-.001))
}
function where(e){
 mouseX=e.clientX;mouseY=e.clientY;
 $('look').setAttribute('transform','translate('+clamp(6*(mouseX/W-.22),-2.9,2.9)+' '+clamp(5*(mouseY/H-.225),-2.8,3.4)+')')
}
function pickSurface(x,y,except=null){
 aimRay(x,y);
 const hit=ray.intersectObjects(except?handles.filter(m=>m!==except):handles,true)[0];
 if(!hit)return null;
 let m=hit.object;
 while(m&&!m.userData.body)m=m.parent;
 return m?{m,point:hit.point}:null
}
function light(m){
 if(m===highlight)return;
 if(highlight)highlight.traverse(o=>{if(o.isMesh)o.material.uniforms.glow.value=0});
 highlight=m;
 if(m)m.traverse(o=>{if(o.isMesh)o.material.uniforms.glow.value=m===plate ? .046 : grip?.m===m ? .18 : .127})
}
function hover(){
 const h=pickSurface(mouseX,mouseY);
 light(h?.m||null);
 canvas.style.cursor=h?'grab':'move';
 const pop=$('pop');pop.hidden=!h||h.m===plate;
 if(pop.hidden)return;
 const key=h.m.userData.key;
 pop.textContent=labelName[key]+'  ·  '+Math.round(h.m.userData.body.mass*1000)+' г';
 pop.style.left=clamp(mouseX,80,W-80)+'px';
 pop.style.top=max(68,mouseY-12)+'px'
}
function handLegend(){
 const selected=grip&&!grip.releasing&&action===null;
 $('tools').hidden=!selected;
 $('tips').hidden=!!selected;
 $('dragHint').textContent=plateGrip?(plateGrip.lean?'Нахиляй тарілку':'Посунь тарілку'):grip?.rotate?'Рухай мишу, щоб нахилити':grip?'Відпусти або кинь':'Тягни лівою';
 $('pop').hidden=true
}
function beginGrab(m,rotating=false){
 if(grip)freeHand(grip);
 const b=m.userData.body,orient=q().copy(b.quaternion),h0=supportDistance(m,orient);
 const info=trace.get(b);
 if(info.air>.075&&b.velocity.length()>2.4){
   caught.add(b);credit('catch');if(caught.size>=3)credit('tornado');
   reward('Спіймано!',60,b)
 }
 if(m===handle)report.fork=true;
 const source=vector(b.position),lift=max(0,source.y-h0);
 grip={m,b,source,age:0,orient,lever:v(),floor:lift,
  target:source.clone(),drop:v(source.x,source.y-h0,source.z),
  rotate:rotating,releasing:false,moved:false,grabY:source.y,
  lastMove:t,raise:0,speed:0,roll:0,impulse:v(),history:[],lastAim:null};
 disturb(b);lastGrab=t;light(m);handLegend();
 canvas.style.cursor='grabbing';sfx(m===cap?'lid':'click')
}
function moveGrip(x,y){
 const h=grip;if(!h||h.releasing)return;
 const surface=pickSurface(x,y,h.m);
 const point=surface?surface.point.clone():planeAt(x,y,0);
 const minY=supportDistance(h.m,h.orient),r=min(h.m.userData.r,3.2);
 // In free fall a grab stays at its current depth rather than diving
 // through the chamber toward the floor.
 const floating=ramp(.19,.025,current.normal);
 if(floating>.01&&!surface){
  const free=planeAt(x,y,h.grabY);
  free.y=h.grabY-minY-.85;
  point.lerp(free,floating)
 }
 point.x=clamp(point.x,edges.left+r,edges.right-r);
 point.z=clamp(point.z,edges.far+r,edges.near-r);
 point.y=clamp(point.y,0,edges.ceiling-minY-.22);
 h.drop.copy(point);h.moved=true;h.lastMove=t;
 const point2=planeAt(x,y,h.grabY);
 const ms=performance.now();
 h.history.push({ms,p:point2});while(h.history.length>2&&ms-h.history[0].ms>114)h.history.shift();
 if(h.history.length>20)h.history.shift();
 h.lastAim=surface?.m||null;
}
function swipeVelocity(h){
 const path=h.history;
 if(path.length<2)return v();
 let last=path[path.length-1],first=path[0];
 if(performance.now()-last.ms>78)return v();
 const secs=(last.ms-first.ms)/1000;
 if(secs<.018||secs>.18)return v();
 const vel=last.p.clone().sub(first.p).divideScalar(max(.053,secs));
 if(vel.length()<27||last.p.distanceTo(first.p)<1.55)return v();
 return vel.clampLength(0,136)
}
function freeHand(h){
 if(!h)return;
 h.b.wakeUp();lastGrab=t;grip=null;action=null;light(null);
 canvas.style.cursor='default';handLegend();
 if(h.m.userData.key==='bread'&&current.normal<.2)credit('flight');
}
function releaseGrip(canThrow){
 const h=grip;
 if(!h||h.releasing)return;
 const velocity=canThrow?swipeVelocity(h):v();
 if(velocity.length()>26.99){
  // A quick flick imparts a finite impulse. Its direction follows the
  // actual final sweep and its speed depends on mass and hand speed.
  const b=h.b;
  const momentum=velocity.multiplyScalar(.72);
  momentum.y=Math.min(79,momentum.length()*.63);
  const dv=momentum.sub(vector(b.velocity)).clampLength(0,min(106,1.72/b.mass));
  b.applyImpulse(rigid(dv.multiplyScalar(b.mass)),cv(.09,.074,.031));
  report.tossed=true;freeHand(h);sfx('boing');return
 }
 h.releasing=true;h.releaseAge=h.age;action=null;h.rotate=false;
 if(h.wheel||!h.moved||(current.normal<.11||h.raise>0)&&canThrow)freeHand(h);
 else handLegend()
}
function pullHand(){
 const h=grip,b=h.b,m=h.m,h0=supportDistance(m,h.orient);
 h.age+=step;b.wakeUp();
 const goal=h.target.copy(h.drop),dx=goal.x-b.position.x,dz=goal.z-b.position.z,gap=Math.hypot(dx,dz);
 const travel=ramp(.14,3.5,gap);
 const still=1-ramp(.09,.24,t-h.lastMove);
 const fall=h.releasing&&current.normal>.11?ramp(0,.13,h.age-h.releaseAge):0;
 let elevation=h.wheel?.41:h.rotate?1.88:1.22;
 goal.y+=h0+mix(elevation,.21,fall)+h.raise;
 if(!h.moved)goal.y=max(h.grabY+elevation+h.raise,goal.y);
 // Raise only enough for the current surface. Sweeping the fork through
 // neighbours still displaces them and a collision can prevent a placement.
 if(gap>.52&&h.moved&&current.normal>.11){
  const bowlHeight=platter.position.y+3.09;
  const abovePlate=min(1,ramp(16,13,Math.hypot(goal.x-platter.position.x,goal.z-platter.position.z)));
  const clear=max(h.grabY+1.07,bowlHeight*abovePlate+h0+.55);
  goal.y=mix(goal.y,max(goal.y,clear),max(travel*.9,still*.5));
 }
 if(m===handle&&h.rotate)goal.y=max(goal.y,h0+4.37);
 const topExtent=supportDistance(m,rot(1,0,0,PI).multiply(h.orient));
 goal.y=clamp(goal.y,min(8.1,h0+.01),max(8.1,edges.ceiling-topExtent-.08));
 const error=goal.clone().sub(vector(b.position));
 const spring=m===tin?29:m===handle?27:41;
 let vGoal=error.clone().multiplyScalar(spring);
 const lift=ramp(.008,.068,h.age);
 vGoal.x*=lift;vGoal.z*=lift;
 if(m===handle)vGoal.y=clamp(vGoal.y,-46,46);
 vGoal.clampLength(0,m===tin?78:m===handle?66:114);
 const change=vGoal.sub(vector(b.velocity)).multiplyScalar(1-exp(-step*spring*2.39));
 change.addScaledVector(kitchen.gravity,-step);
 change.clampLength(0,min(29,step*509/b.mass));
 b.applyImpulse(rigid(change.multiplyScalar(b.mass)));
 // A limited angular servo simulates the fingers holding the object.
 const er=h.orient.clone().multiply(q().copy(b.quaternion).invert()).normalize();
 const axis=v(er.x,er.y,er.z);
 const angle=2*Math.atan2(axis.length(),abs(er.w));
 if(axis.lengthSq()>1e-9)axis.setLength((er.w<0?-1:1)*min(14.36,angle*32));
 b.angularVelocity.lerp(rigid(axis),1-exp(-step*86),b.angularVelocity);
 if(h.releasing&&(((fall>.9||current.normal<=.11)&&gap<.18&&abs(error.y)<.288&&angle<.128)||h.age-h.releaseAge>.33))freeHand(h)
}
function rotateHand(angle){
 if(!grip)return;
 grip.orient.premultiply(rot(0,1,0,angle)).normalize();
 grip.roll+=abs(angle);
 if(grip.roll>.17){
  if(grip.m===cap)credit('spin');
  if(grip.m===handle)credit('spinFork')
 }
}
function lean(dx,dy){
 if(!grip)return;
 const ax=v(cos(camYaw),0,-sin(camYaw)),az=v(sin(camYaw),0,cos(camYaw));
 grip.orient.premultiply(q().setFromAxisAngle(ax,dy)).premultiply(q().setFromAxisAngle(az,-dx)).normalize();
 if(grip.m===tin)report.pouring=true
}
function flatten(){
 if(!grip)return;
 const n=v(0,0,1).applyQuaternion(grip.orient);
 grip.orient.copy(rot(0,1,0,Math.atan2(n.x,n.z)))
}
function cancelHand(){
 if(grip)freeHand(grip);
 plateGrip=action=orbitGrip=null;
 light(null);handLegend();pendingPointer=false
}
$('turn').onclick=()=>rotateHand(.25*PI);
$('flip').onclick=()=>lean(1.01*PI,0);
$('flat').onclick=flatten;
$('lift').onclick=()=>{if(grip){grip.raise=grip.raise>0?0:5.5}};
$('pour').onclick=()=>{if(grip)lean(2.39,0)};
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{
 e.preventDefault();if(paused||photo||!e.deltaY)return;
 where(e);
 const m=grip?.m||pickSurface(mouseX,mouseY)?.m;
 const spin=-Math.sign(e.deltaY)*min(2,abs(e.deltaY)/(e.deltaMode?2:89));
 if(!m){camZoom=clamp(camZoom+.056*spin,.72,1.39);return}
 engage();
 if(m===plate){
   mountPose.omega=clamp(mountPose.omega+spin*3.4,-9,9);wakePile();return
 }
 if(!grip||grip.releasing){beginGrab(m);grip.wheel=true}
 if(grip.wheel)grip.until=t+.24;
 rotateHand(spin*.406);handLegend()
},{passive:false});
canvas.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||paused||![0,2].includes(e.button))return;
 e.preventDefault();where(e);pendingPointer=false;
 if(photo){picture(false);return}
 const existing=grip&&!grip.releasing;
 const hit=existing?null:pickSurface(mouseX,mouseY);
 const key=e.button===2;
 const a=action={id:e.pointerId,x:mouseX,y:mouseY,startX:mouseX,startY:mouseY,drag:false,had:!!existing,turn:key};
 canvas.setPointerCapture(e.pointerId);
 if(!existing&&(!hit||hit.m===plate)){
  if(grip)freeHand(grip);
  action=a;
  if(hit){
   engage();plateGrip={x:mountPose.x,z:mountPose.z,originX:mountPose.x,originZ:mountPose.z,lean:key,move:!key,pitch:mountPose.pitch,roll:mountPose.roll,anchor:planeAt(mouseX,mouseY,1)};
   wakePile()
  }else{orbitGrip={yaw:camYaw,pitch:camPitch}}
 }else{
  engage();
  if(!existing){beginGrab(hit.m,key);action=a}
  grip.wheel=false;grip.rotate=key;
  grip.history=[{ms:performance.now(),p:planeAt(mouseX,mouseY,grip.grabY)}];
  if(!key&&existing)moveGrip(mouseX,mouseY);
 }
 canvas.style.cursor='grabbing';handLegend()
});
canvas.addEventListener('pointermove',e=>{
 if(paused||photo||!e.isPrimary)return;
 where(e);
 if(!action){
  if(grip&&!grip.wheel&&!grip.releasing){if(mouseY<H*.835)moveGrip(mouseX,mouseY)}
  else if(!grip)pendingPointer=true;
  return
 }
 const a=action;
 if(a.id!==e.pointerId)return;
 const dx=mouseX-a.startX,dy=mouseY-a.startY;
 if(Math.hypot(dx,dy)>(e.pointerType==='touch'?8:4))a.drag=true;
 if(a.drag){
  const norm=max(.36,scalePX);
  if(orbitGrip){
   camYaw=clamp(orbitGrip.yaw-dx/(norm*793),-1.17,1.17);
   camPitch=clamp(orbitGrip.pitch+dy/(norm*655),-.355,.71)
  }else if(plateGrip){
   const h=plateGrip;
   if(h.lean){
    const ax=clamp(dx/(norm*490),-.51,.51),az=clamp(dy/(norm*490),-.51,.51);
    h.roll=clamp(-ax*cos(camYaw)-az*sin(camYaw),-.52,.52);
    h.pitch=clamp(az*cos(camYaw)-ax*sin(camYaw),-.52,.52)
   }else{
    const delta=planeAt(mouseX,mouseY,1).sub(h.anchor);h.x=h.originX+delta.x;h.z=h.originZ+delta.z
   }
  }else if(grip){
   if(a.turn||(e.buttons&2)){
    grip.rotate=true;lean((mouseX-a.x)/(norm*158),(mouseY-a.y)/(norm*158))
   }else{grip.rotate=false;moveGrip(mouseX,mouseY)}
  }
 }
 a.x=mouseX;a.y=mouseY
});
canvas.addEventListener('pointerup',e=>{
 const a=action;if(!a||e.pointerId!==a.id)return;
 action=null;where(e);
 if(plateGrip){
  if(!a.drag)bump(true);
  plateGrip=null;canvas.style.cursor='grab'
 }else if(orbitGrip){
  if(!a.drag)recenter();
  orbitGrip=null;canvas.style.cursor='move'
 }else if(grip){
  if(a.turn){
   if(!a.drag)rotateHand(PI/4);
   if(!a.had)releaseGrip(false)
  }else if(a.had||a.drag){
   if(!grip.rotate)moveGrip(mouseX,mouseY);
   releaseGrip(a.drag&&!a.had)
  }
 }
 handLegend()
});
canvas.addEventListener('pointerleave',()=>{if(!action&&!grip){pendingPointer=false;light(null);$('pop').hidden=true}});
canvas.addEventListener('pointercancel',cancelHand);
window.addEventListener('blur',()=>{if(action)cancelHand()});


// The flight clock is never a failure condition. A player can keep
// manipulating the same objects after touchdown.
let slow=false,previous=performance.now(),needsPaint=true;
function picture(state){
 photo=state;paused=false;
 $('ui').hidden=guide.hidden=state;$('sheet').hidden=true;$('ui').inert=false;
 light(null);if(!state&&enabled)audio.resume();canvas.style.cursor=state?'pointer':'default';needsPaint=true
}
function pauseGame(final=false){
 if(photo)return;
 paused=true;cancelHand();$('ui').inert=true;
 $('sheet').hidden=false;$('rules').hidden=final;
 $('sheet').animate([{opacity:0},{opacity:1}],{duration:final?1050:160,easing:'ease-in-out'});
 $('sector').textContent='РЕЙС 07  /  '+digits(Math.floor(progress/60))+' хв '+digits(Math.floor(progress%60))+' с';
 $('menuTitle').textContent=final?'Смачного, Земле!':'Звичайний сніданок';
 $('summary').textContent=final?'На тарілці вціліло '+passengers+' із 15 продуктів. Втекло з банки '+spilled+' ікринок.':'';
 $('totals').hidden=!final;
 if(final){
  $('stuntTotal').textContent=medals;
  $('highTotal').textContent=bestHeight.toFixed(1).replace('.',',')+' см';
  $('scoreTotal').textContent=runScore.toLocaleString('uk-UA')
 }
 $('resume').textContent=final?'Грати далі':'Продовжити';
 pulse($('card'));
 if(enabled)audio.suspend()
}
function resumeGame(){
 paused=false;$('sheet').hidden=true;$('ui').inert=false;
 if(enabled)audio.resume();
 previous=performance.now()
}
function refreshSpeed(){
 $('slow').setAttribute('aria-pressed',String(slow));$('boost').setAttribute('aria-pressed',String(fast));
 $('speedLabel').textContent=fast?'Темп ×9':'Більше хаосу'
}
function restart(){
 cancelHand();resetMount();
 kitchen.gravity.set(0,-gravity,0);resetBodies();resetGrains();drawGrains();recenter();
 started=false;landed=false;cockpitRoll=0;slow=fast=false;progress=simTime=t=0;scaleTime=1;
 current=plan.sample(0);chapter=cue=knockIndex=runScore=medals=0;
 spilled=lastImpact=rumble=camShake=scoreClock=bestHeight=topSpeed=beatIndex=nextBeat=0;
 stageTick=lastGrab=-9;justBumped=-90;strokeTime=1;strokeAmp=0;bedStrength=deckRise=0;lastSecond=oldCue=-1;recheck=0;manualKick=false;
 for(const info of trace.values()){info.trail.length=0;info.heldUntil=-1;info.air=info.lastSample=info.bounce=0}
 passengers=15;oldG=-999;
 $('safe').textContent=15;$('points').textContent=0;$('force').textContent='1,00 g';
 $('way').firstElementChild.style.transform='scaleX(0)';
 $('boost').disabled=false;$('quip').hidden=true;$('announce').hidden=true;
 dolly=airZoom=0;lensZoom=1;motes.length=scoring.length=ripples.length=0;
 newGoal(0);refreshSpeed();resumeGame();needsPaint=true
}
$('jump').onclick=()=>{engage();bump(true,1,true)};
$('cam').onclick=()=>{recenter();needsPaint=true};
$('slow').onclick=()=>{engage();slow=!slow;fast=false;refreshSpeed()};
$('boost').onclick=()=>{
 if(landed)return;
 engage();fast=!fast;slow=false;refreshSpeed();
 quip(fast?'Зміна подій у 9 разів швидша.':'Звичайний темп польоту.')
};
$('pause').onclick=$('info').onclick=()=>pauseGame();
$('restart').onclick=restart;$('resume').onclick=resumeGame;
$('clean').onclick=()=>picture(true);
$('expand').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{$('expand').hidden=true}
};
document.addEventListener('fullscreenchange',()=>{$('expand').textContent=document.fullscreenElement?'Вийти з повного екрана':'На весь екран'});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&started&&!paused&&!photo)pauseGame()});
function resizeScene(){
 resize();const d=min(devicePixelRatio||1,1.6);
 guide.width=Math.round(W*d);guide.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);
 needsPaint=true
}
window.addEventListener('resize',resizeScene);
canvas.addEventListener('webglcontextrestored',()=>{needsPaint=true});
function mainLoop(stamp){
 requestAnimationFrame(mainLoop);
 const dt=clamp((stamp-previous)*.001,0,.075);previous=stamp;
 if(document.hidden||paused)return;
 if(photo){if(needsPaint){draw();needsPaint=false}return}
 t+=dt;
 if(started){
   if(!landed)timeline(dt);
   else scaleTime=mix(scaleTime,slow?.31:1,1-exp(-dt*8));
   if(grip?.wheel&&t>=grip.until)releaseGrip(false);
   stepWorld(dt);assess(dt);drawGrains();needsPaint=true
 }
 if(pendingPointer&&!action&&!grip){hover();pendingPointer=false;needsPaint=true}
 if(orbitGrip||abs(lensZoom-camZoom)>.001)needsPaint=true;
 if(needsPaint){
   setCamera(dt);placeScenery(dt*scaleTime);occlusion();draw();needsPaint=false;
 }
 drawOverlay(dt*scaleTime);
 if(progress>=plan.end&&!landed){
  landed=true;fast=false;refreshSpeed();$('boost').disabled=true;
  $('goal').textContent='Посадка! Сніданок триває';$('phase').textContent='РЕЙС 07   /   ЗЕМЛЯ';
  sfx('win');pauseGame(true)
 }
}
resizeScene();restart();setCamera(0);placeScenery(0);occlusion();draw();drawOverlay(0);
$('loading').style.opacity='0';setTimeout(()=>$('loading').hidden=true,370);
requestAnimationFrame(mainLoop);
})();
