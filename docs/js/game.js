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
const buffer=new T.WebGLRenderTarget(1,1,{samples:0,depthTexture:new T.DepthTexture(1,1)});
const wrap=new T.Scene(), screenCam=new T.OrthographicCamera(-1,1,1,-1,0,1),
  photoShader=new T.ShaderMaterial({ uniforms:{shine:{value:null},intensity:{value:0},flash:{value:0},frame:{value:buffer.texture}, zMap:{value:buffer.depthTexture},stepUV:{value:new T.Vector2()},focus:{value:32},pixels:{value:1}},
  vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform sampler2D frame,zMap,shine; uniform float intensity,flash;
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
 for(int i=0;i<5;i++){
   float k=(float(i)+g)*.20;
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
 if(blur>.55){
   vec3 s=rgb;
   for (int i=0;i<5;i++){
     vec2 d=dir*stepUV*sqrt(float(i)+.5)*.35*blur*pixels/1500.;
     s+=texture2D(frame,u+d).rgb;
     dir=mat2(-.737,.676,-.676,-.737)*dir;
   }
   rgb=s/6.;
 }
 rgb*=exp(-.094*occ);
 vec2 edge=(u-.5);
 rgb*=1.015-.18*dot(edge,edge);
 rgb+=(g-.5)*.016;
 vec3 aura=texture2D(shine,u).rgb;
 rgb+=aura*vec3(1.03,1.,1.07)*intensity;
 float soft=length(u-.5);
 rgb=mix(rgb,rgb*vec3(1.04,1.01,.973),.33);
 rgb+=vec3(.065,.024,.003)*smoothstep(.34,.82,soft)*flash;
 gl_FragColor=vec4(rgb,1.);
}`});
wrap.add(new T.Mesh(new T.PlaneGeometry(2,2),photoShader));
let W,H,scalePX,zoom=1,renderScale=1;
function resize(){
 W=innerWidth;H=innerHeight;
 const s=renderScale*min(window.devicePixelRatio||1,1.22,Math.sqrt(1650000/(W*H)));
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
const samples=Array.from({length:42},()=>new T.Vector4(0,-55,0,0));
const glVertex=`
 varying vec3 P,N;
 varying vec2 st;
 varying float ao;
 uniform vec4 spheres[42];
 void main(){
  vec4 wp=modelMatrix*vec4(position,1.);
  P=wp.xyz; st=uv;
  N=normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));
  float shadow=0.;
  for(int i=0;i<42;i++){
    vec3 delta=spheres[i].xyz-P;
    float rad=spheres[i].w;if(rad<=0.)continue;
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
     if(kind==5&&p.a<.46)discard;albedo*=p.rgb;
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
    vec3 ambientColor=mix(vec3(.47,.52,.64),vec3(.62,.65,.69),sky);
    vec3 tint=ambientColor+lampHue*(.18+.29*sunlit)+rimHue*.13*clamp(-n.x,0.,1.);
    vec3 refl=lampHue*glint*((kind==1||kind==6||kind==3)?.6:.064);
    refl+=rimHue*(edge*.38+.025*sunlit)*(kind==4?.55:1.);
    vec3 projected=rgb*tint+refl*ambient+strobe*rimHue*(.016+.087*edge);
    float night=smoothstep(.41,.94,lightingMix);
    float warm=smoothstep(5.,21.,P.x);
    float zone=smoothstep(8.,22.,abs(P.x));
    if(kind!=2){
     vec3 spill=mix(vec3(.07,.81,1.),vec3(1.,.25,.035),warm);
     float lens=pow(clamp(dot(r,normalize(vec3(sign(P.x),.43,-.25))),0.,1.),16.);
     projected=projected*mix(vec3(1.),vec3(.67,.73,.87),night)
       + spill*night*(.31*lens+.071*zone+.42*edge*zone);
    }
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
 bloom();render.setRenderTarget(null);render.render(wrap,screenCam)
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
 for(const x of [322,1414]){
  c.fillStyle='#ffdab6';c.beginPath();c.roundRect(x-5,35,318,372,45);c.fill();
  c.globalCompositeOperation='destination-out';c.beginPath();c.roundRect(x,40,308,362,39);c.fill();c.globalCompositeOperation='source-over';
 }
});
const porcelain=paint(0xfffbf6,{kind:4,spec:.07,shine:32,rim:.43}), chrome=paint(0xb4aca1,{kind:1}),
 blue=paint(0x131c54,{kind:3,rim:.75,spec:.22,shine:56}),
 roe=paint(0xffffff,{map:roeSurface,soft:.12,spec:.13,shine:40,bump:.027,rim:.27}),
 glass=paint(0xabb7c0,{kind:6,rim:.91,spec:.37,shine:80}),
 clearEdge=paint(0x645253,{kind:6,rim:1.06,spec:.37,shine:65}),
 oakMat=paint(0xffffff,{map:oak,spec:.067,shine:12,bump:.043,rim:.15}),
 darkWood=paint(0x713c21,{spec:.05,shine:22});
const desk=group(scene,0,0,0);desk.rotation.y=.696;
mesh(grid(84,60,(u,a)=>[u*86-43,0,a*64-50.47,u*2.59,a*1.75],true),oakMat,desk);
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
for(let i=0;i<=40;i++){
 const r=12.94-i*12.94/40;shape.push([r,floorY(r)])
}
turn(plate,porcelain,shape,136);
const jar=group(scene,jarX,0,jarZ), jarBase=group(jar), lid=group(jar,0,6.27,0);
turn(jarBase,clearEdge,[[0,.05],[3.23,.05],[3.43,.077],[3.62,.158],[3.70,.29],[3.755,.47],[3.76,.66],[3.76,.8]]);
glass.transparent=true;glass.depthWrite=false;glass.fragmentShader=glass.fragmentShader.replace("vec4(rgb,1.)","vec4(rgb,clamp(.092+.41*fres+.22*light,.09,.73))".replace(".22*light",".19*max(r.y,0.)"));
turn(jarBase,glass,[[3.76,.5],[3.755,.55],[3.954,4.79],[3.983,4.85],[3.98,4.94],[3.96,5.01],[3.95,5.16],[3.919,5.24],[3.84,5.33],[3.81,5.39],[3.81,5.46],[3.88,5.54],[3.88,5.87],[3.8,5.9],[3.79,6.33],[3.74,6.49],[3.57,6.49],[3.49,6.42],[3.46,5.57],[3.46,.67],[3.25,.45],[0,.45]]);
turn(jarBase,clearEdge,[[3.78,5.75],[3.88,5.8],[3.93,5.87],[3.935,5.94],[3.90,6.01],[3.8,6.035]]);
turn(jarBase,paint(0xffffff,{map:label,kind:5,rim:.33,spec:.045}),Array.from({length:25},(_,i)=>[3.78+.21*i/24,.57+i*4.22/24])).rotation.y=PI-.496;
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
 const g=grid(20,steps,(u,w)=>{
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
strip(85,w=>interpolate(spine,w));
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
 mesh(grid(84,48,(u,w)=>pos(u,w),true),top,loaf);
 const crust=paint(dark>.9?0xfff9fa:0xfff7f6,{map:bark,bump:.068});
 mesh(grid(23,15,(u,w)=>pos(u,w,0)),crust,loaf);
 for(let e=0;e<4;e++){
   function edge(u,w){
    return e===0?pos(u,0,w):e===1?pos(1,u,w):e===2?pos(1-u,1,w):pos(0,1-u,w)
   }
   mesh(grid(e%2?48:84,6,(u,t)=>[...edge(u,t).slice(0,3),u,t],true),crust,loaf);
   for(let j=0;j<5;j++){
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
 const geom=new T.SphereGeometry(r,40,28);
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
 const t=cap.position;proxy(29,t.x,t.y,t.z,1.92);
 for(let i=0;i<8;i++){
  const bot=crew[i]; if(!bot||!bot.active){proxy(34+i,0,0,0,0);continue}
  const pt=bot.b.position;proxy(34+i,pt.x,pt.y,pt.z,bot.kind==='crane'?4.1:bot.kind==='cart'?2:1.63);
 }
}

// Rigid bodies in centimetres, kilograms and seconds.
const cv=(x=0,y=0,z=0)=>new T.Vec3(x,y,z), rigid=p=>cv(p.x,p.y,p.z),
      vector=p=>v(p.x,p.y,p.z), rot=(x,y,z,a)=>q().setFromAxisAngle(v(x,y,z),a);
const gravity=981, step=1/120;
const kitchen=new T.World({gravity:cv(0,-gravity,0),allowSleep:true});
kitchen.broadphase=new T.SAPBroadphase(kitchen);
kitchen.narrowphase.enableFrictionReduction=true;
kitchen.solver.iterations=11;
kitchen.solver.tolerance=.00075;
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
platter.addShape(new T.Cylinder(7.23,7.23,.76,14),cv(0,.38,0));
for(let i=0;i<14;i++){
 const a=i*tau/14;
 for(let k=0;k<2;k++){
  const r=6.95+k*2.985,h=floorY(r),d=floorY(r+2.985)-h;
  const mid=r+1.4925+.192*d,t=Math.atan(d/2.985);
  const orientation=rot(0,1,0,a).multiply(rot(1,0,0,-t));
  platter.addShape(new T.Box(cv((r+3.02)*.23,.412,1.51/cos(t))),cv(sin(a)*mid,h+d/2-.412*cos(t),cos(a)*mid),orientation)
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
 const b=new T.Body({mass,position:rigid(m.position),angularDamping:key==='tomato'?.68:.59,linearDamping:.13,sleepSpeedLimit:1.56,sleepTimeLimit:.24,allowSleep:true});
 if(key==='fork')steelShape(b,m);
 else b.addShape(whd?new T.Box(cv(...whd.map(h=>h*.482))):
      key==='bread'?breadShape(m):
      key==='jar'?new T.Cylinder(3.91,3.69,6.225,14):
      key==='lid'?new T.Cylinder(4.022,4.067,.734,14):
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
for(let i=0;i<84;i++)advance();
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

// A procedural score in D minor. The scheduler follows the audio clock,
// never frame rate or physics time, and leaves room for collisions.
const HeistSound=(()=>{
 const paths=[
  [0,0,5,7,0,-2,-4,-5],
  [0,3,5,7,-4,-2,0,-5],
  [0,-4,-2,-5,0,-4,5,-5],
  [0,7,5,-2,0,3,-4,-5]
 ];
 const riffs=[
  [0,,7,,12,,10,7,,3,,,7,,,],
  [12,,7,8,7,,,3,,0,,,3,,7,],
  [0,,,3,7,,,10,12,,,15,14,12,,],
  [15,,14,,12,7,,3,5,,,7,,,0,],
  [12,,,7,,10,12,,,7,,,3,,,],
  [7,,12,15,14,,12,,10,,,7,,,5,]
 ];
 const hz=n=>73.4162*Math.pow(2,n/12);
 const clamp01=x=>Math.min(1,Math.max(0,x));
 let index=0,next=0,tempo=87,drive=0,emphasis=0,chapter=0,root=0,done=false;
 const last=Object.create(null);
 const gate={step:.128,rotor:.322,alarm:1.42,winch:.32,break:.123,shock:.23,
             upgrade:.41,rescue:.23,lost:.21,start:.58,victory:1.5,finale:1.32};
 const ready=()=>enabled&&audio&&mixBus&&audio.state!=='closed'&&audio.state!=='suspended';
 function pizz(note,length,gain,delay){
  const f=hz(note);
  tone(f*1.024,f,length,gain,'triangle',delay);
  tone(f*2.008,f*2,.092,gain*.33,'sine',delay+.004)
 }
 function chord(note,major,duration,gain,d){
  const intervals=major?[0,4,7,12]:[0,3,7,12];
  for(let i=0;i<intervals.length;i++){
   const f=hz(note+intervals[i]);
   tone(f*.997,f*1.003,duration,gain*(1-i*.128),'sine',d+i*.017)
  }
 }
 function score(i,d,dt){
  const bar=i>>4,beat=i&15,b=bar&7,phrase=bar>>3;
  const p=paths[(phrase+Math.floor(chapter/3))%paths.length];
  root=p[b];
  const major=root===-4||root===-2||root===-5||root===3;
  const riff=riffs[(phrase+b+chapter)%riffs.length];
  const quiet=(b===6&&phrase%3===2)||(b===7&&beat>=12&&drive<.65);
  const m=audio.currentTime<emphasis?.42:.89;
  // The little walking pizzicato figure reappears on the brass hits.
  if(!quiet&&(beat===0||beat===6||beat===10||beat===13&&drive>.23)){
   const step=beat===0?0:beat===6?7:beat===10?12:major?4:3;
   pizz(root+step,dt*(beat===0?4.7:2.6),(.133+.046*drive)*m,d);
   if(beat===0){
    const f=hz(root);
    tone(f*1.023,f,dt*8,.084*m,'sine',d)
   }
  }
  if(b===7&&beat===15)pizz(p[0]-1,dt*1.28,.077*m,d);
  const isLead=b===0||b===3||b===4||b===7||chapter>=6&&b===2;
  if(!quiet&&isLead&&riff[beat]!=null){
   let n=riff[beat];
   if(major&&(n===3||n===15))n++;
   if(root===-5&&n===8)n=7;
   const f=hz(root+n+24);
   tone(f*.962,f,dt*2.19,.071*m,'triangle',d);
   tone(f,f,dt*3.37,.043*m,'sine',d+.013);
   if(beat===0&&b===0)tone(f,f*.997,dt*3,.024*m,'sine',d+dt*3)
  }
  if(quiet)return;
  if(drive>.15&&(beat===0||beat===8&&drive>.51||beat===11&&drive>.83)){
   tone(142,42,.217,(.072+.137*drive)*m,'sine',d);
   crackle(426,.061,.051*m,d)
  }
  if((beat===4||beat===12)&&drive>.092){
   const f=beat===4?822:633;
   tone(f*.875,f,.068,.053*m,'sine',d);
   crackle(drive>.42?1764:3382,drive>.42?.119:.056,(.063+drive*.061)*m,d)
  }
  if((beat&3)===2&&drive>.24||beat%2&&drive>.71&&(b%2===1||beat>11)){
   crackle(7321,beat===14?.124:.037,(.039+.023*drive)*m,d)
  }
  if(drive>.31&&(beat===0||beat===8&&b%2===1))chord(root+12,major,dt*10,(.013+.032*drive)*m,d);
  if(drive>.49&&(beat===3||beat===9||beat===14&&drive>.67)){
   const low=root+(beat===9?7:12);
   pizz(low+12,dt*1.46,.072*m,d);
   if(drive>.81)pizz(low+19,dt*1.83,.043*m,d+.002)
  }
  if(b===7&&drive>.55&&beat>11){
   tone(118+23*(beat-12),73,dt*2,.116*m,'triangle',d);
   crackle(520+123*(beat-12),dt,.064*m,d)
  }
 }
 function tick(dt,level=0,intensity=0){
  if(!ready()||done)return;
  const t=audio.currentTime;
  const a=1-Math.exp(-Math.min(.1,Math.max(0,dt))*2.2);
  chapter=Math.max(0,Math.min(8,level|0));
  drive+=(clamp01(.68*chapter/8+.32*intensity)-drive)*a;
  tempo+=(87+53*drive-tempo)*a*.54;
  if(next<t-.045||next>t+.52)next=t+.012;
  const interval=15/tempo;
  while(next<t+.076){
   const swing=index%2?interval*.21*(1-drive):0;
   score(index++,Math.max(.001,next-t+swing),interval);
   next+=interval
  }
 }
 function hit(kind){
  if(!ready())return;
  const t=audio.currentTime;
  if(t-(last[kind]??-10)<(gate[kind]??.175))return;
  last[kind]=t;
  const high=root+24;
  switch(kind){
   case 'step':
    tone(344,181,.064,.046);crackle(1924,.054,.052);break;
   case 'rotor':
    tone(109,91,.364,.053,'triangle');crackle(622,.364,.061);
    for(let i=0;i<4;i++)tone(185-i*4,126,.106,.032,'sine',i*.072);
    break;
   case 'winch':
    tone(193,413,.23,.048,'triangle');tone(625,286,.169,.021,'triangle',.087);
    for(let i=0;i<4;i++)crackle(1355+i*213,.058,.066,i*.039);
    break;
   case 'break':
    tone(631,123,.127,.134,'triangle');crackle(3571,.147,.141);
    tone(1340,793,.396,.059,'sine',.037);break;
   case 'shock':
    tone(167,38,.341,.227);crackle(1158,.284,.136);
    tone(1674,679,.304,.054,'sine',.024);break;
   case 'alarm':
    emphasis=t+.369;
    tone(328,522,.197,.098,'triangle');tone(469,365,.182,.086,'triangle',.18);break;
   case 'start':
    [0,7,12,15,12].forEach((n,i)=>pizz(12+n,.39,.136,i*.117));break;
   case 'lost':
    emphasis=t+.34;
    [7,3,0].forEach((n,i)=>tone(hz(n+high),hz(n+high-1),.221,.089,'triangle',i*.083));break;
   case 'rescue':
    [0,7,12].forEach((n,i)=>pizz(high+n,.39,.12,.077*i));break;
   case 'upgrade':
    emphasis=t+.475;
    [0,7,12,15,19].forEach((n,i)=>pizz(high+n,.51,.093,i*.066));
    crackle(5890,.32,.075,.245);break;
   case 'finale':
    emphasis=t+.69;
    tone(178,33,.89,.218,'sine');
    chord(7,true,.87,.092,.064);
    crackle(398,.48,.171);
    break;
   case 'victory':
    done=true;
    [0,7,12,16,19,24].forEach((n,i)=>pizz(12+n,.62,.167,i*.133));
    chord(12,true,1.66,.113,.687);tone(149,72,1.57,.146,'sine',.686);
    crackle(7136,.46,.115,.683);
    break
  }
 }
 function reset(){
  index=next=drive=emphasis=chapter=root=0;tempo=87;done=false;
  for(const k of Object.keys(last))delete last[k]
 }
 return {tick,hit,reset}
})();


// The same physical scene runs from the first theft to the final haul.
let t=0,started=false,ended=false,paused=false,photo=false,fast=false,scaleTime=1;
let progress=0,chapter=0,saves=0,stolen=0,returned=0;
let highlight=null,grip=null,plateGrip=null,orbitGrip=null,action=null,mouseX=-999,mouseY=-999;
let strokeTime=1,strokeAmp=0,justBumped=-90,lastGrab=-99;
let camYaw=0,camPitch=0,camZoom=1,camShake=0,rumble=0,topSpeed=0,bestHeight=0;
const TAU=2*PI,sq=x=>x*x,foodBodies=objects.slice(0,15);
const current={normal:1,side:0,wind:0,whirl:0,tilt:0,lateral:0,chop:0,ax:0,ay:-1,az:0};
const crew=[],ropes=[],stash=new Set();
const byKind=(body,k)=>body?.actor?.userData?.key===k;
const trace=new Map(),foodOnPlate=new Set();
const rng=()=>rnd()*2-1;
const labelName={robot:"Тягач",tomato:'Помідор',cheese:'Сир',jar:'Ікра мойви',lid:'Кришка',fork:'Виделка',bread:'Тост',plate:'Тарілка'};
const guide=$('guide'),ctx=guide.getContext('2d');
let lastImpact=-10;
enableSuspension();mountPose.lastY=0;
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
function bump(power=0){
 if(strokeTime<2.4)return;
 engage();strokeTime=0;justBumped=t;strokeAmp=3.33+1.86*power;
 if(interventions>=3&&power>.42){
  spinMoment=t;mountPose.omega=clamp(mountPose.omega+power*8.3,-9,9);
  HeistSound.hit('shock');
  for(let j=0;j<6;j++){
   const a=tau*j/6;
   ShowFX.emit('sparks',objectPt(platter).add(v(12.9*cos(a),2.94,12.9*sin(a))),.52+power*.32,v(sin(a),.1,-cos(a)))
  }
 }
 wakePile();camShake=.133;sfx('clink');shockAt(plate.position,1.22);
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
 dv.y=max(dv.y,cranePull>0?-.32:-1.65);
 if(cranePull>0)dv.y=min(dv.y,1.26);
 if(dv.length()>24)dv.scale(24/dv.length(),dv);
 platter.applyImpulse(dv.scale(platter.mass));
 }
function airflow(x,y,z,env,tt,out){
 out.set(0,0,0);
 for(const r of crew){
  if(!r.active||!r.fly||r.stun>0)continue;
  const p=r.b.position,ax=x-p.x,az=z-p.z,d2=ax*ax+az*az;
  if(d2>140||p.y<y-.5)continue;
  const k=(r.kind==='crane'?1.56:r.drag?4.23:1)*1000/(8+d2);
  out.x+=ax*k;out.z+=az*k;out.y-=k*2.55
 }
 return out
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
 while(simulated>=step){
   if(strokeTime<.43||plateGrip||abs(mountPose.omega)>.14)wakePile();
   updateCrewPhysics(step);
   mountUpdate();
   if(grip)pullHand();
   advance();polishContacts();
   stepRoe();
   simulated-=step
 }
 plate.position.copy(platter.position);plate.quaternion.copy(platter.quaternion);plate.updateMatrixWorld(true);
 syncObjects();watchContacts(dt)
}


// The jar is hollow for the granular solver. A parcel represents a small
// group of eggs; all layers are physical, from the glass floor to the lip.
const grainRad=.34,grains=[],roeFill={value:1};
const roeSim=(()=>{
 const R=grainRad,D=2*R,base=-2.72,lip=3.29,inner=3.45,outer=3.88;
 const jar=tin.userData.body,lid=cap.userData.body;
 const up=v(0,1,0),normal=v(),offset=v(),local=v(),tmp=v(),speed=v(),jarQ=q(),plateQ=q(),lidQ=q();
 const lastJar=v(),lastQ=q(),mouth=v(),lastInv=q(),lidNormal=v();
 for(let k=0;base+R+k*R*1.69<2.99-R;k++){
  for(let i=-7;i<=7;i++)for(let j=-6;j<=6;j++){
   const x=(2*j+(i&1)+(k&1))*R,z=(i+(k&1)/3)*R*1.75;
   if(x*x+z*z>(inner-R)**2)continue;
   const pos=v(x,base+R+k*.621,z);
   grains.push({origin:pos,p:v(),vel:v(),inside:true,escaped:false})
  }
 }
 const count=grains.length;
 // Single instanced draw of translucent-looking spheres, with a bright
 // wet rim, central yolk and specular glint. Shader is independent of
 // the scene's expensive per-vertex occlusion loop.
 const geom=new T.SphereGeometry(1,7,5);
 const mat=new T.ShaderMaterial({
  vertexShader:`varying vec3 n,c;void main(){
   n=normalMatrix*normal;c=instanceColor;
   gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  }`,
  fragmentShader:`varying vec3 n,c;void main(){
   vec3 a=normalize(n);
   float z=clamp(a.z,0.,1.);
   float s=pow(max(0.,dot(a,normalize(vec3(-.32,.52,.7)))),22.);
   float core=smoothstep(.89,.97,z);
   vec3 col=c*(.51+.25*a.y+.25*z)+vec3(.79,.71,.54)*s;
   col+=vec3(.23,.15,.016)*pow(1.-z,1.76)+core*vec3(.09,.042,.002);
   gl_FragColor=vec4(col,1.);
  }`
 });
 const mesh=new T.InstancedMesh(geom,mat,count),mx=new T.Matrix4();
 scene.add(mesh);mesh.frustumCulled=false;
 for(let i=0;i<count;i++)mesh.setColorAt(i,new T.Color().setHex([0xf65d23,0xe98432,0xd88243,0xd94418,0xe16c38,0xfa9738][(i*73+(i>>2))%6],TColor));

 function setMass(){
  const f=1-spilled/count;
  roeFill.value=f;
  const m=.056+.126*f;
  if(Math.abs(jar.mass-m)>1e-7){
   // The rigid body's mass changes only when a parcel crosses the rim.
   const ratio=m/jar.mass;
   jar.mass=m;jar.invMass=1/m;
   jar.inertia.scale(ratio,jar.inertia);
   jar.invInertia.scale(1/ratio,jar.invInertia);
   jar.updateInertiaWorld(true);jar.updateSolveMassProperties();
   tin.userData.mass=m
  }
 }
 const inverseGaps=objects.slice(0,16).map(b=>{
  const us=b.actor.userData;
  const half=us.whd?us.whd.map(x=>x*.48):[4.83,.618,2.676];
  return {b,r:Math.max(b.boundingRadius,us.r)+R,inv:q(),turn:q().setFromAxisAngle(up,b.actor===middle?-.216:.304),half,invShapes:b.shapeOrientations.map(o=>q().copy(o).invert())}
 });
 function contact(a,b,n,delta,cor=.26,friction=.122){
  if(delta<=0)return;
  const p=a.p,u=a.vel;
  p.addScaledVector(n,delta);
  if(b){
   speed.crossVectors(b.angularVelocity,offset.copy(p).sub(b.position)).add(b.velocity);
   u.sub(speed)
  }
  const vn=u.dot(n);
  if(vn<0){
   u.addScaledVector(n,-vn).multiplyScalar(1-friction);
   if(vn<-12)u.addScaledVector(n,-cor*vn)
  }
  if(b)u.add(speed)
 }
 function hitBox(a,b,p,orientation,x,y,z){
  if(Math.abs(p.x)>x+R||Math.abs(p.y)>y+R||Math.abs(p.z)>z+R)return;
  normal.set(p.x-clamp(p.x,-x,x),p.y-clamp(p.y,-y,y),p.z-clamp(p.z,-z,z));
  const d2=normal.lengthSq();
  if(d2>=R*R)return;
  let delta;
  if(d2<1e-9){
   const dx=x-Math.abs(p.x),dy=y-Math.abs(p.y),dz=z-Math.abs(p.z);
   delta=R+Math.min(dx,dy,dz);
   if(dx<dy&&dx<dz)normal.set(p.x<0?-1:1,0,0);
   else if(dz<dy)normal.set(0,0,p.z<0?-1:1);
   else normal.set(0,p.y<0?-1:1,0)
  }else{
   const dist=Math.sqrt(d2);delta=R-dist;normal.multiplyScalar(1/dist)
  }
  if(orientation)normal.applyQuaternion(orientation);
  contact(a,b,normal.applyQuaternion(b.quaternion),delta)
 }
 function hitProp(a,rec){
  const b=rec.b,kind=b.actor.userData.key;
  const p=local.copy(a.p).sub(b.position);
  if(p.lengthSq()>rec.r*rec.r)return;
  if(kind==='tomato'){
   const d=Math.sqrt(p.lengthSq());
   if(d>1e-5)contact(a,b,p.multiplyScalar(1/d),b.shapes[0].radius+R-d);
   return
  }
  p.applyQuaternion(rec.inv);
  if(kind==='fork'){
   for(let j=0;j<b.shapes.length;j++){
    const h=b.shapes[j].halfExtents;
    tmp.copy(p).sub(b.shapeOffsets[j]).applyQuaternion(rec.invShapes[j]);
    hitBox(a,b,tmp,b.shapeOrientations[j],h.x,h.y,h.z)
   }
  }else{
   hitBox(a,b,p,kind==='bread'?rec.turn:null,rec.half[0],rec.half[1],rec.half[2])
  }
 }
 function bowl(a){
  const p=local.copy(a.p).sub(platter.position).applyQuaternion(plateQ);
  if(p.y>3.42||p.y<-.36)return;
  const r2=p.x*p.x+p.z*p.z;if(r2>13.14**2)return;
  const r=Math.sqrt(r2),h=floorY(r);
  if(p.y>h+R||p.y<h-.57)return;
  const slope=r<6.36?0:.5836*Math.pow(clamp((r-6.36)/6.64),.73)/r;
  contact(a,platter,normal.set(-p.x*slope,1,-p.z*slope).normalize().applyQuaternion(platter.quaternion),h+R-p.y,.315,.099)
 }
 function lidContact(a){
  const p=local.copy(a.p).sub(lid.position).applyQuaternion(lidQ);
  const d=.378+R-Math.abs(p.y);
  if(d<=0)return;
  const r=Math.sqrt(p.x*p.x+p.z*p.z),side=4.05+R-r;
  if(side<d&&r>.001)contact(a,lid,normal.set(p.x/r,0,p.z/r).applyQuaternion(lid.quaternion),side);
  else contact(a,lid,normal.set(0,p.y>=0?1:-1,0).applyQuaternion(lid.quaternion),d)
 }
 function jarContact(a,sealed){
  const p=local.copy(a.p).sub(jar.position).applyQuaternion(jarQ);
  const r=Math.sqrt(p.x*p.x+p.z*p.z);
  if(!a.inside){
   if(r>=outer+R||p.y>lip+R||p.y< -3.13-R)return;
   if(!sealed&&r<inner-R+.04&&p.y>base+R){
    // A scattered particle may re-enter through the opening, never the wall.
    if(p.y>lip+.012||p.y<lip-1.4)return;
    a.inside=true;spilled--;
   }else{
    const outside=outer+R-r,high=lip+R-p.y,low=p.y+3.13+R;
    if(r>.001&&outside<Math.min(high,low))contact(a,jar,normal.set(p.x/r,0,p.z/r).applyQuaternion(jar.quaternion),outside);
    else contact(a,jar,normal.set(0,high<low?1:-1,0).applyQuaternion(jar.quaternion),Math.min(high,low));
    return
   }
  }
  if(!sealed&&p.y>lip&&r<inner+.045){
   a.inside=false;spilled++;a.escaped=true;return
  }
  if(p.y<base+R)contact(a,jar,normal.set(0,1,0).applyQuaternion(jar.quaternion),base+R-p.y,.084,.13);
  if(r>inner-R)contact(a,jar,normal.set(-p.x/r,0,-p.z/r).applyQuaternion(jar.quaternion),r+R-inner,.131,.15);
  if(sealed&&p.y>3.08-R)contact(a,jar,normal.set(0,-1,0).applyQuaternion(jar.quaternion),p.y+R-3.08,.11,.12)
 }
 const cell=new Int16Array(64*64*32),links=new Int16Array(count),slot=new Int32Array(count);
 const spread=1/D;
 const bots=[],jet=v();
 function collectBots(){
   let count=0,wind=false;
   if(typeof crew!=='undefined')for(const unit of crew){
    if(!unit.active||!unit.b)continue;
    const b=unit.b;
    if(unit.fly&&unit.stun<=0)wind=true;
    if(unit.fly&&b.position.y>4)continue;
    let rec=bots[count++];
    if(!rec)rec=bots[count-1]={inv:q(),half:[0,0,0]};
    rec.b=b;rec.r=b.boundingRadius+R;rec.inv.copy(b.quaternion).invert();
    const h=b.shapes[0]?.halfExtents;
    rec.half[0]=h?.x||1.34;rec.half[1]=h?.y||.88;rec.half[2]=h?.z||1.55
   }
   bots.length=count;
   return wind
 }
 // Spatial hashing, not a rigid-body broadphase per egg. Use linked lists
 // and clear only occupied grid cells.
 function repel(){
  let total=0;
  for(let i=0;i<count;i++){
   const a=grains[i],p=a.p;
   const x=Math.floor(p.x*spread)+32,y=Math.floor(p.y*spread)+2,z=Math.floor(p.z*spread)+32;
   if(x<1||x>62||z<1||z>62||y<1||y>30)continue;
   const id=(y<<12)+(z<<6)+x;
   for(let k=id-4160;k<=id+4032;k+=4096)for(let l=k;l<k+192;l+=64)for(let h=l-1;h<=l+1;h++){
    let j=cell[h]-1;
    while(j>=0){
     const b=grains[j];j=links[j];
     if(a.inside!==b.inside)continue;
     const pa=b.p,dx=p.x-pa.x,dy=p.y-pa.y,dz=p.z-pa.z;
     const d2=dx*dx+dy*dy+dz*dz;
     if(d2>=D*D||d2<1e-13)continue;
     const inv=1/Math.sqrt(d2);
     const overlap=.486*(D*inv-1);
     p.x+=dx*overlap;p.y+=dy*overlap;p.z+=dz*overlap;
     pa.x-=dx*overlap;pa.y-=dy*overlap;pa.z-=dz*overlap;
     const ua=a.vel,ub=b.vel;
     const approach=((ua.x-ub.x)*dx+(ua.y-ub.y)*dy+(ua.z-ub.z)*dz)*.529*inv*inv;
     if(approach<0){
      ua.x-=dx*approach;ua.y-=dy*approach;ua.z-=dz*approach;
      ub.x+=dx*approach;ub.y+=dy*approach;ub.z+=dz*approach
     }
    }
   }
   links[i]=cell[id]-1;cell[id]=i+1;slot[total++]=id
  }
  for(let i=0;i<total;i++)cell[slot[i]]=0
 }
 // Approximate incompressibility by integrating bulk pressure through thin
 // cross-sections of the cylinder. A single collision sweep alone lets the
 // lowest layers flatten under the weight of hundreds of moving neighbours.
 const bulk=new Uint16Array(96),rank=new Float32Array(96),rows=new Uint8Array(count);
 const upWorld=v();
 function pressure(){
  if(spilled===count)return;
  upWorld.copy(up).applyQuaternion(jar.quaternion);
  // No restoring pressure in an upside-down vessel; the contents can pour out.
  if(upWorld.y<.04)return;
  bulk.fill(0);
  for(let i=0;i<count;i++)if(grains[i].inside){
   const h=offset.copy(grains[i].p).sub(jar.position).dot(upWorld)-base;
   const row=clamp(Math.floor(h*14),0,95);
   rows[i]=row;bulk[row]++
  }
  // A partial fill has proportionally less pressure at every level.
  const volumePerLayer=5.18/count;
  let total=0;
  for(let i=0;i<96;i++){
   rank[i]=base+R+Math.max(0,(total+.5*bulk[i])*volumePerLayer-.2);
   total+=bulk[i]
  }
  for(let i=0;i<count;i++){
   const a=grains[i];if(!a.inside)continue;
   const p=offset.copy(a.p).sub(jar.position);
   const dh=rank[rows[i]]-p.dot(upWorld);
   if(dh>.002)contact(a,jar,upWorld,Math.min(dh*.58,.19)*Math.min(1,upWorld.y*4),0,.023)
  }
 }
 function insideReset(){
  lastJar.copy(jar.position);lastQ.copy(jar.quaternion);
  spilled=0;
  for(const a of grains){
    a.p.copy(a.origin).applyQuaternion(lastQ).add(lastJar);a.vel.set(0,0,0);
    a.inside=true;a.escaped=false
  }
  setMass()
 }
 function update(){
  jarQ.copy(jar.quaternion).invert();plateQ.copy(platter.quaternion).invert();lidQ.copy(lid.quaternion).invert();
  mouth.copy(lid.position).sub(jar.position).applyQuaternion(jarQ);
  lidNormal.copy(up).applyQuaternion(lid.quaternion).applyQuaternion(jarQ);
  const sealed=mouth.x*mouth.x+mouth.z*mouth.z<.36&&Math.abs(mouth.y-3.49)<.23&&Math.abs(lidNormal.y)>.985;
  const full=sealed&&!spilled;
  // The packed interior moves with the vessel while the cap is sealed.
  // On release each grain inherits the vessel's translational and angular velocity.
  if(full){
   lastInv.copy(lastQ).invert();
   for(const a of grains){
    a.p.sub(lastJar).applyQuaternion(lastInv).applyQuaternion(jar.quaternion);
    a.vel.crossVectors(jar.angularVelocity,a.p).add(jar.velocity);
    a.p.add(jar.position)
   }
  }else{
   const wind=collectBots();
   for(const rec of inverseGaps){
    rec.inv.copy(rec.b.quaternion).invert();
    if(rec.b.actor.userData.key==='bread')rec.inv.premultiply(tmpBread.copy(rec.turn).invert())
   }
   for(const a of grains){
    const u=a.vel,p=a.p;
    u.addScaledVector(kitchen.gravity,step);
    if(!a.inside&&wind){
      airflow(a.p.x,a.p.y,a.p.z,current,simTime,jet).sub(u);
      u.addScaledVector(jet,Math.min(.014,jet.length()*.000017))
    }
    u.multiplyScalar(a.inside?.984:.998).clampLength(0,186);
    p.addScaledVector(u,step)
   }
   repel();pressure();
   for(const a of grains){
    const p=a.p;
    jarContact(a,sealed);
    if(!sealed||!a.inside)lidContact(a);
    if(a.inside)continue;
    bowl(a);
    for(let i=0;i<bots.length;i++)hitProp(a,bots[i]);
    for(let i=0;i<inverseGaps.length;i++)hitProp(a,inverseGaps[i]);
    if(p.y<R)contact(a,null,normal.set(0,1,0),R-p.y,.35,.131);
    if(p.y>edges.ceiling-R)contact(a,null,normal.set(0,-1,0),p.y+R-edges.ceiling,.49);
    if(p.x<edges.left+R)contact(a,null,normal.set(1,0,0),edges.left+R-p.x);
    if(p.x>edges.right-R)contact(a,null,normal.set(-1,0,0),p.x+R-edges.right);
    if(p.z<edges.far+R)contact(a,null,normal.set(0,0,1),edges.far+R-p.z);
    if(p.z>edges.near-R)contact(a,null,normal.set(0,0,-1),p.z+R-edges.near)
   }
   setMass()
  }
  lastJar.copy(jar.position);lastQ.copy(jar.quaternion)
 }
 const tmpBread=q();
 function draw(){
  mx.makeScale(R,R,R);
  for(let i=0;i<count;i++){mx.setPosition(grains[i].p);mesh.setMatrixAt(i,mx)}
  mesh.instanceMatrix.needsUpdate=true
 }
 function slip(x,z){
  if(typeof x==='object'){z=x.z;x=x.x}
  if(!spilled)return 0;
  let area=0;
  for(let i=0;i<count;i++){
   const a=grains[i];
   if(a.inside||a.p.y>1.05)continue;
   const dx=a.p.x-x,dz=a.p.z-z,d2=dx*dx+dz*dz;
   if(d2<3.24)area+=1-d2/3.24
  }
  return Math.min(1,area/5)
 }
 return {reset:insideReset,step:update,draw,slip,mesh,mx}
})();
const grainCount=grains.length,grainMesh=roeSim.mesh,grainMX=roeSim.mx;
let spilled=0;
function resetGrains(){roeSim.reset()}
function stepRoe(){roeSim.step()}
function drawGrains(){roeSim.draw()}
function roeSlip(x,z){return roeSim.slip(x,z)}

// One indexed mesh per machine. The body, moving hardware, tooling and lamps
// share a single program. All pivots are local, measured in centimetres.
const RigArt=(()=>{
 const models=new Map(),states=new WeakMap();
 const vertexShader=`
 attribute vec4 enamel;
 attribute vec4 mechanism;
 attribute vec3 openingDelta;
 varying vec3 N,P;
 varying vec2 st;
 varying vec4 skin;
 uniform float clock,travel,speed,open,alarm,sleep,seed;
 mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 void main(){
   vec3 n=normal,p=position-mechanism.xyz;
   float part=mechanism.w;
   if(part!=0.){
     if(abs(part)<1.5){
       mat2 m=spin(part*travel*9.23);
       p.xz=m*p.xz; n.xz=m*n.xz;
     }else if(part<2.5){
       mat2 m=spin(travel*3.4);
       p.yz=m*p.yz; n.yz=m*n.yz;
     }else if(part<3.5){
       mat2 m=spin(.048*sin(clock*2.7+seed)+speed*.023*sin(clock*18.)+.22*sleep-.075*alarm);
       p.yz=m*p.yz; n.yz=m*n.yz;
     }else if(part<4.5){
       mat2 m=spin(-.36*open);
       p.yz=m*p.yz; n.yz=m*n.yz;
     }
   }
   p+=mechanism.xyz+open*openingDelta;
   vec4 world=modelMatrix*vec4(p,1.);
   N=normalize(vec3(vec4(normalMatrix*n,0.)*viewMatrix));
   P=world.xyz; st=uv; skin=enamel;
   gl_Position=projectionMatrix*viewMatrix*world;
 }`;
 const fragmentShader=`
 varying vec3 N,P;
 varying vec2 st;
 varying vec4 skin;
 uniform float clock,travel,seed,speed,ally,sleep,alarm,glow;
 float pill(vec2 p,vec2 w,float r){
   vec2 q=abs(p)-w+r;
   return length(max(q,0.))+min(0.,max(q.x,q.y))-r;
 }
 float line(vec2 p,vec2 a,vec2 b){
   vec2 d=b-a;
   return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
 }
 float lamp(float d){
   float s=max(fwidth(d)*.51,.016);
   return 1.-smoothstep(-s,s,d);
 }
 vec3 visor(vec2 p,vec3 led){
   vec2 u=vec2(abs(p.x),p.y);
   float s=sign(p.x);
   vec2 eye=vec2(u.x-.381,u.y+.035);
   eye.x+=s*.057*sin(clock*2.35+seed);
   eye.y+=.034*sin(clock*3.8+seed);
   float blink=smoothstep(.9,.997,cos(1.8*clock+seed));
   float h=mix(.425,.067,blink);
   float dist=pill(eye,vec2(.15,h),min(.133,h));
   float ang=.12+.89*(u.x-.27);
   dist=max(dist,(eye.y-ang)*alarm-(1.-alarm)*2.);
   float happy=min(line(eye,vec2(-.15,-.09),vec2(0.,.19)),line(eye,vec2(0.,.19),vec2(.15,-.09)))-.065;
   float crossEye=min(line(eye,vec2(-.14,-.25),vec2(.14,.25)),line(eye,vec2(-.14,.25),vec2(.14,-.25)))-.069;
   if(ally>.5 && blink<.27) dist=happy;
   if(sleep>.5)dist=crossEye;
   vec3 base=vec3(.018,.028,.052)+vec3(.05,.068,.09)*smoothstep(.33,.51,p.y+p.x*.21);
   vec3 c=base+led*(lamp(dist)*1.41+.58*exp(-10.*max(dist,0.)));
   c+=led*.42*lamp(pill(vec2(u.x-.762,u.y+.3),vec2(.061,.04),.038));
   return c;
 }
 void main(){
   float type=floor(skin.w+.5);
   vec3 n=normalize(N);
   vec3 view=normalize(cameraPosition-P);
   vec3 r=reflect(-view,n);
   vec3 led=mix(vec3(.24,.88,1.),vec3(.31,1.,.65),ally);
   led=mix(led,vec3(1.,.112,.035),alarm);
   led=mix(led,vec3(1.,.64,.23),sleep);
   vec3 pigment=skin.xyz;
   if(type==1.||type==5.){
     pigment=mix(pigment,vec3(.028,.875,.803)*pigment.r,ally);
     if(type==5.){
       float t=fract(st.x+.57*st.y);
       pigment=mix(vec3(.065,.063,.069),pigment,.5+.5*smoothstep(.01,.09,t)-smoothstep(.52,.59,t));
     }
   }
   float fres=pow(1.-max(0.,dot(n,view)),3.);
   float sun=max(0.,dot(n,vec3(-.444,.809,.38)));
   float bounce=.5+.5*n.y;
   float sideLight=max(0.,dot(n,vec3(.878,.07,.472)));
   vec3 col=pigment*(.41+.31*bounce+.37*sun+.17*sideLight);
   col+=vec3(.12,.06,.039)*(1.-bounce)*(.35+pigment);
   float shine=type==2.?1.:type==1.?.62:.19;
   float softbox=1.-smoothstep(.092,.164,abs(r.z+.25*r.x+.30));
   float strip=1.-smoothstep(.031,.072,abs(r.x+.38));
   float rim=smoothstep(.64,.98,r.x);
   col+=shine*(vec3(.65,.81,.97)*(.41*fres+.26*softbox+.24*strip+.39*rim)+vec3(.66,.57,.4)*pow(sun,12.));
   if(type==4.)col=visor(st*2.-1.,led)+.115*fres;
   if(type==3.)col=led*(.95+.26*sin(clock*2.+seed))+.24;
   if(type==6.)col=vec3(1.,.15,.045)*(.43+1.1*pow(max(0.,cos(9.*clock+seed)),3.))+vec3(.02,.04,.04);
   if(type==7.)col=vec3(1.,.91,.71);
   if(type==8.)col+=.094*step(.62,fract(st.x+travel*3.6));
   if(type==9.)col+=.29*led*(.58+.32*speed);
   col*=1.-sleep*.26;
   col+=glow*(.41+fres)*vec3(1.,.74,.29);
   gl_FragColor=vec4(col,1.);
 }`;

 function hull(kind){
  const coords=[],normals=[],uvs=[],enamel=[],parts=[],exts=[],indices=[];
  const gold=0xffb30f,amber=0xed6613,black=0x16191f,coal=0x282d36,grey=0x4d5460,
        nickel=0x93969a,pearl=0xffedc1,teal=0x24dcdf;
  const zero=v(),X=v(1),Y=v(0,1),Z=v(0,0,1);
  const rx=n=>q().setFromAxisAngle(X,n),ry=n=>q().setFromAxisAngle(Y,n),rz=n=>q().setFromAxisAngle(Z,n);
  let part=0,axis=zero,extend=zero;
  const geos=new Map();
  function geo(key,create){if(!geos.has(key))geos.set(key,create());return geos.get(key)}
  function code(color){return color===gold||color===amber?1:color===nickel?2:color===teal?3:0}
  function emit(g,c,x,y,z,sx,sy,sz,R,type=code(c),period=1){
    const p=g.attributes.position,n=g.attributes.normal,tex=g.attributes.uv;
    const start=coords.length/3,pt=v(),nt=v(),r=((c>>16)&255)/255,b=(c&255)/255,a=((c>>8)&255)/255;
    for(let i=0;i<p.count;i++){
      pt.set(p.getX(i)*sx,p.getY(i)*sy,p.getZ(i)*sz);
      nt.set(n.getX(i)/sx,n.getY(i)/sy,n.getZ(i)/sz).normalize();
      if(R){pt.applyQuaternion(R);nt.applyQuaternion(R)}
      coords.push(pt.x+x,pt.y+y,pt.z+z);
      normals.push(nt.x,nt.y,nt.z);
      uvs.push(tex.getX(i)*period,tex.getY(i));
      enamel.push(r,a,b,type);parts.push(axis.x,axis.y,axis.z,part);exts.push(extend.x,extend.y,extend.z)
    }
    if(g.index)for(const i of g.index.array)indices.push(i+start);
    else for(let i=0;i<p.count;i++)indices.push(i+start)
  }
  const basic=new T.BoxGeometry(),round=new T.RoundedBoxGeometry(1,1,1,1,.165),soft=new T.RoundedBoxGeometry(1,1,1,2,.26);
  const ball=new T.SphereGeometry(1,10,7),plane=new T.PlaneGeometry();
  function box(c,x,y,z,w,h,d,R=null,r=0,t=code(c),f=1){
    emit(r===2?soft:r?round:basic,c,x,y,z,w,h,d,R,t,f)
  }
  function disc(c,x,y,z,r,h,R=null,count=16,t=code(c)){
    emit(geo('b'+count,()=>new T.CylinderGeometry(1,1,1,count)),c,x,y,z,r,h,r,R,t)
  }
  function sphere(c,x,y,z,r,h=r,d=r,t=code(c)){
    emit(ball,c,x,y,z,r,h,d,null,t)
  }
  function ring(c,x,y,z,r,d,R=null){
    emit(geo('t'+d/r,()=>new T.TorusGeometry(1,d/r,6,22)),c,x,y,z,r,r,r,R)
  }
  function rod(c,A,B,r,count=10){
    const d=B.clone().sub(A),p=A.clone().lerp(B,.5),l=d.length();
    disc(c,p.x,p.y,p.z,r,l,q().setFromUnitVectors(Y,d.normalize()),count)
  }
  function pivot(p=zero,n=0){axis=p;part=n}
  function band(x,y,z,w,h,rot=null,f=6){
    emit(plane,gold,x,y,z,w,h,1,rot,5,f)
  }
  function face(y,z,sz,angle,ears=true){
   const R=rx(-angle);
   pivot(v(0,y,z),3);
   function pan(c,x,h,d,w,a,l,r=1,t=code(c)){
    const p=v(x,h,d).multiplyScalar(sz).applyQuaternion(R);
    box(c,p.x,y+p.y,z+p.z,w*sz,a*sz,l*sz,R,r,t)
   }
   pan(amber,0,0,-.19,2.18,1.24,.77,2);
   pan(coal,0,0,.021,2.05,1.124,.51,2);
   pan(black,0,0,.187,1.967,.998,.318,2);
   const p=v(0,0,.348).multiplyScalar(sz).applyQuaternion(R);
   emit(plane,black,0,y+p.y,z+p.z,1.704*sz,.852*sz,1,R,4);
   if(ears)for(const s of [-1,1]){
    disc(black,s*1.067*sz,y,z,.287*sz,.212*sz,rz(PI*.5));
    disc(nickel,s*1.18*sz,y,z,.211*sz,.046*sz,rz(PI*.5));
    disc(teal,s*1.209*sz,y,z,.12*sz,.044*sz,rz(PI*.5))
   }
   pivot()
  }
  function wheel(x,y,z,r,w,s){
   pivot(v(x,y,z),2);
   const R=rz(PI*.5),a=x+s*.5*w;
   disc(black,x,y,z,r,w,R,16);
   disc(grey,a,y,z,r*.81,w*.12,R);
   disc(nickel,a+s*.03,y,z,r*.583,.064,R);
   disc(amber,a+s*.058,y,z,r*.412,.115,R,8);
   disc(black,a+s*.12,y,z,r*.221,.05,R,6);
   for(let i=0;i<4;i++){
    let f=tau*i/4;
    disc(black,a+s*.072,y+cos(f)*r*.49,z+sin(f)*r*.49,r*.058,.029,R,6)
   }
   pivot()
  }
  function tractor(k){
   const L=k>1;
   for(const s of [-1,1]){
    const x=s*1.147*k, y=-.626*k,z=(L?-.38:0);
    box(black,x,y,z,.616*k,1.122*k,2.152*k,null,0,8,8);
    for(const f of [-1,1])wheel(x,y,z+f*1.028*k,.54*k,.615*k,s);
    wheel(x,y-.054*k,z,.441*k,.61*k,s);
    for(const f of [-1,1]){
     box(coal,x,y+f*.523*k,z,.62*k,.094*k,2.27*k,null,0,8,11);
     for(let j=-4;j<=4;j++)box(grey,x,y+f*.544*k,z+j*.246*k,.627*k,.054*k,.127*k)
     for(let j=-3;j<=3;j++){
      const d=j*.427;
      box(coal,x,y+.526*k*sin(d),z+f*(1.028+.526*cos(d))*k,.64*k,.119*k,.077*k,rx(-d*f))
     }
    }
    box(amber,x,.005*k,z,.78*k,.279*k,2.73*k,null,1);
    box(gold,x,.083*k,z,.795*k,.255*k,2.68*k,null,1);
    for(let j=0;j<3;j++)box(black,x+s*.077*k,.214*k,z-.773*k+.21*k*j,.4*k,.026*k,.098*k,ry(.235*s));
    box(pearl,x,.041*k,z+1.363*k,.423*k,.127*k,.04,null,1,7);
    box(amber,x,.04*k,z-1.385*k,.31*k,.109*k,.05,null,0,6)
   }
   const zz=L?-.413:0;
   box(coal,0,-.463*k,zz,2.12*k,.9*k,2.64*k,null,1);
   box(gold,0,.27*k,zz-.189*k,2.058*k,1.16*k,2.217*k,null,2);
   box(amber,0,.3*k,zz-1.237*k,1.71*k,.812*k,.308*k,null,1);
   box(black,0,.656*k,zz-.64*k,1.411*k,.465*k,.876*k,null,1);
   for(let i=-3;i<=3;i++)box(grey,i*.168*k,.897*k,zz-.648*k,.084*k,.045*k,.658*k);
   // Tinted inset on the rear deck and two striped crash bars.
   box(black,0,.137*k,zz-1.427*k,1.9*k,.408*k,.183*k,null,1);
   band(0,.138*k,zz-1.523*k,1.703*k,.278*k,ry(PI),6);
   face(.455*k,zz+.817*k,.957*k,.633);
   sphere(black,-.888*k,.865*k,zz-.607*k,.122*k);
   rod(nickel,v(-.888*k,.883*k,zz-.618*k),v(-.967*k,1.111*k,zz-.653*k),.038*k);
   sphere(amber,-.967*k,1.111*k,zz-.653*k,.094*k,.10*k,.094*k,6);
   if(!L){
    box(black,0,-.33,1.338,1.627,.496,.454,null,1);
    band(0,-.33,1.569,1.457,.34,null,6);
    ring(nickel,0,-.324,1.602,.186,.058);
    disc(coal,0,-.329,1.612,.125,.152,rx(PI*.5));
    disc(teal,0,-.327,1.69,.051,.019,rx(PI*.5))
   }else{
    for(const s of [-1,1]){
     box(coal,s*.941,-.588,1.052,.286,1.446,.437,null,1);
     disc(nickel,s*.95,-.641,1.052,.257,.379,rz(PI*.5));
     disc(black,s*1.157,-.641,1.052,.131,.081,rz(PI*.5),8);
     rod(gold,v(.961*s,-.022,.739),v(.961*s,-.596,1.398),.13);
    }
    pivot(v(0,-.641,1.05),4);
    box(amber,0,-.737,1.379,2.82,.682,.452,null,1);
    band(0,-.684,1.617,2.451,.338,null,9);
    for(let i=-1;i<=1;i+=2){
     box(nickel,.94*i,-1.037,1.82,.434,.164,1.019,rx(.063),1);
     box(black,.94*i,-1.094,2.265,.444,.141,.274,rx(.063),1)
    }
    pivot()
   }
  }
  function cart(){
   // Keep the loading edge (+Z) flat. The deck ends at y=.35.
   box(coal,0,-.076,0,7.492,.516,5.32,null,1);
   box(amber,0,.199,0,7.419,.293,5.37,null,1);
   box(grey,0,.271,.08,6.427,.158,4.587);
   for(let i=-5;i<=5;i++)box(coal,i*.52,.352,.08,.039,.018,4.024);
   band(0,.356,2.433,6.825,.413,rx(-PI/2),12);
   band(0,.113,2.676,5.42,.222,null,10);
   box(gold,0,.94,-2.436,7.936,1.441,.412,null,1);
   box(coal,0,1.654,-2.42,7.996,.193,.526,null,1);
   band(0,1.765,-2.419,6.512,.319,rx(-PI/2),16);
   for(const s of [-1,1]){
    for(const f of [-1,1]){
     wheel(3.314*s,-.385,1.633*f,.609,.831,s);
     box(coal,s*3.704,1.003,f*2.338,.46,1.41,.572,null,1);
     disc(nickel,s*3.704,1.744,f*2.338,.127,.074,null,8);
     box(teal,s*3.695,.825,f*2.641,.214,.365,.048,null,1)
    }
    box(gold,s*3.63,.94,.065,.479,1.398,4.81,null,1);
    box(coal,s*3.63,1.629,.04,.553,.184,4.817,null,1);
    for(const z of [-1.97,0,1.97])box(amber,s*3.896,.95,z,.161,1.34,.247,null,1);
    band(s*3.883,1.127,.15,3.428,.42,ry(s*PI/2),7);
    band(s*3.633,1.738,0,3.854,.361,rx(-PI/2).multiply(rz(PI/2)),9);
    box(black,2.67*s,1.024,-2.616,.998,.56,.261,null,1);
    box(amber,2.67*s,1.046,-2.757,.771,.264,.082,null,1,6)
   }
  }
  function rotor(x,y,z,k,d,large){
   const R=rx(PI/2);
   // Annular duct with split guard rails, a concentric nacelle and
   // counter-rotating scimitar blades. Adjacent rotors reverse pitch.
   ring(coal,x,y,z,.91*k,.106*k,R);
   ring(nickel,x,y+.067*k,z,.886*k,.042*k,R);
   ring(gold,x,y-.11*k,z,.938*k,.064*k,R);
   disc(coal,x,y-.14*k,z,.286*k,.521*k,null,16);
   for(let j=0;j<4;j++){
    const a=j*PI/2;
    const px=x+.545*k*cos(a),pz=z+.545*k*sin(a);
    box(black,px,y-.115*k,pz,.72*k,.103*k,.101*k,ry(-a));
    box(j%2?teal:gold,x+.93*k*cos(a),y+.024*k,z+.93*k*sin(a),.19*k,.246*k,.245*k,ry(-a),1)
   }
   pivot(v(x,y,z),d);
   for(let j=0;j<5;j++){
    const a=j*tau/5,R=ry(-a+.248*d).multiply(rx(.271*d));
    box(grey,x+.525*k*cos(a),y+.038*k,z+.525*k*sin(a),.566*k,.052*k,.168*k,R,1,9);
    box(amber,x+.701*k*cos(a)-.054*d*k*sin(a),y+.044*k,z+.701*k*sin(a)+.054*d*k*cos(a),.105*k,.062*k,.166*k,R)
   }
   disc(gold,x,y+.124*k,z,.295*k,.128*k);
   disc(nickel,x,y+.204*k,z,.176*k,.062*k,null,8);
   box(black,x,y+.24*k,z,.077*k,.044*k,.25*k);
   pivot();
   if(large){
    for(let n=0;n<10;n++){
     const a=n*tau/10;
     box(n%3===0?teal:amber,x+.933*k*cos(a),y-.081*k,z+.933*k*sin(a),.284*k,.386*k,.172*k,ry(-a),1)
    }
    disc(grey,x,y-.387*k,z,.386*k,.443*k);
    disc(black,x,y-.636*k,z,.339*k,.109*k);
    ring(teal,x,y-.655*k,z,.26*k,.052*k,R)
   }
  }
  function drone(){
   box(coal,0,-.138,0,2.113,.908,2.374,null,2);
   box(gold,0,.183,-.117,2.35,1.172,2.692,null,2);
   face(.114,1.066,.924,.476);
   box(coal,0,.706,-.161,1.408,.149,1.57,null,1);
   for(let i=-2;i<=2;i++)box(i?grey:teal,i*.212,.798,-.188,.097,.047,1.11);
   for(const s of [-1,1]){
    for(const h of [-1,1]){
     const a=v(1.83*s,.237,h*1.829);
     rod(coal,v(.702*s,-.282,h*.729),a,.19);
     rod(amber,v(.78*s,-.27,h*.831),v(1.34*s,.009,h*1.397),.22);
     rod(grey,v(1.059*s,-.26,.524*h),v(1.314*s,-.887,.62*h),.098);
     rotor(a.x,a.y,a.z,1.078,s*h,false)
    }
    box(black,1.314*s,-.887,0,.262,.188,2.06,null,1);
    box(amber,.707*s,.051,-1.416,.47,.168,.095,null,1,6)
   }
   disc(nickel,0,-.576,.061,.342,.41);
   ring(amber,0,-.726,.056,.213,.058)
  }
  function flagship(){
   const R=rx(PI/2);
   box(black,0,-.38,0,8.36,2.04,5.84,null,2);
   box(gold,0,.616,-.14,7.22,2.625,6.63,null,2);
   box(amber,0,-.276,2.725,6.616,1.898,1.924,null,2);
   box(coal,0,1.761,-.92,5.552,.44,3.756,null,1);
   disc(grey,0,1.983,-.706,1.604,.197);
   disc(black,0,2.085,-.706,1.44,.166);
   ring(teal,0,2.178,-.706,1.117,.081,R);
   disc(amber,0,2.121,-.706,.873,.208,null,8);
   disc(nickel,0,2.232,-.706,.431,.086,null,8);
   face(.556,3.155,2.096,.424,false);
   box(black,0,-.84,3.31,5.949,.58,.684,null,1);
   band(0,-.761,3.672,4.786,.343,null,11);
   box(grey,0,.398,-3.44,4.312,1.272,.414,null,1);
   band(0,.65,-3.662,3.868,.503,ry(PI),11);
   for(const s of [-1,1]){
    // Radiator, search lamps and twin cable drums under the chassis.
    for(let i=0;i<7;i++)box(i===0?teal:grey,s*2.207,2.007,-2.42+.461*i,.789,.101,.198,ry(.145*s));
    box(coal,s*2.674,.48,2.998,.804,1.986,1.143,null,1);
    disc(nickel,s*2.674,.64,3.594,.355,.113,R);
    disc(pearl,s*2.674,.64,3.713,.235,.119,R,12,7);
    box(amber,s*2.681,-.107,3.63,.391,.231,.069,null,1,6);
    box(amber,s*3.513,.44,-.506,.88,2.009,4.072,null,1);
    disc(black,s*3.69,.55,0,1.056,.794,rz(PI/2));
    disc(nickel,s*4.11,.55,0,.823,.17,rz(PI/2));
    disc(coal,s*4.21,.55,0,.55,.124,rz(PI/2));
    box(grey,s*3.461,-.873,0,3.09,.657,1.227,null,1);
    for(let i=-1;i<=1;i+=2){
     rod(nickel,v(2.683*s,-.978,1.844*i),v(5*s,-1.459,.92*i),.155);
     disc(gold,5*s,-1.343,.612*i,.798,.314,R);
    }
    disc(black,s*5,-1.336,0,.671,.96,R);
    for(let j=-3;j<=3;j++)ring(nickel,s*5,-1.332,j*.135,.632,.058);
    box(coal,s*5,-2,0,.754,.262,.656,null,1);
    ring(gold,s*5,-2.167,0,.211,.077);
    for(let i=-1;i<=1;i+=2){
     // Telescopic wings overlap throughout the entire deployment.
     const z=2.502*i;
     box(black,3.795*s,.32,z,2.19,.784,1.227,null,1);
     box(gold,3.897*s,.695,z,1.81,.249,1.107,null,1);
     band(3.832*s,.835,z,1.652,.788,rx(-PI/2),4);
     extend=v(.68*s,.13,.095*i);
     for(const j of [-1,1])rod(nickel,v(3.38*s,.25,z+.32*j),v(5.96*s,.59,z+.32*j),.172);
     extend=v(1.326*s,.256,.167*i);
     rotor(5.248*s,.548,2.326*i,1.785,s*i,true);
     extend=zero;
    }
   }
  }
  if(kind==='cart')cart();
  else if(kind==='tug')tractor(1);
  else if(kind==='drone')drone();
  else if(kind==='loader')tractor(1.246);
  else if(kind==='crane')flagship();
  else throw Error('Unknown rig kind '+kind);
  const g=new T.BufferGeometry();
  for(const [name,buf,n] of [['position',coords,3],['normal',normals,3],['uv',uvs,2],['enamel',enamel,4],['mechanism',parts,4],['openingDelta',exts,3]]){
   g.setAttribute(name,new T.Float32BufferAttribute(buf,n))
  }
  g.setIndex(indices);
  g.computeBoundingSphere();
  g.boundingSphere.radius+=kind==='crane'?2:.49;
  return g
 }
 function make(kind,id=0){
  if(!models.has(kind))models.set(kind,hull(kind));
  const root=group(scene),u={};
  for(const name of ['seed','travel','clock','speed','alarm','ally','sleep','glow','open'])u[name]={value:0};
  const seed=Array.from(String(id)).reduce((i,ch)=>(i*37+ch.charCodeAt(0))%564,17)*.369;
  u.seed.value=seed;u.travel.value=seed;
  const mat=new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,side:T.DoubleSide});
  mesh(models.get(kind),mat,root);
  states.set(root,{kind,u,last:null});root.name='Rig '+kind+' '+id;
  return root
 }
 function animate(root,time,speed=0,mode='normal',amount=0){
  const data=states.get(root);
  if(!data)return;
  const {u,last,kind}=data,dt=last==null?0:clamp(time-last,0,.097);
  const air=kind==='drone'||kind==='crane';
  data.last=time;
  speed=clamp(speed);
  u.clock.value=time;u.speed.value=speed;
  u.ally.value=mode==='allied'?1:0;
  u.sleep.value=mode==='stunned'?1:0;
  u.alarm.value=mode==='alert'?1:0;
  u.open.value=clamp(amount);
  u.travel.value+=dt*(air?3.9+speed*6.08:speed*7.84)*(mode==='stunned'?.023:1)
 }
 return {make,animate}
})();


// Pooled, world-space VFX. The per-instance matrix serves as a compact
// sixteen-float particle record. Three render batches cover every effect.
const ShowFX=(()=>{
 const SPARK=0,FLASH=1,MOTE=2,WAVE=3,ARC=4,SMOKE=5,TRACK=6,CHIP=7,FOIL=8;
 const random=Math.random,between=(a,b)=>a+(b-a)*random();
 const now={value:0},lit={value:0};
 const shaderIn=`
  varying vec2 coord;
  varying vec3 tint;
  varying float fx,opacity,age,phase;
  uniform float fxTime,fxPower;
 `;
 const vertex=shaderIn+`
  mat2 turn(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
  void main(){
   vec4 origin=instanceMatrix[0],vel=instanceMatrix[1],life=instanceMatrix[2],rgb=instanceMatrix[3];
   float r=origin.w;
   fx=life.x;age=life.y;phase=life.z;opacity=life.w;tint=rgb.rgb;
   coord=position.xy;
   vec4 p=modelViewMatrix*vec4(origin.xyz,1.);
   if(fx<.5){
    vec3 v=(modelViewMatrix*vec4(vel.xyz,0.)).xyz;
    vec2 d=v.xy+vec2(.001,0.);
    float speed=length(d);
    d/=max(.0001,speed);
    float l=max(r*1.5,min(speed*.012,1.55));
    p.xy+=d*(coord.x-.5)*l+vec2(-d.y,d.x)*coord.y*r;
    p.z+=v.z*(coord.x-.5)*.004;
   }else if(fx<1.5){
    p.xy+=coord*r*vec2(1.78,.83);
   }else if(fx<2.5){
    p.xy+=coord*r;
    opacity*=.63+.37*sin(phase+fxTime*2.1);
   }else if(fx<4.5){
    p=modelViewMatrix*vec4(origin.xyz+vec3(coord.x,0.,coord.y)*r,1.);
   }else if(fx<5.5){
    p.xy+=turn(phase+.87*age)*coord*r*vec2(1.,.89);
   }else if(fx<6.5){
    vec2 xz=turn(phase)*vec2(coord.x*vel.w,coord.y*r);
    p=modelViewMatrix*vec4(origin.xyz+vec3(xz.x,0.,xz.y),1.);
   }else{
    // Tiny rigid chips and curling metallic streamers. The front and rear
    // faces catch the light at different angles during a tumble.
    vec3 z=position.xyz*vec3(vel.w,r,r*(fx>7.5?.054:.62));
    vec3 n=normal;
    float a=rgb.w, b=a*.757+phase;
    z.yz=turn(a)*z.yz; n.yz=turn(a)*n.yz;
    z.xy=turn(b)*z.xy; n.xy=turn(b)*n.xy;
    z.xz=turn(phase)*z.xz; n.xz=turn(phase)*n.xz;
    p=modelViewMatrix*vec4(origin.xyz+z,1.);
    float d=abs(dot(n,normalize(vec3(-.36,.85,.35))));
    tint*=.62+d*.52;
    tint+=vec3(pow(d,22.)*(fx>7.5?.96:.12));
    tint+=.15*fxPower*tint;
   }
   gl_Position=projectionMatrix*p;
  }`;
 const fragment=shaderIn+`
  float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
  float fog(vec2 p){
   vec2 q=floor(p), f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(hash(q),hash(q+vec2(1.,0.)),f.x),mix(hash(q+vec2(0.,1.)),hash(q+1.),f.x),f.y);
  }
  void main(){
   vec2 u=coord;
   float d2=dot(u,u),alpha=opacity;
   vec3 c=tint;
   if(fx<.5){
    float taper=.23+.77*smoothstep(-1.,.42,u.x);
    float heat=abs(u.y)/taper;
    float profile=1.-smoothstep(.81,1.,abs(u.x));
    alpha*=profile*taper*(1.-smoothstep(.1,.95,heat));
    c=mix(tint,vec3(1.,.99,.9),.82*(1.-smoothstep(.01,.36,heat))*taper);
   }else if(fx<1.5){
    float crossGlow=exp(-abs(u.y)*51.-abs(u.x)*3.)+.41*exp(-abs(u.x)*119.-abs(u.y)*4.);
    vec2 p=u*vec2(1.8,1.);
    float glow=exp(-6.*dot(p,p));
    c=mix(c,vec3(.99),pow(glow,5.));
    alpha*=(glow*.29+pow(glow,4.)+crossGlow)*(1.-smoothstep(.54,1.,d2));
   }else if(fx<2.5){
    alpha*=exp(-4.1*d2)*(1.-smoothstep(.52,1.,d2));
   }else if(fx<4.5){
    float r=sqrt(d2);
    float a=atan(u.y,u.x);
    float edge=max(.005,fwidth(r));
    if(fx<3.5){
     float r1=abs(r-.87);
     float pulse=1.-smoothstep(.004,.011+edge,r1);
     float ring=1.-smoothstep(.002,.013+edge,abs(r-.71));
     float band=smoothstep(-.48,.04,cos(a*13.+phase+age*4.));
     alpha*=pulse+.43*exp(-r1*28.)+ring*(.1+.5*band);
     c=mix(c,vec3(1.),.47*pulse);
    }else{
     float p=phase+age*8.;
     float k=sin(12.*a+p)*.072+cos(31.*a-p)*.031+sin(64.*a+p*2.)*.023;
     float delta=abs(r-.736-k);
     float thin=(1.-smoothstep(.002,.011+edge,delta));
     float mask=smoothstep(-.83,-.2,sin(5.*a-phase-age*3.2));
     alpha*=(thin+.48*exp(-delta*33.))*mask;
     c=mix(c,vec3(1.),thin*.77);
    }
   }else if(fx<5.5){
    if(d2>1.)discard;
    float f=fog(u*2.8+vec2(phase,age*1.4))+.32*fog(u*6.7+vec2(-age,phase));
    float edge=1.-smoothstep(.055,.96,d2+(f-.52)*.56);
    alpha*=edge*(.47+.49*f);
    c*=.73+.29*f;
   }else if(fx<6.5){
    alpha*=(1.-smoothstep(.33,.89,abs(u.y)))*(1.-smoothstep(.48,.99,abs(u.x)));
    alpha*=.54+.46*smoothstep(-.8,.36,sin(u.x*18.+u.y));
   }
   gl_FragColor=vec4(c,clamp(alpha,0.,1.));
  }`;
 const palette={
  gold:0xffb437,amber:0xff7215,hot:0xffeb9d,blue:0x28ccff,foam:0x83ffeb,
  cyan:0x45eeff,violet:0x987bff,rose:0xff438d,pink:0xff9eaa,green:0x79ffb1,
  white:0xfafaf5,sand:0xc69b70,ash:0xbbcdde,soot:0x241913
 };
 const swatches=[palette.gold,palette.cyan,palette.rose,palette.green,palette.hot,palette.violet,palette.white];
 const crumbs=[0xe8ac63,0xb7692c,0xfcd893,0x7d3f1a,0xc77f42,0x964b19];
 function batch(n,solid,additive){
  const mat=new T.ShaderMaterial({
   uniforms:{fxTime:now,fxPower:lit},vertexShader:vertex,fragmentShader:fragment,
   transparent:!solid,depthWrite:solid,depthTest:true,blending:additive?2:1,
   side:T.DoubleSide
  });
  mat.forceSinglePass=true;
  const geo=solid?new T.BoxGeometry(2,2,2):new T.PlaneGeometry(2,2);
  const m=new T.InstancedMesh(geo,mat,n);
  m.count=0;m.frustumCulled=false;m.renderOrder=solid?2:additive?12:10;m.raycast=()=>{};
  m.instanceMatrix.setUsage(35048);
  scene.add(m);
  const pool=Array.from({length:n},()=>({p:v(),speed:v()}));
  return {m,pool,used:0};
 }
 const light=batch(630,false,true),fume=batch(196,false,false),solids=batch(420,true,false);
 const groups=[light,fume,solids];
 const ws=v(),direction=v(),platePoint=v(),contact=v(),invPlate=q();
 let glimmer=0,bursts=0;
 function put(group,kind,pos,x,y,z,color,size,life,alpha=1){
  if(group.used>=group.pool.length)return;
  const b=group.pool[group.used++];
  b.kind=kind;b.p.copy(pos);b.speed.set(x,y,z);
  b.red=((color>>16)&255)/255;b.green=((color>>8)&255)/255;b.blue=(color&255)/255;
  b.alpha=alpha;b.r=size;b.w=size;b.ttl=life;b.elapsed=0;b.phase=random()*tau;b.pitch=0;b.spin=0;
  return b
 }
 function flash(pos,color,size,opacity=1){
  put(light,FLASH,pos,0,0,0,color,size,.126,opacity)
 }
 function plume(pos,x,y,z,color,r,duration,density){
  put(fume,SMOKE,pos,x,y,z,color,r,duration,density)
 }
 // Uniform spherical shells, not radial sprays sampled in screen pixels.
 function shell(i,n){
  const y=1.-2.*(i+.5)/n,r=sqrt(max(0,1-y*y)),a=i*2.399963;
  return direction.set(r*cos(a),y,r*sin(a))
 }
 function emit(type,pos,energy=1,dir=null){
  if(!pos||energy<=0)return;
  const amp=clamp(energy,.1,2),k=.58+.42*amp,late=lit.value;
  const nrm=ws;
  if(dir)nrm.copy(dir);else nrm.set(0,type==='rotor'?-1:1,0);
  if(nrm.lengthSq()<.000001)nrm.set(0,1,0);else nrm.normalize();
  const pickColor=()=>swatches[Math.floor(random()*swatches.length)];
  const x=nrm.x,y=nrm.y,z=nrm.z;
  switch(type){
   case 'sparks':{
    flash(pos,palette.gold,1.28*k,.82*k);
    const n=Math.ceil((10+7*late)*amp);
    for(let i=0;i<n;i++){
     const d=shell(i,n).addScaledVector(nrm,between(.19,1.29));
     d.y=abs(d.y)*.67+.33;
     d.normalize().multiplyScalar(between(21,119)*k);
     put(light,SPARK,pos,d.x,d.y,d.z,i%5===0?palette.hot:i%3===0?palette.amber:palette.gold,
         between(.039,.093)*k,between(.17,.41),1.05);
    }
    plume(pos,x*1.7,4,z*1.7,palette.ash,.75*k,.65,.24);
    break
   }
   case 'shock':{
    flash(pos,palette.foam,2.6*k,1.27);
    for(let i=0;i<3;i++){
     const wave=put(light,i===2?WAVE:ARC,pos,0,0,0,i===1?palette.blue:palette.foam,(i===1?2.35:4.6)*k,i===2?.56:.31,1.1);
     if(wave)wave.p.y+=.06+i*.017;
    }
    const n=Math.ceil(24*amp);
    for(let i=0;i<n;i++){
     const a=i*tau/n,s=between(20,63)*k;
     put(light,SPARK,pos,s*cos(a),between(4,64),s*sin(a),i%3?palette.cyan:palette.foam,.07,between(.14,.36),1.15);
    }
    break
   }
   case 'exhaust':{
    const s=between(6,12);
    plume(pos,s*x+between(-.97,.97),s*y+2,s*z+between(-.97,.97),palette.ash,between(.39,.79)*k,.68,.22*amp);
    if(late>.35){
     put(light,MOTE,pos,x*3,y*3,z*3,palette.cyan,.39*k,.12,.52);
     if(random()<.31*amp)put(light,SPARK,pos,s*x,s*y+between(2,11),s*z,palette.gold,.043,.20,.7)
    }
    break
   }
   case 'dust':
   case 'skid':{
    if(type==='skid'){
     const a=put(fume,TRACK,pos,0,0,0,palette.soot,.247*k,2.74,.39*amp);
     if(a){a.p.y=.043;a.phase=Math.atan2(z,x);a.w=.57*k}
    }
    plume(pos,x*4+between(-1,1),between(1.5,4),z*4+between(-1,1),palette.sand,between(.71,1.22)*k,.52,.21*amp);
    for(let i=0;i<2;i++){
     const s=between(7,19);
     put(light,MOTE,pos,x*s+between(-4,4),between(1,11),z*s+between(-4,4),palette.hot,between(.052,.088),between(.26,.62),.66*amp)
    }
    break
   }
   case 'rotor':{
    const n=2+Math.floor(amp*2);
    for(let i=0;i<n;i++){
     const a=between(0,tau),r=between(.75,2.3)*k;
     contact.set(pos.x+r*cos(a),pos.y-.19,pos.z+r*sin(a));
     const s=between(7,17);
     const b=put(light,MOTE,contact,s*x-10*sin(a),s*y+between(-2,2),s*z+10*cos(a),i%2?palette.foam:palette.hot,between(.047,.094)*k,between(.26,.53),.61*amp);
     if(b)b.spin=1;
     if(i===0)plume(contact,s*x-7*sin(a),s*y,s*z+7*cos(a),palette.ash,1.18*k,.457,.102*amp);
    }
    if(pos.y<10){
     const a=between(0,tau);
     contact.set(pos.x+cos(a)*1.72,.123,pos.z+sin(a)*1.72);
     plume(contact,13*cos(a)*k,2.73,13*sin(a)*k,palette.sand,1.84*k,.58,.14*amp)
    }
    break
   }
   case 'crumb':{
    const n=Math.ceil(12*amp);
    for(let i=0;i<n;i++){
     const a=between(0,tau),s=between(7,44)*k;
     const b=put(solids,CHIP,pos,s*cos(a)+x*16,between(13,62)*k,s*sin(a)+z*16,crumbs[i%crumbs.length],between(.027,.089),between(.7,1.93));
     if(b){b.w=b.r*between(1.,1.88);b.spin=between(-26,26)}
    }
    plume(pos,2*x,3,2*z,palette.sand,.84*k,.43,.27);
    break
   }
   case 'confetti':{
    const n=Math.ceil((40+late*31)*amp);
    for(let i=0;i<n;i++){
     const s=between(16,93)*k,a=between(0,tau);
     const b=put(solids,FOIL,pos,s*cos(a)+x*63,between(84,190)*k+y*24,s*sin(a)+z*63,pickColor(),between(.053,.126),between(2.25,4.1));
     if(b){b.w=b.r*between(1.4,3.52);b.spin=between(-26,26)}
    }
    flash(pos,palette.gold,1.76*k,.92);
    break
   }
   case 'fireworks':{
    const hue=swatches[++bursts%swatches.length],hue2=swatches[(bursts+2)%swatches.length];
    const n=Math.ceil((64+late*41)*amp);
    flash(pos,hue,4.7*k,1.67);
    for(let i=0;i<n;i++){
     const d=shell(i,n).multiplyScalar((i%3?52.:32.)*between(.84,1.18)*k);
     put(light,SPARK,pos,d.x*1.39,d.y*1.13+114,d.z*1.39,i%3?hue:hue2,between(.064,.121),between(.39,.78),1.32);
    }
    for(let i=0;i<3;i++)plume(pos,between(-7,7),between(1,6),between(-7,7),palette.ash,between(.96,2.37),.9,.19);
    break
   }
  }
 }


 // Resolve the deck and the actual tilted porcelain surface in world space.
 // A particle below the bowl lip will not suddenly jump up onto it.
 const nv=v(),baseN=v(0,1,0),dv=v(),arm=v(),pvel=v();
 function contactPlane(b,last){
  const p=b.p;
  let depth=.016+.52*b.r-p.y, onPlate=false;
  nv.copy(baseN);
  if(p.y<plate.position.y+7.7){
   platePoint.copy(p).sub(plate.position).applyQuaternion(invPlate);
   const d2=platePoint.x*platePoint.x+platePoint.z*platePoint.z;
   if(d2<169){
    const rad=sqrt(d2),surface=floorY(rad),under=surface+.48*b.r-platePoint.y;
    if(under>0.){
     const before=dv.copy(last).sub(plate.position).applyQuaternion(invPlate);
     if(before.y>floorY(Math.hypot(before.x,before.z))-.056){
      const slope=.584*pow(clamp((rad-6.36)/6.64),.73)/max(.04,rad);
      nv.set(-platePoint.x*slope,1,-platePoint.z*slope).normalize().applyQuaternion(plate.quaternion);
      depth=under;
      onPlate=true;
     }
    }
   }
  }
  if(depth<=0)return;
  p.addScaledVector(nv,depth);
  const body=plate.userData.body;
  if(onPlate&&body){
   arm.copy(p).sub(plate.position);
   pvel.crossVectors(body.angularVelocity,arm).add(body.velocity)
  }else pvel.set(0,0,0);
  const speed=b.speed.sub(pvel);
  const vn=speed.dot(nv);
  if(vn<0){
   const spark=b.kind===SPARK;
   const bounce=spark?.372:b.kind===FOIL?.119:.296;
   speed.addScaledVector(nv,-vn).multiplyScalar(spark?.81:.61);
   if(vn< -9)speed.addScaledVector(nv,-bounce*vn);
   b.spin*=.74;
   if(b.kind===FOIL&&speed.lengthSq()<12)b.pitch=Math.round(b.pitch/PI)*PI;
   if(spark&&vn> -18)b.ttl=min(b.ttl,b.elapsed+.045)
  }
  speed.add(pvel)
 }
 const last=v();
 function integrate(b,dt){
  const k=b.kind,p=b.p,w=b.speed;
  if(k===WAVE||k===ARC||k===TRACK||k===FLASH)return;
  if(k===SMOKE||k===MOTE){
   const drift=1.7+lit.value*2.43;
   const drag=k===SMOKE?1.59:b.spin?.41:.72;
   if(b.spin){
    const a=dt*2.14;
    const dx=w.x;
    w.x-=a*w.z;w.z+=a*dx
   }
   w.multiplyScalar(exp(-dt*drag));
   w.x+=sin(b.phase+now.value*1.82+p.z*.64)*drift*dt;
   w.y+=dt*(k===SMOKE?6.2:1.87*cos(b.phase+now.value));
   p.addScaledVector(w,dt);
   if(p.y<.05){p.y=.05;w.y=abs(w.y)*.124}
   return
  }
  // Analytical drag and short substeps keep high-speed chips from clipping
  // through the table. Foil turns broadside after its initial launch.
  const n=max(1,Math.ceil(dt*100)),h=dt/n;
  for(let j=0;j<n;j++){
   last.copy(p);
   const flutter=sin(b.pitch+b.phase);
   let drag=.004;
   if(k===FOIL){
    drag=w.y>0?.017:.27+.18*flutter;
    if(w.y<0){
     w.x+=h*202*flutter;
     w.z+=h*126*cos(b.pitch);
    }
   }else if(k===SPARK)drag=.012;
   w.y-=981*h;
   w.multiplyScalar(1/(1+drag*h*w.length()));
   p.addScaledVector(w,h);
   b.pitch+=b.spin*h;
   contactPlane(b,last);
   if(abs(p.x)>21.71||p.z>14.79||p.z< -18.23||p.y>16.1){
    if(p.y>16.1){w.y=-.26*abs(w.y);p.y=16.1}
    if(abs(p.x)>21.71){w.x*=-.46;p.x=clamp(p.x,-21.7,21.7)}
    if(p.z>14.79||p.z< -18.23){w.z*=-.46;p.z=clamp(p.z,-18.21,14.77)}
   }
  }
 }
 function populate(batch,dt){
  const arr=batch.m.instanceMatrix.array;
  let i=0;
  while(i<batch.used){
   const b=batch.pool[i],k=b.kind;
   b.elapsed+=dt;
   if(b.elapsed>=b.ttl){
    batch.pool[i]=batch.pool[--batch.used];batch.pool[batch.used]=b;continue
   }
   integrate(b,dt);
   const f=b.elapsed/b.ttl,fade=1.-f;
   let r=b.r,w=b.w,alpha=b.alpha;
   if(k===FOIL||k===CHIP){const shrink=min(1,fade*6);w*=shrink;r*=shrink}
   else if(k===FLASH)alpha*=fade*fade;
   else if(k===WAVE||k===ARC){r*=.17+.83*(1-fade*fade*fade);alpha*=fade*fade}
   else if(k===MOTE){alpha*=min(1.,fade*2.4);r*=.64+.36*fade}
   else if(k===TRACK){alpha*=min(1,fade*1.87)}
   else if(k===SMOKE){r*=.37+f;alpha*=min(1,f*11)*fade*fade}
   else if(k===SPARK){r*=.36+.64*fade;alpha*=min(1,fade*2.3)}
   const n=16*i;
   arr[n]=b.p.x;arr[n+1]=b.p.y;arr[n+2]=b.p.z;arr[n+3]=r;
   arr[n+4]=b.speed.x;arr[n+5]=b.speed.y;arr[n+6]=b.speed.z;arr[n+7]=w;
   arr[n+8]=k;arr[n+9]=f;arr[n+10]=b.phase;arr[n+11]=alpha;
   arr[n+12]=b.red;arr[n+13]=b.green;arr[n+14]=b.blue;arr[n+15]=b.pitch;
   i++
  }
  const m=batch.m;
  m.count=batch.used;m.visible=batch.used>0;
  if(m.visible){
   m.instanceMatrix.clearUpdateRanges();
   m.instanceMatrix.addUpdateRange(0,batch.used*16);
   m.instanceMatrix.needsUpdate=true
  }
 }
 function update(dtSeconds,timeSeconds,intensity=0){
  const dt=clamp(dtSeconds,0,.086);
  now.value=timeSeconds;lit.value=clamp(intensity);
  invPlate.copy(plate.quaternion).invert();
  // Sunlit motes and pulse glints increase with heist intensity.
  // Their low alpha lets the meal remain the visual focus.
  glimmer+=dt*(1.+29*lit.value)*lit.value;
  while(glimmer>=1){
   glimmer-=1;
   contact.set(between(-20.,20.),between(2.6,15.),between(-17.,11.));
   const hue=random()<.44?palette.foam:palette.hot;
   put(light,MOTE,contact,between(-.68,.68),between(-1.7,.46),between(-1.5,1.5),hue,between(.05,.13),
      between(1.76,3.62),.41*lit.value)
  }
  for(const p of groups)populate(p,dt)
 }
 function reset(){
  for(const p of groups){p.m.count=0;p.used=0;p.m.visible=false}
  glimmer=bursts=0;lit.value=0;now.value=0
 }
 reset();
 return {emit,update,reset}
})();


// Miniatures use the same rigid-body world and the same spring grip as the food.
// Motor limits are kg cm/s². The winch has a finite line speed and torque.
const stages=HeistPlan.chapters;
let real=0,ally=null,selectedTool='',anchor=null,anchorEnd=0,slow=false,score=0;
let allyWait=0,shieldWait=0,cranePull=0,alarm=0,freezes=0;
let captured=0,knockouts=0,spilledBefore=0,lastAir=-10,liftTime=0;
let lastTrick=-10;
const effects=[],buried=new Map();
const sqDist=(p,a)=>sq(p.x-a.x)+sq(p.z-a.z);
const objectPt=b=>vector(b.position);
const upV=v(0,1,0),defaultW=v(0,-1,0);
function normUp(b){const q=b.quaternion;return 1-2*(q.x*q.x+q.z*q.z)}
function tangent(b){return Math.atan2(2*(b.quaternion.x*b.quaternion.z+b.quaternion.w*b.quaternion.y),1-2*(b.quaternion.x**2+b.quaternion.y**2))}
const rigSpecs={
 tug:['Тягач',.049,3.08,2.4,3.5],loader:['Навантажувач',.116,3.9,3,4.48],
 cart:['Візок',.083,8,2,5.4],drone:['Дрон',.043,4.85,1.96,4.84],crane:['Кран',.81,15.5,4,7.7]
};
function createMachines(){
 for(const [i,[when,kind,x,z]] of HeistPlan.entrances.entries()){
  const [title,mass,w,h,d]=rigSpecs[kind],m=RigArt.make(kind,i);
  const fly=kind==='crane'||kind==='drone',boss=kind==='crane';
  const b=new T.Body({mass,material:mat(fly?.41:.115,.245),linearDamping:.177,angularDamping:.63,allowSleep:true,sleepTimeLimit:.6,sleepSpeedLimit:.58});
  const cuboid=(x,y,z,dx,dy,dz)=>b.addShape(new T.Box(cv(dx*.5,dy*.5,dz*.5)),cv(x,y,z));
  if(kind==='cart'){
   cuboid(0,-.315,0,7.96,1.329,5.36);
   for(const side of [-1,1])cuboid(3.84*side,.966,0,.279,1.42,5.4);
   cuboid(0,.988,-2.51,7.72,1.395,.25)
  }else if(kind==='loader'){
   cuboid(0,0,0,w,h,d);cuboid(0,-1,2.65,3.66,.456,1.37)
  }else cuboid(0,0,0,w,h,d);
  const points=[];
  for(let j=0;j<b.shapes.length;j++)for(const p of b.shapes[j].convexPolyhedronRepresentation.vertices)points.push(vector(p).add(b.shapeOffsets[j]));
  if(kind==='cart'&&typeof box==='function'){
   // Portal crane with a central drum and open loading edge.
   for(const s of [-1,1]){
    box(m,iron,s*3.58,3.12,0,.218,3.8,.26);
    box(m,brass,s*3.58,3.18,0,.277,.72,.344,true)
   }
   box(m,brass,0,5.13,0,7.45,.304,.415,true);
   box(m,iron,0,4.91,0,1.19,.63,.74,true);
   box(m,lampRed,0,4.62,.37,.579,.138,.117,true)
  }
  const unit={m,b,kind,title,id:i,when,x,z,w,h,d,fly,boss,active:false};
  Object.assign(m.userData,{body:b,unit,key:'robot',r:w*.5,points});
  b.actor=m;m.visible=false;
  crew.push(unit);
 }
}
function deploy(r,first=false){
 const {b,m,x,z,kind}=r;
 const initial=first?r.h/2+.035:r.boss?13.65:r.fly?10.45:5.32;
 b.position.set(x,initial,z);
 b.quaternion.setFromEuler(0,r.kind==='cart'?PI/2:Math.atan2(-x,3-z),0,'YXZ');
 b.velocity.set(0,0,0);b.angularVelocity.setZero();b.torque.setZero();b.force.setZero();
 b.aabbNeedsUpdate=true;b.wakeUp();kitchen.addBody(b);
 m.visible=true;m.position.copy(b.position);m.quaternion.copy(b.quaternion);
 Object.assign(r,{released:-90,hack:0,active:true,stun:0,wait:first?0:1.3,phase:'seek',ally:false,flashes:0,until:0,
  rolled:0,tired:0,slip:0,turn:1,age:0,open:0,drag:false,cargo:null,lift:0,push:0,arrived:t,patrol:0});
 if(!first){r.flashes=1;ShowFX.emit('shock',objectPt(b),1.1);sfx('wake')}
}
function beginRound(){
 for(const r of crew){
  if(r.b.world)kitchen.removeBody(r.b);
  r.unload=0;r.belt=null;r.nextSearch=0;r.active=false;r.m.visible=false
 }
 for(const l of ropes)removeCable(l);
 ropes.length=0;
 for(const b of foodBodies){b.bailed=-100;b.protected=-1;b.disputed=-1}
 stash.clear();buried.clear();
 ally=anchor=null;selectedTool='';effects.length=0;ShowFX.reset();
 real=score=saves=stolen=returned=captured=knockouts=progress=t=0;
 liftTime=cranePull=allyWait=shieldWait=anchorEnd=0;
 alarm=chapter=freezes=rumble=lastImpact=spilledBefore=0;
 started=fast=ended=paused=photo=slow=false;
 deploy(crew[0],true);
 attachLine(crew[0],objects[10],'loot');
}
function emitScore(p,text,color='#ffdf71'){
 effects.push({p:vector(p),text,color,at:t});
 if(effects.length>7)effects.shift()
}
function addPoints(body,number,msg){
 score+=number;
 emitScore(body.position,msg+' +'+number,'#a3ffdc');sfx('serve');
}
function endOf(b,arm){
 return vector(b.pointToWorldFrame(arm))
}
function links(r){return ropes.filter(l=>l.r===r&&!l.cut)}
function attachLine(r,b,type,side=0){
 const mouth=type==='scoop'?cv(0,4.72,0):type==='airlift'?cv(0,-1.71,.22):type==='lift'?cv(side*7,-1.67,.8):cv(0,r.fly?-.85:.18,r.fly?0:r.d*.45);
 const load=type==='scoop'?cv(0,0,0):type==='lift'?cv(side*8,1.05,-.7):cv(0,Math.min(.74,b.actor.userData.r*.47),0);
 const a=endOf(r.b,mouth),d=endOf(b,load);
 const line={r,b,type,mouth,load,side,dist:a.distanceTo(d),age:0,life:0,loadN:0,cut:false,draw:null,taut:0,pin:0,stuck:0,best:b.position.x};
 makeCable(line);ropes.push(line);
 r.phase='haul';r.age=0;r.cargo=b;r.lift=0;
 b.wakeUp();
 if(started){sfx('clink');ShowFX.emit('shock',d,.61)}
}
function loose(l,reason=''){
 if(l.cut)return;
 l.cut=true;
 const r=l.r,p=endOf(l.b,l.load);
 removeCable(l);
 if(l.type==='scoop'&&stash.has(l.b)&&!r.drag){r.belt=l.b;r.unload=1.53}
 if(!links(r).length){
  if(r.boss&&l.type==='lift'&&reason)takeCrane(r);
  r.phase='seek';r.wait=r.boss?12:r.ally?1.65:r.fly?4.6:5.67;
  r.cargo=null;r.age=0;r.lift=0;r.turn=-r.turn;
 }
 if(reason){
  ShowFX.emit('sparks',p,1.13);ShowFX.emit('shock',p,.79);
  const deliberate=grip?.b===l.b||grip?.b===r.b||l.b.disputed>t||t-r.released<1.45||
   ['Гак знято!','Виделка!','Перехоплено!','Візок спинено!'].includes(reason)||lasso?.l===l||t-justBumped<.95||
   anchor?.b===l.b||reason==='Трос затиснуто!'&&tin.userData.body.bailed>=0||reason==='Зіткнення!'&&t-lastGrab<1.4;
  if((!r.ally||r.boss)&&deliberate){
   saves++;intercept();r.stun=max(r.stun,r.boss?0:2.36);
   l.b.protected=t+6.1;cameraHit(.075);
   addPoints(l.b,r.boss?300:100,reason);
   if(t-lastTrick>2.2){freezes=.108;lastTrick=t}
  }else sfx('clink')
 }
}
function cutUnit(r,message=''){
 for(const l of links(r))loose(l,message);
}
function towTo(b,auto=false){
 if(!ally||allyWait>0)return;
 if(!auto)b.bailed=t;cutUnit(ally);attachLine(ally,b,'rescue');
 allyWait=7.8;selectedTool='';
 toastMsg('Буксир витягує вантаж!',1.6)
}
function rescueAI(r){
 if(r.phase==='haul')return;
 if(r.wait<=0&&stash.size>=5&&allyWait<=0){
   const item=[...stash].find(b=>grip?.b!==b);
   if(item&&t>(r.autoAfter||0)){towTo(item,true);r.autoAfter=t+23}
 }
}
function convert(r,assisted=false){
 if(r===ally||r.boss||r.kind==='cart')return;
 cutUnit(r);if(ally){cutUnit(ally);ally.ally=false;ally.wait=6;ally.stun=3.1}
 ally=r;captured++;r.ally=true;r.stun=0;r.wait=1;r.phase='seek';r.rolled=0;allyWait=0;
 ShowFX.emit('confetti',objectPt(r.b),1.12);ShowFX.emit('shock',objectPt(r.b),1.51);
 r.autoAfter=t+9;
 if(!assisted){intercept();addPoints(r.b,180,'Свій!')}
 toastMsg('Тепер він твій. Натисни «Буксир» і вибери вантаж.',4)
}
function grabEvent(b){
 const unit=b.actor.userData.unit;
 if(unit){
   unit.drag=true;
   if(unit.kind==='drone'){cutUnit(unit,'Перехоплено!');unit.stun=0;toastMsg('Веди дрон над їжею. Потік від гвинтів здуває легкі шматочки.',3.4)}
   if(unit.kind==='cart'){cutUnit(unit,'Візок спинено!');unit.unload=0;unit.belt=null}
  if(unit.kind==='cart')toastMsg('Нахили візок, щоб висипати здобич.',2);
   if(!ally&&!unit.fly&&unit.kind!=='cart')toastMsg('Перенеси тягач на тарілку — він стане твоїм.',3);
 }
 if(anchor?.b===b){anchor=null;anchorEnd=0}
 if(stash.has(b))toastMsg('Витягни здобич за червону межу!',2);
 if(b===handle.userData.body&&ropes.length)toastMsg('Проведи виделкою поперек троса.',2.5)
}
function releaseEvent(b){
 const u=b.actor.userData.unit;
 if(u){
  u.drag=false;u.released=t;
  if(u.kind==='cart'){
   for(const food of stash)if(sqDist(b.position,food.position)<19)food.bailed=t;
   u.stun=2.4;u.wait=2.6}
  if(!u.ally&&u.kind!=='cart'){u.stun=3.85;cutUnit(u,'Перехоплено!')}
 }else{
  b.bailed=t;
  if(ropes.some(l=>!l.cut&&l.b===b&&!l.r.ally))b.disputed=t+1.35
 }
}
function cameraHit(str){camShake=max(camShake,str);rumble=max(rumble,str*4)}
function takeCrane(r){
 r.hack=17;r.ally=true;r.runToPlate=false;r.pickup=null;
 HeistSound.hit('upgrade');ShowFX.emit('confetti',objectPt(r.b),1.6);
 toastMsg('Твій кран! Він забере їжу з червоної смуги. Клік по крану — вибір вантажу.',4);
}
// A freed cable can be clipped directly onto a second vehicle. It then
// transmits a limited, equal and opposite force between the two motors.
function hitch(r,u){
 if(!u||!r.active||u===r||u.ally||r.ally||u.boss||r.boss||ended||r.cargo)return;
 cutUnit(u,'Перехоплено!');attachLine(r,u.b,'hitch');
 u.stun=max(u.stun,3.76);r.stun=0;
 cameraHit(.12);HeistSound.hit('shock');
 emitScore(u.b.position,'Вічний двигун!','#ffdf6c')
}
function craneTap(){
 if(crew[7].hack>0){
  selectedTool=selectedTool==='airlift'?'':'airlift';
  if(selectedTool)toastMsg('Клацни на шматочку для повітряної доставки.',2)
 }else toastMsg('Зірви червоні гаки з боків тарілки.',2)
}
function operateCrane(r,dt){
 r.hack=max(0,r.hack-dt);
 if(r.hack===0){
  cutUnit(r);r.wait=3.35;r.ally=false;r.pickup=null;
  if(selectedTool==='airlift')selectedTool='';
  return
 }
 const p=r.b.position;
 if(!r.cargo&&r.wait<11.7){
  const eligible=b=>b!==grip?.b&&b!==anchor?.b;
  const parcel=r.pickup||[...stash].find(eligible)||foodBodies.filter(eligible).sort((a,b)=>b.position.x-a.position.x)[0];
  if(parcel&&eligible(parcel)&&(r.pickup||parcel.position.x>7)){
   r.pickup=null;parcel.bailed=t;r.runToPlate=false;
   for(const l of ropes)if(l.b===parcel&&!l.cut)loose(l);
   attachLine(r,parcel,'airlift')
  }
 }
 const cargo=r.cargo;
 let x=6,z=-9;
 if(cargo){
  const c=cargo.position;
  if(c.y>5.8||r.age>2.8)r.runToPlate=true;
  x=r.runToPlate?platter.position.x:c.x;z=r.runToPlate?platter.position.z:c.z;
  if(r.age>9.2||grip?.b===cargo||r.runToPlate&&sqDist(c,platter.position)<32){
   cutUnit(r);r.wait=12.64;ShowFX.emit('shock',objectPt(cargo),.86)
  }
 }
 drive(r,x,z,13.48,dt)
}
function pickLoot(r){
 let best=null,low=Infinity;
 for(const b of foodBodies){
  if(stash.has(b)||b===grip?.b||b.protected>t||anchor?.b===b)continue;
  const bound=ropes.filter(l=>!l.cut&&l.b===b).length;
  if(bound&&(!r.partner||bound>=2))continue;
  const a=b.position;
  const price=Math.sqrt(sqDist(r.b.position,a))*.42-a.x*.26+rnd()*4.67+(!r.fly?a.y*.84:-a.y*.65)+(byKind(b,'bread')?(r.kind==='tug'?2:-3):0)-bound*7;
  if(price<low){low=price;best=b}
 }
 return best
}
function jammed(l,a,b){
 const p=tin.position;
 const dx=b.x-a.x,dz=b.z-a.z;
 const s=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz+.001));
 return sq(a.x+s*dx-p.x)+sq(a.z+s*dz-p.z)<12.7&&abs(p.y-(a.y+(b.y-a.y)*s))<3.45&&s>.027&&s<.97
}
function tension(l,dt){
 const r=l.r,b=l.b;
 l.age+=dt;
 const a=endOf(r.b,l.mouth),c=endOf(b,l.load);
 const d=a.clone().sub(c),dist=d.length();d.multiplyScalar(1/max(.001,dist));
 const relative=vector(r.b.velocity).sub(b.velocity).dot(d);
 const isCrane=l.type==='lift',friendly=l.type==='rescue'||l.type==='airlift';
 const scooping=l.type==='scoop';
 const v0=scooping?6.3:chapter===0&&!firstSave?2.05:isCrane?1.63:friendly?10.7:r.fly?7.7:r.kind==='loader'?5.74:5.2;
 const limit=scooping?56:isCrane?461:friendly?61:r.fly?51:r.kind==='loader'?62:chapter<1?23:37;
 const capacity=limit*(1-.66*r.slip);
 if(scooping){
  const height=r.phase==='transfer'?4.45-b.actor.userData.r:1.32;
  l.dist+=clamp(height-l.dist,-v0*dt,dt*4.3);
 }else if(l.loadN<.999)l.dist=max(l.type==='airlift'?4.6:isCrane?1.7:r.fly?2.33:1.81,l.dist-dt*v0);
 const stretch=max(0,dist-l.dist);
 let raw=stretch>0?max(0,stretch*(isCrane?162:scooping?43:28)+relative*(scooping?1.22:.52)):0;
 const load=min(raw,capacity);
 l.loadN=load/max(1,limit);l.taut+=dt;
 if(load>.1){
  const f=d.clone().multiplyScalar(load);
  b.applyForce(rigid(f),rigid(c.sub(b.position)));r.b.applyForce(rigid(f.multiplyScalar(-1)),rigid(a.clone().sub(r.b.position)));
 }
 if(isCrane||l.type==='airlift')return;
 if(l.type==='hitch'){
  if(dist<4.35||l.age>4.12||r.drag||b===grip?.b){
   loose(l);r.stun=2.49;b.actor.userData.unit.stun=2.19;
   ShowFX.emit('sparks',a,.73);ShowFX.emit('shock',c.add(b.position),.85)
  }
  return
 }
 if(!friendly&&grip?.b===b&&grip.moved&&grip.source.distanceTo(b.position)>1.33){
  loose(l,'Перехоплено!');return
 }
 const isHeld=b===grip?.b||b.disputed>t||r.b===grip?.b||b===anchor?.b;
 if(!friendly){
  const obstructed=jammed(l,a,endOf(b,l.load));
  l.pin=obstructed?l.pin+dt:max(0,l.pin-dt*1.7);
  if(obstructed)r.b.velocity.scale(1-dt*4,r.b.velocity);
  if(l.pin>.96){loose(l,'Трос затиснуто!');return}
  const heavy=normUp(r.b)<.27;
  if(heavy||r.drag&&r.b.position.y>3.36&&!r.fly||isHeld&&stretch>1.08||stretch>4.46&&l.age>1.17){
   loose(l,'Трос зірвано!');return
  }
  if(scooping){
   if((r.phase==='haul'&&l.age>7.6)||(r.phase==='transfer'&&l.age>14)){
    loose(l);r.wait=1.66
   }
   return
  }
  if(b.position.x>l.best+.72){l.best=b.position.x;l.stuck=0}else l.stuck+=dt;
  if(l.stuck>6.6||l.age>17.5){
   if(l.loadN>.61||r.slip>.18)loose(l,'Забуксував!');else loose(l);
   r.wait=2.26;return
  }
 }else if(foodOnPlate.has(b)&&l.age>1.34||l.age>9.51)loose(l)
}
function drive(r,x,z,h,dt){
 const b=r.b,p=b.position,w=b.velocity;
 const dx=x-p.x,dz=z-p.z,L=Math.hypot(dx,dz);
 const boss=r.boss,cart=r.kind==='cart';
 const speed=chapter===0&&!firstSave?2.38:boss?4.8:r.fly?8.6:cart?4.28:r.kind==='loader'?5.4:6.17;
 const fac=min(speed,L*2.6)/max(.001,L);
 const slip=1-.79*r.slip;
 const cap=(boss?1114:r.fly?868:cart?493:831)*slip;
 const mapForce=(d,u)=>clamp((fac*d-u)*(r.fly?38:r.kind==="loader"?104:119),-cap,cap)*b.mass;
 if(r.fly){
  b.force.y+=b.mass*(gravity+clamp((h-p.y)*(boss?980:104)-w.y*(boss?38:16),-525,boss?1750:742));
 }else if(p.y>6)return;
 b.force.x+=mapForce(dx,w.x);b.force.z+=mapForce(dz,w.z);
 // Tracked drive and yaw steering. Ground units must regain traction
 // before they can right themselves after being overturned.
 const yaw=r.fly?.14*sin(t+r.id):cart?PI/2:Math.atan2(dx,dz)+(r.phase==='haul'?PI:0);
 const angle=Math.atan2(sin(yaw-tangent(b)),cos(yaw-tangent(b)));
 b.angularVelocity.y+=clamp(angle*5.4-b.angularVelocity.y,-4.4,4.4)*dt*9;
 const n=v(0,1,0).applyQuaternion(b.quaternion);
 const k=cart?11:r.fly?18:12;
 const axisX=n.y<-.55?1:-n.z;
 b.angularVelocity.x+=(axisX*k-b.angularVelocity.x)*dt*k*.65;
 b.angularVelocity.z+=(n.x*k-b.angularVelocity.z)*dt*k*.65;
 if(!r.fly&&L>1.25&&Math.hypot(w.x,w.z)<.76){
  r.tired+=dt;
  if(r.tired>1.56&&r.kind!=='cart'){
   r.turn=-r.turn;r.tired=0;r.patrol=1.3
  }
 }else r.tired=max(0,r.tired-dt*.46)
}

 // Winch up, lower under tension, drive loaded, then let the belt carry
 // the goods through the open front. All loads remain ordinary bodies.
 function runCart(r,dt,tipped){
  const b=r.b,p=b.position;
  if(tipped){drive(r,p.x,p.z,0,dt);return}
  if(r.cargo){
   const u=r.cargo,pos=u.position;
   const near=sqDist(p,pos)<3.65;
   if(r.phase==='haul'&&near&&pos.y>p.y+1.52){
    r.phase='transfer';r.landedAt=t;r.belt=u
   }
   if(r.phase==='transfer'){
    const loaded=t-r.landedAt>.43;
    drive(r,loaded?17.58:p.x,p.z,0,dt);
    if(loaded&&near&&(pos.x>15.07||p.x>12.9&&t-r.landedAt>1.83)){
     cutUnit(r);r.unload=1.66;r.wait=2.08
    }
   }else drive(r,p.x,p.z,0,dt);
   return
  }
  if(r.unload>0){
   r.unload-=dt;
   drive(r,max(10,p.x-2),p.z,0,dt);
   const u=r.belt;
   if(u&&grip?.b!==u&&sqDist(u.position,p)<16&&u.position.y>p.y&&u.position.y<p.y+3.46){
    const force=u.mass*clamp((13.9-u.velocity.x)*133,0,960);
    u.applyForce(cv(force,0,0));b.applyForce(cv(-force,0,0))
   }
   return
  }
  if(r.wait>0){drive(r,p.x,p.z,0,dt);return}
  const dest=9.71,z=p.x>13.9?-10.76:-4.28+5.54*sin((t-r.arrived)*.56-3.24);
  drive(r,dest,z,0,dt);
  if(p.x>14.26||t<r.nextSearch)return;
  r.nextSearch=t+.32;
  let target=null,best=13.55**2;
  for(const food of foodBodies){
   if(byKind(food,'bread')||stash.has(food)||food===grip?.b||food===anchor?.b||food.protected>t||food.position.x>13.7)continue;
   if(ropes.some(l=>!l.cut&&l.b===food))continue;
   const dist=sqDist(p,food.position);
   if(dist<best){best=dist;target=food}
  }
  if(target){attachLine(r,target,'scoop');r.belt=null}
 }
function motor(r,dt){
 const b=r.b,p=b.position,kind=r.kind;
 r.age+=dt;r.wait=max(0,r.wait-dt);r.stun=max(0,r.stun-dt);r.patrol=max(0,r.patrol-dt);
 if(r.drag||b===grip?.b)return;
 const tipped=normUp(b)<.46;
 if(tipped&&!r.ally&&!r.boss&&r.stun<=0&&r.rolled<=0){
   r.rolled=5.45;r.stun=4.14;cutUnit(r,'Догори дриґом!');knockouts++;
   emitScore(p,'Перекинувся!','#ffca58')
 }
 r.rolled=max(0,r.rolled-dt);
 if(r.stun>0)return;
  b.wakeUp();
 if(!r.fly&&kind!=='cart'&&!r.ally){
   if(touched(b,platter)&&p.y>1&&Math.hypot(p.x-plate.position.x,p.z-plate.position.z)<11.8&&t-r.released<10){
    convert(r);return
   }
   if(normUp(b)>.53&&(touched(b,cap.userData.body)&&cap.position.y>p.y+.6||touched(b,tin.userData.body)&&tin.position.y>p.y+1)){
    r.stun=2.67;cutUnit(r,'Заблоковано!');return
   }
 }
 if(!r.ally&&r.cargo?.actor?.userData.unit){
  drive(r,17.1,-6*r.turn,r.fly?7:0,dt);return
 }
 if(kind==='cart'){runCart(r,dt,tipped);return}
 if(r.ally&&!r.boss){
  rescueAI(r);drive(r,-9.4,5.5,r.fly?7:0,dt);return
 }
 if(r.boss&&r.hack>0){operateCrane(r,dt);return}
 if(r.boss){
  const tx=platter.position.x,tz=platter.position.z;
  drive(r,tx,tz-1.7,14.04,dt);
  r.open=clamp((t-r.arrived)/5);
  if(!ended&&!links(r).length&&r.wait<=0&&Math.hypot(p.x-tx,p.z-tz)<6.15&&p.y>8.6){
   attachLine(r,platter,'lift',-1);attachLine(r,platter,'lift',1);
   toastMsg('Хапай червоні гаки або обважни тарілку!',3)
  }
  return
 }
 r.partner=chapter>=2&&r.id===1;
 if(!ended&&!r.cargo&&r.wait===0&&r.phase==='seek'&&!tipped){
  const food=pickLoot(r);
  if(food){attachLine(r,food,'loot');r.phase='haul'}
  else r.wait=1
 }
 let x=18.6,z=r.id%2?-10.75:10.5,h=6.7;
 if(r.cargo){
  const cargo=r.cargo.position;
  const cart=crew[3];
  const carrying=cart?.active&&!cart.drag&&normUp(cart.b)>.48&&(kind==='loader'||r.fly||r.id===2);
  x=carrying?cart.b.position.x:19.64;
  z=carrying?cart.b.position.z:clamp(cargo.z+r.turn*1.13,-13.88,11.19);
  if(r.fly){
   const d=Math.hypot(p.x-cargo.x,p.z-cargo.z);
   if(r.phase!=='carry'&&d>3.1){x=cargo.x;z=cargo.z;h=7.28}
   else{r.phase='carry';h=8.5+sin(t*.89)*.64}
   if(r.age>11)r.phase='carry'
  }
  if(r.patrol>0)z+=r.turn*6.3
 }else if(!r.fly){
  if(kind==='loader'){x=3.82;z=6.8*cos(t*.28)}
  else{x=12.4+4.3*sin(r.id+t*.49);z=r.turn*11.1}
 }else{x=sin(t*.43+r.id)*14;z=cos(t*.39+r.id)*9;h=7.2}
 drive(r,x,z,h,dt)
}
function updateCrewPhysics(dt){
 if(ended)return;
 for(let i=ropes.length-1;i>=0;i--)if(ropes[i].cut)ropes.splice(i,1);
 cranePull=0;
 for(const u of crew)if(u.active)motor(u,dt);
 for(const l of ropes)if(!l.cut){
  tension(l,dt);if(l.type==='lift')cranePull+=l.loadN
 }
 if(anchor){
  const b=anchor.b;
  if(t>anchorEnd){anchor=null;return}
  const v0=anchor.pos.clone().sub(b.position).multiplyScalar(98).sub(vector(b.velocity).multiplyScalar(3.26)).clampLength(0,172);
  b.applyForce(rigid(v0));
 }
 for(const r of crew)if(r.active&&r.fly&&!r.stun){
  const root=r.b.position;
  for(const b of objects){
   const dx=b.position.x-root.x,dz=b.position.z-root.z,d2=dx*dx+dz*dz;
   if(d2>84||root.y<b.position.y)continue;
   const f=.049*b.actor.userData.area/(1+d2*.12)*(r.boss?3.28:r.drag?18:1);
   if(f<.16)continue;
   b.force.x+=dx*f;b.force.z+=dz*f;b.force.y-=f;
   if(r.drag){
    const wx=clamp(r.b.velocity.x,-7,7)*f*.51,wz=clamp(r.b.velocity.z,-7,7)*f*.51;
    r.b.force.x-=dx*f+wx;r.b.force.z-=dz*f+wz;
    b.force.x+=wx;b.force.z+=wz;
    if(stash.has(b))b.bailed=t
   }
   if(f>1.82)b.wakeUp()
  }
 }
}


// Wood, rescue bay, runway and progressive lighting. All coordinates refer to
// the actual working volume of the table, including the conveyor edging.
const hexColor=n=>new T.Color().setHex(n,TColor);
const cyan=0x64fff1,ember=0xff5838,sun=0xffc344;
const geometryBox=new T.BoxGeometry(1,1,1),softBox=new T.RoundedBoxGeometry(1,1,1,2,.109);
const iron=paint(0x26333c,{rim:.72,spec:.34}),rubber=paint(0x141822,{rim:.23,spec:.12}),brass=paint(0xdd7e1e,{rim:.44,spec:.28});
function led(hex){return paint(hex,{kind:2})}
const lampRed=led(ember),lampCyan=led(cyan),lampGold=led(sun);
function box(g,mat,x,y,z,w,h,d,rounded=false){
 const m=mesh(rounded?softBox:geometryBox,mat,g,x,y,z);m.scale.set(w,h,d);return m
}
function circle(g,mat,r,tube,y,n=72){
 const o=mesh(new T.TorusGeometry(r,tube,6,n),mat,g,0,y,0);o.rotation.x=-PI/2;return o
}
const board=group(scene);
pad.position.set(-28,.15,-25);rail.position.set(10,.4,-29);
napkin.position.set(-11,.4,-22.8);coaster.position.set(24.1,.09,-26);
mesh(grid(86,68,(u,w)=>{
 const x=(u-.5)*43.65,z=-18.35+w*33.25;
 const a=x*cos(.696)-z*sin(.696),b=x*sin(.696)+z*cos(.696);
 return [x,.025,z,(a+43)*2.59/86,(b+50.47)*1.75/64]
},true),oakMat,board);
box(board,darkWood,0,-1.47,-1.7,44.63,2.95,34.54,true);
box(board,rubber,0,-1.96,-1.7,45,1.1,34.85,true);
const inset=paint(0xffffff,{map:tex(512,1024,(c,w,h)=>{
 c.fillStyle='#231d1e';c.fillRect(0,0,w,h);
 for(let i=0;i<104;i++){
  c.fillStyle=i%2?'#33282a':'#1c191c';c.fillRect(0,i*10,w,2)
 }
 for(let i=0;i<15;i++){
  c.fillStyle='#a12e20';c.beginPath();c.moveTo(0,i*72);c.lineTo(42,i*72+26);c.lineTo(42,i*72+58);c.lineTo(0,i*72+32);c.fill()
 }
 c.strokeStyle='#6d3530';c.lineWidth=6;
 for(let i=0;i<4;i++){c.beginPath();c.moveTo(205,i*271+87);c.lineTo(312,i*271+156);c.lineTo(205,i*271+225);c.stroke()}
 c.save();c.translate(392,500);c.rotate(PI/2);c.font='900 58px "Segoe UI"';c.fillStyle='#ffa47e';c.textAlign='center';c.fillText('ЗОНА КРАДІЖКИ',0,0,798);c.restore()
}),rim:.12,spec:.04});
const dock=group(board,18.04,0,-1.73);
mesh(grid(16,48,(u,w)=>[(u-.5)*7.38,.046,(w-.5)*33.2,u,1-w],true),inset,dock);
box(dock,lampRed,-3.71,.066,0,.081,.071,33.2);
const edging=group(board);
for(const s of [-1,1]){
 const z=s<0?-18.57:15.09;
 box(edging,iron,0,.125,z,44.85,.61,.57,true);
 box(edging,iron,s*22.05,.181,-1.73,.56,.73,33.3,true);
 box(edging,s>0?lampRed:lampCyan,s*21.86,.55,-1.73,.11,.027,33.01);
 box(edging,brass,0,.43,z,44.25,.085,.12);
 for(let i=-2;i<=2;i++){
  box(edging,rubber,i*8.3,.42,z,4.2,.22,.67,true);
  box(edging,i<1?lampCyan:lampRed,i*8.3,.539,z,2.51,.048,.144)
 }
}
const band=group(plate);circle(band,lampCyan,12.93,.048,2.98,112);
const hubs=new T.CylinderGeometry(1,1,1,32);
for(const side of [-1,1]){
 for(const z of [-18.25,14.78]){
  const foot=group(board,side*21.76,0,z);
  mesh(hubs,iron,foot,0,.37,0).scale.set(.87,.88,.87);
  circle(foot,side>0?lampRed:lampCyan,.584,.061,.84,32);mesh(hubs,rubber,foot,0,.82,0).scale.set(.37,.14,.37)
 }
}
const motorRing=group(board);
circle(motorRing,iron,4.32,.32,.015);circle(motorRing,lampCyan,4.06,.065,.11);
const neonHalo=new T.PlaneGeometry(2,2);
function glowBall(g,color,r,f){
 const u={color:{value:hexColor(color)},alpha:{value:f}};
 const sh=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:2,vertexShader:`
 varying vec2 v;void main(){v=uv*2.-1.;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*p;}`,fragmentShader:`
 uniform vec3 color;uniform float alpha;varying vec2 v;void main(){float k=dot(v,v);gl_FragColor=vec4(color*(exp(-k*6.)*.68+exp(-k*31.)*.7),alpha);}`});
 const obj=mesh(neonHalo,sh,g);obj.scale.setScalar(r);return obj
}
const worklights=[];
for(const s of [-1,1]){
 const mast=group(board,s*21.31,-10,-17.78);
 box(mast,iron,0,5,0,.773,10,.78,true);box(mast,brass,0,9,0,.912,1.03,.94,true);
 const moving=group(mast,0,10,0);
 box(moving,rubber,0,0,0,2.24,1.13,1.43,true);
 box(moving,s<0?lampCyan:lampRed,0,0,.74,1.814,.65,.083);
 const bulb=glowBall(moving,s<0?cyan:ember,4.44,.73);bulb.position.z=1;
 const beam=mesh(new T.CylinderGeometry(.48,4.76,22,24,1,true),new T.ShaderMaterial({
  uniforms:{shade:{value:hexColor(s<0?0x39ceff:0xff724b)},strength:{value:.09}},
  vertexShader:`varying vec2 v;varying vec3 n;void main(){v=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;varying vec3 n;uniform vec3 shade;uniform float strength;void main(){gl_FragColor=vec4(shade,(.18+.82*v.y*v.y)*strength*smoothstep(.0,.3,abs(n.z)));}`,
  transparent:true,blending:2,depthWrite:false,side:T.DoubleSide
 }),mast,0,10,0);beam.geometry.translate(0,-11,0);worklights.push({s,mast,moving,bulb,beam})
}
const cableColors=[led(0xff5423),led(0x4dfff0),led(0xffd358)],hookGlow=led(0xff471b);
const coreGeometry=new T.CylinderGeometry(1,1,1,7,1),ropeG=new T.SphereGeometry(1,12,10);
const cablePool=[];
function cableVisual(){
 const root=group(scene),segments=[];
 for(let i=0;i<9;i++)segments.push(mesh(coreGeometry,cableColors[0],root));
 const hook=group(root);
 mesh(ropeG,iron,hook).scale.setScalar(.364);
 mesh(ropeG,hookGlow,hook,0,.16,0).scale.set(.29,.296,.29);
 const flare=glowBall(hook,ember,1.61,.78);flare.position.y=.194;
 const cap=mesh(ropeG,brass,root);cap.scale.setScalar(.196);
 return {root,hook,segments,cap,flare}
}
function makeCable(l){
 l.draw=cablePool.find(z=>!z.root.visible);
 if(!l.draw){l.draw=cableVisual();cablePool.push(l.draw)}
 l.draw.root.visible=true
}
function removeCable(l){l.draw.root.visible=false}
function pathAt(l,u,a,b){
 const p=a.clone().lerp(b,u);
 const sag=min(2.25,max(0,l.dist-a.distanceTo(b))*.82+.22*(1-l.loadN));
 p.y=max(.14,p.y-4*sag*u*(1-u)+.063*sin(31*t+u*8)*l.loadN*sin(PI*u));
 return p
}
function cord(l){
 const a=endOf(l.r.b,l.mouth),b=endOf(l.b,l.load),set=l.draw;
 const id=l.r.ally?1:l.loadN>.82&&sin(t*19)>.04?2:0;
 const col=cableColors[id];
 set.hook.position.copy(b);set.hook.scale.setScalar(l.type==='lift'?2.16:1.31);
 set.hook.children[1].material=col;
 set.flare.material.uniforms.color.value.copy(col.uniforms.base.value);
 set.cap.position.copy(pathAt(l,(t*.853)%1,a,b));set.cap.material=cableColors[2];
 let p=a;
 for(let i=0;i<9;i++){
  const c=pathAt(l,(i+1)/9,a,b),d=c.clone().sub(p),m=set.segments[i],w=l.type==='lift'?.09:.056;
  m.material=col;m.position.copy(p).lerp(c,.5);m.scale.set(w,d.length()+.021,w);
  m.quaternion.setFromUnitVectors(upV,d.normalize());p=c
 }
}
const bracer=group(scene);
circle(bracer,lampCyan,1,.019,.082,36);circle(bracer,iron,1.065,.03,.072,36);
for(const a of [0,2,4])box(bracer,brass,sin(a),.099,cos(a),.211,.19,.22,true);
bracer.visible=false;
const fxQuad=mesh(new T.PlaneGeometry(2,2),null,new T.Scene());
const fxScene=fxQuad.parent;
const bloomTarget=[1,2].map(()=>new T.WebGLRenderTarget(4,4,{depthBuffer:false}));
const bloomPass=new T.ShaderMaterial({
 uniforms:{src:{value:null},d:{value:new T.Vector2()},threshold:{value:1}},
 vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`varying vec2 u;uniform sampler2D src;uniform vec2 d;uniform float threshold;
 vec3 tap(vec2 p){vec3 a=texture2D(src,p).rgb;float top=max(a.r,max(a.b,a.g));float low=min(a.r,min(a.b,a.g));
 return a*mix(1.,smoothstep(.78,1.,top)*(.32+min(.54,(top-low)*1.62)),threshold);}
 void main(){
 vec3 a=.2*tap(u)+.134*(tap(u+d)+tap(u-d)+tap(u+vec2(-d.x,d.y))+tap(u+vec2(d.x,-d.y)));
 a+=.066*(tap(u+vec2(2.*d.x,0.))+tap(u-vec2(2.*d.x,0.))+tap(u+vec2(0.,2.*d.y))+tap(u-vec2(0.,2.*d.y)));
 gl_FragColor=vec4(a,1.);}`
});fxQuad.material=bloomPass;fxQuad.frustumCulled=false;
function bloom(){
 let src=buffer;
 for(let k=0;k<2;k++){
  const target=bloomTarget[k],a=bloomPass.uniforms;
  target.setSize(max(1,buffer.width>>(2+k)),max(1,buffer.height>>(2+k)));
  a.src.value=src.texture;a.d.value.set(1.45/src.width,1.45/src.height);a.threshold.value=1-k;
  render.setRenderTarget(target);render.render(fxScene,screenCam);src=target
 }
 photoShader.uniforms.shine.value=src.texture;
 photoShader.uniforms.intensity.value=.123+intensity*.496+rumble*.245;
 photoShader.uniforms.flash.value=rumble
}
let dolly=0,lensZoom=1;
function recenter(){camYaw=camPitch=0;camZoom=1}
function cameraStep(dt){
 const establish=ramp(0,8,t);
 if(!grip&&!action&&!plateGrip&&!lasso)dolly=mix(dolly,establish,1-exp(-dt*1.46));
 const aerial=ramp(4,6.2,intensity*7);
 const pitch=clamp(.806-.099*dolly+camPitch-.103*aerial,.404,1.46);
 const D=mix(40.88,51.6,dolly)+abs(sin(camYaw))*4.84+2.14*aerial-(ended?6.48*ramp(7,3.5,glory):0);
 const target=v(-.59,2.57+dolly*.69+aerial*2.89,-.79+1.98*dolly);
 const yaw=camYaw+(ended?.54*ramp(7,3.5,glory):0);
 camera.position.copy(target).add(v(sin(yaw)*D*cos(pitch)+camShake*sin(t*65),D*sin(pitch)+camShake*cos(t*59),cos(yaw)*D*cos(pitch)));
 camera.lookAt(target);camera.rotateZ(.013*camShake*sin(t*79));
 camera.aspect=W/H;
 lensZoom=mix(lensZoom,camZoom,clamp(dt*14));
 const lens=1725*scalePX*(W/H<1?1.052:1)*mix(.942,.907,dolly)*lensZoom/(1+.084*abs(sin(camYaw)));
 camera.fov=Math.atan(H/(2*lens))*360/PI;
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
 photoShader.uniforms.focus.value=D;
 photoShader.uniforms.pixels.value=lens*buffer.width/W;
 camShake*=exp(-dt*9.2);rumble*=exp(-dt*4.7)
}
function environment(dt){
 lightRig.mix.value=.14+.76*intensity;
 lightRig.light.value.set(1.08,.83-.3*intensity,.61-.154*intensity);
 lightRig.sheen.value.set(.108+.88*alarm,.76-.47*alarm,1-.52*alarm);
 lightRig.pulse.value=rumble+intensity*.84;
 lightRig.direction.value.set(.57*sin(.48*t)*intensity+.29,.67,-.66);
 lampRed.uniforms.base.value.setRGB(1,.13+.151*(1+sin(7*t)),.082);
 for(const lamp of worklights){
  const a=ramp(65,150,progress);
  lamp.mast.position.y=-10.96+10.76*a;
  lamp.moving.rotation.set(.4,-lamp.s*.68+.3*sin(t*.89+lamp.s),0);
  lamp.beam.quaternion.setFromUnitVectors(defaultW,v(-lamp.s*(.76+.47*cos(t*.56)),-.64,.96+.43*sin(t*1.29)).normalize());
  lamp.beam.material.uniforms.strength.value=(.049+.097*intensity)*a;
  lamp.bulb.material.uniforms.alpha.value=a*(.41+.22*sin(3*t+lamp.s)+alarm*.7);
 }
 band.visible=started;motorRing.position.set(plate.position.x,0,plate.position.z);
 dock.visible=true;
 bracer.visible=!!anchor;
 if(anchor){bracer.position.set(anchor.pos.x,.07,anchor.pos.z);bracer.scale.setScalar(anchor.b.actor.userData.r*1.18)}
 for(const l of ropes)if(!l.cut)cord(l)
}


// A missed theft can always be reversed: the red loading bay is part of the
// worktop and no food is ever deleted, teleported, or replaced between acts.
let intensity=0,transition=0,firstSave=false,crashes=0;
let teamToken=false,robotSmoke=0,charge=0;
let glory=0;
const redX=14.32;
let interventions=0,spinMoment=-100;
function won(){return stash.size<=7&&interventions>=8}
function intercept(){
 if(ended)return;
 interventions++;
 if(interventions===3)toastMsg('Новий прийом! Затисни «Підкинути» для обертання.',4.5);
 if(interventions===8){announce('Захист зібрано!');ShowFX.emit('confetti',objectPt(platter).add(v(0,5,0)),1.21)}
}
function contactDock(b){
 const pos=b.position;return pos.x>redX&&pos.y<8.8&&b!==grip?.b
}
function startCrew(){
 beginRound();firstSave=teamToken=false;intensity=crashes=glory=0;
 interventions=0;spinMoment=-100;lastGrab=lastAir=-100; camShake=0;lasso=null;foodOnPlate.clear();strokeAmp=0;
 current.tilt=current.lateral=current.chop=0;
 transition=alarm=charge=robotSmoke=0;
 lastTrick=-5;
}
function engage(){
 if(started||ended)return;
 started=true;HeistSound.hit('start');
}
function handWave(text){
 if(!ended)toastMsg(text,2.7)
}
function heistStep(dt){
 if(!started||ended)return;
 t+=dt;
 const speed=fast?6:1;

 progress=min(HeistPlan.ends,progress+dt*speed);
 intensity=.086+.914*ramp(0,810,progress);
 let i=chapter;
 // Backup responds early if the very first tractor changes sides.
 if(ally&&chapter===0&&t-crew[0].released>3.34&&t>3.5)i=1;
 while(i<stages.length-1&&progress>=stages[i+1][0])i++;
 if(i!==chapter){
  chapter=i;transition=3.76;
  HeistSound.hit(i===7?'finale':'upgrade');handWave(stages[i][2]);announce(stages[i][1]);
  for(const bot of crew)if(!bot.active&&bot.when<=stages[i][0])deploy(bot)
 }
 if(!ally&&progress>154&&!teamToken){
  teamToken=true;convert(crew[0],true)
 }
 transition=max(0,transition-dt);
 allyWait=max(0,allyWait-dt);shieldWait=max(0,shieldWait-dt);
 if(anchor&&anchorEnd<t)anchor=null;
 let threats=0;
 for(const r of crew){
  if(!r.active)continue;
  r.slip=r.fly?0:roeSlip(r.b.position);
  if(r.cargo&&!r.ally)threats++;
  if(r.drag||r.ally||r.fly||r.kind==='cart')continue;
  if(r.stun>0&&t-r.released<4&&t-r.released>.14&&touched(platter,r.b)&&sqDist(platter.position,r.b.position)<140)convert(r)
 }
 for(const b of foodBodies){
  const p=b.position;
  let record=buried.get(b);
  if(!record){record={age:0,fresh:-16};buried.set(b,record)}
  if(!stash.has(b)){
   record.age=contactDock(b)?record.age+dt:0;
   if(record.age>.65){
    record.fresh=t;record.age=0;stash.add(b);stolen++;
    HeistSound.hit('lost');emitScore(p,'Викрали!','#ff9781');alarm=1;
    for(const l of ropes)if(!l.r.ally&&l.b===b&&!l.cut)loose(l);
    if(stolen===1)toastMsg('Забери їжу з червоної смуги. Вона ще тут!',4.2)
   }
  }else if(p.x<redX-1.69||foodOnPlate.has(b)&&p.x<redX){
   stash.delete(b);b.protected=t+6.7;
   if(b.bailed>=record.fresh&&t-b.bailed<10||grip?.b===b){intercept();returned++;firstSave=true;addPoints(b,120,'Повернуто');HeistSound.hit('rescue');ShowFX.emit('confetti',objectPt(b),.47)}
  }
 }
 // The rig must keep the entire load elevated, not merely touch a rim.
 if(cranePull>0&&crew[7].age>10.6&&platter.position.y<4){
   const held=t-justBumped<3||tin.userData.body.bailed>=0&&sqDist(tin.position,platter.position)<131;
   cutUnit(crew[7],held?'Гак знято!':'');if(held)emitScore(tin.position,'Перевантаження!','#fff685')
 }
 if(cranePull>0&&platter.position.y>5.4){
  liftTime+=dt;
  if(liftTime>3.8||crew[7].age>13){
   cutUnit(crew[7]);crew[7].wait=11;liftTime=0;crashes++;
   toastMsg('Кран підняв тарілку. Спробуй обважнити її банкою!',4)
  }
 }else liftTime=max(0,liftTime-dt*2);
 if(saves&&!firstSave){
  firstSave=true;
  if(progress<20)toastMsg('Трос зірвано! А тепер хапай самого злодія.',2.62)
 }
 alarm=mix(alarm,clamp(.15*threats+.1*stash.size+.33*cranePull),dt*3.1);
 const jolt=ramp(275,710,progress);
 if(anchor&&grip?.b===anchor.b)anchor=null;
 if(chapter>=4){
  current.tilt=.64*sin(t*1.317)*jolt;current.lateral=.44*cos(t*1.77)*jolt;
  current.chop=clamp((threats-1)*.32);
 }
 if(progress>=HeistPlan.ends){
   for(const l of ropes)if(!l.cut)loose(l);
   ended=true;fast=false;glory=7;
   if(won())score+=max(0,15-stash.size)*200+max(0,2-crashes)*350;
   if(won())HeistSound.hit('victory');else sfx('lose');action=lasso=null;cancelHand();slow=false;
   fireEnding()
 }
}
function updateRobots(dt){
 robotSmoke+=dt;const smoke=robotSmoke>.091;
 if(smoke)robotSmoke%=.091;
 for(const r of crew){
  if(!r.active)continue;
  const b=r.b,p=objectPt(b);
  r.m.position.copy(p);r.m.quaternion.copy(b.quaternion);r.m.updateMatrixWorld();
  const running=clamp(b.velocity.length()/8);
  const active=!ended&&r.stun<=0&&(!r.drag||r.fly);
  RigArt.animate(r.m,t,active?running:0,!active?'stunned':r.ally?'allied':r.cargo||r.boss?'alert':'normal',r.boss?r.open:r.cargo?.9:.03);
  if(!smoke||!active||photo)continue;
  if(r.fly){
   ShowFX.emit('rotor',p,r.boss?1.28:r.drag?1.18:.58)
  }else if(r.kind!=='cart'&&(running>.21||r.cargo)){
   const dir=v(0,.21,-1).applyQuaternion(r.m.quaternion);
   const tail=p.addScaledVector(dir,r.d*.47);
   ShowFX.emit('exhaust',tail,.24+.45*intensity,dir);
   if(r.slip>.22||r.tired>.66)ShowFX.emit('skid',v(p.x,.21,p.z),.66,dir)
  }
 }
 for(const l of ropes){
   if(l.cut)continue;
   if(l.type==='hitch')continue;
   if(smoke&&l.loadN>.64&&rnd()<.27)ShowFX.emit('sparks',endOf(l.r.b,l.mouth),.36);
   if(grip?.m===handle&&l.b!==grip.b&&l.r.b!==grip.b&&!l.r.ally){
     const a=endOf(l.r.b,l.mouth),dest=endOf(l.b,l.load);
     for(const off of grip.b.shapeOffsets){
       const point=vector(off).applyQuaternion(handle.quaternion).add(handle.position);
       const v0=dest.clone().sub(a),sk=clamp(point.clone().sub(a).dot(v0)/(v0.lengthSq()+.001));
       const d=point.distanceTo(a.clone().addScaledVector(v0,sk));
       if(d<1.54&&sk>.019&&sk<.984){loose(l,'Виделка!');break}
     }
   }
 }
 if(spilled>spilledBefore+26&&t>lastAir+4){
  lastAir=t;if(spilledBefore===0)toastMsg('Колеса буксують на ікрі!',2.37);
  spilledBefore=spilled
 }
}
function shockAt(p,size){
 ShowFX.emit('shock',vector(p).add(v(0,1,0)),size);HeistSound.hit('shock');
 for(const l of ropes){
  if(l.r.ally||l.cut||l.type==='lift')continue;
  if(sqDist(l.b.position,platter.position)<128&&l.loadN>.16)l.dist-=1.37
 }
}
for(const b of objects)b.addEventListener('collide',e=>{
 if(!started||ended)return;
 const speed=abs(e.contact.getImpactVelocityAlongNormal());
 if(speed<23||t-trace.get(b).bounce<.186)return;
 const p=objectPt(b).add(vector(e.contact.bi===b?e.contact.ri:e.contact.rj));
 trace.get(b).bounce=t;
 const unit=e.body.actor?.userData?.unit;
 if(unit&&!unit.ally&&!unit.boss&&unit.kind!=='cart'&&speed>38){
  unit.stun=max(unit.stun,2.55);cutUnit(unit,'Зіткнення!');
  ShowFX.emit('sparks',p,.68);HeistSound.hit('break')
 }
 if(speed>30&&['bread','cheese'].includes(b.actor.userData.key))ShowFX.emit('crumb',p,.52);
 if(speed>58){cameraHit(min(.22,speed*b.mass*.017));ShowFX.emit('dust',p,.4)}
 if(t-lastImpact>.09){lastImpact=t;sfx(['fork','lid','jar'].includes(b.actor.userData.key)?'clink':'tap',min(.82,speed*.009))}
});
function celebrateStep(dt){
 if(glory<=0)return;
 const prev=glory;glory=max(0,glory-dt);
 if(Math.ceil(glory*2)!==Math.ceil(prev*2)){
  ShowFX.emit('fireworks',v(rng()*17,4+rnd()*6,-6+rng()*6),1.37);
  ShowFX.emit('confetti',v(rng()*18,1,rng()*8),1.57)
 }
}

// A single transparent batch draws lens glints, volumetric shafts and the
// same projected pool on wood and porcelain. Only the lit footprints shade.
const searchLights=(()=>{
 const verts=[],indices=[],steps=32;
 function add(x,n,z){verts.push(x,n,z);return verts.length/3-1}
 // 0 and 1 are the two ends of the frustum.
 for(let i=0;i<=steps;i++){
  const a=i*tau/steps;
  const j=add(cos(a),0,sin(a));add(cos(a),1,sin(a));
  if(i)indices.push(j-2,j-1,j,j,j-1,j+1)
 }
 // 2 = floor decal, 3 = curved decal, 4 = lens.
 for(let type=2;type<=4;type++){
  const n=type===3?14:1;
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
   const k=add(2*i/n-1,type,2*j/n-1);
   if(i&&j)indices.push(k-n-2,k-1,k,k-n-2,k,k-n-1)
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 geometry.setIndex(indices);
 const uni={bowl:{value:new T.Matrix4()},localBowl:{value:new T.Matrix4()},seconds:{value:0}};
 const mat=new T.ShaderMaterial({
  uniforms:uni,side:T.DoubleSide,transparent:true,depthWrite:false,depthTest:true,blending:2,
  vertexShader:`
   varying vec2 uvLight;
   varying vec3 color,pt;
   varying float kind,power,seed,load,edge,high;
   uniform mat4 bowl,localBowl;
   void main(){
    vec4 s=instanceMatrix[0],dest=instanceMatrix[1],rgb=instanceMatrix[2],info=instanceMatrix[3];
    color=rgb.xyz;power=rgb.w;seed=info.x;load=info.y;
    kind=position.y;uvLight=position.xz;
    vec3 p;
    edge=0.;high=0.;
    if(kind<1.5){
     float size=mix(s.w,dest.w,position.y);
     p=mix(s.xyz,dest.xyz,position.y)+vec3(position.x,0.,position.z)*size;
     high=position.y;
     vec3 normal=normalize(cross(vec3(-position.z,0.,position.x),dest.xyz-s.xyz+vec3(position.x,0.,position.z)*(dest.w-s.w)));
     edge=abs(dot(normalize(cameraPosition-p),normal));
    }else if(kind<3.5){
     vec2 xz=dest.xz+position.xz*dest.w*(kind>2.5?2.6:1.11);
     p=vec3(xz.x,.094,xz.y);
     if(kind>2.5){
      vec3 side=(localBowl*vec4(p,1.)).xyz;
      high=length(side.xz);
      side.y=.853+2.24*pow(clamp((high-6.36)/6.64,0.,1.),1.73);
      p=(bowl*vec4(side,1.)).xyz;
     }
     float v=(s.y-p.y)/max(.001,s.y-dest.y);
     edge=v;
     uvLight=(p.xz-mix(s.xz,dest.xz,v))/max(.15,mix(s.w,dest.w,v));
    }else{
     vec4 center=viewMatrix*vec4(s.xyz,1.);
     center.xy+=position.xz*vec2(1.86,.84)*s.w*5.;
     gl_Position=projectionMatrix*center;
     pt=s.xyz;return;
    }
    pt=p;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
  fragmentShader:`
   varying vec2 uvLight;
   varying vec3 color,pt;
   varying float kind,power,seed,load,edge,high;
   uniform float seconds;
   void main(){
    vec2 u=uvLight;float radius=length(u);
    float strength;
    vec3 lamp=color;
    if(kind<1.5){
     // A narrow solid angle through the mist. Tangent edges dissolve,
     // preventing a hard silhouette where two cone walls meet.
     float axial=1.-high;
     float shaft=smoothstep(.02,.64,edge)*(.043+.123*axial*axial);
     float dust=sin(7.*u.x-4.*u.y+seed+seconds*.81)*.083+sin(14.*u.x-22.*u.y+seed-seconds*1.18)*.064;
     strength=shaft*(.95+dust);
    }else if(kind<3.5){
     if(edge<0.||high>12.94||pt.x< -21.78||pt.x>21.78||pt.z< -18.29||pt.z>14.83||radius>1.11)discard;
     float wick=exp(-3.83*radius*radius);
     float penumbra=1.-smoothstep(.73,1.04,radius);
     float iris=exp(-46.*abs(radius-.827));
     float theta=atan(u.y,u.x);
     float vanes=smoothstep(.58,.83,sin(theta*4.+seed+seconds*(.83+load)));
     float fall=(kind>2.5?.48:1.);
     strength=(.28*wick+.087*penumbra+(.044+.114*vanes)*iris)*fall;
    }else{
     vec2 d=u*vec2(1.85,1.);
     float core=exp(-dot(d,d)*29.);
     float ray=exp(-abs(u.y)*72.-abs(u.x)*4.);
     strength=(core*1.63+.28*exp(-dot(d,d)*3.8)+.73*ray)*(1.-smoothstep(.72,1.,radius));
     lamp=mix(lamp,vec3(1.),core*.93);
    }
    gl_FragColor=vec4(lamp,clamp(strength*power,0.,1.));
   }`
 });
 mat.forceSinglePass=true;
 const beams=new T.InstancedMesh(geometry,mat,12);
 beams.count=0;beams.frustumCulled=false;beams.renderOrder=7;
 beams.raycast=()=>{};beams.instanceMatrix.setUsage(35048);scene.add(beams);
 const data=beams.instanceMatrix.array;
 const state=Array.from({length:12},()=>({aim:v(),gain:0,last:-1,side:0}));
 const src=v(),dest=v(),offset=v(),velocity=v();
 function illuminate(source,x,z,radius,seed,power,tension,allied,aperture,dt){
  if(beams.count>=12||source.y<.56||power<.002)return;
  const idx=beams.count++,s=state[idx],k=idx*16;
  dest.set(x,.089,z);
  if(s.last!==seed||t<s.side){s.last=seed;s.aim.copy(dest);s.gain=0}
  s.side=t;
  s.aim.lerp(dest,1-exp(-dt*6.9));s.gain=mix(s.gain,power,1-exp(-dt*5.8));
  data[k]=source.x;data[k+1]=source.y;data[k+2]=source.z;data[k+3]=aperture;
  data[k+4]=s.aim.x;data[k+5]=s.aim.y;data[k+6]=s.aim.z;data[k+7]=radius;
  data[k+8]=allied?.24:1.;data[k+9]=allied?.963:.823-.204*tension;data[k+10]=allied?1.:.457-.206*tension;
  data[k+11]=s.gain;data[k+12]=seed;data[k+13]=tension;
 }
 return function searchLights(dt){
  beams.count=0;uni.seconds.value=t;
  plate.updateWorldMatrix(true,false);
  uni.bowl.value.copy(plate.matrixWorld);uni.localBowl.value.copy(plate.matrixWorld).invert();
  for(const r of crew){
   if(!r.active||!r.fly||r.drag||r.stun>0||ended)continue;
   const b=r.b,pos=b.position,boss=r.kind==='crane',allied=r.ally||r.hack>0;
   const gain=ramp(1.33,5.81,pos.y)*(.76+.41*intensity+.17*alarm);
   if(gain<.01)continue;
   velocity.copy(b.velocity).multiplyScalar(.164).clampLength(0,2.36);
   for(let side=boss?-1:1;side<=1;side+=2){
    const seed=2*r.id+side*.51;
    offset.set(boss?side*2.674:0,boss?.638:-.752,boss?3.83:.061).applyQuaternion(b.quaternion);
    src.copy(pos).add(offset);
    const z=t*(boss?.76:1.26)+seed;
    let xAim=src.x+velocity.x+3.1*sin(z),zAim=src.z+velocity.z+2.32*cos(z*1.21)+1.4,tension=0;
    for(const l of ropes){
     if(l.r!==r||l.cut||boss&&l.mouth.x*side<0)continue;
     const f=l.b.pointToWorldFrame(l.load);
     tension=clamp(l.loadN||0);
     xAim=mix(xAim,f.x,.77+.22*tension);zAim=mix(zAim,f.z,.77+.22*tension);
     break
    }
    const r0=(boss?4.33:3.13)*clamp(src.y/(boss?9.6:6.),.54,1.13)*(1-.22*tension);
    illuminate(src,xAim,zAim,r0,seed,gain*(.94+.08*sin(t*5.3+seed)+.21*tension),tension,allied,boss?.337:.265,dt)
   }
  }
  // Moving pools from the existing two work lamps follow their actual axes.
  if(!ended&&intensity>.495){
   for(const w of worklights){
    const p=w.mast.position;
    src.set(p.x,p.y+9.86,p.z+.72);
    offset.set(0,-1,0).applyQuaternion(w.beam.quaternion);
    const r=src.y/max(.25,-offset.y);
    illuminate(src,src.x+r*offset.x,src.z+r*offset.z,5.16,40+w.s,.38*ramp(.495,.929,intensity),alarm,w.s<0,.37,dt)
   }
  }
  beams.visible=beams.count>0;
  if(beams.visible){
   beams.instanceMatrix.clearUpdateRanges();
   beams.instanceMatrix.addUpdateRange(0,beams.count*16);
   beams.instanceMatrix.needsUpdate=true
  }
 }
})();

// Projected long-exposure marks follow the recorded rigid-body path.
// Plate arcs belong to the rim even as the hand tilts or raises it.
function drawMotion(s){
 const spin=ramp(1.49,.34,t-spinMoment),a=max(spin,charge);
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.globalCompositeOperation='lighter';
 if(a>0){
  const phase=mountPose.yaw;
  for(let i=0;i<6;i++){
   ctx.strokeStyle=i%2?'#5dffd5':'#ffb027';ctx.beginPath();
   for(let j=0;j<23;j++){
    const u=i*tau/6+j*.035*a+phase,b=v(13.27*cos(u),3.08,13.27*sin(u));
    const [x,y]=project(b.applyQuaternion(plate.quaternion).add(plate.position));
    if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)
   }
   ctx.lineWidth=s*17;ctx.globalAlpha=a*.12;ctx.stroke();
   ctx.lineWidth=s*3.6;ctx.globalAlpha=a*.74;ctx.stroke()
  }
 }
 for(const b of objects){
  const trail=trace.get(b).trail;
  if(trail.length<2||grip?.b===b)continue;
  const rgb=byKind(b,'tomato')?'#ff4c24':byKind(b,'fork')||byKind(b,'lid')?'#51ccff':'#ffa33b';
  let p=project(trail[0].p);ctx.strokeStyle=rgb;
  for(let i=1;i<trail.length;i++){
   const target=project(trail[i].p),k=(i/trail.length)*clamp((.19+trail[i].ts-simTime)*7);
   if(Math.hypot(p[0]-target[0],p[1]-target[1])>2){
    ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...target);
    ctx.lineWidth=22*s*k+.3;ctx.globalAlpha=(.1+.11*intensity)*k;ctx.stroke();
    ctx.lineWidth=3.66*s*k+.1;ctx.globalAlpha=.55*k;ctx.stroke()
   }
   p=target
  }
 }
 ctx.restore()
}

// Pulses remain visible through the jar so that a cable can still be pulled
// when its 3D centre line passes behind a large object.
function wireGuides(s){
 ctx.save();ctx.lineCap='round';
 for(const line of ropes){
  if(line.cut)continue;
  const A=endOf(line.r.b,line.mouth),B=endOf(line.b,line.load);
  const color=line.r.ally?'#5efff0':line.type==='hitch'?'#ffcb33':'#ff512c';
  ctx.beginPath();ctx.moveTo(...project(A));
  for(let j=1;j<=9;j++)ctx.lineTo(...project(pathAt(line,j/9,A,B)));
  ctx.strokeStyle=color;ctx.globalAlpha=.32;ctx.lineWidth=max(1,3.1*s);ctx.stroke();
  ctx.setLineDash([9*s,17*s]);ctx.lineDashOffset=-real*54*s;
  ctx.globalAlpha=.78;ctx.lineWidth=max(1.5,4.1*s);ctx.stroke();ctx.setLineDash([]);
  if(line.type==='hitch'||line.type==='lift'||line.r.ally)continue;
  ctx.beginPath();ctx.arc(...project(B),max(4,9.5*s),0,tau);
  ctx.strokeStyle='#471c12';ctx.lineWidth=4.4;ctx.stroke();ctx.strokeStyle='#ffae64';ctx.lineWidth=2.2;ctx.stroke()
 }
 if(lasso?.pulled){
  const a=project(objectPt(lasso.l.r.b));
  ctx.globalAlpha=1;ctx.strokeStyle='#ffcd43';ctx.lineWidth=max(1.5,s*3.5);ctx.beginPath();
  ctx.moveTo(...a);ctx.quadraticCurveTo((a[0]+mouseX)/2,mouseY+29*s,mouseX,mouseY);ctx.stroke();
  for(const u of crew)if(u.active&&!u.ally&&!u.boss&&u!==lasso.l.r)marker(objectPt(u.b),'#ffdb6e',1.55)
 }
 ctx.restore()
}


// Movement and placement use the same limited impulse and angular servo.
const ray=new T.Raycaster(),ndc=new T.Vector2();
const handles=allTargets.concat(plate);
let pendingPointer=false;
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
}
function pickSurface(x,y,except=null){
 aimRay(x,y);
 const hit=ray.intersectObjects(handles.filter(m=>m!==except&&m.visible),true)[0];
 if(!hit)return null;
 let m=hit.object;
 while(m&&!m.userData.body)m=m.parent;
 return m?{m,point:hit.point}:null
}
function light(m){
 if(m===highlight)return;
 if(highlight)highlight.traverse(o=>{if(o.isMesh&&o.material.uniforms?.glow)o.material.uniforms.glow.value=0});
 highlight=m;
 if(m)m.traverse(o=>{if(o.isMesh&&o.material.uniforms?.glow)o.material.uniforms.glow.value=m===plate ? .046 : grip?.m===m ? .18 : .127})
}
function hover(){
 const h=pickSurface(mouseX,mouseY);
 light(h?.m||null);
 canvas.style.cursor=nearWire(mouseX,mouseY)?'crosshair':h?'grab':'default';
 const pop=$('pop');pop.hidden=!h||h.m===plate;
 if(pop.hidden)return;
 const key=h.m.userData.key;
 pop.textContent=(h.m.userData.unit?.title||labelName[key])+'  ·  '+Math.round(h.m.userData.body.mass*1000)+' г';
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
 grabEvent(b);
 const source=vector(b.position);
 grip={m,b,source,age:0,orient,
  target:source.clone(),drop:v(source.x,source.y-h0,source.z),
  rotate:rotating,releasing:false,moved:false,grabY:source.y,
  lastMove:t,raise:m.userData.unit?.kind==='drone'?3.55:0,history:[],lastAim:null};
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
 releaseEvent(h.b);
}
function releaseGrip(canThrow){
 const h=grip;
 if(!h||h.releasing)return;
 const velocity=canThrow?swipeVelocity(h):v();
 const placing=h.lastAim===plate||h.lastAim&&foodOnPlate.has(h.lastAim.userData.body);
 if(velocity.length()>38&&!placing&&h.age>.105&&h.source.distanceTo(h.m.position)>1.55){
  // A quick flick imparts a finite impulse. Its direction follows the
  // actual final sweep and its speed depends on mass and hand speed.
  const b=h.b;
  const momentum=velocity.multiplyScalar(.72);
  momentum.y=Math.min(79,momentum.length()*.63);
  const dv=momentum.sub(vector(b.velocity)).clampLength(0,min(106,1.72/b.mass));
  b.applyImpulse(rigid(dv.multiplyScalar(b.mass)),cv(.09,.074,.031));
  freeHand(h);sfx('boing');return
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
 if(h.releasing&&(((fall>.9||current.normal<=.11)&&gap<.18&&abs(error.y)<.288&&angle<.128)||h.age-h.releaseAge>.72))freeHand(h)
}
function rotateHand(angle){
 if(!grip)return;
 grip.orient.premultiply(rot(0,1,0,angle)).normalize();

}
function lean(dx,dy){
 if(!grip)return;
 const ax=v(cos(camYaw),0,-sin(camYaw)),az=v(sin(camYaw),0,cos(camYaw));
 grip.orient.premultiply(q().setFromAxisAngle(ax,dy)).premultiply(q().setFromAxisAngle(az,-dx)).normalize();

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
 if(grip.wheel)grip.until=real+.24;
 rotateHand(spin*.406);handLegend()
},{passive:false});
canvas.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||![0,2].includes(e.button))return;
 if(photo){picture(false);return} if(paused)return;
 e.preventDefault();where(e);pendingPointer=false;
 if(!grip&&interact(mouseX,mouseY)){if(lasso)canvas.setPointerCapture(e.pointerId);return}
 const existing=grip&&!grip.releasing;
 const pick=existing?null:pickSurface(mouseX,mouseY);
 const hit=(!started&&inLesson(mouseX,mouseY))?{m:objects[10].actor}:pick;
 const key=e.button===2;
 const a=action={id:e.pointerId,x:mouseX,y:mouseY,startX:mouseX,startY:mouseY,drag:false,had:!!existing,turn:key};
 canvas.setPointerCapture(e.pointerId);
 if(!existing&&hit?.m.userData.unit?.kind==="crane"){action=null;craneTap(hit.point);return}
 if(!existing&&(!hit||hit.m===plate)){
  if(grip)freeHand(grip);
  action=a;
  if(hit){
   engage();plateGrip={x:mountPose.x,z:mountPose.z,originX:mountPose.x,originZ:mountPose.z,lean:key,move:!key,pitch:mountPose.pitch,roll:mountPose.roll,anchor:planeAt(mouseX,mouseY,1)};
   wakePile()
  }else if(key){orbitGrip={yaw:camYaw,pitch:camPitch}}
  else{action=null;return}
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
 if(paused||photo||!e.isPrimary||lasso)return;
 where(e);
 if(!action){
  if(grip&&!grip.wheel&&!grip.releasing){if(mouseY<H*.835&&mouseY>H*.125)moveGrip(mouseX,mouseY)}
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
  if(!a.drag)bump();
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


// Drag a cable instead of an item to pull its quick-release clamp.
// The cable can also be stripped by dragging an actual fork through it.
let lasso=null,noticeAnimation=null,bannerAnimation=null,frameN=0,perfT=0,lowWindows=0,hintTime=0,screenFPS=0;

const twoDigits=k=>String(k).padStart(2,'0');
const leftTime=()=>Math.max(0,Math.ceil(HeistPlan.ends-progress));
function text(id,value){const el=$(id);if(el.textContent!==String(value))el.textContent=value}
function nearWire(x,y){
 let picked=null,d=Infinity;
 for(const l of ropes){
  if(l.cut||l.r.ally||l.type==='hitch')continue;
  const a=endOf(l.r.b,l.mouth),b=endOf(l.b,l.load);
  for(let i=1;i<=(l.type==='lift'?18:15);i++){
   const xy=project(pathAt(l,i/18,a,b));
   const dist=Math.hypot(xy[0]-x,xy[1]-y);
   if(dist<d&&dist<(l.type==='lift'?27:14)){picked=l;d=dist}
  }
 }
 return picked
}
function inLesson(x,y){
 const [cx,cy]=project(objectPt(objects[10]));
 return !firstSave&&chapter===0&&Math.hypot(cx-x,cy-y)<clamp(53*scalePX,18,62)
}
function interact(x,y){
 if(ended)return false;
 if(selectedTool){
   const obj=pickSurface(x,y)?.m,mode=selectedTool;
   selectedTool='';
   if(obj?.userData.unit&&mode==='tow'&&!obj.userData.unit.ally&&!obj.userData.unit.boss){
    cutUnit(obj.userData.unit,'Перехоплено!');obj.userData.unit.stun=4.6;towTo(obj.userData.body);return true
   }
   if(!obj||obj===plate||obj.userData.unit){
    toastMsg('Обери один із предметів на столі.');return true
   }
   const b=obj.userData.body;
   if(mode==='airlift'){
    const r=crew[7];cutUnit(r);r.pickup=b;r.wait=0;
   }else if(mode==='pin'){
    anchor={b,pos:objectPt(b)};anchorEnd=t+23;shieldWait=7;
    shockAt(anchor.pos,.65);toastMsg('Затискач тримає предмет 23 секунди.');HeistSound.hit('step')
   }else towTo(b);
   return true
 }
 if(inLesson(x,y))return false;
 const l=nearWire(x,y);
 if(l){
   engage();lasso={l,x,y,at:t};
   hintTime=t+.8;
   if(l.type==='lift'){
    loose(l,'Гак знято!');lasso=null;HeistSound.hit('break')
   }
   return true
 }
 return false
}
canvas.addEventListener('pointermove',e=>{
 if(!lasso||paused)return;
 where(e);
 if(lasso.pulled)return;
 if(lasso.l.cut){lasso=null;return}
 if(Math.hypot(e.clientX-lasso.x,e.clientY-lasso.y)>clamp(66*scalePX,16,66)){
  loose(lasso.l,'Трос зірвано!');HeistSound.hit('break');lasso.pulled=true
 }
});
canvas.addEventListener('pointerup',e=>{
 if(lasso?.pulled){
  const other=pickSurface(e.clientX,e.clientY)?.m?.userData.unit;
  if(other)hitch(lasso.l.r,other)
 }
 if(lasso&&!lasso.l.cut)toastMsg('Візьми червоний трос і смикни вбік.',1.88);
 lasso=null
});
canvas.addEventListener('pointercancel',()=>lasso=null);
function chooseTool(name){
 if(grip)cancelHand();
 if(name==='pin'&&anchor){anchor=null;shieldWait=0;return}
 selectedTool=selectedTool===name?'':name;
 HeistSound.hit('step')
}
$('tow').onclick=()=>chooseTool('tow');
$('pin').onclick=()=>chooseTool('pin');
let charging=null;
const launch=$('jump');
launch.onpointerdown=e=>{
 if(e.button!==0||strokeTime<2.4)return;
 launch.setPointerCapture(e.pointerId);cancelHand();engage();charging=real;charge=0
};
launch.onpointerup=e=>{
 if(charging===null)return;
 charging=null;bump(charge);charge=0
};
launch.onpointercancel=()=>{charging=null;charge=0};
launch.onclick=e=>{if(e.detail===0)bump()};
$('slow').onclick=()=>{slow=!slow;engage();$('slow').classList.toggle('active',slow)};
$('turbo').onclick=()=>{
 fast=!fast;engage();
 $('turbo').classList.toggle('active',fast);
 $('turbo').lastElementChild.textContent=fast?'Темп ×6':'Швидше';
 toastMsg(fast?'Події розгортаються ушестеро швидше.':'Звичайний темп.')
};
$('recenter').onclick=recenter;
function liveInstruction(){
 if(charging!==null)return interventions>=3?'Відпусти для стрибка з обертанням!':'Відпусти, щоб підкинути їжу й зірвати троси!';
 if(ended)return 'Тарілка твоя • Пауза відкриває підсумки гри';
 if(selectedTool==='airlift')return 'Вибери вантаж для крана';
 if(selectedTool==='pin')return 'Вибери предмет, який слід зафіксувати';
 if(selectedTool==='tow')return 'Обери вантаж або ворога для буксирування';
 if(lasso)return lasso.pulled?'Відпусти або зачепи за іншого робота!':'Смикни трос убік!';
 if(grip?.m?.userData.unit?.kind==='cart')return 'Нахили візок правою кнопкою або натисни «Перевернути»';
 if(grip?.m?.userData.unit?.fly)return 'Веди дрон за здобиччю і здувай їжу до тарілки!';
 if(grip?.m?.userData.unit?.ally)return 'Перестав свій буксир ближче до вантажу';
 if(grip?.m?.userData.unit)return 'Поклади тягач на тарілку, щоб він перейшов на твій бік';
 if(grip)return grip.rotate?'Нахиляй рухом миші':'Відпусти над тарілкою • Коліщатко обертає предмет';
 if(plateGrip)return plateGrip.move?'Пересувай тарілку • Права кнопка нахиляє':'Нахиляй, щоб скинути роботів';
 if(!started)return 'Перетягни сир за стрілкою • Зірви 8 крадіжок і збережи 8 шматочків';
 if(crew[7].active&&crew[7].hack>0)return 'Кран твій ще '+Math.ceil(crew[7].hack)+' с • Клацни кран і вибери вантаж';
 if(cranePull>.01||ropes.some(l=>!l.cut&&l.type==='lift'))return 'Клацай по червоних гаках на тарілці, щоб звільнити її';
 if(transition>0)return stages[chapter][2];
 if(chapter===8&&interventions<8)return 'Ще '+(8-interventions)+' до цілі • Зривай троси та повертай їжу!';
 if(chapter===8)return stash.size?'Забирай усе з червоної смуги до сигналу!':'Тримай оборону до сигналу!';
 if(chapter>=6&&interventions<8&&Math.floor(t/4)%2===0)return 'До перемоги бракує перехоплень • Смикай червоні троси';
 if(stash.size&&Math.floor(t/5)%2===0)return 'Поверни їжу з червоної зони, доки є час';
 if(chapter===0&&firstSave&&!ally)return 'Перетягни жовтого робота на тарілку • Він стане твоїм';
 if(chapter===0&&!firstSave)return 'Смикни червоний трос або потягни їжу до себе';
 if(chapter===0&&allyWait>0)return 'Підкинь тарілку, коли вороги зачеплять їжу';
 if(chapter===0)return 'Твій буксир готовий • Клікни «Буксир» і вибери вантаж';
 if(!ally&&chapter>=1)return 'Захопи тягач — перетягни його на тарілку';
 if(chapter>=2&&Math.floor(t/5)%4===1)return 'Перетягни червоний трос на іншого робота — нехай тягнуть один одного!';
 if(chapter>=5&&Math.floor(t/6)%4===3)return 'Перехопи дрон і здувай їжу потоком від гвинтів!';
 if(chapter>=1&&interventions>=3&&Math.floor(t/6)%4===0)return 'Затисни «Підкинути» на секунду — тарілка закрутиться!';
 if(chapter>=2&&stash.size&&ally&&allyWait<=0&&Math.floor(t/6)%3===1)return 'Натисни «Буксир», потім обери вкрадений шматочок';
 if(chapter>=3&&Math.floor(t/6)%3===2)return 'Перекинь візок або створи затор важкою банкою';
 if(chapter>=4&&roeFill.value>.17&&Math.floor(t/6)%2===0)return 'Пролий ікру під колеса • Затисни трос банкою';
 return chapter>=5?'Проведи виделкою поперек тросів':'Тягни лівою кнопкою • Нахиляй правою • Обертай коліщатком'
}
function textElement(el,s){if(el.textContent!==s)el.textContent=s}
function hud(){
 const n=leftTime();
 text('timer',twoDigits(Math.floor(n/60))+':'+twoDigits(n%60));
 text('safe',15-stash.size);text('points',score);
 text('stops',interventions>=8?'Захист ✓':'Захист '+interventions+' / 8');
 $('stops').classList.toggle('full',interventions>=8);
 if(charge>0)launch.style.setProperty('--charge',charge*100+'%');
 launch.classList.toggle('wind',charging!==null);
 text('phase',ended?'ОПЕРАЦІЮ ЗАВЕРШЕНО':'НАЛІТ '+twoDigits(chapter+1)+' / 09');
 let goal=!started?'Не дай вкрасти сир!':chapter===7?'Врятуй тарілку!':stages[chapter][1];
 if(stash.size>0&&chapter<7&&firstSave)goal='Поверни вкрадену їжу!';
 if(firstSave&&!ally&&!stash.size&&chapter<=2)goal='Захопи тягача!';
 if(ally&&chapter===0)goal='Тепер він твій!';
 if(crew[7].active&&crew[7].hack>0)goal='Керуй краном!';
 text('goal',ended?won()?'Сніданок врятовано!':'Кінець нальоту':goal);
 $('elapsed').style.transform='scaleX('+(progress/HeistPlan.ends)+')';
 text('tip',liveInstruction());
 const duress=ropes.filter(l=>!l.cut&&!l.r.ally);
 const last=stash.size>=8;
 $('danger').hidden=!stash.size&&!duress.length||!started||ended;
 text('danger',cranePull>.01?'КРАН • '+(platter.position.y>3.35?'Підйом!':'Тягне'):(stash.size?'Викрадено '+stash.size+(last?' • Рятуй!':''):'Тросів '+duress.length));
 $('tow').hidden=!ally||ended;$('pin').hidden=chapter<4||ended;
 $('slow').hidden=$('turbo').hidden=ended;
 for(const [id,wait,label] of [['jump',max(0,2.4-strokeTime),'Підкинути'],['tow',allyWait,'Буксир'],['pin',anchor?0:shieldWait,anchor?'Відчепити':'Фіксатор']]){
  const el=$(id);el.disabled=wait>0;el.classList.toggle('active',selectedTool===id||id==='pin'&&!!anchor);
  textElement(el.lastElementChild,id==='jump'&&charging!==null?Math.round(charge*100)+'%':wait>0?label+' '+Math.ceil(wait):label)
 }
}
function marker(p,clr,size=1){
 const [x,y]=project(p);
 const r=clamp(31*scalePX,9,34)*size;
 ctx.save();ctx.translate(x,y);ctx.strokeStyle='#180d08';ctx.lineWidth=4.6;
 ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.stroke();ctx.lineWidth=2.38;ctx.strokeStyle=clr;ctx.stroke();
 ctx.globalAlpha=.62;ctx.beginPath();ctx.arc(0,0,r*(1.35+.17*sin(real*5.2)),0,tau);ctx.lineWidth=1.28;ctx.stroke();ctx.restore()
}
function speech(x,y,str,color,size){
 ctx.save();ctx.font='900 '+size+'px "Segoe UI",Arial';ctx.fillStyle=color;ctx.lineJoin='round';ctx.textAlign='center';ctx.strokeStyle='#2a1611';ctx.lineWidth=size*.19;ctx.strokeText(str,x,y);ctx.fillText(str,x,y);ctx.restore()
}
function overlay(dt){
 ctx.clearRect(0,0,W,H);if(photo||ended)return;
 const s=max(.4,scalePX);
 drawMotion(s);wireGuides(s);
 if(started&&!ended&&chapter<3&&firstSave&&!ally&&crew[0].active&&!grip){
  const p=objectPt(crew[0].b);
  marker(p,'#ffe356',1.92);
  speech(...project(p.add(v(0,2.76,0))),'На тарілку!', '#ffdf6c',max(13,24*s))
 }
 if(!started||chapter===0&&!firstSave&&t<13){
  const target=stash.size?[...stash][0]:ropes.find(l=>!l.cut)?.b||objects[10];
  const p=project(objectPt(target)),b=project(plate.localToWorld(v(.25,5.1,-.17)));
  const path=new Path2D();path.moveTo(...p);
  const x=b[0],y=b[1];path.quadraticCurveTo(x+35*s,p[1]-14*s,x,y+11*s);
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([16*s,14*s]);ctx.lineDashOffset=real*24*s;ctx.strokeStyle='#291811';ctx.lineWidth=8.5*s;ctx.stroke(path);ctx.strokeStyle='#fff6d1';ctx.lineWidth=4.9*s;ctx.stroke(path);ctx.setLineDash([]);
  const a=new Path2D();a.moveTo(x-12*s,y+31*s);a.lineTo(x,y+6*s);a.lineTo(x+22*s,y+23*s);
  ctx.strokeStyle='#30170b';ctx.lineWidth=12*s;ctx.stroke(a);ctx.strokeStyle='#ffcf4d';ctx.lineWidth=7*s;ctx.stroke(a);
  ctx.restore();marker(objectPt(target),'#ffd450',1.58);
  speech(x,y-5*s,'Сюди!', '#ffdf6c',max(16,33*s))
 }
 if(grip?.moved&&!grip.releasing){
  const a=project(grip.m.position),b=project(grip.drop);
  ctx.save();ctx.lineWidth=2;ctx.strokeStyle='#f7feff';ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();ctx.restore();marker(grip.drop,'#ffe490',.54)
 }
 for(const b of stash){
  const xy=project(vector(b.position).add(v(0,b.actor.userData.r+1.06,0)));
  speech(xy[0],xy[1],'!', '#ff7957',max(15,29*s))
 }
 for(const l of ropes){
  if(l.cut)continue;
  const a=endOf(l.r.b,l.mouth),b=endOf(l.b,l.load);
  if(l.type==='lift')marker(b,'#ff5437',1.15);
  const xy=project(pathAt(l,.49,a,b));
  if(l.pin>.15)speech(...xy,'Затиснуто!','#ffdc66',max(13,26*s));
  if(l.r.ally)continue;
  const w=35*s;ctx.fillStyle='#260f0b';ctx.fillRect(xy[0]-w/2-1,xy[1]-1.5,w+2,5);
  ctx.fillStyle=l.loadN>.7?'#ffdb47':'#ff6237';ctx.fillRect(xy[0]-w/2,xy[1]-.5,w*clamp(l.loadN),3)
 }
 for(const a of effects){
  const age=t-a.at;if(age>1.27)continue;
  const pt=project(a.p.clone().add(v(0,1.63+age*3.64,0)));
  ctx.globalAlpha=ramp(1.27,.86,age);speech(pt[0],pt[1],a.text,a.color,clamp(29*s,12,40))
 }
 ctx.globalAlpha=1;while(effects[0]&&t-effects[0].at>1.29)effects.shift();
}
function toastMsg(str,sec=2.6){
 const el=$('notice');el.hidden=false;el.textContent=str;
 if(noticeAnimation)noticeAnimation.cancel();
 noticeAnimation=el.animate([{opacity:0,scale:'.88'},{opacity:1,scale:'1',offset:.086},{opacity:1,offset:.88},{opacity:0,translate:'0 -10px'}],{duration:sec*1000});
 noticeAnimation.onfinish=()=>el.hidden=true
}
function announce(str){
 const el=$('banner');el.hidden=false;el.textContent=str;
 if(bannerAnimation)bannerAnimation.cancel();
 bannerAnimation=el.animate([{opacity:0,scale:'.72'},{opacity:1,scale:'1.04',offset:.16},{opacity:1,scale:'.99',offset:.71},{opacity:0,translate:'0 -20px'}],{duration:2150});
 bannerAnimation.onfinish=()=>el.hidden=true
}
function fireEnding(){
 noticeAnimation?.cancel();$('notice').hidden=$('pop').hidden=true;
 selectedTool='';charging=null;charge=cranePull=0;
 effects.length=0;
 announce(won()?'Сніданок врятовано!':'Банда влаштувала пікнік!');
 ShowFX.emit('fireworks',v(0,4,0),1.54);
 setTimeout(()=>{if(ended&&!paused)showPause(true)},3650)
}
function showPause(finish=false){
 paused=true;cancelHand();lasso=charging=null;charge=0;
 $('ui').inert=true;$('sheet').hidden=false;
 $('rules').hidden=finish;$('result').hidden=!finish;
 text('sector','ПОГРАБУВАННЯ СНІДАНКУ   /   '+twoDigits(chapter+1));
 text('menuTitle',finish?(won()?'Сніданок урятовано!':'Банда поснідала!'):'Пауза');
 text('summary',finish?'Збережено '+(15-stash.size)+' із 15. Перехоплень — '+interventions+' (ціль 8). Підйомів крана — '+crashes+'.':'');
 $('result').innerHTML=[['Троси',saves],['Повернуто',returned],['Бали',score]].map(([k,n])=>'<span>'+k+'<strong>'+n+'</strong></span>').join('');
 text('resume',finish?'Грати далі':'Продовжити');
 if(enabled)audio.suspend();pulse($('card'))
}
function resume(){
 paused=false;$('sheet').hidden=true;$('ui').inert=false;
 if(enabled)audio.resume();last=performance.now()
}
function picture(val){
 photo=val;$('ui').hidden=val;guide.hidden=val;
 if(val){$('sheet').hidden=true;paused=true;canvas.style.cursor='pointer'}else{resume();canvas.style.cursor='default'}
}
function restart(){
 cancelHand();resetMount();resetBodies();resetGrains();drawGrains();
 strokesReset();startCrew();charging=null;recenter();dolly=alarm=rumble=0;
 noticeAnimation?.cancel();bannerAnimation?.cancel();$('banner').hidden=$('notice').hidden=true;
 $('turbo').lastElementChild.textContent='Швидше';$('turbo').classList.remove('active');$('slow').classList.remove('active');
 HeistSound.reset();resume();hud()
}
function strokesReset(){
 strokeTime=2.6;justBumped=-55;simulated=simTime=bestHeight=topSpeed=0;slow=false;scaleTime=1;
 for(const info of trace.values()){info.air=info.lastSample=0;info.bounce=-2;info.trail=[]}
}
$('pause').onclick=$('help').onclick=()=>showPause(ended);
$('restart').onclick=restart;$('resume').onclick=resume;
$('clean').onclick=()=>picture(true);
$('expand').onclick=async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen()}catch{$('expand').hidden=true}};
$('fpsSwitch').onclick=()=>{$('fps').hidden=!$('fps').hidden;text('fpsSwitch',$('fps').hidden?'Показати FPS':'Сховати FPS')};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&started&&!paused&&!photo)showPause(ended)});
function size(){
 resize();const s=min(devicePixelRatio||1,1.55);
 guide.width=Math.round(W*s);guide.height=Math.round(H*s);ctx.setTransform(s,0,0,s,0,0)
}
let last=performance.now(),calcCost=0;
function mainLoop(stamp){
 requestAnimationFrame(mainLoop);
 const elapsed=(stamp-last)/1000,dt=clamp(elapsed,0,.068);last=stamp;
 if(document.hidden||paused||photo||dt<=0)return;
 const begin=performance.now();
 real+=dt;
 scaleTime=mix(scaleTime,slow?.31:freezes>0?.24:1,clamp(dt*17));
 freezes=max(0,freezes-dt);
 if(charging!==null)charge=clamp((real-charging)/.96);
 if(grip?.wheel&&real>=grip.until)releaseGrip(false);
 if(started){
  heistStep(dt*scaleTime);stepWorld(dt);drawGrains();celebrateStep(dt);
  if(!ended)HeistSound.tick(dt,chapter,intensity)
 }
 updateRobots(dt);calcCost+=performance.now()-begin;
 cameraStep(dt);environment(dt);searchLights(dt);occlusion();
 if(pendingPointer&&!action&&!grip&&(!ended||glory<3.2)){hover();pendingPointer=false;hintTime=real+1.12}
 else if(real>hintTime&&!$('pop').hidden){$('pop').hidden=true;if(!grip)light(null)}
 ShowFX.update(dt*scaleTime,real,intensity);
 draw();overlay(dt);hud();
 frameN++;perfT+=elapsed;
 if(perfT>=1){
  screenFPS=frameN/perfT;
  text('fps',Math.round(screenFPS)+' FPS · '+(calcCost/frameN).toFixed(1)+' мс');
  if(screenFPS<44){lowWindows++;if(lowWindows>=2&&renderScale>.66){renderScale*=.845;size();lowWindows=0}}
  else lowWindows=0;
  perfT=frameN=calcCost=0
 }
}
window.addEventListener('resize',size);
createMachines();handles.push(...crew.map(r=>r.m));
size();restart();cameraStep(0);updateRobots(0);occlusion();environment(0);draw();overlay(0);
$('loading').style.opacity='0';setTimeout(()=>$('loading').hidden=true,310);
requestAnimationFrame(mainLoop);

})();
