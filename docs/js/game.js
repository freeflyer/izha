;(()=>{
"use strict";
const T=Lib, $=id=>document.getElementById(id), sin=Math.sin, cos=Math.cos, PI=Math.PI, tau=PI*2, abs=Math.abs, max=Math.max, min=Math.min, exp=Math.exp, sqrt=Math.sqrt, pow=Math.pow,
  clamp=(a,b=0,c=1)=>max(b,min(a,c)), mix=(a,b,t)=>a+(b-a)*t, smooth=t=>clamp(t)**2*(3-2*clamp(t)), ramp=(a,b,t)=>smooth((t-a)/(b-a)),
  v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), q=()=>new T.Quaternion(), rnd=Math.random;
let seed=87091;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function pick(arr){return arr[Math.floor(rnd()*arr.length)]}
const lightRig={mix:{value:0}, light:{value:new T.Vector3(1,.87,.77)}, sheen:{value:new T.Vector3(.2,.67,1)},pulse:{value:0},direction:{value:new T.Vector3(.36,.8,-.47)}};
const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,16/9,1.8,1500),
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
  return 2700.0/(1500.-1498.2*d);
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
 float blur=clamp((abs(z-focus)-9.)*.165,0.,1.15);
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
 rgb+=(g-.5)*.009;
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
// A stationary plate has no moving support. While held, its velocity
// carries the contact points; other bodies respond via contact impulses.
function enableSuspension(){
 platter.type=T.Body.STATIC;platter.mass=0;
 platter.updateMassProperties();platter.updateInertiaWorld(true);
 platter.updateSolveMassProperties();platter.aabbNeedsUpdate=true;
 kitchen.broadphase.dirty=true
}
const mountPose={x:plateX,z:plateZ,vx:0,vz:0,pitch:0,roll:0,yaw:0,omega:0};
function resetMount(){
 Object.assign(mountPose,{x:plateX,z:plateZ,vx:0,vz:0,pitch:0,roll:0,yaw:0,omega:0});
 platter.position.set(plateX,0,plateZ);platter.quaternion.set(0,0,0,1);
 platter.velocity.setZero();platter.angularVelocity.setZero();platter.aabbNeedsUpdate=true;
 mountPose.lastY=mountPose.vRoll=mountPose.vPitch=mountPose.lift=mountPose.height=mountPose.vHeight=0;platter.force.setZero();platter.torque.setZero();enableSuspension();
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

// Distinguish low-amplitude solver noise in a loaded stack from real
// transport. Requiring a stationary contact patch over a time window
// avoids freezing an unsupported item at the apex of a throw.
const restState=new Map(objects.map(b=>[b,{p:cv(),q:q(),age:0,last:-1}]));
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
 for(const state of restState.values()){state.age=0;state.last=-1}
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
 for(const part of active){
  part.wakeUp();
  const state=restState.get(part);
  if(state)state.age=0
 }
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
  if(Math.abs(c.ni.y)<.43)continue;
  const a=c.ni.y>0?c.bi:c.bj,b=a===c.bi?c.bj:c.bi;
  const idle=restState.get(b);
  if(idle&&abs(a.velocity.y)<3&&Math.hypot(a.velocity.x,a.velocity.z)<2)idle.last=simTime;
  if(!a.actor||!b.actor||a===b||b===platter)continue;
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
function settleStack(){
 for(const [b,state] of restState){
  if(b.sleepState===2||simTime-state.last>.065||b.velocity.lengthSquared()>144){
   state.age=0;continue
  }
  if(!state.age){state.p.copy(b.position);state.q.copy(b.quaternion)}
  const angleError=1-abs(state.q.x*b.quaternion.x+state.q.y*b.quaternion.y+state.q.z*b.quaternion.z+state.q.w*b.quaternion.w);
  const extent=b.boundingRadius;
  if(state.p.distanceSquared(b.position)>.094**2||angleError*8*extent*extent>.164**2){
   state.age=0;continue
  }
  state.age+=step;
  if(state.age>.22){
   b.sleep();state.age=0
  }
 }
}
function advance(){
 kitchen.step(step);simTime+=step;contacts();
 if(!preparingLayout)settleStack();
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
let preparingLayout=true;
resetBodies();wakePile();
for(let i=0;i<84;i++)advance();
preparingLayout=false;
originalLinks=Array.from(connections.values());
for(const b of objects){
  b.actor.userData.home.copy(b.position);b.actor.userData.homeQ.copy(b.quaternion);
}
resetBodies();

// Apply once per fixed step before advance(). "ctrl" may be null. A
// critically damped drive limits acceleration even on a fast mouse flick.
function neutralStep(ctrl){
 const a=mountPose,dt=step,body=platter;
 if(a.height==null)a.height=0;
 function track(key,rate,target,frequency,limit,accel){
  const delta=target-a[key];
  let velocity=a[rate]||0;
  const dv=frequency*(delta*frequency-2*velocity)*dt;
  velocity=clamp(velocity+clamp(dv,-accel*dt,accel*dt),-limit,limit);
  if(abs(delta)+abs(velocity)/frequency<1e-5){a[key]=target;a[rate]=0;return}
  a[key]+=velocity*dt;a[rate]=velocity
 }
 const tx=ctrl?.move?clamp(ctrl.x,-8.25,8.25):a.x;
 const tz=ctrl?.move?clamp(ctrl.z,-4.92,1.55):a.z;
 track('x','vx',tx,26,47,940);track('z','vz',tz,26,44,940);
 a.x=clamp(a.x,-8.25,8.25);a.z=clamp(a.z,-4.92,1.55);
 track('roll','vRoll',ctrl?.lean?clamp(ctrl.roll||0,-.52,.52):0,20,2.39,32);
 track('pitch','vPitch',ctrl?.lean?clamp(ctrl.pitch||0,-.52,.52):0,20,2.39,32);
 if(ctrl?.turn&&Number.isFinite(ctrl.yaw)){
  const delta=ctrl.yaw-a.yaw;
  track('yaw','omega',a.yaw+Math.atan2(sin(delta),cos(delta)),21,7.6,65)
 }else{
  a.omega=clamp(a.omega*exp(-dt*2.24),-7.6,7.6);
  if(abs(a.omega)<.001)a.omega=0;
  a.yaw+=dt*a.omega
 }
 const targetQ=rot(0,0,1,a.roll).multiply(rot(1,0,0,a.pitch)).multiply(rot(0,1,0,a.yaw));
 const n=v(0,1,0).applyQuaternion(targetQ),slope=Math.hypot(n.x,n.z);
 // Keep the foot and the outer edge on or above the table as it tilts.
 track('height','vHeight',clamp(a.lift||0,0,4),24,40,940);
 const y=max(7.23*slope,13.31*slope-2.14*n.y)+a.height;
 a.lastY=y;
 const p=body.position;
 body.velocity.set((a.x-p.x)/dt,(y-p.y)/dt,(a.z-p.z)/dt);
 // Cannon integrates the world-space angular velocity with normalized
 // quaternion Euler steps. Use the inverse of the same update here.
 const d=targetQ.multiply(q().copy(body.quaternion).invert()).normalize();
 const f=2/(dt*(abs(d.w)<.01?(d.w<0?-.01:.01):d.w));
 body.angularVelocity.set(d.x*f,d.y*f,d.z*f);
 if(body.angularVelocity.length()>9)body.angularVelocity.scale(9/body.angularVelocity.length(),body.angularVelocity);
 const moving=body.velocity.lengthSquared()>1e-10||body.angularVelocity.lengthSquared()>1e-12;
 if(moving){
  if(body.type!==T.Body.KINEMATIC){body.type=T.Body.KINEMATIC;body.wakeUp()}
  disturb(body)
 }else{
  body.velocity.setZero();body.angularVelocity.setZero();
  body.type=T.Body.STATIC
 }
}

const upV=v(0,1,0),trace=new Map();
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

const rng=()=>rnd()*2-1, sq=x=>x*x, current={normal:1};
let t=0,grip=null,plateGrip=null,action=null,paused=false,intensity=0,rumble=0,calm=false;
const ctx=$('guide').getContext('2d');
const damp=(from,to,k,dt)=>mix(from,to,1-exp(-dt*k));
const objP=b=>vector(b.position),pxz=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const locationOnPlate=(x,y,z)=>vector(platter.pointToWorldFrame(cv(x,y,z)));
const typeOf=b=>b?.actor?.userData.key||'';
const canGrab=allTargets.concat(plate);
const zoomTo=(x,y)=>new T.Vector2((x/W)*2-1,1-(y/H)*2);
const S={},K={};
function fresh(){
 Object.assign(S,{stage:0,chords:0,route:0,started:false,firstTouch:-10,stageAt:0,meter:0,targets:[],fish:[],roofs:[],echoes:[],cross:0,foil:0,
  latch:0,open:false,spread:0,slip:0,spin:0,assist:0,caught:0,lift:0,storm:0,air:0,tilt:0,weight:0,
  pulse:0,stars:0,snap:0,lastWork:0,lastGesture:0,activeTime:0,score:0,streak:0,salt:0,hold:0,
  lastGlow:-10,feedback:'',until:0,returning:0,prompt:-10,bonus:0,rides:0,peaks:0,
  lidPop:0,reflections:0,ebb:0,replay:null,duet:false,second:null,handPath:[],lastKind:null,
  island:0,lobes:0,lastMiss:-2,foamy:0,cityLean:0,stalled:0});
 Object.assign(K,{awaken:0,fish:0,peel:0,fly:0,open:0,sea:0,stars:0,home:0,rift:0,zoom:0,net:0,whale:0,puff:0,step:0});
 t=rumble=intensity=0;grip=plateGrip=action=null
}
function tip(msg,duration=2.6){
 S.feedback=msg;S.until=t+duration
}
function waveAt(point,power=1){
 Melt.pulse(point,power);ShowFX.emit('shock',point,power*.67);
 rumble=max(rumble,.31*power)
}
function spark(point,power=1){
 ShowFX.emit('sparks',point,power);ShowFX.emit('fireworks',point,.66*power);
 rumble=max(rumble,.43*power)
}
function showPoint(body){
 const p=objP(body);p.y+=.34;return p
}
fresh();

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
   u.addScaledVector(n,-vn);
   // Sliding friction is limited by the normal impulse. Slow grains on
   // a shallow slope may stick, a fast stream keeps its momentum.
   const mu=a.inside?.285:.18;
   u.multiplyScalar(Math.max(0,1-friction+mu*vn/Math.max(.001,u.length())));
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
 // Spatial hashing, not a rigid-body broadphase per egg. Use linked lists
 // and clear only occupied grid cells.
 function repel(){
  let total=0;
  for(let i=0;i<count;i++){
   const a=grains[i],p=a.p;
   const x=Math.floor(p.x*spread)+32,y=Math.floor(p.y*spread)+2,z=Math.floor(p.z*spread)+32;
   if(a.inside&&locked)continue;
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
      ub.x+=dx*approach;ub.y+=dy*approach;ub.z+=dz*approach;
      const tx=ua.x-ub.x,ty=ua.y-ub.y,tz=ua.z-ub.z;
      const damping=Math.min(.23,-.19*approach/(inv*Math.sqrt(tx*tx+ty*ty+tz*tz+.0001)));
      ua.x-=tx*damping;ua.y-=ty*damping;ua.z-=tz*damping;
      ub.x+=tx*damping;ub.y+=ty*damping;ub.z+=tz*damping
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
  if(count-spilled<82)return;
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
 // Once packed, the vessel supports the grains through a contact network.
 // Resolve compression as the load settles, then stop integrating tiny
 // residual speeds. A changing vessel pose or a returning grain wakes it.
 let heldTime=0,stillTime=0,locked=false,lastSpilled=0,idle=false,wasSealed=false;
 function insideReset(){
  heldTime=stillTime=lastSpilled=0;idle=locked=wasSealed=false;
  lastJar.copy(jar.position);lastQ.copy(jar.quaternion);
  spilled=0;
  for(const a of grains){
    a.p.copy(a.origin).applyQuaternion(lastQ).add(lastJar);a.vel.set(0,0,0);
    a.inside=true;a.escaped=false
  }
  setMass()
 }
 function update(){
  jarQ.copy(jar.quaternion).invert();
  mouth.copy(lid.position).sub(jar.position).applyQuaternion(jarQ);
  lidNormal.copy(up).applyQuaternion(lid.quaternion).applyQuaternion(jarQ);
  const sealed=mouth.x*mouth.x+mouth.z*mouth.z<.36&&Math.abs(mouth.y-3.49)<.23&&Math.abs(lidNormal.y)>.985;
  const parked=sealed===wasSealed&&jar.position.distanceSquared(lastJar)<1e-13&&1-Math.abs(lastInv.copy(jar.quaternion).dot(lastQ))<1e-12;
  wasSealed=sealed;
  const noWind=typeof crew==='undefined'||!crew.some(r=>r.active&&(r.fly||r.b?.sleepState!==2));
  const quiet=noWind&&platter.type===T.Body.STATIC&&objects.every(b=>b.sleepState===2);
  if(quiet&&idle&&parked)return;
  if(spilled!==lastSpilled||!parked){heldTime=0;locked=false}
  if(quiet&&parked&&spilled===lastSpilled)stillTime+=step;else stillTime=0;
  lastSpilled=spilled;idle=stillTime>1.5;
  if(parked)heldTime+=step;
  const settle=clamp((heldTime-.12)/.59);
  if((idle||locked&&spilled===0)&&parked)return;

  plateQ.copy(platter.quaternion).invert();lidQ.copy(lid.quaternion).invert();
  const full=sealed&&!spilled;
  // The packed interior moves with the vessel while the cap is sealed.
  // On release each grain inherits the vessel's translational and angular velocity.
  if(full&&parked)return;
  if(full){
   lastInv.copy(lastQ).invert();
   for(const a of grains){
    a.p.sub(lastJar).applyQuaternion(lastInv).applyQuaternion(jar.quaternion);
    a.vel.crossVectors(jar.angularVelocity,a.p).add(jar.velocity);
    a.p.add(jar.position)
   }
  }else{

   for(const rec of inverseGaps){
    rec.inv.copy(rec.b.quaternion).invert();
    if(rec.b.actor.userData.key==='bread')rec.inv.premultiply(tmpBread.copy(rec.turn).invert())
   }
   for(const a of grains){
    const u=a.vel,p=a.p;
    if(a.inside&&locked)continue;
    u.addScaledVector(kitchen.gravity,step*(a.inside?1-settle:1));
    u.multiplyScalar(a.inside?.984-.61*settle:.998).clampLength(0,186);
    p.addScaledVector(u,step)
   }
   repel();if(!locked)pressure();
   for(const a of grains){
    const p=a.p;
    if(a.inside&&locked)continue;
    jarContact(a,sealed);
    if(!sealed||!a.inside)lidContact(a);
    if(a.inside)continue;
    bowl(a);

    for(let i=0;i<inverseGaps.length;i++)hitProp(a,inverseGaps[i]);
    if(p.y<R)contact(a,null,normal.set(0,1,0),R-p.y,.35,.131);
    if(p.y>edges.ceiling-R)contact(a,null,normal.set(0,-1,0),p.y+R-edges.ceiling,.49);
    if(p.x<edges.left+R)contact(a,null,normal.set(1,0,0),edges.left+R-p.x);
    if(p.x>edges.right-R)contact(a,null,normal.set(-1,0,0),p.x+R-edges.right);
    if(p.z<edges.far+R)contact(a,null,normal.set(0,0,1),edges.far+R-p.z);
    if(p.z>edges.near-R)contact(a,null,normal.set(0,0,-1),p.z+R-edges.near)
   }
   setMass();
   if(heldTime>1.2&&!locked&&lastSpilled===spilled){
    locked=true;for(const a of grains)if(a.inside)a.vel.set(0,0,0)
   }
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
 function pop(number,to){
    // A pressurized pulse from the whale vents parcels through the open neck.
    if(number<=0)return;
    locked=idle=false;heldTime=stillTime=0;
    const axis=v(0,1,0).applyQuaternion(jar.quaternion);
    const origin=vector(jar.position).addScaledVector(axis,lip+.45);
    const top=grains.filter(a=>a.inside).sort((a,b)=>axis.dot(b.p)-axis.dot(a.p));
    for(const a of top.slice(0,number)){
     a.inside=false;a.escaped=true;spilled++;
     a.p.copy(origin).add(v(rng()*1.83,rng()*.4,rng()*1.83));
     const sec=.154+.032*rnd();
     a.vel.copy(to).sub(a.p).divideScalar(sec).add(v(rng()*17,gravity*sec*.5+12*rnd(),rng()*17));
    }
    setMass()
   }
   return {reset:insideReset,step:update,draw,slip,mesh,mx,pop}
})();
const grainCount=grains.length,grainMesh=roeSim.mesh,grainMX=roeSim.mx;
let spilled=0;
function resetGrains(){roeSim.reset()}
function stepRoe(){roeSim.step()}
function drawGrains(){roeSim.draw()}
function roeSlip(x,z){return roeSim.slip(x,z)}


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

// The cheese film is a damped membrane in plate coordinates (cm, s).
// Its outer edge is pinned to the porcelain. Each contact can exchange
// momentum with several nearby samples, including a stretched strand.
const Melt=(()=>{
 const root=new T.Group();
 root.visible=false;scene.add(root);
 const N=55,M=N*N,C=(N-1)/2,dx=.475,R=11.89;
 const h=new Float32Array(M),speed=new Float32Array(M),bed=new Float32Array(M);
 const nodes=[],indices=[],axis=v(),inv=q(),up=v(),tmp=v(),tmpQ=q(),force=cv();
 const anchor=v(),tip=v(),foot=v(),local=v(),tail=v(),attach=v();
 const bodies=objects.map(b=>({b,delay:0,down:0}));
 const knit=6,rings=19,sides=7,threadIndices=[];
 let link=null,alive=0,fade=0,energy=0,tug=0,dormant=true;
 const uniforms={strength:{value:0},shade:{value:Array.from({length:objects.length},()=>new T.Vector4(0,-99,0,0))}};
 const skin=new T.ShaderMaterial({
  uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
  vertexShader:`
   varying vec3 P,V,N;
   varying vec2 lift;
   varying float occ;
   uniform vec4 shade[${objects.length}];
   void main(){
    P=position; lift=uv;
    vec4 W=modelMatrix*vec4(position,1.);
    V=cameraPosition-W.xyz;
    N=mat3(modelMatrix)*normal;
    float sum=0.;
    for(int i=0;i<${objects.length};i++){
     vec3 d=shade[i].xyz-W.xyz;
     float f=shade[i].w;
     d.xz-=d.y*vec2(.16,-.22);
     float k=f*f/(dot(d,d)+.2);
     sum+=min(k,1.3)*min(k,1.)*smoothstep(-.8,.31,d.y);
    }
    occ=.31+.69*exp(-sum*.74);
    gl_Position=projectionMatrix*viewMatrix*W;
   }`,
  fragmentShader:`
   varying vec3 P,V,N;
   varying vec2 lift;
   varying float occ;
   uniform float strength;
   vec3 hash3(vec2 p){
    vec3 x=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    x+=dot(x,x.yzx+33.33);return fract((x.xxy+x.yzz)*x.zyx);
   }
   float butterNoise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash3(i).x,hash3(i+vec2(1,0)).x,f.x),
     mix(hash3(i+vec2(0,1)).x,hash3(i+1.).x,f.x),f.y);
   }
   // Signed distance to air pockets. Neighboring cells use different
   // radii so their liquid menisci catch the window at different angles.
   float bubbles(vec2 p){
    vec2 cell=floor(p),f=fract(p);float gap=1.;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
     vec2 delta=vec2(float(i),float(j));vec3 rnd=hash3(cell+delta);
     float r=.043+.29*rnd.z*rnd.z;
     gap=min(gap,length(delta+.19+.62*rnd.xy-f)-r);
    }
    return gap;
   }
   void main(){
    vec3 n=normalize(N);vec3 eye=normalize(V);
    if(dot(n,eye)<0.)n=-n;
    float strand=lift.y;
    vec2 st=P.xz+vec2(.15,-.31)*P.y;
    float fleck=butterNoise(st*6.14),flow=butterNoise(.46*st+.042*fleck);
    vec2 wax=st+vec2(.73*flow,.66*butterNoise(st.yx*.51));
    float pocket=bubbles(wax*1.27);
    float lace=bubbles(wax*vec2(.48,.38));
    float domain=length(P.xz)-10.35-(flow-.45)*2.36-strength*.79;
    float thin=.41+.35*strength+.87*lift.x;
    float d=min(-domain,min(pocket+.16+.1*lift.x,lace-.139+.17*thin+.16*(flow-.5)));
    d=mix(d,.19,strand);
    float roll=smoothstep(-.02,.165,d);
    float ripple=.041*flow+.002*fleck+mix(.046*roll+.015*smoothstep(-.13,.14,pocket),0.,strand);
    vec3 worldP=-V,dp=dFdx(worldP),dq=dFdy(worldP);
    vec3 nx=cross(dq,n),ny=cross(n,dp);
    float det=dot(dp,nx);
    n=normalize(n-sign(det)*(nx*dFdx(ripple)+ny*dFdy(ripple))/max(.000001,abs(det)));
    float coverage=smoothstep(-.012,.021,d);
    float reveal=smoothstep(.42,.75,.49*flow+.68*strength+.14*fleck+.39*lift.x+strand);
    if(coverage<.005||reveal<.008)discard;
    vec3 refl=reflect(-eye,n);
    float fres=pow(clamp(1.-dot(n,eye),.0,1.),2.8);
    float sunny=max(0.,dot(n,normalize(vec3(.43,.84,-.38))));
    float veins=smoothstep(.82,.98,butterNoise(vec2(st.x+.64*st.y,st.y-.35*st.x)*vec2(.45,3.6)));
    vec3 butter=mix(vec3(.913,.421,.067),vec3(1.,.862,.447),.11+.72*flow+.115*fleck);
    butter=mix(butter,vec3(1.,.88,.56),.32*strand+.18*veins+.34*(1.-roll));
    float glint=pow(max(0.,dot(refl,normalize(vec3(.39,.65,-.59)))),78.);
    float soft=pow(max(0.,dot(refl,normalize(vec3(-.37,.79,-.48)))),21.);
    vec2 pane=abs(refl.xz-vec2(-.19,-.56));
    float sky=(1.-smoothstep(.0,.055,max(pane.x-.37,pane.y-.036)))*smoothstep(.1,.54,refl.y);
    float blinds=.63+.37*smoothstep(.02,.16,abs(sin((refl.x+.24*refl.z)*29.)));
    vec3 rgb=butter*(.68+.22*sunny+.11*n.y)*occ;
    rgb+=vec3(1.,.96,.79)*(.63*glint+.09*soft+.21*sky*blinds+.39*fres)*(.48+.52*occ);
    rgb+=vec3(.15,.085,.022)*(strand+lift.x*.66);
    rgb+=vec3(.18,.108,.03)*(1.-roll)*(.3+.7*sunny)*(.33+lift.x);
    float alpha=(.53+.23*roll+.16*fres+.17*strand+.08*lift.x)*coverage*reveal;
    gl_FragColor=vec4(rgb,clamp(alpha,0.,.99)*smoothstep(.0,.27,strength));
   }`
 });
 skin.forceSinglePass=true;
 function geometry(size,faces,order){
  const g=new T.BufferGeometry();
  const attr=(key,n)=>{
   const a=new T.Float32BufferAttribute(new Float32Array(n*size),n);g.setAttribute(key,a);return a
  };
  const p=attr('position',3),n=attr('normal',3),uv=attr('uv',2);
  g.setIndex(faces);
  const m=new T.Mesh(g,skin);m.frustumCulled=false;m.renderOrder=order;
  m.raycast=()=>{};root.add(m);
  return {p,n,uv,m,flush(){p.needsUpdate=n.needsUpdate=uv.needsUpdate=true}}
 }
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const k=i+N*j,x=(i-C)*dx,z=(j-C)*dx,r=Math.hypot(x,z);
  bed[k]=floorY(r)+.055+.008*sin(3.2*x+.3*z)+.012*cos(2.1*z-.29*x);
  if(r<R)nodes.push(k);
  if(i<N-1&&j<N-1&&r<R+.45)indices.push(k,k+N,k+1,k+N,k+N+1,k+1)
 }
 for(let s=0;s<knit;s++)for(let i=1;i<rings;i++)for(let j=0;j<sides;j++){
  const base=(rings*s+i)*sides,k=base+j,l=base+(j+1)%sides;
  threadIndices.push(k-sides,l-sides,k,l-sides,l,k)
 }
 const sheet=geometry(M,indices,1),strands=geometry(knit*rings*sides,threadIndices,2);
 for(let i=0;i<M;i++){
  sheet.p.setXYZ(i,(i%N-C)*dx,bed[i],(Math.floor(i/N)-C)*dx);sheet.n.setXYZ(i,0,1,0)
 }
 function frame(){
  inv.copy(platter.quaternion).invert();up.set(0,1,0).applyQuaternion(platter.quaternion)
 }
 function point(p,out){return out.copy(p).sub(platter.position).applyQuaternion(inv)}
 function pin(p,limit){
  const d=Math.hypot(p.x,p.z);
  if(d>limit){p.x*=limit/d;p.z*=limit/d}
  return p
 }
 function address(x,z){return Math.round(C+x/dx)+N*Math.round(C+z/dx)}
 function impulse(x,z,v0,reach){
  const a=Math.round(C+x/dx),b=Math.round(C+z/dx),n=Math.ceil(reach/dx);
  for(let j=max(1,b-n);j<=min(N-2,b+n);j++)for(let i=max(1,a-n);i<=min(N-2,a+n);i++){
   const k=j*N+i,dr=((i-C)*dx-x)**2+((j-C)*dx-z)**2;
   const weight=max(0,1-dr/(reach*reach));
   speed[k]=clamp(speed[k]+v0*weight*weight,-36,49)
  }
  dormant=false
 }
 function pulse(p,power=1){
  if(!p||!Number.isFinite(p.x+p.z))return;
  frame();pin(point(p,tmp),10.36);
  const a=clamp(power,0,1.8);
  if(!a)return;
  impulse(tmp.x,tmp.z,31*a,2.42+.27*a);
  energy=max(energy,min(1,a))
 }
 function underside(b){
  const d=b.actor?.userData;if(!d)return 0;
  if(!d.points?.length)return (d.r||1)*.962;
  axis.copy(up).applyQuaternion(tmpQ.copy(b.quaternion).invert());
  let depth=0;
  for(const p of d.points)depth=max(depth,-axis.dot(p));
  return depth
 }
 function start(b,source){
  link=b;alive=0;fade=0;tug=0;
  pin(point(source||b.position,anchor),10.55);
  // The strand tracks a material point on the held object as it rotates.
  attach.copy(up).multiplyScalar(-underside(b)*.83).applyQuaternion(tmpQ.copy(b.quaternion).invert());
  foot.copy(anchor);tail.copy(anchor);
  tip.copy(attach).applyQuaternion(b.quaternion).add(b.position);
  point(tip,tip);tail.copy(tip)
 }
 // Advance the membrane at the same fixed timestep as the rigid bodies.
 function physics(dt,grip,amount){
  if(!(amount>0)){
   if(!dormant||link||root.visible)reset();
   return
  }
  const b=grip?.b;
  if(dormant&&!b&&!link)return;
  frame();
  if(b&&b!==platter&&b!==link){
   point(b.position,local);
   if(Math.hypot(local.x,local.z)<13.35&&local.y>-1)start(b,grip.source)
  }
  if(link&&link===b){
   alive+=dt;fade=1;
   tip.copy(attach).applyQuaternion(link.quaternion).add(link.position);point(tip,tip);
   // The foot creeps towards the moving contact. A quick pull lags,
   // drawing a hank of strings across the pool.
   foot.lerp(tip,1-exp(-dt*3.05));pin(foot,10.42);
   foot.y=floorY(Math.hypot(foot.x,foot.z))+.08;
   tail.copy(tip);
   const span=foot.distanceTo(tip);
   const stick=ramp(22,12,span)*ramp(.01,.15,alive);
   const height=clamp(tip.y-foot.y,0,2.26);
   tug=stick*clamp((span-.1)/1.25);
   const k=address(foot.x,foot.z);
   const pull=(height*stick-h[k])*1540-37*speed[k];
   impulse(foot.x,foot.z,clamp(dt*pull,-8,8),2.76);
   // Reaction on the fingers is finite even on a teleporting pointer.
   if(tug>0&&link.mass>0){
    tmp.copy(foot).sub(tip).applyQuaternion(platter.quaternion).normalize();
    const f=dt*min(1.48,link.mass*128)*tug*amount;
    force.set(tmp.x*f,tmp.y*f,tmp.z*f);
    link.applyImpulse(force)
   }
   energy=max(energy,.35*stick)
  }else if(link){
   fade=max(0,fade-3.25*dt);tug*=exp(-dt*4);
   tail.lerp(foot,1-exp(-dt*(3.6+9*(1-fade))));
   if(!fade){link=null;tug=0}
  }
  // A centered five-point stencil with a pinned edge. The Courant
  // number is .41, below the 2-D stability limit of 1/sqrt(2).
  const c2=23.4**2/(dx*dx),friction=exp(-dt*4.92);
  let motion=0;
  for(let i=0;i<nodes.length;i++){
   const k=nodes[i];
   const lap=h[k-N]+h[k+N]+h[k-1]+h[k+1]-4*h[k];
   speed[k]=(speed[k]+dt*(c2*lap-47*h[k]))*friction
  }
  for(let i=0;i<nodes.length;i++){
   const k=nodes[i];
   h[k]=clamp(h[k]+speed[k]*dt,-.73,2.34);
   motion=max(motion,abs(speed[k])+8*abs(h[k]))
  }
  energy=max(0,energy-dt*.89);
  for(const obj of bodies){
   const {b:body}=obj;
   obj.delay=max(0,obj.delay-dt);
   if(body===b||body.mass>.07){obj.down=0;continue}
   point(body.position,local);
   const rad=Math.hypot(local.x,local.z);
   if(rad>11.7||local.y<.1){obj.down=0;continue}
   const k=address(local.x,local.z);
   const dy=local.y-underside(body)-floorY(rad);
   const vy=up.dot(body.velocity);
   // Only a new landing excites another wave, never a static load.
   if(dy<.21&&dy>-.43&&obj.down>31&&obj.delay<=0&&energy>.05){
    impulse(local.x,local.z,-min(21,obj.down*.48),1.95);
    obj.delay=.19
   }
   obj.down=-vy;
   if(obj.delay||energy<.16||dy<-.4||dy>.18+max(0,h[k])||speed[k]<5.3||vy>8)continue;
   const dv=amount*min(33,(speed[k]-2.4)*1.38)*min(1,.033/body.mass);
   if(dv<5)continue;
   disturb(body);
   force.set(up.x,up.y,up.z);force.scale(body.mass*dv,force);
   body.applyImpulse(force);
   impulse(local.x,local.z,-dv*min(.8,body.mass/.035),1.68);
   obj.delay=.31
  }
  if(!link&&motion<.008&&energy<=0){
   h.fill(0);speed.fill(0);dormant=true
  }
 }
 const rowY=new Float32Array(M),strandPath=Array.from({length:rings},()=>v());
 const radial=v(),cross=v(),dir=v(),along=v(),from=v(),to=v();
 function drawStrings(amount){
  const length=tail.distanceTo(foot);
  strands.m.visible=!!link&&tug*fade>.018&&length>.23;
  if(!strands.m.visible)return;
  const reach=clamp(length/9),weight=tug*fade*amount;
  const own=link.actor?.userData;
  const radius=clamp((own?.r||1)*.49,.36,1.17);
  for(let s=0;s<knit;s++){
   const a=s*2.399+.12*sin(alive*4+s),x=cos(a),z=sin(a);
   const wide=s===0?.12:.75+s*.163;
   from.copy(foot);from.x+=x*wide;from.z+=z*wide;pin(from,11.42);
   const k=address(from.x,from.z);
   from.y=rowY[k]-.032;
   to.copy(tail);to.x+=x*radius*fade*(s===0?.08:.64);to.z+=z*radius*fade*(s===0?.08:.64);
   const sag=min(1.76,.016*(abs(to.x-from.x)**2+abs(to.z-from.z)**2)+.096*length);
   for(let i=0;i<rings;i++){
    const t=i/(rings-1),arc=4*t*(1-t),p=strandPath[i];
    p.copy(from).lerp(to,t);
    const curl=arc*(.19*sin(a*3+alive*4.1+t*3.5)+.061*cos(8*t+alive*6));
    p.x+=z*curl;p.z-=x*curl;
    p.y-=sag*arc*(.77+.19*x);
    if(Math.hypot(p.x,p.z)<12.9)p.y=max(p.y,floorY(Math.hypot(p.x,p.z))+.022)
   }
   for(let i=0;i<rings;i++){
    const p=strandPath[i],t=i/(rings-1);
    along.copy(strandPath[min(i+1,rings-1)]).sub(strandPath[max(0,i-1)]);
    if(along.lengthSq()<.00001)along.set(0,1,0);else along.normalize();
    if(i===0){cross.set(1,0,0);if(abs(along.x)>.91)cross.set(0,0,1)}
    // Parallel transport avoids twisting the thin glints at a bend.
    radial.crossVectors(along,cross).normalize();cross.crossVectors(radial,along).normalize();
    const neck=.075+(.41+.07*x)*pow(1-t,5)+.162*pow(t,5);
    const thick=neck*(s===0?1.65:.83+.15*z)*sqrt(weight)/(1+.92*reach);
    for(let j=0;j<sides;j++){
     const n=(s*rings+i)*sides+j;
     dir.copy(radial).multiplyScalar(cos(j*tau/sides)).addScaledVector(cross,sin(j*tau/sides));
     strands.p.setXYZ(n,p.x+dir.x*thick,p.y+dir.y*thick,p.z+dir.z*thick);
     strands.n.setXYZ(n,dir.x,dir.y,dir.z);strands.uv.setXY(n,weight,1)
    }
   }
  }
  strands.flush()
 }
 // Contact patches limit the visible surface. The pressure wave still
 // travels under a slice, but the film cannot pass through its underside.
 const clearance=new Float32Array(M);
 function maskFood(){
  clearance.fill(3);
  frame();
  for(const b of objects){
   point(b.position,local);
   const meta=b.actor.userData;
   const r=(meta.key==='fork'?.94:meta.r||1)*1.22;
   if(local.y<0||Math.hypot(local.x,local.z)>R+r)continue;
   const base=local.y-underside(b);
   if(base>5)continue;
   const x=Math.round(C+local.x/dx),z=Math.round(C+local.z/dx),n=Math.ceil(r/dx);
   for(let j=max(0,z-n);j<=min(N-1,z+n);j++)for(let i=max(0,x-n);i<=min(N-1,x+n);i++){
    const d2=((i-C)*dx-local.x)**2+((j-C)*dx-local.z)**2;
    if(d2>r*r)continue;
    const k=j*N+i;
    const rim=ramp(.2,1,d2/(r*r));
    clearance[k]=min(clearance[k],max(.022,base-bed[k]-.06)+2.46*rim)
   }
  }
 }
 let previous=-1,redraw=true;
 function update(dt,t,grip,amount){
  root.visible=amount>0;
  if(!root.visible)return;
  root.position.copy(platter.position);root.quaternion.copy(platter.quaternion);
  uniforms.strength.value=clamp(amount);
  for(let i=0;i<objects.length;i++){
   const b=objects[i],p=b.position,d=b.actor.userData;
   uniforms.shade.value[i].set(p.x,p.y,p.z,d.key==='fork'?.76:d.key==='bread'?2.88:d.r*.89)
  }
  if(previous===amount&&dormant&&!redraw)return;
  previous=amount;redraw=!dormant;
  const lift=.29+.71*amount;
  if(!dormant)maskFood();else clearance.fill(3);
  for(let k=0;k<M;k++){
   const delta=min(h[k]*lift,clearance[k]);
   rowY[k]=bed[k]+.068*amount+max(-.036-.038*amount,delta);
   sheet.p.setY(k,rowY[k]);
   sheet.uv.setXY(k,clamp(abs(h[k])*1.84+abs(speed[k])*.044),0)
  }
  for(let k=N+1;k<M-N-1;k++){
   dir.set(rowY[k-1]-rowY[k+1],2*dx,rowY[k-N]-rowY[k+N]).normalize();
   sheet.n.setXYZ(k,dir.x,dir.y,dir.z)
  }
  sheet.flush();drawStrings(amount)
 }
 function reset(){
  h.fill(0);speed.fill(0);energy=tug=alive=fade=0;link=null;
  dormant=redraw=true;root.visible=strands.m.visible=false;
  for(const obj of bodies)obj.down=obj.delay=0
 }
 reset();
 return {reset,update,step:physics,pulse}
})();

// All four swimmers share one vertex layout and one shader program.
// X points down the spine. A single indexed mesh includes the skin, fins and corneas.
const Swimmers=(()=>{
  const specs=[
    // breadth, depth, muzzle, eye radius, back, flank, nacre, fins, caudal beat
    [2.24,2.34,-2.16,.57,0x092258,0x137ccc,0x60dced,0x205da9,3.65],
    [1.48,1.98,-2.37,.48,0xb72d30,0xff9221,0xffed81,0xe03923,6.2],
    [1.16,1.48,-2.46,.415,0x1a1b85,0x068eca,0x53ffe4,0x1a47bf,7.1],
    [1.32,2.27,-2.29,.52,0x501882,0xc148ae,0xffba7c,0x95146e,5.4]
  ];
  const rgb=n=>v((n>>16)/255,((n>>8)&255)/255,(n&255)/255);
  const vs=`
    attribute vec4 part;
    attribute vec3 lid;
    uniform float beat, species, load, swell, blink;
    varying vec3 P,N,L;
    varying vec4 S;
    // Bend the spine around its neutral axis. The caudal wave propagates
    // from shoulder to tip. Cetaceans undulate vertically, fish laterally.
    void main(){
      vec3 p=position-lid*blink;
      vec3 n=normal;
      S=part; L=position;
      bool whale=species<.5;
      float strength=whale?.158:.203;
      float h=max(0.,p.x+.52);
      float phase=beat-.52*h;
      float amount=strength*h*h/(2.1+h);
      float wave=amount*sin(phase);
      float slope=strength*h*(4.2+h)/((2.1+h)*(2.1+h))*sin(phase)-.52*amount*cos(phase);
      float c=inversesqrt(1.+slope*slope), s=slope*c;
      if(part.x>1.5){
        // Flippers flap about their insertion. Trailing edges lag the leading ray.
        float ray=part.z;
        float flap=sin(beat*.82-1.22*ray-part.y*.55+part.w*.21);
        if(part.x<2.5){
          p.y+=flap*ray*(.54+.15*load);
          p.z-=part.w*flap*ray*.26;
          n.yz=mat2(1.,-.19*flap*part.w,.19*flap*part.w,1.)*n.yz;
        }else if(part.x<3.5){
          p.z+=.25*flap*ray;
        }else if(whale){
          p.y+=.20*flap*ray;
        }else{
          p.z+=.31*flap*ray;
        }
      }
      if(whale){
        p.xy=vec2(p.x-p.y*s,wave+p.y*c);
        n.xy=mat2(c,s,-s,c)*n.xy;
      }else{
        p.xz=vec2(p.x-p.z*s,wave+p.z*c);
        n.xz=mat2(c,s,-s,c)*n.xz;
      }
      // A soft cheek expands below each eye, the eyes ride on the skin.
      vec2 cheek=(position.xy-vec2(-1.75,.37))*vec2(.76,.84);
      float pressure=swell*exp(-dot(cheek,cheek));
      p.z*=1.+.38*pressure;
      p.y-=.22*pressure;
      n.xy+=.55*cheek*pressure;
      vec4 world=modelMatrix*vec4(p,1.);
      P=world.xyz;
      N=normalize(vec3(vec4(normalMatrix*n,0.)*viewMatrix));
      gl_Position=projectionMatrix*viewMatrix*world;
    }`;
  const fs=`
    varying vec3 P,N,L;
    varying vec4 S;
    uniform vec3 backInk, sideInk, nacre, silk;
    uniform float species, seconds, load, swell, smile, beat, eyeAt, height, blink;
    float disc(vec2 q,float size,float soft){
      return 1.-smoothstep(size-soft,size+soft,length(q));
    }
    float sq(float a){return a*a;}
    float line(float d,float width,float blur){
      return 1.-smoothstep(width-blur,width+blur,abs(d));
    }
    vec3 eye(vec2 uv){
      vec2 q=uv-vec2(-.12+.066*sin(seconds*1.27)+.08*load,.03+.063*cos(seconds*1.84));
      float d=length(q);
      vec3 ink=vec3(.025,.04,.098);
      vec3 col=mix(vec3(.57,.80,.94),vec3(1.,.995,.92),1.-smoothstep(.36,1.,uv.y));
      col=mix(col,ink,smoothstep(.885,.984,length(uv)));
      vec3 iris=mix(vec3(.02,.11,.26),mix(nacre,vec3(.1,.62,1.),.28),smoothstep(.2,.9,-q.y+.45));
      iris*=.92+.08*cos(31.*atan(q.y,q.x+.0001)+3.*d);
      col=mix(col,ink,disc(q,.814,.022));
      col=mix(col,iris,disc(q,.742,.018));
      col=mix(col,vec3(.018,.022,.071),disc(q,.568+.041*load,.019));
      col+=vec3(.18,.27,.37)*disc(q-vec2(-.04,.62),.61,.29);
      col=mix(col,vec3(1.),disc(q-vec2(-.255,.295),.211,.034));
      col+=vec3(.8,.94,1.)*disc(q-vec2(.25,.153),.092,.018);
      col+=vec3(.6,.85,1.)*disc(q-vec2(.045,-.41),.046,.016);
      return mix(col,ink,smoothstep(.73,.975,blink));
    }
    void main(){
      vec3 n=normalize(N),viewDir=normalize(cameraPosition-P);
      if(dot(n,viewDir)<0.) n=-n;
      vec3 dark=vec3(.027,.04,.108);
      vec3 gold=vec3(1.,.806,.29);
      vec3 white=vec3(.98,1.,.956);
      bool whale=species<.5;
      if(S.x>.5 && S.x<1.5){
        // Keep the far cornea behind the silhouette for steep table views.
        if(dot(normalize(N),viewDir)<.23)discard;
        gl_FragColor=vec4(eye(S.yz),1.);return;
      }
      float x=L.x, y=L.y/height;
      float gloss=.74, unlit=0.;
      vec3 albedo;
      if(S.x<.5){
        float side=S.z;
        float az=S.y;
        float shoulder=smoothstep(-2.05,.6,x);
        albedo=mix(sideInk,backInk,smoothstep(.22,.99,side));
        albedo=mix(albedo,nacre,.59*(1.-smoothstep(-.23,.32,side)));
        float bands=sin(12.*az+2.*sin(x*1.61)+seconds*.47);
        float pulse=pow(max(0.,sin(2.56*x+3.4*az-seconds*2.15)),7.);
        if(whale){
          // Constellations of mother-of-pearl on the back and the base of the tail.
          vec2 p=vec2(x*1.95,az*4.8);
          p.x+=.5*mod(floor(p.y),2.);
          float seed=fract(sin(dot(floor(p),vec2(54.79,38.12)))*378.97);
          float fleck=disc(fract(p)-.5,.035+.173*seed,.045);
          albedo=mix(albedo,nacre,fleck*shoulder*(.25+.48*seed)*smoothstep(.2,.51,side));
          albedo+=nacre*.075*pulse*shoulder;
          float arc=az+.063*sin(2.6*x+seconds*.69)+.04*sin(5.*x-seconds*.29);
          float sheen=pow(.5+.5*sin(16.*arc+2.3*sin(x*.81+seconds*.37)),8.);
          albedo+=nacre*.049*sheen*smoothstep(.39,.84,side);
        }else{
          // Staggered scallops and a narrow glancing reflection on each scale.
          vec2 p=vec2(2.9*x,az*5.38);
          p.x+=.5*mod(floor(p.y),2.);
          vec2 t=fract(p)-.5;
          float shell=t.x+.92*t.y*t.y-.18;
          float strength=shoulder*(1.-smoothstep(1.65,3.09,x))*smoothstep(-.3,.15,side);
          float stripe=.5+.5*sin(x*4.32+side*1.83);
          if(species>2.5) albedo=mix(albedo,backInk,.42*stripe*strength);
          else if(species>1.5) albedo=mix(albedo,nacre,.76*line(side-.28-.07*sin(3.*x),.049,.04)*shoulder);
          else albedo=mix(albedo,gold,.45*stripe*shoulder);
          float glint=line(shell,.046,.041);
          albedo+=strength*(glint*mix(nacre,gold,.32)*(.20+.54*pulse)-.102*line(shell-.105,.06,.05));
          albedo+=strength*nacre*.086*bands;
          unlit+=max(0.,strength*glint*pulse)*.36;
        }
        float m=clamp((x+3.8)/1.94,0.,1.);
        float lip=.057-.078*sin(m*3.14159)+(.085+.063*smile-.066*load)*m*m*m;
        float under=mix(lip-.016,-.23+.19*shoulder,smoothstep(-2.57,-.23,x));
        float belly=1.-smoothstep(under-.022,under+.022,y);
        vec3 porcelain=mix(vec3(.45,.74,.91),white,smoothstep(-.89,.07,side));
        if(!whale)porcelain=mix(porcelain,vec3(1.,.90,.60),.41);
        if(whale){
          float flute=line(fract((y+.105*sin(1.2*x))*8.)-.5,.064,.055);
          porcelain*=1.-.066*flute*smoothstep(.04,.28,under-y);
          float vent=length(vec2((x+.72)*4.1,(az-1.5708)*16.));
          albedo=mix(albedo,nacre,.32*line(vent-1.,.18,.12));
          albedo=mix(albedo,dark,1.-smoothstep(.71,.92,vent));
        }
        albedo=mix(albedo,porcelain,belly);
        // Rosy cheeks, pinprick freckles and eyebrows follow the front half.
        vec2 cheek=vec2((x-eyeAt-.53)*1.71,(y-.28)*6.8);
        albedo=mix(albedo,vec3(1.,.356,.388),(.48+.34*swell)*exp(-dot(cheek,cheek)));
        float smileMask=1.-smoothstep(-1.94,-1.81,x);
        float gap=(.018+.087*smile+.018*load)*(1.-m*m*m)*(1.-.88*swell);
        float lipDist=y-lip;
        float aa=clamp(fwidth(lipDist),.007,.028);
        float mouth=line(lipDist,.022+gap,aa)*smileMask;
        vec3 gum=mix(vec3(.098,.018,.08),vec3(1.,.324,.364),1.-smoothstep(-gap,-gap*.14+.004,lipDist));
        albedo=mix(albedo,mix(dark,gum,smoothstep(.02,.063,gap)),mouth);
        float xx=(x-eyeAt)*2.31;
        float by=1.164-.114*xx*xx+.086*xx*(load-.6*smile)+.039*swell+.019*sin(seconds*2.3);
        float browArc=1.5708-abs(az-1.5708);
        float brow=line(browArc-by,.036,clamp(fwidth(browArc),.012,.038))*(1.-smoothstep(.56,.92,abs(xx)));
        albedo=mix(albedo,dark,brow*.84);
        gloss*=1.-.97*max(mouth,brow);
      }else{
        float a=S.y,r=S.z;
        float rays=sin((a*11.5+.08*sin(6.*r))*6.28318);
        float rib=pow(.5+.5*rays,6.);
        float edge=smoothstep(.854,1.,r);
        float sweep=pow(.5+.5*cos(8.2*r-1.93*seconds-4.3*a),6.);
        albedo=mix(backInk,silk,smoothstep(.04,.85,r));
        albedo=mix(albedo,nacre,.16+.24*r+.19*rib);
        if(!whale) {
          albedo+=.23*nacre*rib*r;
          albedo=mix(albedo,gold,smoothstep(.90,1.,r)*.83);
          albedo+=.21*nacre*sweep;
          if(S.x>3.5){
            // Each tail carries a different field mark, even in silhouette.
            if(species<1.5){
              float margin=.79+.036*sin(a*34.);
              albedo=mix(albedo,backInk,.76*line(r-margin,.067,.018));
              vec2 spot=vec2((fract(8.*a)-.5)*1.43,(r-margin)*8.);
              albedo=mix(albedo,white,.97*disc(spot,.29,.036));
            }else if(species<2.5){
              float flash=line(r-.61+.23*cos(3.14*a),.038,.027);
              albedo=mix(albedo,white,.68*flash);
            }else{
              vec2 p=vec2((a-.56)*6.7,(r-.69)*7.9);
              albedo=mix(albedo,gold,disc(p,1.,.083));
              albedo=mix(albedo,backInk,disc(p,.79,.05));
              albedo=mix(albedo,vec3(.1,.91,.98),disc(p+vec2(.21,.19),.39,.041));
            }
          }
          unlit=.12+.21*edge;
        }else {
          albedo=mix(albedo,white,.39*edge+.12*rib*r);
        }
      }
      vec3 key=normalize(vec3(-.51,.84,.21));
      float diffuse=.67+.18*n.y+.225*max(0.,dot(n,key));
      float rim=pow(max(0.,1.-abs(dot(n,viewDir))),2.7);
      vec3 R=reflect(-viewDir,n);
      float spec=pow(max(0.,dot(R,key)),21.);
      float dot2=pow(max(0.,dot(R,normalize(vec3(.56,.65,-.5)))),45.);
      vec3 colour=albedo*mix(diffuse,1.,unlit);
      colour+=gloss*(vec3(.92,.98,1.)*.55*spec+vec3(.88,.96,1.)*.38*dot2);
      colour+=rim*(nacre*.24+.20)*(.83+.17*sin(beat+x));
      gl_FragColor=vec4(colour,1.);
    }`;
  function make(type='fish',index=0){
    const whale=type==='whale', id=whale?0:1+((index%3+3)%3);
    const [breadth,height,eyeAt,eyeR,back,flank,pearl,fin,pace]=specs[id];
    const root=new T.Group();
    root.name=whale?'whale':'fish';
    const positions=[],normal=[],part=[],lids=[],indices=[];
    const shoulder=whale?-.64:-1.24;
    function radius(x){
      if(x<shoulder){
        const d=clamp((shoulder-x)/(3.8+shoulder));
        const k=whale?2.64:1.91;
        return pow(max(0,1-pow(d,k)),1/k);
      }
      const s=clamp((x-shoulder)/(3.22-shoulder));
      return 1-(whale?.856:.842)*smooth(s)-.094*ramp(3.06,3.62,x);
    }
    const spine=x=>(whale?.24:.07)*ramp(1.19,3.28,x);
    function surface(x,a){
      const r=radius(x);
      return v(x,spine(x)+height*r*sin(a),breadth*r*cos(a));
    }
    function skinNormal(x,a){
      const h=.001;
      const slope=(radius(x+h)-radius(x-h))/(2*h);
      const arch=(spine(x+h)-spine(x-h))/(2*h);
      return v(-slope-arch*sin(a)/height,sin(a)/height,cos(a)/breadth).normalize();
    }
    function vertex(p,n,s,b,c,sign=0,l=null){
      positions.push(p.x,p.y,p.z);
      normal.push(n.x,n.y,n.z);
      part.push(s,b,c,sign);
      lids.push(l?l.x:0,l?l.y:0,l?l.z:0);
    }
    // A parametric sheet, with duplicate seam vertices for smooth normals and UVs.
    function sheet(U,V,emit){
      let start=positions.length/3;
      for(let i=0;i<=U;i++)for(let j=0;j<=V;j++){
        emit(i/U,j/V);
        if(i&&j){
          const a=start+(i-1)*(V+1)+j-1, b=a+V+1;
          indices.push(a,b,a+1,b,b+1,a+1);
        }
      }
    }
    sheet(whale?65:48,whale?56:44,(s,t)=>{
      const x=-3.8+7.27*(1-cos(s*PI*.5)),a=t*tau-PI*.5;
      const p=surface(x,a);
      vertex(p,skinNormal(x,a),0,a,sin(a));
    });
    sheet(1,44,(r,t)=>{
      const p=surface(3.47,t*tau-PI*.5);
      p.y=mix(spine(3.47),p.y,r);p.z*=r;
      p.x+=.095*(1-r);
      vertex(p,v(1,0,0),0,t*tau-PI*.5,sin(t*tau-PI*.5));
    });
    // Slightly convex paired corneas. Both sides remain expressive after a turn.
    for(const sign of [-1,1]){
      const a=sign>0?.69:PI-.69,center=surface(eyeAt,a),out=skinNormal(eyeAt,a);
      const horizontal=v(1,0,0).addScaledVector(out,-out.x).normalize();
      const up=v().crossVectors(out,horizontal).normalize().multiplyScalar(sign);
      sheet(9,36,(r,t)=>{
        const u=sin(r*PI*.5), xx=u*cos(t*tau), yy=u*sin(t*tau);
        const zz=cos(r*PI*.5);
        const p=center.clone().addScaledVector(horizontal,xx*eyeR).addScaledVector(up,yy*eyeR*1.105);
        const lid=up.clone().multiplyScalar(yy*eyeR*1.105);
        p.addScaledVector(out,eyeR*(.681*zz-.30));
        lid.addScaledVector(out,eyeR*(.681*zz-.30-.085));
        vertex(p,out,1,xx,yy,sign,lid);
      });
    }
    // Each fin is a closed, tapered hydrofoil with curved rays and a flexible margin.
    // Use the analytic surface to compute normals before the first render.
    function wing(kind,sign,curve,n=22,m=10){
      for(const face of [-1,1]){
        const pos=(a,r)=>{
          const [base,rim,axis,size]=curve(a);
          const wave=.046*sin(a*PI*2.4)*sin(PI*r);
          const relief=face*size*sqrt(max(0,sin(PI*r)*sin(PI*a)));
          return base.lerp(rim,r).addScaledVector(axis,wave+relief);
        };
        sheet(n,m,(a,r)=>{
          const p=pos(a,r),da=pos(clamp(a+.003),r).sub(pos(clamp(a-.003),r));
          const dr=pos(a,clamp(r+.003)).sub(pos(a,clamp(r-.003)));
          const no=da.cross(dr).normalize();
          vertex(p,no.lengthSq()>.001?no:v(0,1,0),kind,a,r,sign);
        });
      }
    }
    for(const sign of [-1,1]){
      wing(2,sign,a=>{
        const x=-.93+1.22*a;
        const base=v(x,-.21*height,sign*breadth*radius(x)*.80);
        const spread=sin(a*PI),span=whale?1.58:1.18;
        const curl=id===3?.44*sin(a*PI*1.7):0;
        const tip=v(x+.68+spread*(whale?1.22:1.18)+curl,
          -.61*height-.67*spread-.41*a+.12*sin(PI*2*a),
          sign*(breadth+.19+span*pow(spread,.79)-.53*a));
        return [base,tip,v(.22,.81,.55*sign),.193];
      });
      wing(4,sign,a=>{
        const base=v(2.81+.57*a,spine(3.2),0);
        const lobe=pow(sin(PI*a),.87);
        if(whale){
          const end=v(2.76+3.53*sin(a*PI*.696)-.97*pow(a,7),.22+.56*lobe-.08*a,sign*3.54*pow(lobe,.78));
          return [base,end,v(0,1,0),.184];
        }
        let depth,far;
        if(id===1){
          depth=2.09*pow(lobe,.86)*(.98+.052*sin(23*a));
          far=3.05+3.15*sin(.5*PI*a)+.064*sin(11*PI*a)*lobe;
        }else if(id===2){
          depth=(sign===1?2.73:2.42)*pow(lobe,.71);
          far=3.05+3.28*sin(.69*PI*a)-1.59*pow(a,7);
        }else{
          depth=2.24*pow(lobe,.69)+.312*sin(3*PI*a);
          far=3.05+3.32*sin(.64*PI*a)-.61*pow(a,5);
        }
        return [base,v(min(6.2,far),sign*depth,.09*lobe*sign),v(0,0,1),.125];
      },32,10);
    }
    // Dorsal fin, sail, or matched upper and lower ribbons on the moonfish.
    for(const sign of (id===3?[-1,1]:[1])){
      wing(3,sign,a=>{
        const x=whale?.12+1.81*a:-1.27+3.82*a;
        const h=radius(x)*height;
        const base=v(x,sign*h*.78+spine(x),0);
        const span=sin(a*PI);
        let ray=.38*span, lift=.68*span;
        if(id===1){ray=.97*span; lift=.95*span*(1+.13*sin(9*PI*a))}
        if(id===2){ray=.79*span; lift=1.88*pow(span,.77)*(1-.58*a)*(1+.063*sin(17*PI*a))}
        if(id===3){ray=1.95*span; lift=(1.26+.37*sin(PI*2*a))*pow(span,.71)}
        const tip=v(x+ray,sign*(h+lift)+spine(x),.044*span);
        return [base,tip,v(0,0,1),whale?.16:.125];
      },31,8);
    }
    const geo=new T.BufferGeometry();
    for(const [name,values,width] of [['position',positions,3],['normal',normal,3],['part',part,4],['lid',lids,3]])
      geo.setAttribute(name,new T.Float32BufferAttribute(values,width));
    geo.setIndex(indices);geo.computeBoundingSphere();
    geo.boundingSphere.radius+=1.5;
    const uniforms={};
    const fields={species:id,backInk:rgb(back),sideInk:rgb(flank),nacre:rgb(pearl),silk:rgb(fin),height,eyeAt,
      beat:0,seconds:0,load:0,swell:0,smile:0,blink:0};
    for(const [key,value] of Object.entries(fields))uniforms[key]={value};
    const material=new T.ShaderMaterial({uniforms,vertexShader:vs,fragmentShader:fs,side:T.DoubleSide});
    const shell=new T.Mesh(geo,material);
    root.add(shell);
    root.userData={nose:v(-3.8,0,0),tail:v(),tip:v(),pace,kind:id,phase:id*1.493+.18,uniforms};
    animate(root,0,0,0,false);
    return root;
  }
  function animate(root,time,pull=0,puff=0,free=false){
    const data=root.userData,u=data.uniforms,whale=!data.kind;
    const t=time+data.phase,force=clamp(pull);
    const phase=t*data.pace+.31*sin(1.83*t)+.84*force;
    u.beat.value=phase;u.seconds.value=t;
    u.load.value=force;u.swell.value=clamp(puff);
    u.smile.value=free?1:.22+.084*sin(t*2.36);
    const blinkAge=(t+.121*sin(1.04*t))%4.16;
    u.blink.value=.99*(1-ramp(.016,.111,abs(blinkAge-2.71)));
    function follow(pt,x){
      const h=x+.52,strength=whale?.158:.203,rest=whale?.24:0;
      const wave=sin(phase-h*.52)*strength*h*h/(2.1+h);
      pt.set(x,whale?rest+wave:0,whale?0:wave);
    }
    follow(data.tail,3.10);
    follow(data.tip,6.16);
  }
  return {make,animate};
})();

// The sky, the roe sea and a city built on the thread of the same jar.
const Panorama=(()=>{
 const whole=new T.Group(),city=new T.Group();
 whole.visible=false; whole.add(city);scene.add(whole);
 const uniforms={};
 for(const name of ['uT','uSpin','uRoll','uOpen','uDive','uNight','uFlash','uFly','uCurrent'])uniforms[name]={value:0};
 const globals=`
 uniform float uT,uSpin,uRoll,uOpen,uDive,uNight,uFlash,uFly,uCurrent;
 const float PI=3.14159265;
 const float TAU=6.28318531;
 float sq(float x){return x*x;}
 float hash(vec2 p){
   vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
   a+=dot(a,a.yzx+33.33);
   return fract((a.x+a.y)*a.z);
 }
 float field(vec2 p){
   vec2 id=floor(p),f=fract(p);f*=f*(3.-2.*f);
   return mix(mix(hash(id),hash(id+vec2(1,0)),f.x),
              mix(hash(id+vec2(0,1)),hash(id+vec2(1,1)),f.x),f.y);
 }
 vec3 warm=vec3(1.,.65,.21);
 vec3 ice=vec3(.13,.93,1.);
 `;
 function add(parent,geo,vert,frag,options={},instances=null){
   const mat=new T.ShaderMaterial({uniforms,vertexShader:globals+vert,fragmentShader:globals+frag,...options});
   const mesh=instances?new T.InstancedMesh(geo,mat,instances.length/16):new T.Mesh(geo,mat);
   if(instances)mesh.instanceMatrix.array.set(instances);
   mesh.frustumCulled=false;
   parent.add(mesh);
   return mesh;
 }
 // Low sun through a long horizontal bank of scalloped, backlit clouds.
 const sky=add(whole,new T.PlaneGeometry(2,2),`
 varying vec2 s;
 void main(){
   s=position.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
   gl_Position=vec4(position.xy,.999998,1.);
 }`,`
 varying vec2 s;
 void main(){
   vec2 p=vec2(s.x,s.y-.247);
   vec2 delta=p-vec2(-.291,.054);
   float d=length(delta);
   float x=p.x,y=p.y;
   float high=smoothstep(.0,.154,y+.011*sin(9.*x));
   vec3 sky=mix(vec3(1.,.55,.31),vec3(.19,.135,.405),high);
   sky+=vec3(.235,.038,.084)*sin(PI*high);
   vec2 c=vec2(8.*x-.019*uT,58.*y);
   float cloud=field(c)*.62+field(c*2.25)*.25+field(c*4.7)*.13;
   sky=mix(sky,vec3(.23,.138,.39)+vec3(.19,.055,.03)*(1.-high),smoothstep(.50,.71,cloud)*.59);
   sky+=vec3(.32,.102,.068)*exp(-540.*sq(cloud-.532))*(1.-high*.72);
   sky+=vec3(.67,.38,.12)*exp(-8.2*d)+vec3(1.,.48,.12)*exp(-27.*d);
   sky=mix(sky,vec3(1.,.995,.793),(1.-smoothstep(.045,.0467,d))*(.97-.21*smoothstep(.60,.68,cloud)));
   // A neighbouring, much more distant city on the horizon.
   float hill=.013+field(vec2(14.*x,9.))*.024+field(vec2(32.*x,3.))*.012;
   float farCity=hill+.037*pow(hash(vec2(floor(143.*x),4.)),3.);
   sky=mix(sky,vec3(.57,.259,.389)+vec3(.42,.24,.12)*exp(-10.*d),
           .91*(1.-smoothstep(farCity-.001,farCity+.001,y)));
   float coast=.006+.019*field(vec2(24.*x,89.))+.014*hash(vec2(floor(x*241.),39.));
   float lamp=hash(floor(p*vec2(668.,640.)));
   vec3 coastColor=vec3(.24,.163,.339)+vec3(.3,.105,.07)*exp(-8.*d)+warm*.58*smoothstep(.942,1.,lamp);
   sky=mix(sky,coastColor,1.-smoothstep(coast-.001,coast+.001,y));
   sky+=vec3(.38,.148,.054)*exp(-64.*abs(y-.002));
   sky=mix(sky,vec3(.065,.027,.144),smoothstep(-.025,.165,-y));
   gl_FragColor=vec4(sky*(1.+uFlash*.085),1.-smoothstep(.02,.91,uNight));
 }`,{transparent:true,depthWrite:false});
 sky.renderOrder=-90;

 // A genuinely displaced sea. Crest normals and the apparent height of each
 // pearl share the same world coordinates, including inside the whirlpool.
 const ocean=add(whole,new T.PlaneGeometry(2,2,143,118),`
 varying vec3 P;
 varying vec2 crest;
 void main(){
   float f=(position.y+1.)*.5;
   vec2 p=vec2(position.x*(51.+113.*f),42.-181.*f);
   vec2 d=p+vec2(0.,11.);
   float r=length(d);
   float a=atan(d.y,d.x);
   float spiral=r*.47-3.*a+uT*1.31+2.*uSpin;
   float swirl=uOpen*(1.-smoothstep(43.,88.,r));
   float wave=sin(spiral)*swirl;
   float swell=sin(dot(p,vec2(.082,.224))+uT*.84+1.16*sin(.19*p.x-uT*.43));
   float chop=sin(dot(p,vec2(-.42,.39))-uT*1.26+.9*swell);
   float foam=swell+.4*chop+.31*sin(p.y*.94+.71*p.x+uT*.94);
   float h=1.25*swell+.55*chop+.47*foam+3.24*wave;
   h-=swirl*6.*exp(-.004*r*r);
   float fade=smoothstep(0.,.16,1.-f);
   P=vec3(p.x,-20.+fade*h,p.y);
   crest=vec2(foam+.75*wave,wave);
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`,`
 varying vec3 P;
 varying vec2 crest;
 void main(){
   vec3 n=normalize(cross(dFdx(P),dFdy(P)));
   vec3 V=normalize(cameraPosition-P);
   vec2 r=P.xz+vec2(0.,11.);
   float l=length(r);
   // The jar's turn draws the surface into a slowly unwinding vortex.
   float w=uOpen*.007*l+uSpin*.124+uCurrent;
   float co=cos(w),si=sin(w);
   vec2 a=mat2(co,-si,si,co)*r+vec2(.42*uT,-.47*uT);
   a*=.95;
   a.y*=1.15;
   a.x+=.5*mod(floor(a.y),2.);
   vec2 id=floor(a);
   vec2 f=(fract(a)-.5)*2.;
   float seed=hash(id);
   f+=.075*vec2(sin(seed*44.+uT),cos(seed*54.+.81*uT));
   float r2=dot(f,f);
   float bead=1.-smoothstep(.65+seed*.2,1.02,r2);
   float h=sqrt(max(0.,1.-r2));
   float pearl=exp(-20.*dot(f-vec2(-.25,-.33),f-vec2(-.25,-.33)));
   float edge=exp(-8.*abs(h-.56))*smoothstep(.0,.45,f.y);
   float aLight=.5+.5*dot(n,normalize(vec3(-.55,.51,-.93)));
   float trough=smoothstep(-1.52,.62,crest.x);
   float surf=smoothstep(.84,1.54,crest.x+.17*sin(.87*r.x+.14*r.y-uT));
   float spec=pow(max(0.,dot(reflect(-V,n),normalize(vec3(-.275,.38,-1.)))),14.);
   float beadDetail=smoothstep(.2,.72,h);
   vec3 ember=mix(vec3(.39,.064,.057),vec3(1.02,.354,.078),seed);
   vec3 ball=ember*(.27+.73*beadDetail-.14*f.y)+.56*warm*edge+vec3(.99,.8,.48)*pearl*.87;
   vec3 base=vec3(.105,.046,.153)+vec3(.03,.072,.106)*trough;
   vec3 color=mix(base,ball,.84*bead*(.39+.61*trough));
   color*=.46+.64*aLight;
   color=mix(color,vec3(.025,.38,.506)+ice*(.39*bead+.39*pearl+.14*h),surf*.9);
   color+=vec3(.082,.36,.49)*surf*surf+vec3(1.,.65,.31)*spec*(.16+pearl+.34*seed);
   float sunset=exp(-.0034*sq(P.x+.285*(45.-P.z)+4.*crest.x));
   color+=vec3(.58,.18,.055)*sunset*(.07+trough*.26+.57*pearl);
   float haze=smoothstep(64.,137.,-P.z);
   color=mix(color,vec3(.44,.233,.338)+vec3(.41,.171,.082)*sunset,.72*haze);
   color*=.76+.21*smoothstep(-13.,48.,l)+.16*uFlash;
   gl_FragColor=vec4(color,1.-smoothstep(.16,.98,uNight));
 }`,{transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
 ocean.renderOrder=-80;

 // The boulevard, its traffic, the buildings and their lights are all
 // parameterised on the same helix. The near lip passes under the camera.
 const screw=`
 vec2 radial(float angle){return vec2(sin(angle+uSpin),-cos(angle+uSpin));}
 vec3 place(vec2 dir,float radius,float height){
   float front=smoothstep(.02,.86,dir.y);
   float lift=7.45*uOpen;
   float level=-12.55+lift-7.9*front+8.6*uRoll*dir.x;
   level+=.21*sin(uT*1.33+dir.x*5.)+.09*uFlash;
   float rise=mix(1.,.29,front)*(1.+uOpen*.13);
   vec2 h=dir*(radius+uOpen*5.1+uDive*57.)+vec2(0.,-12.);
   h.x+=height*uRoll*.29;
   float y=level+height*(height<0.?1.:rise);
   y-=uDive*(24.+max(0.,height))+(1.-uFly)*21.;
   return vec3(h.x,y,h.y);
 }
 `;

 // Cross section of a rolled brass lip. The luminous thread winds continuously
 // from the water to the pavement and ends at a street-level lighthouse.
 const xyz=[],attrs=[],indices=[];
 function strip(r,h,R,H,kind,turns=1,slope=0){
   const count=208*turns,start=xyz.length/3;
   for(let i=0;i<=count;i++){
     const t=i/208;
     xyz.push(t*2*Math.PI,r,h+t*slope,t*2*Math.PI,R,H+t*slope);
     attrs.push(t,0,kind,t,1,kind);
     if(i<count){
       const k=start+2*i;
       indices.push(k,k+1,k+2,k+1,k+3,k+2);
     }
   }
 }
 strip(36,-20,36,-2.1,0);
 strip(52,-20,52,-2.1,0);
 strip(35.64,-2.1,35.64,-.33,1);
 strip(52.36,-2.1,52.36,-.33,1);
 strip(35.64,-.33,36.,0,2);
 strip(52.36,-.33,52.,0,2);
 strip(36.,0,52.,0,3);
 strip(35.3,-13.8,35.3,-12.95,4,3,3.91);
 strip(52.67,-13.8,52.67,-12.95,4,3,3.91);
 const lathe=new T.BufferGeometry();
 lathe.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 lathe.setAttribute('lanes',new T.Float32BufferAttribute(attrs,3));
 lathe.setIndex(indices);
 add(city,lathe,screw+`
 attribute vec3 lanes;
 varying vec3 way;
 varying vec2 dir;
 void main(){
   dir=radial(position.x);
   way=lanes;
   vec3 p=place(dir,position.y,position.z);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,`
 varying vec3 way;
 varying vec2 dir;
 float line(float x,float width){return 1.-smoothstep(width,width+max(.001,fwidth(x)),abs(x));}
 void main(){
   float a=way.x,t=way.y;
   float sun=sq(.5+.5*sin(13.*dir.x+7.*dir.y));
   vec3 rgb;
   if(way.z<.5){
     float rib=pow(.5+.5*sin(TAU*a*180.),5.);
     float b=sin(TAU*(t*4.575-3.*a));
     rgb=vec3(.063,.076,.185)+vec3(.038,.124,.178)*(sun+rib)+vec3(.166,.059,.023)*b;
     rgb+=vec3(.46,.126,.025)*exp(-1.6*abs(b-.9));
     rgb*=.41+.59*t;
   }else if(way.z<1.5){
     float rib=pow(.5+.5*sin(TAU*a*316.),3.);
     rgb=vec3(.101,.092,.228)+vec3(.311,.232,.155)*(.26+sun)*(.32+.68*rib);
     rgb+=warm*line(t-.12,.06)+ice*line(t-.89,.036)*.72;
   }else if(way.z<2.5){
     rgb=warm*(1.03+.44*sun);
   }else if(way.z<3.5){
     float crosswalk=abs(fract(a*24.)-.5);
     float between=abs(t-.492);
     float street=max(line(between,.076),line(crosswalk,.139));
     float lamp=pow(.5+.5*cos(TAU*a*64.-uT*4.),8.);
     float red=pow(.5+.5*cos(TAU*a*47.+uT*3.4),8.);
     rgb=mix(vec3(.128,.092,.192),vec3(.204,.136,.207),street);
     rgb+=warm*(line(t-.007,.004)+line(t-.994,.004)+line(between-.082,.004)+line(between,.002)*step(.5,fract(a*111.)));
     rgb+=vec3(1.,.62,.124)*line(crosswalk-.146,.005)*.71;
     rgb+=ice*line(t-.457,.011)*(.3+lamp)+vec3(1.,.28,.07)*line(t-.531,.012)*(.35+red);
   }else{
     float run=pow(.5+.5*cos(TAU*a*4.-uT*4.7),6.);
     rgb=vec3(1.,.473,.05)+vec3(.52,.59,.36)*(line(t-.5,.14)+run);
     rgb*=.72+.43*sin(PI*t);
   }
   gl_FragColor=vec4(rgb*(1.+.21*uFlash),1.);
 }`,{side:T.DoubleSide});

 // Deterministic rooflines leave the breakfast's random stream untouched.
 let state=10993;
 function next(){
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   return state/4294967296;
 }
 const parts=[],orbs=[];
 function block(angle,radius,foot,w,d,h,style,tint,taper=1,offset=0){
   parts.push(angle,radius,foot,offset, w,d,h,style, tint,taper,next(),0, 0,0,0,1);
 }
 function lamp(a,r,h,size,tone,moving=0){
   orbs.push(a,r,h,size, tone,next()*6.283,moving,next(), 0,0,0,0, 0,0,0,1);
 }
 for(let row=0;row<3;row++){
   const count=[96,72,96][row],radius=[38.69,47.58,50.47][row];
   for(let i=0;i<count;i++){
     // The radial cross-streets line up in each row.
     const fraction=(i+.5)/count;
     if(Math.abs(fraction*24%1-.5)<.14)continue;
     const a=fraction*Math.PI*2;
     const r=radius+(next()-.5)*.34;
     const w=radius*2*Math.PI/count*(.72+.205*next());
     const d=row===0?3.71:row===1?2.79:2.32;
     const tint=next(),roof=next();
     const cluster=.5+.5*Math.cos(7*a+.55*Math.sin(3*a));
     const high=row===1&&next()<.85;
     let h=high?5.7+5.2*next()+9*cluster*next():row===0?2.11+next()*3.92:4.+next()*7.1;
     block(a,r,0,w,d,h,0,tint);
     block(a,r,h-.115,w*1.07,d*1.07,.18,2,tint);
     if(high){
       const crown=next()<.66;
       block(a,r,h,w*.76,d*.76,1.39,0,tint);
       block(a,r,h+1.39,w*.83,d*.83,.13,2,tint);
       h+=1.52;
       if(crown){
         block(a,r,h,w*.67,d*.67,2.16,3,roof,.25);
         block(a,r,h+2.16,.122,.122,2.47,2,tint,.19);
         lamp(a,r,h+4.68,1.31,tint);
       }else{
         block(a,r,h,w*.51,d*.51,1.41,0,tint);
         lamp(a,r,h+1.5,.89,tint);
       }
     }else{
       block(a,r,h,w*1.125,d*1.09,1.02+next()*.97,1,roof,.018);
       if(next()>.49)block(a,r,h,.29,.42,1.632,4,tint,1,.27*w);
     }
   }
 }
 for(let i=0;i<112;i++){
   const a=2*Math.PI*i/112;
   block(a,36.42,0,.079,.077,1.04,4,0);
   lamp(a,36.42,1.061,.72,.11);
 }
 for(let i=0;i<157;i++)lamp(next()*Math.PI*2,37.+next()*13.,next()*24.,.41+next()*.79,next(),1);

 // Each tower is a stack of tapered boxes. Window rows follow the dimensions
 // of their facade, with darker vertical mullions and a sunlit cornice.
 add(city,new T.BoxGeometry(1,1,1),screw+`
 varying vec3 surface;
 varying vec3 shape;
 varying vec3 normalW;
 varying float height;
 void main(){
   vec4 base=instanceMatrix[0];
   vec4 size=instanceMatrix[1];
   vec4 style=instanceMatrix[2];
   float up=position.y+.5;
   vec2 d=radial(base.x);
   vec2 right=vec2(d.y,-d.x);
   vec2 local=position.xz*size.xy;
   float taper=mix(1.,style.y,up);
   local.x*=taper;
   if(size.w!=1.)local.y*=taper;
   height=base.z+up*size.z;
   vec3 p=place(d,base.y+local.y,height);
   p.xz+=(local.x+base.w)*right;
   vec2 face=normal.x*right+normal.z*d;
   normalW=normalize(vec3(face.x,normal.y+(1.-style.y)*.49*abs(normal.x),face.y));
   float wide=abs(normal.x)>.5?size.y:size.x;
   surface=vec3(uv*vec2(wide,size.z),up);
   shape=vec3(size.w,style.x,style.z);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,`
 varying vec3 surface;
 varying vec3 shape;
 varying vec3 normalW;
 varying float height;
 void main(){
   vec3 n=normalW;
   float tint=shape.y;
   float light=max(0.,dot(n,vec3(-.759,.5,-.38)));
   float sky=.46+.39*n.y+.16*n.x;
   float bounce=.32+.68*smoothstep(.01,6.8,height);
   float top=surface.z;
   vec3 base=mix(vec3(.065,.158,.292),vec3(.279,.13,.252),tint);
   base+=.175*vec3(.66,.51,.57)*shape.z;
   vec3 rgb=base*(.55+.64*sky)+vec3(.461,.178,.08)*light;
   if(shape.x<.5&&n.y<.1){
     vec2 win=surface.xy*vec2(2.26,1.76);
     vec2 cell=floor(win);
     vec2 uvw=abs(fract(win)-.5);
     vec2 aa=min(vec2(.23),max(vec2(.034),fwidth(win)*.45));
     vec2 f=1.-smoothstep(vec2(.262,.278)-aa,vec2(.262,.278)+aa,uvw);
     float windowMask=f.x*f.y*smoothstep(.0,.084,top)*smoothstep(.0,.028,1.-top);
     float lit=hash(cell+vec2(33.*shape.z,14.*tint));
     float glow=smoothstep(.29,.77,lit+.134*sin(.92*uT+42.*lit+shape.z*6.));
     vec3 lights=mix(vec3(1.13,.438,.096),vec3(1.,.917,.561),lit);
     if(tint<.25)lights=vec3(.177,.94,1.);
     rgb*=bounce*(.84+.29*top);
     rgb*=.84+.16*smoothstep(.06,.21,fract(win.x*.5));
     rgb+=windowMask*(lights*(.12+glow)*(.72+.28*bounce)-rgb*.36);
   }else if(shape.x<1.5&&shape.x>.5){
     vec3 roof=mix(vec3(.469,.117,.104),vec3(.039,.317,.414),step(.43,tint));
     float tile=sin(27.*surface.y);
     rgb=roof*(.51+.75*light+.39*sky+.07*tile)+vec3(.49,.159,.039)*light;
     rgb+=warm*.34*smoothstep(.85,1.,top);
   }else if(shape.x<2.5&&shape.x>1.5){
     rgb=mix(warm,ice,1.-step(.25,tint))*(.57+.38*sky+.27*light);
   }else if(shape.x>2.5&&shape.x<3.5){
     rgb=mix(vec3(.081,.57,.67),vec3(.97,.43,.096),tint)*(.43+.54*top+.6*light);
   }
   gl_FragColor=vec4(rgb*(1.+.085*uFlash),1.);
 }`,{},parts);

 const glints=add(city,new T.PlaneGeometry(2,2),screw+`
 varying vec2 uv2d;
 varying vec2 hue;
 void main(){
   vec4 a=instanceMatrix[0];
   vec4 b=instanceMatrix[1];
   float lantern=b.z;
   float angle=a.x+lantern*(.054*sin(uT*.42+b.y)+uT*.019);
   vec2 dir=radial(angle);
   float h=a.z+lantern*1.36*sin(uT*.57+b.y);
   vec3 p=place(dir,a.y,h);
   vec4 vp=viewMatrix*vec4(p,1.);
   vp.xy+=position.xy*a.w;
   uv2d=position.xy;
   float alive=smoothstep(-18.,-10.,p.y)*(1.-smoothstep(.42,.9,uDive));
   hue=vec2(b.x,alive*(.79+.21*sin(uT*(1.+b.w)+b.y)));
   gl_Position=projectionMatrix*vp;
 }`,`
 varying vec2 uv2d;
 varying vec2 hue;
 void main(){
   float r=dot(uv2d,uv2d);
   float glare=exp(-7.*r)*.44+exp(-73.*r);
   glare+=.25*exp(-3.*r-59.*min(sq(uv2d.x),sq(uv2d.y)));
   vec3 tone=mix(vec3(1.,.461,.078),ice,smoothstep(.65,.72,hue.x));
   gl_FragColor=vec4(tone+.36*exp(-27.*r),min(1.,glare*hue.y));
 }`,{transparent:true,depthWrite:false,blending:2},orbs);
 glints.renderOrder=-70;

 function update({dt=0,time=0,fly=0,spin=0,roll=0,open=0,whale=0,stars=0,flash=0,tide=0}={}){
   whole.visible=fly>.009&&stars<.999;
   if(!whole.visible){uniforms.uCurrent.value=0;return;}
   uniforms.uCurrent.value+=dt*(open*.028+tide*2.74);
   const rise=Math.min(1,Math.max(0,(fly-.065)/.83));
   const dive=Math.max(whale,Math.min(1,stars*3));
   city.visible=dive<.998;
   uniforms.uT.value=time;
   uniforms.uFly.value=rise*rise*(3-2*rise);
   uniforms.uSpin.value=spin;
   uniforms.uRoll.value=roll;
   uniforms.uOpen.value=open;
   uniforms.uDive.value=dive*dive*(3-2*dive);
   uniforms.uNight.value=stars;
   uniforms.uFlash.value=flash;
 }
 return {update};
})();

// Window behind the original desk. All dimensions are local to the sill.
const Room=(()=>{
 const windowBay=new T.Group();
 scene.add(windowBay);
 windowBay.visible=false;
 const uniforms={morning:{value:0},part:{value:0},sun:{value:0}};
 const common=`
 uniform float morning,part,sun;
 float sq(float x){return x*x;}
 float hash(vec2 p){
   vec3 q=fract(p.xyx*vec3(.103,.113,.129));
   q+=dot(q,q.yzx+19.19);
   return fract((q.x+q.y)*q.z);
 }
 float noise2(vec2 p){
   vec2 f=fract(p),i=floor(p);
   f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
     mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
 }
 vec3 honey=vec3(1.,.699,.326);
 `;
 function put(geometry,vs,fs,opts={},items=null){
   const mat=new T.ShaderMaterial({uniforms,vertexShader:common+vs,fragmentShader:common+fs,...opts});
   const m=items?new T.InstancedMesh(geometry,mat,items.length/16):new T.Mesh(geometry,mat);
   if(items)m.instanceMatrix.array.set(items);
   m.frustumCulled=false;
   windowBay.add(m);
   return m;
 }
 // Nested glazing stops, drip moulding, pair of opening casements and handles.
 const bars=[];
 function board(x,y,z,width,height,depth,mode=0){
   bars.push(x,y,z,mode,width,height,depth,width>height?1:0,0,0,0,0,0,0,0,1);
 }
 board(0,-36,-1.91,224,74,2,1);
 board(0,64,-1.91,224,72,2,1);
 for(const sign of [-1,1]){
   board(sign*73,14,-1.91,80,29,2,1);
   for(const x of [14.2,32.68]){
     board(sign*x,14,.22,1.42,28,1.97);
     board(sign*x,14,1.24,.979,28,.27);
     board(sign*x,14,1.39,.248,28,.11,2);
     for(const side of [-1,1])board(sign*x+side*.809,14,.488,.224,28,.725);
   }
   board(sign*13.91,6.73,1.6,.402,2.04,.27,3);
   board(sign*13.91,7.16,1.86,.256,.28,.799,3);
   board(sign*13.91,6.57,2.195,.225,1.32,.271,3);
   board(sign*23.55,11.7,.18,17.4,.72,1.08);
   board(sign*23.55,11.7,.765,17.4,.29,.147,2);
 }
 board(0,1.52,.25,66.42,1.44,2.03);
 board(0,2.21,.35,66.45,.23,2.367,2);
 board(0,27.73,.2,66.3,1.37,1.86);
 board(0,.774,2.1,69,.7,6.4,2);
 board(0,.34,5.1,68.8,.254,.434);
 board(0,-.11,2.21,67.79,.82,4.96);
 board(0,-.57,2.15,67.352,.15,4.49,2);
 board(0,-12.81,26,225,.92,73,4);
 put(new T.BoxGeometry(1,1,1),`
   varying vec3 P,N;
   varying vec2 grain;
   varying float kind;
   void main(){
     vec4 a=instanceMatrix[0],b=instanceMatrix[1];
     P=a.xyz+position*b.xyz;
     N=normal;kind=a.w;
     grain=b.w>.5?vec2(P.x,P.y+P.z):vec2(P.y,P.x+P.z);
     grain+=a.yx*1.72;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
   }`,`
   varying vec3 P,N;
   varying vec2 grain;
   varying float kind;
   void main(){
     float halo=exp(-.00069*sq(P.x+8.));
     float key=max(0.,dot(N,normalize(vec3(-.62,.77,-.21))));
     float depth=.69+.42*N.y+.21*N.x+.27*key;
     float wood=noise2(grain*vec2(.42,4.4));
     float lines=sin(8.9*grain.y+2.6*wood+sin(.6*grain.x));
     vec3 c=vec3(.416,.208,.093)*(.76+.49*wood+.101*lines);
     if(kind>.5&&kind<1.5){
       float plaster=hash(floor(P.xy*36.));
       c=vec3(.339,.327,.296)*(.86+.13*plaster+.186*wood);
       c+=vec3(.19,.105,.034)*exp(-abs(P.y-1.)*.21);
       depth*=.92+.28*max(0.,N.y);
     }else if(kind>1.5&&kind<2.5)c*=vec3(1.55,1.62,1.87);
     else if(kind>2.5)c=vec3(.67,.415,.15)*(.35+.66*wood)+.51*key;
     c*=depth;
     c+=honey*(.13*halo+.383*halo*key+.068*key+.088*max(0.,N.y));
     float potShade=exp(-.11*sq(P.x-23.3)-.15*sq(P.z-3.56));
     c*=1.-.65*potShade*max(0.,N.y)*smoothstep(-1.,.1,P.y);
     if(kind>3.5){
       float seam=smoothstep(.0,.022,abs(fract(P.x*.188)-.5));
       float beam=smoothstep(.2,1.,sin((P.x-.32*P.z)*.217+1.72));
       c=vec3(.284,.134,.082)*(.73+.33*wood+.12*lines)*(.49+.51*seam);
       c+=vec3(.178,.093,.043)*beam;
     }
     gl_FragColor=vec4(c,1.);
   }`,{},bars);

 // Warm diffused light on the glass. A hazy tree line and circles of
 // confusion dissolve independently of the geometry of the open window.
 const glass=put(new T.PlaneGeometry(66.1,28),`
   varying vec2 s;
   void main(){
     s=position.xy+vec2(0.,14.);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(s,-.697,1.);
   }`,`
   varying vec2 s;
   void main(){
     vec2 p=s-vec2(-8.3,8.1);
     float r=length(p);
     vec3 c=mix(vec3(1.,.794,.522),vec3(.477,.733,.821),smoothstep(5.,23.,s.y));
     float shade=.72*noise2(s*vec2(.182,.208))+.28*noise2(.577*s);
     float tree=1.-smoothstep(-1.63,1.53,s.y-1.16-7.*shade-.135*abs(p.x));
     vec3 leaf=mix(vec3(.176,.373,.278),vec3(.779,.742,.302),shade);
     c=mix(c,leaf,.87*tree);
     vec2 cell=s*.64+vec2(sin(morning*.39+s.y*.24)*.041,0.);
     vec2 q=fract(cell)-.5;
     float b=hash(floor(cell));
     q+=vec2(b-.5,hash(floor(cell)*2.3)-.5)*.44;
     float dotLight=1.-smoothstep(.041,.204,dot(q,q));
     c+=honey*dotLight*tree*smoothstep(.49,.93,b)*.63;
     c+=vec3(.65,.522,.337)*exp(-.134*r)+vec3(.49)*exp(-.221*r*r);
     float folds=sin(.78*s.x+.38*sin(.43*morning+.15*s.y))+sin(2.12*s.x)*.23;
     float lace=smoothstep(22.,32.,abs(s.x));
     c=mix(c,vec3(.978,.891,.729)+folds*.141,lace*.71);
     c*=.93+.07*smoothstep(2.15,4.1,s.y);
     gl_FragColor=vec4(c,1.-part);
   }`,{transparent:true,depthWrite:false});
 glass.renderOrder=-69;

 // A turned ceramic planter with a striped glaze, soil and a matching saucer.
 const potProfile=[[0,0],[2.037,0],[2.54,.24],[2.57,.418],[2.43,.477],[2.22,.34],[1.57,.326],[1.59,.61],[2.02,3.01],[2.182,3.069],[2.208,3.53],[2.05,3.619],[1.896,3.494],[1.84,3.325],[0,3.31]];
 const pot=put(new T.LatheGeometry(potProfile.map(p=>new T.Vector2(...p)),39),`
   varying vec3 n,p;
   void main(){
     n=normal;p=position;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,`
   varying vec3 n,p;
   void main(){
     float y=p.y,r=length(p.xz);
     float key=max(0.,dot(n,vec3(-.79,.56,.21)));
     float glaze=.033*sin(y*37.)+.025*noise2(p.xy*17.);
     vec3 c=vec3(.616,.22,.091)+glaze;
     if((y>2.69&&y<2.82)||y>3.45||y<.35)c=vec3(.93,.64,.33)+glaze;
     if(y>3.12&&r<1.897)c=vec3(.132,.052,.036);
     c*=.47+.78*key+.14*n.z;
     c+=honey*.38*pow(key,6.);
     gl_FragColor=vec4(c,1.);
   }`,{side:T.DoubleSide});
 pot.position.set(22.82,1.13,2.56);
 const leaves=[];
 for(let i=0;i<58;i++){
   let a=i*2.39996,d=i/58;
   leaves.push(a,d,.5+.5*Math.sin(i*32.36),.5+.5*Math.sin(i*17.88),0,0,0,0,0,0,0,0,0,0,0,1);
 }
 const herb=put(new T.PlaneGeometry(2,1,8,14),`
   varying vec2 leaf;
   varying float light;
   void main(){
     vec4 rec=instanceMatrix[0];
     float a=rec.x;
     float u=position.x,t=uv.y;
     vec2 axis=vec2(cos(a),sin(a));
     float f=smoothstep(.16,1.,t);
     float width=.036+pow(max(0.,sin(3.14159*f)),.69)*(.63+.46*rec.z);
     vec2 xz=axis*(.43*rec.w+(3.71-1.52*rec.y)*t)+vec2(-axis.y,axis.x)*u*width;
     float y=3.31+t*(1.11+rec.y*4.38)+1.45*sin(2.83*t)+.49*rec.w;
     y+=.274*width*abs(u)+.064*sin(morning*1.74+a)*t;
     leaf=vec2(u,t);
     light=.13+.3*rec.z+.41*rec.y-.26*axis.x;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(xz.x,y,xz.y,1.);
   }`,`
   varying vec2 leaf;
   varying float light;
   void main(){
     vec3 c=mix(vec3(.04,.151,.067),vec3(.59,.755,.176),light);
     float vein=exp(-35.*abs(leaf.x));
     float ribs=sin(leaf.y*49.-7.*abs(leaf.x));
     c+=vec3(.168,.145,.062)*(.84*vein+.19*ribs+.65*pow(abs(leaf.x),4.));
     c*=.43+.57*smoothstep(.11,.74,leaf.y);
     gl_FragColor=vec4(c,1.);
   }`,{side:T.DoubleSide},leaves);
 herb.position.copy(pot.position);

 // Translucent sun shafts and slowly rising motes in front of the ledge.
 const shafts=put(new T.PlaneGeometry(78,36),`
   varying vec2 s;
   void main(){
     s=position.xy+vec2(0.,4.);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(s,9.,1.);
   }`,`
   varying vec2 s;
   void main(){
     vec2 d=s-vec2(-8.3,8.1);
     float a=(d.x-.826*(7.-d.y))/(1.+.043*max(0.,8.-d.y));
     float beam=.37*exp(-.038*a*a)+.144*exp(-.78*sq(a+5.))+.23*exp(-1.09*sq(a-3.));
     float shade=beam*smoothstep(-14.,1.,s.y)*(1.-smoothstep(0.,7.,d.y));
     gl_FragColor=vec4(honey,sun*shade);
   }`,{transparent:true,depthWrite:false,blending:2});
 shafts.renderOrder=-66;
 const dust=[];
 for(let i=0;i<146;i++)dust.push(i,Math.sin(i*1.359),Math.sin(i*23.871),Math.sin(i*7.924),0,0,0,0,0,0,0,0,0,0,0,1);
 const motes=put(new T.PlaneGeometry(2,2),`
   varying vec2 xy;
   varying float energy;
   void main(){
     vec4 s=instanceMatrix[0];
     float t=.51*morning+s.x;
     vec3 p=vec3(-3.+19.*s.y+sin(t),4.+6.*s.z+.73*sin(t*.64),7.+4.*s.w);
     vec4 cam=modelViewMatrix*vec4(p,1.);
     cam.xy+=position.xy*(.092+.086*abs(s.w));
     xy=position.xy;
     energy=.49+.46*sin(2.63*t);
     gl_Position=projectionMatrix*cam;
   }`,`
   varying vec2 xy;
   varying float energy;
   void main(){
     gl_FragColor=vec4(honey,exp(-5.6*dot(xy,xy))*energy*sun*.83);
   }`,{transparent:true,depthWrite:false,blending:2},dust);
 motes.renderOrder=-65;

 function update(time,fly,zoom){
   windowBay.visible=zoom>.008&&fly<.65;
   if(!windowBay.visible)return;
   const a=ramp(.038,.65,fly);
   windowBay.position.set(0,-64*a,-36+48*a);
   windowBay.scale.setScalar(1.+a*4.62);
   uniforms.morning.value=time;
   uniforms.part.value=ramp(.06,.31,fly);
   uniforms.sun.value=ramp(.19,.58,zoom)*(1.-ramp(.042,.267,fly));
   glass.visible=fly<.31;
   motes.visible=shafts.visible=uniforms.sun.value>.001;
 }
 return {update};
})();

// Three portable districts. Their clocks, orreries and wayfinding lights
// keep running when the district is lifted from the mirror onto the toast.
const Roof=(()=>{
 const uniforms={clock:{value:0},pulse:{value:0}};
 const common=`
 uniform float clock,pulse;
 const float tau=6.283185307;
 mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
 vec3 gold=vec3(1.,.616,.126);
 vec3 cyan=vec3(.13,.87,1.);
 `;
 const stone=common+`
 varying vec3 N,wall;
 varying vec3 data;
 varying vec2 local;
 `;
 const buildings=new T.ShaderMaterial({uniforms,
   vertexShader:stone+`
   void main(){
     vec4 origin=instanceMatrix[0];
     vec4 size=instanceMatrix[1];
     data=instanceMatrix[2].xyz;
     vec3 p=position;
     vec3 n=normal;
     float up=position.y+.5;
     // Cottages retain the full depth at their ridge, spires taper on both axes.
     float slope=mix(1.,size.w,up);
     p.x*=slope;
     if(data.x!=1.)p.z*=slope;
     n.y+=(1.-size.w)*.71*(abs(n.x)+(data.x!=1.?abs(n.z):0.));
     p*=size.xyz;
     p.xz=turn(origin.w)*p.xz;
     n.xz=turn(origin.w)*n.xz;
     N=normalize(normalMatrix*n);
     float width=abs(normal.x)>.5?size.z:size.x;
     wall=vec3(uv*vec2(width,size.y),up);
     local=uv-.5;
     if(data.x==6.)local=position.xz*size.xz;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p+origin.xyz,1.);
   }`,
   fragmentShader:stone+`
   float hash(vec2 p){return fract(sin(dot(p,vec2(57.314,217.7)))*4122.6);}
   float dialHand(vec2 p,float phase,float len){
     p=turn(phase)*p;
     return (1.-smoothstep(.014,.037,abs(p.x)))*smoothstep(-.092,-.03,p.y)*(1.-smoothstep(len-.02,len+.02,p.y));
   }
   void main(){
     float style=data.x,tint=data.y;
     float sun=max(dot(N,vec3(-.55,.83,.10)),0.);
     float shade=.65+.37*N.z+.36*N.y;
     vec3 paint=mix(vec3(.038,.127,.255),vec3(.312,.122,.231),tint);
     vec3 c=paint*shade+vec3(.392,.175,.056)*sun;
     vec3 lamp=mix(gold,cyan,step(.68,tint));
     if(style<.5){
       vec2 p=wall.xy*vec2(10.,8.6);
       vec2 a=fract(p)-.5;
       float s=hash(floor(p)+data.z);
       float lit=.34+.66*smoothstep(.26,.74,s+.14*sin(clock*1.7+14.*s));
       float win=1.-smoothstep(.202,.337,max(abs(a.x),abs(a.y)*.79));
       c*=.53+.5*wall.z;
       c+=lamp*lit*win*(1.05+.45*pulse);
     }else if(style<1.5){
       float tile=.94+.06*sin(wall.y*112.);
       c=mix(vec3(.68,.125,.055),vec3(.03,.392,.473),step(.46,tint))*tile*shade+gold*sun*.31;
     }else if(style<2.5){
       c=lamp*(.68+.42*sun+.17*pulse);
     }else if(style<3.5){
       c=mix(vec3(.14,.68,.82),vec3(.98,.43,.09),tint)*(.41+.34*wall.z+.57*sun);
       c+=gold*.19*step(.62,fract(wall.x*16.));
     }else if(style<4.5){
       float r=length(local);
       float theta=atan(local.y,local.x);
       c=mix(c,vec3(1.,.72,.306),1.-smoothstep(.427,.446,r));
       c+=gold*.4*(1.-smoothstep(.006,.023,abs(r-.464)));
       float ticks=smoothstep(.55,.93,cos(theta*12.))*smoothstep(.286,.34,r);
       float hands=max(dialHand(local,clock*.86,.32),dialHand(local,2.+clock*.072,.184));
       c=mix(c,vec3(.059,.079,.203),max(ticks,hands)*(1.-smoothstep(.373,.411,r)));
     }else if(style<5.5){
       c=vec3(.064,.051,.127)*shade;
     }else if(style<6.5){
       float lane=abs(local.y-.32);
       c=vec3(.08,.061,.146)*(.85+.21*hash(floor(local*13.)));
       c+=gold*.88*(1.-smoothstep(.01,.024,abs(lane-.118)));
       c+=cyan*.89*exp(-700.*lane*lane)*pow(.5+.5*cos(local.x*12.+4.*clock),3.);
       c+=gold*.74*(1.-smoothstep(.012,.029,abs(abs(local.x)-2.14)));
     }
     gl_FragColor=vec4(c*(1.+.22*pulse),1.);
   }`
 });
 const trinkets=new T.ShaderMaterial({uniforms,vertexShader:common+`
   varying vec3 n;
   varying vec3 data;
   void main(){
     vec4 center=instanceMatrix[0],meta=instanceMatrix[1];
     vec3 p=position*meta.xyz;
     n=normal;
     data=instanceMatrix[2].xyz;
     if(center.w>.5){
       float a=meta.w+clock*(.54+data.z*.73);
       p.xy=turn(a)*p.xy;
       n.xy=turn(a)*n.xy;
       p.xz=turn(a*.7)*p.xz;
       n.xz=turn(a*.7)*n.xz;
       p.y+=.032*sin(2.*clock+meta.w);
     }
     n=normalize(normalMatrix*n);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p+center.xyz,1.);
   }`,fragmentShader:common+`
   varying vec3 n;
   varying vec3 data;
   void main(){
     vec3 lamp=mix(gold,cyan,data.y);
     float a=max(0.,dot(n,vec3(-.26,.74,.62)));
     vec3 c=lamp*(.51+.51*a+.29*data.x+.22*pulse)+.51*pow(a,12.);
     gl_FragColor=vec4(c,1.);
   }`
 });
 const sparkle=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:2,
   vertexShader:common+`
   varying vec2 pt;
   varying float seed;
   void main(){
     vec4 base=instanceMatrix[0],args=instanceMatrix[1];
     seed=args.y;
     vec3 p=base.xyz;
     float theta=args.x+clock*(.43+seed*.46);
     p.xz+=args.z*vec2(cos(theta),sin(theta));
     p.y+=args.z*.19*sin(3.*theta);
     vec4 view=modelViewMatrix*vec4(p,1.);
     view.xy+=position.xy*base.w*length(modelMatrix[0].xyz)*(.82+.18*cos(theta*6.));
     pt=position.xy;
     gl_Position=projectionMatrix*view;
   }`,
   fragmentShader:common+`
   varying vec2 pt;
   varying float seed;
   void main(){
     float d=dot(pt,pt);
     float value=.48*exp(-5.6*d)+exp(-63.*d)+.4*exp(-105.*min(pt.x*pt.x,pt.y*pt.y)-3.*d);
     gl_FragColor=vec4(mix(gold,cyan,step(.76,seed)),value*(1.+pulse*.34));
   }`
 });
 const geometry=[new T.BoxGeometry(1,1,1),new T.SphereGeometry(1,12,8),new T.TorusGeometry(1,.035,5,36),new T.PlaneGeometry(2,2)];
 function make(i){
   const district=new T.Group();
   district.name=['Horologium','Orrery','Twin spires'][i];
   scene.add(district);
   const boxes=[],balls=[],rings=[],stars=[];
   let seed=11812+13*i;
   function next(){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     return seed/4294967296;
   }
   function box(x,y,z,w,h,d,style,tint=.4,taper=1,yaw=0){
     boxes.push(x,y+h*.5,z,yaw,w,h,d,taper,style,tint,next()*10,0,0,0,0,1);
   }
   function globe(x,y,z,r,tint=0,orbital=0){
     balls.push(x,y,z,orbital,r,r,r,0,1,tint,next(),0,0,0,0,1);
   }
   function orbit(x,y,z,r,tint,phase){
     rings.push(x,y,z,1,r,r,r,phase,0,tint,next(),0,0,0,0,1);
   }
   function shine(x,y,z,r,tint=0,range=0){
     stars.push(x,y,z,r,next()*6.28,tint,range,0,0,0,0,0,0,0,0,1);
   }
   function home(x,z,w,h,d,tint,yaw=0){
     box(x,.067,z,w,h,d,0,tint,1,yaw);
     box(x,.067+h,z,w+.05,.035,d+.05,2,tint,1,yaw);
     box(x,.1+h,z,w+.071,.33,d+.066,1,tint,.018,yaw);
     box(x+.104,.08+h,z,.069,.354,.072,5,tint,1,yaw);
   }
   function tower(x,z,w,h,tint){
     box(x,.065,z,w,h,w,0,tint);
     box(x,h+.061,z,w+.078,.047,w+.078,2,tint);
     box(x,h+.108,z,w*.72,.14,w*.72,0,tint);
     box(x,h+.243,z,w*.78,.34,w*.78,3,tint,.12);
     box(x,h+.547,z,.02,.174,.02,2,tint);
     globe(x,h+.722,z,.049,tint);
     shine(x,h+.722,z,.22,tint);
   }
   box(0,0,0,4.42,.07,2.91,6);
   for(const x of [-1.83,-1.24,-.67,.67,1.24,1.83]){
     home(x,.983,.439,.22+next()*.36,.539,next(),(next()-.5)*.14);
     if(Math.abs(x)>1)home(x,-.285,.47,.31+next()*.5,.56,next());
     if(Math.abs(x)>1.5)tower(x,-1.024,.43,.5+next()*.57,next());
     else home(x,-1.043,.42,.47+next()*.44,.517,next());
   }
   if(i===0){
     box(0,.06,-.214,.64,1.07,.64,0,.19);
     box(0,1.13,-.214,.726,.052,.726,2,.26);
     box(0,1.18,-.214,.632,.632,.632,4);
     box(0,1.804,-.214,.711,.056,.711,2,.28);
     box(0,1.86,-.214,.676,.486,.676,3,.16,.05);
     globe(0,2.368,-.214,.065);
     shine(0,2.368,-.214,.27);
   }else if(i===1){
     box(0,.065,-.313,.739,.834,.728,0,.86);
     box(0,.899,-.313,.825,.067,.82,2,.91);
     box(0,.965,-.313,.553,.311,.558,3,.83,.58);
     globe(0,1.842,-.313,.229,.1,1);
     shine(0,1.842,-.313,.63);
     for(let k=0;k<3;k++)orbit(0,1.842,-.313,.438+.073*k,k*.43,k*2.15);
   }else{
     tower(-.407,-.306,.611,1.72,.88);
     tower(.407,-.306,.611,1.411,.254);
     box(0,1.19,-.306,.24,.083,.212,2);
     box(0,.932,-.306,.24,.052,.18,2,.91);
     globe(0,1.067,-.306,.078,.98);
     shine(0,1.067,-.306,.256,.88);
   }
   for(let k=0;k<13;k++){
     const x=(k-6)*.343;
     const y=.248+.026*Math.cos(k);
     box(x,.07,1.327,.021,y,.022,5);
     globe(x,.07+y,1.327,.036);
     shine(x,.07+y,1.327,.119);
   }
   for(let n=0;n<17;n++)shine(0,1.19+next()*.916,-.31,.08+next()*.065,next(),.53+next()*1.03);
   [boxes,balls,rings,stars].forEach((records,k)=>{
     if(!records.length)return;
     const mesh=new T.InstancedMesh(geometry[k],[buildings,trinkets,trinkets,sparkle][k],records.length/16);
     mesh.instanceMatrix.array.set(records);
     mesh.frustumCulled=false;
     district.add(mesh);
   });
   return district;
 }
 function update(time=0,pulse=0){
   uniforms.clock.value=time;
   uniforms.pulse.value=pulse;
 }
 return {make,update};
})();

// Dawn beyond the overturned sky. No scene lights or external textures.
const Galaxy=(()=>{
  // Build a small tile of coherent, periodic noise once. Each texel supplies
  // a pair of independent billows, finer grain and knots for the dust lanes.
  let state=0x6ae193c5;
  function random(){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296;
  }
  function clouds(){
    const n=256,len=n*n,bytes=new Uint8Array(len*4);
    const field=new Float32Array(len),coarse=new Float32Array(len);
    for(let channel=0;channel<2;channel++){
      field.fill(0);
      for(let knots=4;knots<=256;knots*=2){
        const grid=Float32Array.from({length:knots*knots},()=>random()-.5);
        const weight=.98*pow(4/knots,.61), step=knots/n,mask=knots-1;
        for(let j=0;j<n;j++){
          let y=j*step,a=(y|0)*knots,b=(((y|0)+1)&mask)*knots;
          y-=y|0;y*=y*(3-2*y);
          for(let i=0,k=j*n;i<n;i++,k++){
            let x=i*step,u=x|0,w=(u+1)&mask;
            x-=u;x*=x*(3-2*x);
            field[k]+=weight*mix(mix(grid[a+u],grid[a+w],x),mix(grid[b+u],grid[b+w],x),y);
            if(knots===32)coarse[k]=field[k];
          }
        }
      }
      for(let k=0;k<len;k++){
        bytes[k*4+channel]=clamp(.5+.68*field[k])*255;
        bytes[k*4+channel+2]=clamp(.5+3.17*(field[k]-coarse[k]))*255;
      }
    }
    const tex=new T.DataTexture(bytes,n,n);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=1006;
    tex.minFilter=T.LinearMipMapLinearFilter;tex.generateMipmaps=true;
    tex.needsUpdate=true;return tex;
  }
  function texture(width,height){
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const c=canvas.getContext('2d');
    c.fillStyle='black';c.fillRect(0,0,width,height);
    c.globalCompositeOperation='lighter';
    const map=new T.CanvasTexture(canvas);
    map.minFilter=T.LinearMipMapLinearFilter;
    return {c,map};
  }
  function gleam(c,x,y,r,ink,big){
    const f=big?8:4;
    const grad=c.createRadialGradient(x,y,0,x,y,r*f);
    grad.addColorStop(0,ink);grad.addColorStop(.10,ink);
    grad.addColorStop(.34,big?'#a5813a':'#222f53');grad.addColorStop(1,'#000');
    c.globalAlpha=big?.52:.72;c.fillStyle=grad;
    c.fillRect(x-r*f,y-r*f,r*2*f,r*2*f);
    c.globalAlpha=1;c.fillStyle=ink;
    c.beginPath();c.arc(x,y,r,0,tau);c.fill();
    if(big){
      c.translate(x,y);c.beginPath();
      for(let k=0;k<8;k++){
        const a=k*PI/4,len=k%2?.46:k%4===0?3.63:4.8;
        c.lineTo(cos(a)*r*len,sin(a)*r*len);
      }
      c.closePath();c.fill();c.translate(-x,-y);
    }
  }
  function galaxyStars(){
    const {c,map}=texture(1024,1024);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    const tones=['#9cccff','#f5d7a3','#e5ecff','#ffffff','#a7a7fa'];
    for(let i=0;i<8100;i++){
      const x=random()*1024,y=random()*1024;
      const r=random(),ink=tones[Math.floor(random()*tones.length)];
      if(r>.984){
        c.globalAlpha=1;gleam(c,x,y,.75+random()*1.36,ink,r>.9987);
      }else{
        const sz=.59+r*.83;
        c.fillStyle=ink;c.globalAlpha=.24+.7*r;
        c.fillRect(x,y,sz,sz);
      }
    }
    c.globalAlpha=1;return map;
  }
  function figures(){
    const {c,map}=texture(2048,1024);
    // Stars at the joints, connected by continuous thread. Forehead, tail
    // fork, curved belly, dorsal sail, pectoral fin and a bright solitary eye.
    const paths=[
      [[0,3],[8,-8],[23,-15],[37,-13],[54,-4],[63,0],[74,-10],[84,-12],[79,0],[86,11],[75,10],[63,3],[54,5],[39,13],[22,16],[8,11],[0,3]],
      [[23,-15],[37,-25],[46,-19],[50,-7]],
      [[22,16],[35,23],[45,21],[39,13]],
      [[8,-8],[18,-6],[23,3],[22,16]],
      [[23,3],[36,0],[54,5]],
      [[0,3],[9,5],[14,3]]
    ];
    function draw(x,y,scale,angle,flip,shape){
      c.save();c.translate(x,y);c.rotate(angle);c.scale(flip?-scale:scale,scale*shape);
      c.translate(-42,0);c.lineCap='round';c.lineJoin='round';
      const knots=new Map();
      for(const path of paths){
        c.beginPath();
        for(const [u,w] of path){
          c.lineTo(u,w);knots.set(u+','+w,[u,w]);
        }
        c.globalAlpha=.36;c.lineWidth=1.47;c.strokeStyle='#e37b19';c.stroke();
        c.globalAlpha=.80;c.lineWidth=.5;c.strokeStyle='#ffdd72';c.stroke();
      }
      c.globalAlpha=1;
      for(const [u,w] of knots.values()){
        const key=u===23||u===0||u===84||u===39;
        gleam(c,u,w,key?1.31:.49+.42*random(),'#fff4bf',key);
      }
      gleam(c,12,-2,1.35,'#fffde5',true);
      c.restore();
    }
    draw(385,394,3.76,.16,true,1.08);
    draw(1660,471,3.25,-.39,false,.81);
    draw(1546,774,2.15,.48,false,.95);
    draw(340,747,1.91,-.37,true,.80);
    return map;
  }
  const uniforms={
    cloudMap:{value:clouds()},sparkMap:{value:galaxyStars()},fishMap:{value:figures()},
    aspect:{value:1},clockTime:{value:0},amount:{value:0},turn:{value:0},flare:{value:0},gap:{value:0}
  };
  const material=new T.ShaderMaterial({
    uniforms,depthWrite:false,depthTest:true,
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=vec4(position.xy,.99999995,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform float aspect,clockTime,amount,turn,flare,gap;
      uniform sampler2D cloudMap,sparkMap,fishMap;
      mat2 spin(float a){
        float c=cos(a),s=sin(a);
        return mat2(c,s,-s,c);
      }
      float fall(float t){return exp(-t*t);}
      void main(){
        vec2 p=(st-vec2(.5,.68))*vec2(aspect,1.);
        float tm=clockTime;
        float radius=length(p);
        float aperture=.026+gap*.33;
        float edge=radius-aperture;
        float shock=fall(edge*15.);
        // The tear drags the nearby dust tangentially. Far stars stay steady.
        vec2 sky=spin(.006*tm+.050*turn)*p;
        vec4 noiseA=texture2D(cloudMap,sky*.53+vec2(.12,.26)+tm*vec2(.003,.001));
        vec4 dust=texture2D(cloudMap,sky*.91+.184*noiseA.gr+vec2(.321,.621));
        float milky=sky.y-.19*sin(sky.x*4.3+.2*turn)-.40*noiseA.x+.28;
        float ribbon=fall(milky*3.1);
        float haze=ribbon*(.11+.90*dust.g)+.26*noiseA.r;
        vec3 col=vec3(.012,.014,.062);
        col+=mix(vec3(.018,.139,.52),vec3(.391,.079,.481),smoothstep(.30,.75,dust.r))*haze;
        col+=vec3(.066,.217,.48)*fall((milky-.12)*17.)*noiseA.y*dust.a;
        col+=vec3(.16,.045,.28)*pow(max(0.,noiseA.g*dust.x),1.6);
        vec3 starsA=texture2D(sparkMap,sky*.92+vec2(.68,.27)).rgb;
        vec3 starsB=texture2D(sparkMap,spin(-.14)*sky*1.79+vec2(.18,.56)).rgb;
        col+=starsA*(.69+.31*sin(tm*2.8+noiseA.a*22.));
        col+=starsB*(.22+.47*dust.y)*(.52+.48*noiseA.b);

        // A tilted logarithmic spiral, domain-warped by the same noise as the
        // surrounding nebula. There is no per-fragment fractal loop.
        vec2 q=spin(-.24)*p;
        q.y*=1.62;
        float d=length(q);
        float roll=2.29*log(d+.081)-tm*.069-turn*.44;
        roll+=.22*noiseA.g+shock*gap*.68-.055*flare;
        vec2 swept=spin(roll)*q;
        vec2 grain=swept*(1.-.10*flare)-vec2(.26,.1);
        vec4 veil=texture2D(cloudMap,grain*vec2(1.06,2.34)+vec2(.002,-.009)*tm);
        vec4 filaments=texture2D(cloudMap,grain*vec2(2.12,5.7)+.086*veil.xy);
        float knot=.55*veil.x+.45*filaments.g;
        float path=swept.y+.096*(veil.x-.5)+.038*(filaments.g-.5);
        float thickness=.023+.082*d;
        float ridge=fall(path/thickness);
        float second=fall((path+.067+.082*swept.x)/(.012+.046*d));
        float streamer=fall((path-.065)/(.009+.031*d));
        float disc=exp(-2.69*d);
        float broad=fall(path/(.068+.18*d));
        vec3 indigo=mix(vec3(.146,.053,.68),vec3(.117,.674,.995),veil.y);
        vec3 amber=mix(vec3(1.,.307,.077),vec3(1.,.876,.417),knot);
        vec3 armColour=mix(amber,indigo,smoothstep(.07,.43,d+.08*(veil.g-.4)));
        float cloud=(.56*broad+1.58*ridge+.68*second+.61*streamer)*disc;
        float glow=cloud*(.22+1.41*knot)*(.59+.69*filaments.a);
        col+=armColour*glow;
        col+=vec3(.33,.12,.61)*broad*disc*filaments.z;
        float lane=fall((path+.039+.027*filaments.x)/(.012+.052*d));
        col*=1.-.72*lane*(.28+.67*veil.a);

        // Glints are advected with the same winding as the luminous dust.
        vec3 grains=texture2D(sparkMap,1.32*grain+vec2(.431,.782)).rgb;
        col+=grains*(.13+4.82*cloud)*mix(vec3(1.,.676,.34),vec3(.70,.88,1.),smoothstep(.10,.51,d));
        float flash=.67+.17*sin(tm*1.32)+.67*flare;
        col+=vec3(1.,.459,.12)*exp(-8.5*d)*1.4;
        col+=vec3(1.,.86,.58)*fall(d*18.)*(1.45+flash);
        col+=vec3(1.,.86,.55)*fall(q.y*174.)*exp(-7.1*abs(q.x))*flash;

        // Golden drawn constellations drift on the outer shell, away from the
        // centre of the opening. Their brightness follows the player's pull.
        vec2 net=spin(.069*sin(tm*.19)+.092*sin(turn*.54))*p;
        net+=.009*vec2(sin(4.*p.y+.63*tm),cos(3.*p.x+.61*tm));
        net*=1.-.055*flare;
        vec2 uv=net*vec2(.5,1.)+.5;
        vec3 figure=texture2D(fishMap,uv).rgb;
        float glimmer=.89+.13*sin(tm*1.83+8.*net.x)+.37*flare;
        col+=figure*glimmer*(.64+.36*amount);

        float tear=abs(edge+gap*.022*(dust.z-.5));
        float rim=(.43*shock+1.2*exp(-125.*tear))*smoothstep(.0,.31,gap);
        col+=rim*mix(vec3(1.,.57,.124),vec3(.28,.91,1.),dust.g)*(.36+veil.z);
        col*=1.+.23*flare;
        col=col/(1.+.21*col);
        gl_FragColor=vec4(col*smoothstep(0.,.78,amount),1.);
      }`
  });
  const dome=new T.Mesh(new T.PlaneGeometry(2,2),material);
  dome.frustumCulled=false;dome.visible=false;dome.renderOrder=-100;
  dome.name='spiral-sky';scene.add(dome);
  function update(time,stars,twist=0,pulse=0,rift=0){
    dome.visible=stars>0;
    if(!dome.visible)return;
    uniforms.aspect.value=camera.aspect;
    uniforms.clockTime.value=time;
    uniforms.amount.value=clamp(stars);
    uniforms.turn.value=twist;
    uniforms.flare.value=clamp(pulse);
    uniforms.gap.value=clamp(rift);
  }
  return {update};
})();

// The original photograph and every later vista use the same camera.
// Keep the focal plane and all pick rays fixed for the duration of a drag.
let spreadView=0;
function lens(dt){
 if(!action&&!grip)spreadView=damp(spreadView,K.zoom*(.61+.39*ramp(1,3,K.step))+.395*K.home,3.82,dt);
 const f=spreadView,d=mix(34.73,59.7,f),a=mix(.8,.589,f);
 const target=v(mix(-.32,0,f),mix(2.44,6.19,f),mix(.34,-3.74,f));
 camera.position.copy(target).add(v(0,d*sin(a),d*cos(a)));
 camera.lookAt(target);camera.aspect=W/H;
 const focal=min(H*1.64,W*.913)*mix(1,.769,f)*min(1,.62+.34*W/H);
 camera.fov=Math.atan(.5*H/focal)*360/PI;
 camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 photoShader.uniforms.pixels.value=focal*buffer.width/W;
 photoShader.uniforms.focus.value=d
}
const twinkle=new T.ShaderMaterial({
 vertexShader:'varying vec2 xy; void main(){xy=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 xy; void main(){float d=dot(xy,xy); gl_FragColor=vec4(1.,.69,.18,.8*exp(-7.*d)+.6*exp(-43.*d));}',
 transparent:true,depthWrite:false,blending:2
});
const glowPlane=new T.PlaneGeometry(2,2);
function glow(parent,x,y,z,s){
 const m=mesh(glowPlane,twinkle,parent,x,y,z);m.scale.setScalar(s);return m
}
// A shallow safety sling grows under the solid porcelain as the table falls
// away. Refracted lines mark the perimeter of the physical working area.
const flightSling=(()=>{
 const material=new T.ShaderMaterial({
  uniforms:{f:{value:0},time:{value:0},angle:{value:0},deep:{value:0}},
  transparent:true,side:T.DoubleSide,depthWrite:false,
  vertexShader:`varying vec2 u;varying vec3 w;uniform float time;
   void main(){
    u=uv;vec3 p=position;float mask=sin(3.14159*u.x)*sin(3.14159*u.y);
    p.y=-.08-.86*(1.-mask)+.095*mask*cos(p.x*.7+time*2.);
    w=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
  fragmentShader:`varying vec2 u;varying vec3 w;uniform float f,time,angle,deep;
   void main(){
    vec2 b=abs(u-.5)*2.;
    float d=length(max(b-.77,vec2(0.)))-.23+min(max(b.x-.77,b.y-.77),0.);
    if(d>0.)discard;
    vec2 uv=vec2(u.x+u.y,u.y-u.x);
    vec2 line=abs(fract(uv*vec2(23.,23.)+.27*sin(time*.83+u.yx*8.))-.5);
    float wire=smoothstep(.444,.489,max(line.x,line.y));
    float t=atan(w.z,w.x);
    float trace=pow(.5+.5*cos(28.*d-t*6.+time*3.),4.);
    vec3 honey=mix(vec3(.04,.27,.31),vec3(.097,.077,.32),deep);
    vec3 c=honey+vec3(.04,.29,.24)*wire+trace*vec3(.04,.083,.094);
    float edge=smoothstep(-.064,-.02,d);
    c+=vec3(1.,.65,.21)*edge*(.47+.52*cos(t*9.+angle));
    c+=smoothstep(-.018,0.,d)*vec3(1.,.78,.56);
    gl_FragColor=vec4(c,f*(.59+.12*wire+.21*edge));
   }`
 });
 const floor=mesh(grid(74,60,(x,z)=>[(x-.5)*44.9,0,(z-.5)*34.4-1.73],true),material);
 const cloth=grid(84,48,(u,w)=>[(u-.5)*63,w*34-5,-24]);
 const veil=new T.ShaderMaterial({
  uniforms:{f:{value:0},time:{value:0},curl:{value:0},pull:{value:v()}},
  transparent:true,side:T.DoubleSide,depthWrite:false,
  vertexShader:`varying vec2 u;varying float sheen;uniform vec3 pull;uniform float curl,time;
  void main(){
   u=uv;vec3 p=position;float k=sin(u.x*47.+time*.75);
   float arch=sin(u.x*3.1415926);
   p.z+=k*1.73+sin(u.y*6.+u.x*8.-time*1.21);
   p.x*=1.-curl*.265;
   p.y=mix(p.y,5.+u.y*12.+(1.-arch)*3.51,curl);
   p.z+=curl*(16.6-.52*p.y);
   p+=.17*pull*arch*sin(3.14159*u.y);
   sheen=.5+.5*sin(u.x*47.+time*.75+1.57);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:`varying vec2 u;varying float sheen;uniform float f,curl,time;
   void main(){
    vec2 uv=vec2(u.x+u.y*.54,u.x-u.y*.54);
    vec2 y=abs(fract(uv*mix(55.,18.,curl))-.5);
    float net=smoothstep(.42,.48,max(y.x,y.y));
    float border=max(smoothstep(.966,.99,u.y),1.-smoothstep(.013,.035,u.y));
    float hem=pow(.5+.5*cos(32.*u.x+time*4.),4.)*border;
    vec3 col=mix(vec3(.74,.88,1.),vec3(.98,.65,.17),border)+hem;
    gl_FragColor=vec4(col,f*clamp((.04+net*.19+sheen*.125)*(1.-.61*curl)+border*.75,0.,1.));
   }`});
 const screen=mesh(cloth,veil);
 return function update(){
  floor.visible=K.fly>.008;
  const u=material.uniforms;u.f.value=ramp(.01,.18,K.fly);u.angle.value=S.spin+t*.83;u.time.value=t;u.deep.value=K.stars;
  screen.visible=K.net>.012;
  const z=veil.uniforms;z.time.value=t;z.f.value=clamp(K.net*1.59);z.curl.value=ramp(.32,.94,K.fly);
  z.pull.value.set(clamp((action?.dx||0)/W*54,-15,15),clamp(-(action?.dy||0)/H*33,-11,11),8*(action?.best||0))
 }
})();
const guideFriend=Swimmers.make('whale',0),outriders=[0,1,2].map(i=>Swimmers.make('fish',i));
scene.add(guideFriend,...outriders);
const hamlets=[0,1,2].map(i=>Roof.make(i));
function rigPose(dt){
 const awake=K.awaken,k=K.whale,f=K.home;
 const whirl=t-S.firstTouch,emerge=ramp(0,.55,whirl);
 const release=K.puff;
 const tiny=homeFish();
 if(S.stage===0&&S.started)tiny.copy(tin.position).add(v(-2.65,5.23,1.23));
 tiny.y+=sin(t*2.73)*.42;
 const pulled=action?.whale&&!action.slot?clamp(action.best):0;
 if(pulled){
   const pt=screenPlane(action.x,action.y,tiny.y);
   tiny.lerp(pt,.59);tiny.x=clamp(tiny.x,-17,17);tiny.z=clamp(tiny.z,-12,7)
 }
 const arcing=v(10*cos(t*.79),14,-12);
 if(K.fly>.1)tiny.lerp(arcing,ramp(.12,.8,K.fly));
 const final=v(3.7+sin(t)*1.4,8.65,-.61);
 const dive=ramp(.26,.95,K.stars);
 const actor=v(1.4+S.tilt*24-20*dive,11.2+.61*sin(t*1.28)+S.foamy*1.3-3.61*dive,-14.8+9.1*dive);
 if(pulled)actor.add(v(clamp(action.dx/W*12,-4,4),clamp(-action.dy/H*8,-2,2),0));
 // Let the plate literally sit above the blowhole before the sneeze.
 // Swing around the back first so the head clears the rim on descent.
 const under=ramp(.03,.62,release)*(1-dive);
 const pocket=v(-15.62,-7.05,-23.5);
 const behind=sin(under*PI);
 actor.lerp(pocket,under);actor.z-=behind*10;actor.x-=behind*4;
 tiny.lerp(actor,k);tiny.lerp(final,f);
 const from=tin.position.clone().add(v(0,.89,3.81));
 whalePos.copy(from).lerp(tiny,emerge);guideFriend.position.copy(whalePos);
 const root=guideFriend;
 root.visible=awake>.01;
 root.rotation.set(-.1,-.31+.15*sin(t*.8)+under*.14,.074*sin(t*1.87)+.18*pulled-.17*under);
 root.scale.setScalar(max(.001,awake*(mix(.58,3.04,k)*(1-.59*dive)+f*.25+.055*sin(whirl*7)*exp(-max(0,whirl-1))+.16*S.foamy)));
 Swimmers.animate(root,t,pulled||((action?.best||0)*.63),release,S.stage>=7);
 root.updateMatrixWorld(true);
 for(let i=0;i<3;i++){
  const a=outriders[i],r=S.fish[i];
  a.visible=!!r;
  if(r){
   const s=ramp(0,.54,t-r.birth);
   a.position.copy(r.p);
   if(f>0)a.position.lerp(v(i===1?12.5:-13+i*2.65,7.5+i*.52,i===1?2:-5+i*7),f);
   a.rotation.set(.043*sin(t*2.38+i),r.side<0?PI+.28:-.28,.16*sin(t*2.2+i*1.5));
   a.scale.setScalar(max(.00001,s*(.65+.15*r.thrust)*(1-.38*f)));
   Swimmers.animate(a,t,action?.fish===r?.8:r.strain,0,true);
   a.updateMatrixWorld(true)
  }
  const g=hamlets[i],h=S.roofs.find(o=>o.id===i),o=S.stage===4?S.targets[i]:null;
  g.visible=!!h||!!o;
  if(!h&&o){
   if(!o.hook)o.hook=o.w.clone();
   const taking=action?.slot===o;
   const target=taking?screenPlane(action.x,action.y,9.4):o.w;
   o.hook.lerp(target,1-exp(-dt*(taking?33:7.2)));
   g.position.copy(o.hook);g.position.y-=1;g.rotation.set(.14,.44*sin(t*.32+i),taking?-.13:0);
   g.scale.setScalar(taking?1.54:1.25)
  }
  if(h){
   const a=ramp(0,.87,t-h.at),b=h.b,p=objP(b);
   p.add(v(0,b.actor.userData.thick*.5+.035,0).applyQuaternion(b.quaternion));
   g.position.copy(h.from).lerp(p,a);g.position.y+=6*sin(PI*a);
   g.scale.setScalar(mix(1.41,.97,a)*(1-.16*f));
   g.quaternion.copy(b.quaternion);g.rotateY(.17+S.spin*.07);if(v(0,1,0).applyQuaternion(b.quaternion).y<0){g.position.y+=1.34;g.rotateX(PI)}
  }
 }
 Roof.update(t,rumble)
}
function updateStage(dt){
 const rise=ramp(.025,.27,K.fly);
 // The wide work surface remains below the full physics volume on return.
 const extension=ramp(.05,.84,K.awaken);
 desk.children[0].scale.z=1+.41*extension;
 lip.position.z=12.72*(1+.41*extension);
 pad.position.x=-23-5.75*extension;
 rail.position.z=-14.38-6.88*extension;
 apartment.position.set(0,-rise*56,rise*28);apartment.visible=rise<.997;
 lightRig.mix.value=.08+.67*intensity;
 lightRig.light.value.set(1.02,.79+.06*K.open,.63+.27*K.stars);
 lightRig.sheen.value.set(.12+.76*K.stars,.73,.91);
 lightRig.direction.value.set(.39+.45*sin(S.spin),.69,-.61);
 lightRig.pulse.value=rumble*.5+K.stars*.48;
 const flash=rumble*(calm?.18:1);
 Panorama.update({dt,time:t,fly:K.fly,spin:S.spin,roll:S.cityLean,open:K.open,whale:K.sea,stars:K.stars,tide:S.ebb,flash});
 Room.update(t,K.fly,K.zoom);
 Galaxy.update(t,K.stars,S.cross,flash,K.rift);
 flightSling();rigPose(dt)
}

// Reusable ribbons follow the endpoints in world space. The transparent
// skirt, core and travelling scales are shaded together in one batch.
const strings=(()=>{
 const sections=44,capacity=31,vertices=capacity*(sections+1)*2;
 const geometry=new T.BufferGeometry(),p=new T.Float32BufferAttribute(new Float32Array(vertices*3),3),
       f=new T.Float32BufferAttribute(new Float32Array(vertices*4),4),idx=[];
 geometry.setAttribute('position',p);geometry.setAttribute('thread',f);
 for(let j=0;j<capacity;j++)for(let i=0;i<sections;i++){
  const k=(j*(sections+1)+i)*2;idx.push(k,k+1,k+2,k+1,k+3,k+2)
 }
 geometry.setIndex(idx);
 const mat=new T.ShaderMaterial({
  depthWrite:false,transparent:true,side:T.DoubleSide,
  uniforms:{time:{value:0}},
  vertexShader:`attribute vec4 thread;varying vec4 d;
   void main(){d=thread;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float time;varying vec4 d;
  void main(){
   float sw=abs(d.y),sf=fract(15.*d.x-time*1.18);
   float glint=pow(1.-sf,7.)*step(sw,.65);
   float core=1.-smoothstep(.071,.22+glint*.34,sw);
   float wave=.83+.17*sin(12.*d.x+time*3.);
   vec3 tone=mix(vec3(1.,.54,.054),vec3(.195,.85,1.),clamp(d.z,0.,1.));
   if(d.z>1.5)tone=vec3(1.,.23,.18);
   if(d.z<-.5)tone=vec3(1.,.82,.47);
   vec3 c=tone*(.88+glint*.6)+core*vec3(.17,.24,.165)+glint*.35;
   float alpha=d.w*clamp((core+.48*exp(-sw*4.)+.12*(1.-sw))*wave,0.,1.);
   gl_FragColor=vec4(c,alpha);
  }`});
 const m=mesh(geometry,mat);m.frustumCulled=false;m.renderOrder=7;
 let count=0;const tangent=v(),lateral=v(),view=v();
 function ribbon(fn,w=1,c=0,alpha=1,o=null){
  if(alpha<.01||count>=capacity)return;
  let prev=fn(0),center=prev;
  if(o)o.line=[];
  for(let i=0;i<=sections;i++){
    const u=i/sections;
    const next=fn(min(1,(i+1)/sections)),k=2*(count*(sections+1)+i);
    lateral.crossVectors(tangent.subVectors(next,prev),view.subVectors(camera.position,center)).normalize().multiplyScalar(w);
    for(let j=0;j<2;j++){
     const sign=j*2-1;
     p.setXYZ(k+j,center.x+sign*lateral.x,center.y+sign*lateral.y,center.z+sign*lateral.z);
     f.setXYZW(k+j,u,sign,c,alpha)
    }
    if(o&&i%2===0)o.line.push(center);
    prev=center;center=next
  }
  count++
 }
 function tie(a,b,w,c=0,sag=.8,alpha=1,extra=0){
  ribbon(u=>{
   const d=a.clone().lerp(b,u),y=sin(u*PI);
   d.y=max(.08,d.y-sag*y+extra*sin(u*11+t*3)*y);
   d.z+=extra*cos(13*u+t*2)*y;
   return d
  },w,c,alpha)
 }
 const pearls=new T.InstancedMesh(new T.SphereGeometry(1,10,8),new T.ShaderMaterial({
  vertexShader:`varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 n;void main(){vec3 a=normalize(n);float l=max(0.,dot(a,vec3(-.52,.62,.59)));gl_FragColor=vec4(vec3(1.,.32,.036)+vec3(.18,.43,.11)*l+.9*pow(l,21.)+.42*pow(1.-max(a.z,0.),3.),1.);}`
 }),275);
 scene.add(pearls);pearls.frustumCulled=false;
 const mx=new T.Matrix4();
 function bead(pt,r){
  if(pearls.count<275){mx.makeScale(r,r,r);mx.setPosition(pt);pearls.setMatrixAt(pearls.count++,mx)}
 }
 function update(){
  count=pearls.count=0;
  const phase=S.stage,awake=K.awaken;
  mat.uniforms.time.value=t;
  const tail=guideFriend.localToWorld(guideFriend.userData.tail.clone());
  const tiePt=tin.localToWorld(v(0,2.73,0));
  if(awake>.005&&phase<7){
    const trail=phase>=3?v(1,14,-16):tiePt;
    tie(tail,trail,.43,0,1.04,awake,.28);
    if(phase<3)tie(tiePt,locationOnPlate(7,2.9,3),.51,-1,.42,awake,.39)
  }
  for(const r of S.fish){
   const out=outriders[r.id].localToWorld(v(1,0,0));
   const tied=objP(r.b);
   tie(out,tied,.49,0,max(.21,1.43-1.3*r.strain),.92*(1-K.home),.19);
   const j=r.id;
   // Thin caustic streamers trace the tail, the leading edge turns to thread.
   if(K.fly>.01)for(let k=0;k<2;k++)ribbon(u=>{
    const y=out.clone();
    y.x+=u*(r.side*(8+6*j))+sin(u*8+t*2+j)*1.47*u;
    y.y+=u*(3.22*sin(7*u-t+j)+1.58*k);y.z-=u*15;return y
   },.38,1-k,K.fly*.58)
  }
  for(const o of activeTargets()){
   const b=o.w,i=o.id;
   if(phase===1){
    for(let k=0;k<19;k++){
     const d=.34*sqrt(k),angle=k*2.4+t*.54;
     bead(b.clone().add(v(d*cos(angle),.31*sin(t*2+k)+clamp(1-d)*.76,d*sin(angle))),.33)
    }
    for(let j=0;j<2;j++)ribbon(u=>b.clone().add(v((u-.5)*2.86,.48+sin(PI*u)*(1.84+.28*sin(t*3+i)),(j-.5)*u*1.81)),.48,-1,.95)
   }
   if(phase===2){
    const a=b.clone().setY(.08);
    for(let j=-1;j<2;j++)tie(a.clone().add(v(j*.96,0,j*.43)),b,.58,0,.1,.93,.13)
   }
   if(phase===3||phase===4){
    const rad=phase===3?3.16:2.64;
    ribbon(u=>b.clone().add(v(rad*cos(tau*u),rad*sin(tau*u),.57*sin(tau*u*3+2*t))),.63,i%2,.92);
    for(let j=0;j<15;j++){const a=t*.84+tau*j/15;
      bead(b.clone().add(v(rad*cos(a),rad*sin(a),.58*cos(2*a))),.154+.083*sin(t*2+j))}
   }
   if(phase===5){
    ribbon(u=>v(mix(b.x,42*(i===0?-1:1),u),b.y-14*u+sin(u*8+S.spin+i)*2.5,-9-30*u),1.26,0,1,o);
    tie(b,objP(slices[i].userData.body),.76,-1,.86,.92,.66)
   }
   if(phase===6){
    const pull=action?.slot===o?action.best:0;
    const r=(5.3+.79*i)*(1+.26*o.fill+.15*pull);
    ribbon(u=>{
     const a=tau*u+i*.61;
     const point=whalePos.clone().add(v((i-2)*3.75+cos(a)*2.07+1.64*sin(a),sin(a)*r*.72,cos(a)*r));
     if(pull)point.lerp(screenPlane(action.x,action.y,o.w.y),pow(max(0,cos(a)),5)*pull*.79);
     return point
    },.63,0,.96,o);
    tie(o.w,whalePos.clone().add(v((i-2)*3.75,1.11,5.82)),.56,0,.7,.97,.36)
   }
   if(phase===7||phase===8){
    const rad=phase===7?3.78:2.46;
    ribbon(u=>b.clone().add(v(rad*cos(tau*u),rad*sin(tau*u),.51*sin(tau*u*4+2*t))),.52,1,.78)
   }
  }
  if(phase===5){
    const count=3;
    for(let j=0;j<count;j++){
      ribbon(u=>{
       const a=tau*u*2+S.spin+j*2.07;
       const center=objP(slices[j].userData.body),r=3.61+u*11.5;
       return center.add(v(cos(a)*r,2+u*7+sin(t*1.2+u*6),sin(a)*r*.6-9*u))
      },.42,j===1?1:0,.87)
    }
  }
  const h=action;
  if(h&&h.span>.23){
   const pt=h.b&&h.b!==platter?objP(h.b):h.fish?h.fish.p:screenPlane(h.x,h.y,h.origin.y);
   tie(h.origin,pt,h.gold?.99:.52,h.snapped?2:h.gold?0:1,.52,1,.13);
   if(h.slot&&!h.slot.done)tie(h.slot.w,pt,.69,0,.38);
   for(let i=0;i<18*h.best;i++)bead(h.origin.clone().lerp(pt,i/18),.13+h.best*.069)
  }
  geometry.setDrawRange(0,count*sections*6);m.visible=!!count;
  p.needsUpdate=f.needsUpdate=true;pearls.visible=!!pearls.count;pearls.instanceMatrix.needsUpdate=true
 }
 return {update}
})();

// Project the opening frame back through a tear in the procedural sky.
// It is captured once from this very scene and never loaded from disk.
const Rift=(()=>{
 const frame=new T.WebGLRenderTarget(1024,576,{depthBuffer:true});
 const uniforms={home:{value:frame.texture},amt:{value:0},seconds:{value:0},shift:{value:new T.Vector2()}};
 const material=new T.ShaderMaterial({uniforms,depthWrite:false,transparent:true,
 vertexShader:`varying vec2 u;
 void main(){u=uv;gl_Position=vec4(position.xy,.991,1.);}`,
 fragmentShader:`uniform sampler2D home;uniform float amt,seconds;uniform vec2 shift;varying vec2 u;
 void main(){
  vec2 a=(u-vec2(.50,.692)-shift)*vec2(1.05,1.47);
  float t=atan(a.y,a.x),r=length(a);
  float wave=.014*sin(6.*t+seconds)+.008*cos(t*13.-seconds*1.8)+.004*sin(t*33.+seconds*.3);
  float border=amt*(.41+wave);
  float edge=r-border;
  float glow=exp(-abs(edge)*88.);
  vec3 c=texture2D(home,clamp(.5+a/(max(.1,border)*2.06),.0,1.)).rgb;
  c+=glow*vec3(1.,.89,.25)+.46*exp(-abs(edge+.009)*164.)*vec3(.28,.86,1.0);
  float alpha=(1.-smoothstep(-.003,.004,edge))+.86*glow;
  gl_FragColor=vec4(c,clamp(alpha,0.,1.)*smoothstep(.005,.13,amt));
 }`});
 const r=mesh(new T.PlaneGeometry(2,2),material);r.frustumCulled=false;r.visible=false;r.renderOrder=-20;
 return {capture(){
   render.setRenderTarget(frame);render.render(scene,camera);render.setRenderTarget(null)
  },update(open){
   r.visible=open>.008;
   uniforms.amt.value=open;uniforms.seconds.value=t;
   uniforms.shift.value.set(action?clamp(action.dx/W,-.077,.077):0,action?clamp(-action.dy/H,-.074,.074):0)
  }}
})();
const planetarium=group(scene);
const orbGlass=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:2,
 vertexShader:`varying vec3 n;varying vec3 eye;
 void main(){n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
 fragmentShader:`varying vec3 n;varying vec3 eye;
 void main(){
  vec3 a=normalize(n);float k=abs(dot(a,normalize(eye)));
  float rim=pow(1.-k,2.6);
  vec3 shade=.53+.47*cos(7.*k+3.*a.y+vec3(.16,2.85,4.52));
  float key=pow(max(0.,dot(a,normalize(vec3(-.46,.75,.31)))),63.);
  gl_FragColor=vec4(shade+vec3(.35,.25,.49)+key,clamp(.034+.55*rim+key,.0,1.));
 }`});
const bubbleGeometry=new T.SphereGeometry(1,32,18);
// The orbits are constrained to a plane parallel to the camera. One unit is
// 1/56 of the viewport height, so visible contact and physical contact agree.
const orbits=(()=>{
 const fill=paint(0xe84826,{shine:31,rim:.14,spec:.15});
 const nectar=new T.CylinderGeometry(3.475,3.38,5.81,48);
 const radii=new WeakMap();
 let list,held=null,finger=null,serial=0,dial=0,flare=0,events=[];
 const zPlane=72,unit=56;
 function sizeOf(actor,copy){
   if(radii.has(actor))return radii.get(actor);
   let r=0;const p=v();
   copy.updateMatrixWorld(true);
   copy.traverse(child=>{
     if(!child.isMesh||!child.geometry.attributes.position)return;
     const pos=child.geometry.attributes.position;
     for(let i=0;i<pos.count;i++){
       p.set(pos.getX(i),pos.getY(i),pos.getZ(i)).applyMatrix4(child.matrixWorld);
       r=max(r,p.lengthSq())
     }
   });
   r=max(.2,sqrt(r));radii.set(actor,r);return r
 }
 function world(p){
   const scale=2*zPlane*Math.tan(camera.fov*PI/360)/unit;
   return v(p.x*scale,p.y*scale,-zPlane).applyMatrix4(camera.matrixWorld)
 }
 function cursor(x,y){return v((x-W*.5)*unit/H,(.5-y/H)*unit,0)}
 function resetRound(){
   if(list===S.echoes)return;
   list=S.echoes;held=finger=null;serial=dial=flare=0;events=[];
   S.chords=0;arcs.visible=false
 }
 function make(a,o,size){
   resetRound();
   const actor=a.b&&a.b!==platter?a.b.actor:groceries[o.id===2?2:4];
   const kind=actor.userData.key,root=group(planetarium),copy=new T.Group();
   for(const child of actor.children)copy.add(child.clone(true));
   if(actor===tin){
     // The original is uncapped by now. Give its miniature an opaque filling
     // and bring the separately simulated lid back into the jar's local frame.
     mesh(nectar,fill,copy,0,.15,0);
     const closed=group(copy,0,3.474,0);
     for(const child of cap.children)closed.add(child.clone(true))
   }
   const R=(kind==='fork'?3.49:kind==='bread'?3.23:kind==='jar'?3.04:2.66)*(.93+.086*size);
   const bound=sizeOf(actor,copy);
   copy.scale.setScalar(R*.91/bound);
   copy.quaternion.copy(actor.quaternion);
   root.add(copy);
   const shell=mesh(bubbleGeometry,orbGlass,root);
   shell.scale.setScalar(R);
   root.visible=false;
   if(list.length>=9){
     const old=list.shift();planetarium.remove(old.root);
     events=events.filter(e=>e.a!==old&&e.b!==old);
     for(const item of list)if(item.seek===old)item.seek=null
   }
   const [x,y]=project(actor.position);
   const p=cursor(x,y),velocity=v(),id=++serial;
   const density=kind==='jar'?1.57:kind==='bread'?1.12:kind==='fork'?.84:kind==='tomato'?1.04:.78;
   const mass=density*R*R;
   const e={id,root,kind,p,velocity,mass,R,time:t,live:t+2.7,hit:0,roll:0,
      trail:[],spin:((id%2)*2-1)*.68,cool:new WeakMap(),seek:null};
   // A new planet follows the launch direction, with a short attraction to
   // the nearest dissimilar silhouette. After first contact it coasts freely.
   let best=Infinity;
   for(const q of list){
     const score=q.p.distanceTo(p)+(q.kind===kind?120:0);
     if(score<best){best=score;e.seek=q}
   }
   const dir=e.seek?e.seek.p.clone().sub(p):v(cos(id*2.39+o.id),sin(id*2.39+o.id),0);
   if(dir.lengthSq()<.1)dir.set(cos(id*2.39),sin(id*2.39),0);
   velocity.copy(dir).normalize().multiplyScalar(27+size*8);
   velocity.add(cursor(W*.5+(a.dx||0),H*.5+(a.dy||0)).clampLength(0,10));
   list.push(e);S.cross+=size*.47;sfx('spit')
 }
 // Thin and broad components of a streak share a single additive draw.
 const capacity=2304,track=new T.BufferGeometry();
 const xy=new T.Float32BufferAttribute(new Float32Array(capacity*4*3),3);
 const tint=new T.Float32BufferAttribute(new Float32Array(capacity*4*2),2);
 const indices=[];
 for(let i=0;i<capacity*4;i+=4)indices.push(i,i+1,i+2,i+2,i+1,i+3);
 track.setAttribute('position',xy);track.setAttribute('energy',tint);track.setIndex(indices);
 const arcs=mesh(track,new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,blending:2,
   vertexShader:`attribute vec2 energy;varying vec3 ray;
     void main(){ray=vec3(position.z,energy);gl_Position=vec4(position.xy,.986,1.);}`,
   fragmentShader:`varying vec3 ray;
     void main(){
       float d=ray.x*ray.x;
       vec3 ink=mix(vec3(1.,.53,.09),vec3(.1,.72,1.),ray.z);
       vec3 glow=ink*(.49*exp(-4.8*d)+.68*exp(-35.*d))+vec3(1.,.87,.69)*exp(-144.*d);
       gl_FragColor=vec4(glow,ray.y);
     }`
 }));
 arcs.visible=false;arcs.frustumCulled=false;arcs.renderOrder=-12;
 let count=0;
 function stroke(a,b,w,k,c){
   if(count>=capacity||k<=.002)return;
   const x=b.x-a.x,y=b.y-a.y,s=w/max(.0001,Math.hypot(x,y));
   const dx=-y*s,dy=x*s,fx=2*H/(W*unit),fy=2/unit,j=count*4;
   xy.setXYZ(j,(a.x-dx)*fx,(a.y-dy)*fy,-1);
   xy.setXYZ(j+1,(a.x+dx)*fx,(a.y+dy)*fy,1);
   xy.setXYZ(j+2,(b.x-dx)*fx,(b.y-dy)*fy,-1);
   xy.setXYZ(j+3,(b.x+dx)*fx,(b.y+dy)*fy,1);
   for(let i=j;i<j+4;i++)tint.setXY(i,k,c);
   count++
 }
 function jewel(p,s,k,c){
   stroke(v(p.x-s,p.y),v(p.x+s,p.y),s*.45,k,c);
   stroke(v(p.x,p.y-s*1.27),v(p.x,p.y+s*1.27),s*.37,k,c)
 }
 function lightning(A,B,hit,age){
   let p=A;
   const n=B.clone().sub(A).normalize();
   for(let i=1;i<=12;i++){
     const f=i/12;
     const q=A.clone().lerp(B,f);
     const wobble=sin(f*PI)*(.48*sin(hit.key+i*7.51)+.34*cos(i*12.2+t*5));
     q.x-=n.y*wobble;q.y+=n.x*wobble;
     const shine=(1-age)*(.72+.28*cos(f*8-age*12));
     stroke(p,q,.62,shine,hit.tint);
     if(i%3===1){
       const fork=v(q.x-n.y*wobble*3+n.x*.8,q.y+n.x*wobble*3+n.y*.8);
       stroke(q,fork,.35,shine*.71,1-hit.tint);jewel(fork,.25,shine,.35)
     }
     p=q
   }
 }
 function paintLinks(){
   count=0;
   for(const e of list){
     const path=e.trail;
     if(!path.length||t-path[path.length-1].time>.031)path.push({time:t,p:e.p.clone()});
     while(path.length&&t-path[0].time>.49)path.shift();
     if(calm)continue;
     for(let j=1;j<path.length;j++){
       const prev=path[j-1].p,q=path[j].p;
       if(q.distanceTo(e.p)<e.R*.79)continue;
       const age=(t-path[j].time)/.49;
       const k=(1-age)*clamp(e.velocity.length()*.025)*(.44+e.hit*.4);
       stroke(prev,q,.49-age*.33,k,e.id%2);
       if(j%4===0)jewel(q,.23,k,.18)
     }
   }
   events=events.filter(hit=>t-hit.start<1.09);
   for(const hit of events){
     const age=(t-hit.start)/1.09,from=hit.center;
     const gain=(1-age)*(calm?.54:1);
     lightning(hit.a.p,hit.b.p,hit,age);
     const radius=(1-exp(-age*5))*hit.reach;
     let prior;
     for(let i=0;i<12;i++){
       const a=hit.key+i*tau/12+age*.26,span=radius*(.57+.38*sq(cos(i*7.79)));
       const p=v(from.x+span*cos(a),from.y+span*sin(a));
       if(prior&&i%4)stroke(prior,p,.24,.53*gain,hit.tint);
       jewel(p,(.22+.49*sq(sin(i*13.5)))*gain,gain,hit.tint);prior=p
     }
     jewel(from,3.7*exp(-age*6),gain,1-hit.tint)
   }
   if(held&&finger){
     const line=finger.clone().sub(held.p);
     if(line.length()>held.R){
       const side=held.p.clone().addScaledVector(line.normalize(),held.R);
       stroke(side,finger,.48,.56,.54);jewel(finger,.56,.68,0)
     }
   }
   arcs.visible=count>0;
   if(count){track.setDrawRange(0,count*6);xy.needsUpdate=tint.needsUpdate=true}
 }
 function collide(a,b){
   const delta=b.p.clone().sub(a.p),distance=delta.length();
   const ra=a.R*a.growth,rb=b.R*b.growth,over=ra+rb-distance;
   if(over<0||ra<.34||rb<.34)return;
   if(distance>.0001)delta.multiplyScalar(1/distance);else delta.set(1,0,0);
   const weight=b.mass/(a.mass+b.mass);
   a.p.addScaledVector(delta,-over*weight);b.p.addScaledVector(delta,over*(1-weight));
   const speed=a.velocity.clone().sub(b.velocity).dot(delta);
   if(speed<=0)return;
   const unique=a.kind!==b.kind;
   const impulse=(unique?1.9:1.67)*speed;
   a.velocity.addScaledVector(delta,-impulse*weight);
   b.velocity.addScaledVector(delta,impulse*(1-weight));
   if(speed<2.8||(a.cool.get(b)||0)>t)return;
   a.cool.set(b,t+.78);a.hit=b.hit=clamp(speed/23,.3,1);
   a.spin=clamp(a.spin+speed*.073,-3,3);b.spin=clamp(b.spin-speed*.063,-3,3);
   a.seek=b.seek=null;
   const live=t<max(a.live,b.live);
   if(!live)return;
   const center=a.p.clone().addScaledVector(delta,ra);
   if(!unique){
     ShowFX.emit('sparks',world(center),.39);
     return
   }
   // A charge can pass through neighbours, but only a fresh launch or
   // movement of the hand supplies energy for a new chain.
   S.chords=min(10,(S.chords||0)+1);
   a.live=b.live=max(a.live,b.live);
   flare=max(flare,.74+.26*a.hit);
   const hit={a,b,center,start:t,key:serial*2.14+a.id+b.id,
      reach:4.4+a.hit*3.17,tint:(S.chords%2)?.13:.92};
   events.push(hit);if(events.length>8)events.shift();
   const at=world(center);
   ShowFX.emit('fireworks',at,calm?.41:.91);ShowFX.emit('sparks',at,.83);
   rumble=max(rumble,calm?.04:.16);
   // Distribute part of the impulse tangentially toward the next neighbour.
   for(const emitter of [a,b]){
     if((emitter.relay||0)>t)continue;
     let next=null,range=26;
     for(const c of list){
       if(c===a||c===b||c.kind===emitter.kind)continue;
       const d=c.p.distanceTo(emitter.p);
       if(d<range){range=d;next=c}
     }
     if(next){
       emitter.relay=t+.89;
       emitter.seek=next;emitter.until=t+.52;
       emitter.velocity.lerp(next.p.clone().sub(emitter.p).normalize().multiplyScalar(33),.47)
     }
   }
 }
 function steer(dt){
   if(!action||S.stage<7||S.stage>8){
     held=finger=null;dial=0;return
   }
   const p=cursor(action.x,action.y);
   if(!finger){
     finger=cursor(action.sx,action.sy);
     let best=Infinity;
     for(const e of list){
       const d=e.p.distanceTo(finger);
       if(d<best){held=e;best=d}
     }
   }
   const move=p.clone().sub(finger);
   const twist=(action.turn||0)-dial;
   dial=action.turn||0;
   const torque=clamp((finger.x*move.y-finger.y*move.x)*.0024+twist*.22,-.42,.42);
   if(held&&(move.lengthSq()>.00004||abs(twist)>.001)){
     held.live=t+1.75;held.seek=null;
     S.cross+=torque*.8;
     for(const e of list){
       e.velocity.addScaledVector(v(-e.p.y,e.p.x).normalize(),torque*(e===held?21:8));
       if(e!==held)e.velocity.addScaledVector(move,.41)
     }
   }
   finger=p
 }
 function advance(dt,rx,ry){
   const spread=clamp(S.chords*.09+K.rift*.46);
   const center=2.5;
   for(const e of list){
     const age=t-e.time;
     e.growth=ramp(0,.285,age);
     if(!e.growth)continue;
     const u=e.p.x/rx,w=(e.p.y-center)/ry;
     const angle=Math.atan2(w,u);
     const lane=1+.041*sin(e.id*1.73+1.41*t);
     const aim=v(rx*cos(angle)*lane,ry*sin(angle)*lane+center);
     const speed=(e.kind==='fork'||e.kind==='cheese'?-1:1)*(7.4+4.8*spread+1.8*sin(e.id));
     const tangent=v(-rx*sin(angle),ry*cos(angle)).normalize();
     const acc=aim.sub(e.p).multiplyScalar(6.9)
         .addScaledVector(tangent,2.13*speed).addScaledVector(e.velocity,-2.13);
     if(e===held&&finger){
       // Elastic steering with inertia. Releasing the pointer leaves the velocity intact.
       acc.copy(finger).sub(e.p).multiplyScalar(63).addScaledVector(e.velocity,-10.1);
     }else if(e.seek&&t<(e.until||e.time+1.36)){
       const speed=clamp(e.p.distanceTo(e.seek.p)*2.24,27,63);
       const intercept=e.seek.p.clone().addScaledVector(e.seek.velocity,.16).sub(e.p);
       acc.copy(intercept).normalize().multiplyScalar(speed*7.8).addScaledVector(e.velocity,-7.8);
     }else if(e.seek)e.seek=null;
     e.velocity.addScaledVector(acc,dt).clampLength(0,65);
     e.p.addScaledVector(e.velocity,dt);
     e.spin=damp(e.spin,(e.id%2?1:-1)*.46,1.93,dt);
     e.roll+=dt*e.spin;e.hit*=exp(-7.8*dt)
   }
   for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)collide(list[i],list[j]);
   for(const e of list){
     const wallX=max(2,unit*.485*W/H-e.R),wallY=unit*.478-e.R;
     if(abs(e.p.x)>wallX){
       e.velocity.x=-Math.sign(e.p.x)*abs(e.velocity.x)*.81;
       e.p.x=clamp(e.p.x,-wallX,wallX)
     }
     if(abs(e.p.y)>wallY){
       e.velocity.y=-Math.sign(e.p.y)*abs(e.velocity.y)*.81;
       e.p.y=clamp(e.p.y,-wallY,wallY)
     }
   }
 }
 function step(dt){
   resetRound();
   flare*=exp(-5.5*dt);
   const finalStage=S.stage===8;
   const gate=finalStage?ramp(0,.73,t-S.stageAt):0;
   const preview=(S.stage===7||finalStage)&&S.chords>0 ? .073+S.chords*.011 : 0;
   const tear=max(preview,K.rift+(.18+.009*S.chords)*gate*(1-K.rift));
   Rift.update(min(1,tear+flare*.068));
   if(S.stage<7||K.stars<.004){
     arcs.visible=planetarium.visible=false;return
   }
   planetarium.visible=true;
   steer(dt);
   const rx=max(5.6,(.379+.027*gate)*unit*W/H),ry=(.357+.018*gate)*unit;
   const passes=max(1,Math.ceil(dt*105));
   for(let k=0;k<passes;k++)advance(dt/passes,rx,ry);
   const scale=2*zPlane*Math.tan(camera.fov*PI/360)/unit;
   for(const e of list){
     e.root.visible=true;e.root.position.copy(world(e.p));
     const pop=(1-.22*e.hit)*(1+.044*sin(t*3+e.id));
     const size=scale*e.growth*ramp(.004,.29,K.stars);
     e.root.scale.set(size*pop,size*(2-pop),size);
     e.root.rotation.set(.29*sin(t*.81+e.id),e.roll,.28*cos(t*.71+e.id)+e.hit*.35)
   }
   paintLinks()
 }
 return {make,step}
})();
function makePlanet(a,o,size){orbits.make(a,o,size)}
function orbitalStep(dt){orbits.step(dt)}
let party=0;
function celebrate(){
 party=4.8;S.duet=false;S.pulse=1;
 for(let j=0;j<3;j++)ShowFX.emit('fireworks',v((j-1)*14,6,-7),1.7)
}
function finaleEffects(dt){
 if(party>0){
  const e=max(0,party-dt);
  if(Math.ceil(4*e)!==Math.ceil(party*4)){
   const p=v(rng()*19,6+rnd()*4,-9+rnd()*13);
   ShowFX.emit('fireworks',p,1.35);ShowFX.emit('confetti',p,.91)
  }
  party=e
 }
}

// All work is caused by an actual gesture. Progress is stored on distinct
// moving targets, never replenished or gated by a countdown.
const workPoints=[
 [[-8.1,4.2,4.9],[5.1,4.1,-4.7],[4.55,4.75,6.2]],
 [[-10,0,7.1],[9.9,0,-7],[9,0,8.3],[-10,0,-7.35],[.41,0,12.38]],
 [[-13,13,-11],[2,16,-13],[15,12,-12],[2,11,-10]],
 [[-14,12,-10],[1,15,-13],[14,13,-12]],
 [[-14,11,-8],[14,11,-8]],
 [[-11,11,-13],[10,11,-13],[0,16,-13],[-5,9,-11],[6,15,-12]],
 [[-18,14,-9],[0,17,-14],[18,13,-8],[-14,9,3],[11,8,4]],
 [[-14,10,-10],[13,10,-10],[0,17,-11]]
];
const homeFish=()=>objP(cap.userData.body).add(v(-1.8,3.75,-.65));
const tether=v(),whalePos=v();
function centerTarget(slot){
 const i=S.stage;
 if(i===3){
  const course=[[-16,0,16,-1],[-17,-7,6,17],[13,-14,12,-13],[-14,-6,6,15]];
  const heights=[[11,15,10,9],[9,13,16,12],[15,13,8,7],[11,14,14,11]];
  const j=slot.id,k=S.route||0;
  return v(course[k][j]+(calm?.24:1.33)*sin(t*.91+j),heights[k][j]+(calm?.2:.86)*cos(t*.88+j*2),-10-(calm?.24:2)*sin(t*.47+j))
 }
 if(i===1)return locationOnPlate(...slot.local);
 if(i===2){
  const [x,y,z]=slot.local;
  return locationOnPlate(x,3.26,z)
 }
 if(i===6){
  const a=slot.id*2.43-.74;
  return whalePos.clone().add(v((slot.id-2)*3.84,4.72*sin(a),4.35))
 }
 if(i===8){
  return v(slot.local[0]*(.59+K.rift*.3),slot.local[1],slot.local[2])
 }
 const p=v(...slot.local);
 if([3,4,7].includes(i)){
   p.x+=sin(t*.63+slot.id*2.5)*1.31;p.y+=cos(t*.88+slot.id)*.72
 }
 return p
}
function prepareTargets(){
 S.targets=(workPoints[S.stage-1]||[]).map((p,id)=>({local:p,id,fill:0,flash:0,done:false,w:v(...p)}));
 for(const u of S.targets)u.w.copy(centerTarget(u));
}
function makeFirstMove(p){
 if(S.started)return;
 S.started=true;S.firstTouch=t;S.lastGesture=t;
 waveAt(p,.82);sfx('wake');HeistSound.hit('start')
}
function changeChapter(n,p){
 if(n<=S.stage||n>9)return;
 S.stage=n;S.meter=n===5?S.spin/(tau*3):0;S.stageAt=t;S.lastWork=t;S.until=0;S.stalled=0;
 S.hold=0;S.pulse=1;S.streak=0;
 if(n<9)S.score+=60;
 if(n===1){
  S.open=true;S.lidTries=0;S.lidPop=.68;
  const c=cap.userData.body,j=tin.userData.body;
  if(c!==grip?.b&&c.position.distanceTo(j.position)<5.25){
   disturb(c);c.applyImpulse(cv(.62,1.43,-.35))
  }
  if(spilled<25&&c.position.distanceTo(j.position)>6)S.lidPop=.04;
  toastMessage('Хтось проситься назовні!');
 }else if(n===2)toastMessage('Троє буксирів! Відліпимо тарілку?');
 else if(n===3){S.route=0;S.lift=1;toastMessage('Тримайся за сніданок!')}
 else if(n===4)toastMessage('Тюль перетворився на сітку!');
 else if(n===5)toastMessage('Покрути тост. Бачиш, що під ним?');
 else if(n===6)toastMessage('Ось куди веде нитка!');
 else if(n===7){S.lift=1;toastMessage('Ой. Ми заткнули йому ніс!')}
 else if(n===8)toastMessage('Бачиш наш стіл?');
 else {S.returning=t;S.lift=0;S.duet=false;S.replay??={dx:83,dy:-32,points:[[0,0],[5,-3]]};celebrate()}
 prepareTargets();
 spark(p,1.34);waveAt(p,1.35);
 HeistSound.hit(n===9?'victory':n===7?'finale':'upgrade')
}
function toastMessage(msg){tip(msg,2.15)}
function slotDist(u,x,y){
 const at=project(u.w);return Math.hypot(x-at[0],y-at[1])
}
function onScreen(p){const [x,y]=project(p);return x>0&&x<W&&y>0&&y<H}
function activeTargets(){return S.targets.filter(o=>!o.done)}
function nearest(x,y){
 return activeTargets().sort((a,b)=>slotDist(a,x,y)-slotDist(b,x,y))[0]
}
function finishSlot(o,a,pt){
 o.done=true;o.fill=1;o.flash=1;S.streak++;S.score+=100;S.stalled=0;
 spark(o.w,1.09);sfx('serve');
 const stage=S.stage;
 if(stage===1){
  const b=a.b&&a.b!==platter?a.b:objects[[0,8,3][o.id]];
  const side=o.w.x<platter.position.x?-1:1;
  const r={id:o.id,b,side,anchor:o.w.clone(),p:o.w.clone(),speed:v(0,12,0),birth:t,thrust:1+.34*a.best,placed:null,hit:1};
  S.fish.push(r);Melt.pulse(o.w,1.4);
  if(!S.fish.some(z=>z.side!==side)&&S.fish.length===3)r.side=-side;
  if(S.fish.length<3)tip(['Ще двоє — і злетимо!','Лишився один плавець!'][S.fish.length-1],1.65)
 }
 if(stage===2){S.lift+=.39;mountPose.omega+=clamp(a.dx*.008,-1.92,1.92);waveAt(o.w,.84)}
 if(stage===3){S.rides++;S.lift+=.28;S.foamy=1}
 if(stage===4){S.roofs.push({id:o.id,at:t,from:(o.hook||o.w).clone(),b:slices[o.id].userData.body});S.spin+=.41}
 if(stage===6){S.foamy=1;S.lift=1.75;HeistSound.hit('break')}
 if(stage===7)S.lobes++;
 if(stage===8)S.snap=1;
}
function work(o,value,a,pt){
 if(!o||o.done||!S.targets.includes(o)||value<=0)return;
 const old=o.fill;o.fill=min(1,old+value);
 S.lastWork=t;S.score+=Math.round((o.fill-old)*(a.gold&&!a.snapped?86:28));o.flash=1;
 if(o.fill>=.986)finishSlot(o,a,pt);
 S.meter=S.targets.reduce((s,p)=>s+p.fill,0)/max(1,S.targets.length);
 if(S.stage===3)S.meter=(S.route+S.meter)/4;
 if(S.targets.every(x=>x.done)){
  if(S.stage===3&&S.route<3){
    S.route++;prepareTargets();S.stageAt=t;
    tip(['','Лови висхідну течію!','Пройди кільця зигзагом!','Останній порив вітру!'][S.route],1.95);
    S.pulse=.86;HeistSound.hit('upgrade')
  }else changeChapter(S.stage+1,pt)
 }
}
function setSpin(amount,where){
 if(S.stage!==5)return;
 if(amount<-.0001){
   S.assist=clamp(S.assist-amount*.34);S.ebb=1;
   S.fish.forEach(r=>r.thrust=min(1.8,r.thrust-amount*.09));
   if(t>S.lastGlow+1.7){S.lastGlow=t;roeSim.pop(12,locationOnPlate(4,4,-3));tip('Зворотний хід підсилює тягу!',1.1)}
 }
 const prev=S.spin;
 S.spin=min(tau*3,S.spin+abs(amount)*(amount<0?.42:1)*(1+.55*S.assist));
 S.meter=S.spin/(tau*3);S.lastWork=t;
 if(Math.floor(S.spin*2/PI)>Math.floor(prev*2/PI)){
   sfx('lid');spark(where,.7);S.score+=24
 }
 if(S.meter>=.9999)changeChapter(6,where)
}
function strokeDistance(a,o){
 let d=Infinity;
 for(const xy of a.path)d=min(d,slotDist(o,xy[0],xy[1]));
 return d
}
function chooseSlot(a,stage){
 const pool=activeTargets();
 if(!pool.length)return null;
 if(a.slot&&pool.includes(a.slot))return a.slot;
 const nearPoint=o=>slotDist(o,a.x,a.y);
 if(stage===1||stage===3||stage===7){
   const target=pool.sort((l,r)=>nearPoint(l)-nearPoint(r))[0];
   if(nearPoint(target)<max(60,H*.16))return target
 }
 if(stage===2||stage===4||stage===6||stage===8)pool.sort((l,r)=>strokeDistance(a,l)-strokeDistance(a,r));
 else pool.sort((l,r)=>nearPoint(l)-nearPoint(r));
 return pool[0]
}
function evaluate(a,pt){
 const n=S.stage,d=a.span,extent=a.length;
 const kind=typeOf(a.b);
 S.lastGesture=t;
 if(!S.replay&&a.b&&a.b!==platter&&a.span>.68){
  const points=a.path.map(([x,y])=>[clamp((x-a.sx)*52/W,-10,10),clamp((y-a.sy)*34/H,-9,9)]);
  S.replay={b:a.b,points,dx:a.dx,dy:a.dy,turn:a.turn};
 }
 if(n===9){if(a.echo)S.duet=true;return}
 const pulled=d>.63||abs(a.turn)>.22;
 if(!pulled){tip(n===0?'Тягни далі, аж поки нитка засяє':'Затисни й потягни — нитка засяє',1.5);return}
 const sweet=a.gold&&!a.snapped;
 const power=clamp(d/7.35+abs(a.turn)*.22,.11,1)*(sweet?1.67:1);
 if(sweet&&n!==5)S.pulse=.59;
 if(sweet){S.peaks++;S.lastGlow=t;HeistSound.hit('rescue')}
 if(a.snapped){
  mountPose.omega+=a.dx>0?-2.15:2.15;sfx('boing');tip('Перетягнуто! Коротший ривок дасть більше',1.85)
 }
 if(n===0){
  S.latch=clamp(S.latch+power*(kind==='lid'||kind==='jar'||a.whale?1.91:.4)+abs(a.turn)*.31);
  if(spilled>8||S.latch>.96||kind==='lid'&&pulled&&d>2.6)changeChapter(1,pt);
  else {tip('Потягни синю кришку!',1.9);sfx('lid')}
  return
 }
 if(n===5){
   if(a.stage===5&&!a.turned&&abs(a.turn)>.11)setSpin(power*1.86,pt);
   return
 }
 const slot=chooseSlot(a,n);
 if(!slot)return;
 const target=project(slot.w);
 const endDist=slotDist(slot,a.x,a.y),closest=strokeDistance(a,slot);
 const R=max(43,min(H,W)*.108+min(20,S.stalled*5));
 const aimed=endDist<R*(kind==='bread'?1.42:1);
 const direct=a.slot===slot, swept=closest<R;
 const radial=v(a.x-W*.5,a.y-H*.52,0).length()-v(a.sx-W*.5,a.sy-H*.52,0).length();
 const out=radial>R*.44;
 let gain=.12*power;
 if(n===1){
  // A food footprint, a sweeping fork and the exposed cluster itself
  // give three different ways to trigger a hatch.
  const near=aimed&&!!a.b||direct||swept&&kind==='fork';
  const mass=kind==='bread'?1.22:kind==='fork'||kind==='jar'?1.1:1;
  const weight=kind==='tomato'&&extent>6?1.21:mass;
  gain=near?power*.47*weight:0;
  if(near&&d>4.2)gain+=.13;
  if(!near)tip('Накрий плавець будь-якою їжею',1.34);
  waveAt(near?slot.w:pt,.55+power*.56)
 }else if(n===2){
  const tug=direct||swept&&out||a.fish&&a.fish.side*(slot.w.x-platter.position.x)>=0||a.b===platter&&out;
  gain=tug?power*(out?.58:.28)*(1+S.fish.length*.055):0;
  if(!tug)tip('Відтягни петлю від тарілки',1.6)
 }else if(n===3){
  if(a.route!==S.route||a.chain>0)return;
  if(!a.fish&&(!a.b||a.b===platter)){tip('Візьми рибку або їжу — і крізь кільця!',1.85);return}
  gain=power*(aimed&&!direct?.66:swept&&!direct?.47:0);
  if(a.fish)gain*=a.fish.thrust;
  if(!gain)tip('Візьми рибку або їжу й веди крізь кільця!',1.65)
 }else if(n===4){
  const plateCenter=project(locationOnPlate(0,3,0));
  const toPlate=Math.hypot(plateCenter[0]-a.x,plateCenter[1]-a.y)<R*2.98||slices.some(m=>zone(a.x,a.y,m.position)<R*1.57);
  const hauling=swept&&toPlate&&a.length>3;
  gain=power*(hauling?.74:aimed&&kind&&slot.fill<.35?.18:0);
  if(!hauling)tip('Закинь дах на тост',1.45);
  S.spin+=abs(a.turn)*.18
 }else if(n===6){
  const returned=a.span-Math.hypot(a.dx,a.dy)/max(.1,min(W/60,H/39))>a.span*.26;
  const hooked=direct||swept&&out;
  const latched=sweet&&returned;
  gain=power*(hooked?(latched?.91:out?.25:.17):0)*(.96+S.assist*.25);
  if(hooked&&latched){S.foamy=1;tip('Плавець підхопив петлю!',1.47)}
  else if(hooked)tip('Потягни й подай трохи назад, перш ніж відпустити',2.68)
 }else if(n===7){
  const varied=S.lastKind!==kind;
  if(!a.b||a.b===platter||!aimed&&!swept){S.prompt=t;tip('Візьми їжу та дотягни її до бульбашки');return}
  const radius=clamp(d*.085,.45,1.67);
  makePlanet(a,slot,radius);
  gain=power*(aimed?.54:.29)*(varied?1.23:.68);
  if(S.chords>0)gain*=1.18
  S.lastKind=kind;
  if(!varied)tip('Спробуй іншу їжу — різні планети притягуються',1.85)
 }else if(n===8){
  gain=power*(direct||swept?out?.48:.15:0)*(1+min(.4,(S.chords||0)*.09));
  if(!out)tip('Відтягни край назовні!',1.54)
 }
 if(a.dy<0&&n===3&&kind==='bread')gain*=1.31;
 if(gain<=0){
   S.stalled++;S.prompt=t;
   tip(Voyage[n][2],2.5)
  }else{S.stalled=0;work(slot,gain,a,pt)}
}
function progressScene(dt){
 const n=S.stage;
 function shift(k,val,r){K[k]=damp(K[k],val,r,dt);if(abs(K[k]-val)<.00016)K[k]=val}
 shift('awaken',S.started?1:0,3.92);shift('step',n,2.3);
 shift('zoom',S.started&&n!==9?1:0,1.26);shift('home',n===9?1:0,1.1);
 shift('fly',n===3?.079+.92*S.meter:n>=4&&n<9?1:0,n===9?1.22:.96);
 shift('open',n===5?S.meter:n>=6&&n<9?1:0,2.24);
 shift('net',n===3?K.fly:n===4?1:n===5?.62*(1-S.meter):0,1.85);
 shift('sea',n>=6&&n<9?1:0,1.36);
 shift('stars',n===7?.24+.74*S.meter:n===8?1:0,1.07);
 shift('rift',n===8?.19+.81*S.meter:0,n===9?.84:2.16);
 shift('whale',n>=6&&n<9?1:0,1.28);
 shift('puff',n===7?.64+.36*(action?.best||0):n===8?.98:0,4);
 S.pulse*=exp(-dt*2.3);S.snap*=exp(-dt*4.5);S.foamy*=exp(-dt*2.71);
 S.assist*=exp(-dt*.018);S.ebb*=exp(-dt*1.47);
 rumble*=exp(-dt*5.4);intensity=clamp(.08*K.awaken+.16*K.step+.25*K.stars,.01,1)*(1-.68*K.home);
 if(!action&&S.stage===5)S.cityLean=damp(S.cityLean,0,2.2,dt);
 if(S.started&&!paused&&t-S.lastGesture<15)S.activeTime+=dt;
 if(n===1&&S.lidPop>0){
  S.lidPop-=dt;
  if(S.lidPop<=0){
   if(cap.position.distanceTo(tin.position)<4.55&&S.lidTries++<3){
    const l=cap.userData.body;if(grip?.b!==l){disturb(l);l.applyImpulse(cv(-.84,1.46,.23))}
    S.lidPop=.25
   }else if(cap.position.distanceTo(tin.position)>=4.55){
    for(const o of S.targets)roeSim.pop(17,o.w);
    sfx('spit')
   }
  }
 }
 for(const o of S.targets){o.w.copy(centerTarget(o));o.flash*=exp(-dt*4)}
}

// Working in the translating frame of the breakfast keeps the fixed physics
// step independent of the distance between the room and the city.
function swimmerDynamics(){
 const n=S.stage,ctrl=plateGrip||{},worldUp=upV;
 let torque=0;
 for(const r of S.fish){
  const p=r.p,b=r.b,hit=action?.fish===r,partner=action?.b===b;
  const pos=hit?action.fishTo:(r.placed||v(r.side*(r.id===1?18.7:16.8),r.id===1?12.75:9,r.id===1?-8:r.id===2?3:-3.8));
  const target=pos.clone();
  const rest=calm?.2:1;
  if(!hit){target.y+=(.71*sin(simTime*1.94+2*r.id)+.68*S.pulse)*rest;target.z+=.71*sin(simTime*1.39+r.id*4)*rest}
  if(n===9){target.x*=.79;target.y*=.55}
  const flight=target.sub(p).multiplyScalar(hit?230:44).sub(r.speed.clone().multiplyScalar(hit?28:11));
  const tie=objP(b),dir=p.clone().sub(tie),len=dir.length();
  dir.divideScalar(max(len,.01));
  const extension=max(0,len-(hit?5.7:partner?6:16.5));
  const strength=hit?min(44,extension*5.1):partner?min(6,extension*.33):0;
  r.strain=clamp(extension/10);
  if(strength>0&&len>.5){
    if(hit){b.wakeUp();b.applyForce(rigid(dir.clone().multiplyScalar(min(strength,b.mass*1780))))}
    flight.addScaledVector(dir,-strength*3.4)
  }
  torque+=(p.x-platter.position.x)*r.thrust*.0013;
  if(n>2&&n<9)torque+=clamp(b.position.x-platter.position.x,-10,10)*b.mass*.044;
  r.speed.addScaledVector(flight,step).clampLength(0,77);p.addScaledVector(r.speed,step);
  p.y=clamp(p.y,4,18)
 }
 S.tilt=damp(S.tilt,torque,4,step);
 S.lift=damp(S.lift,n===2?1.04*S.meter:n>2&&n<9?.53:0,5.8,step);
 mountPose.lift=S.lift;
 if(!plateGrip&&n>=2&&n<9){
  ctrl.lean=true;
  const high=n===6?S.foamy*.041:0;
  ctrl.roll=clamp(S.tilt+high,-.145,.145);
  ctrl.pitch=n>=3&&n<=6?-.029:0;
  if(grip&&grip.m===tin&&n===6)ctrl.roll+=.07*v(0,1,0).applyQuaternion(grip.orient).x
 }
 neutralStep(ctrl);
 if(S.stage===9&&S.duet&&S.second&&S.second!==grip?.b&&S.replay){
  const b=S.second,p=S.replay;
  const cycle=(t-S.echoTime)%3.34;
  if(cycle<.98){
    const u=sin(PI*cycle/.98),base=S.echoRoot;
    const frames=p.points||[[0,0],[4,-1]],j=u*(frames.length-1),m=Math.floor(j);
    const l=frames[m],r=frames[min(m+1,frames.length-1)];
    const motion=v(mix(l[0],r[0],j-m),4.5*u,mix(l[1],r[1],j-m));
    if(abs(p.dx)+abs(p.dy)<15)motion.x+=u*4;
    const a=base.clone().add(motion).sub(b.position).multiplyScalar(292).addScaledVector(b.velocity,-25);
    a.y+=gravity;b.wakeUp();b.applyForce(rigid(a.clampLength(0,1900).multiplyScalar(b.mass)))
  }
 }
}
function physicsStep(dt){
 simulated+=min(.066,dt);
 while(simulated>=step){
  swimmerDynamics();
  if(grip)pullHand();
  Melt.step(step,grip,K.awaken*(1-.53*K.home));
  advance();polishContacts();stepRoe();
  simulated-=step
 }
 plate.position.copy(platter.position);plate.quaternion.copy(platter.quaternion);plate.updateMatrixWorld(true);
 syncObjects()
}
function beat(p,b,k,wide=false){
 const force=wide?62:42;
 let loud=0;
 for(const o of objects){
  if(b===o||grip?.b===o)continue;
  const dir=objP(o).sub(p),d=dir.length();
  if(d>11.8)continue;
  const strength=(1-ramp(1,11.8,d))*k;
  if(strength<.05)continue;
  dir.y=0;dir.normalize().multiplyScalar((wide?21:12)*strength);dir.y=force*strength;
  if(o===tin.userData.body)dir.multiplyScalar(.25);
  if(o===cap.userData.body)dir.multiplyScalar(S.open?1.1:.36);
  o.wakeUp();o.applyImpulse(rigid(dir.multiplyScalar(o.mass)),cv(.32,.16,.1));loud++
 }
 waveAt(p,max(.38,k));
 if(loud>3&&k>1.1)sfx('boing')
}
let soundMark=-5;
for(const b of objects)b.addEventListener('collide',e=>{
 if(!S.started||t-soundMark<.11)return;
 const speed=abs(e.contact.getImpactVelocityAlongNormal());
 if(speed<41)return;
 soundMark=t;
 const k=typeOf(b);
 sfx(['jar','fork','lid'].includes(k)?'clink':'tap',min(.6,speed*.005));
 if(k==='bread'||k==='cheese')ShowFX.emit('crumb',objP(b),.49)
});

function pullHand(){
 const h=grip,b=h.b,m=h.m,h0=supportDistance(m,h.orient);
 h.age+=step;b.wakeUp();
 const goal=h.target.copy(h.drop),dx=goal.x-b.position.x,dz=goal.z-b.position.z,gap=Math.hypot(dx,dz);
 const travel=ramp(.14,3.5,gap);
 const still=1-ramp(.09,.24,t-h.lastMove);
 const fall=h.releasing&&current.normal>.11?ramp(0,.13,h.age-h.releaseAge):0;
 let elevation=h.rotate?3.4:1.7;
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
 if(h.releasing&&((fall>.9&&gap<.32&&abs(error.y)<.69)||h.age-h.releaseAge>.55))freeHand(h)
}

const picker=new T.Raycaster();
function screenPlane(x,y,h){
 picker.setFromCamera(zoomTo(x,y),camera);
 const {origin:o,direction:d}=picker.ray;
 return o.clone().addScaledVector(d,(h-o.y)/min(-.045,d.y))
}
function surface(x,y,omit){
 picker.setFromCamera(zoomTo(x,y),camera);
 const hit=picker.intersectObjects(canGrab.filter(m=>m!==omit),true)[0];
 if(!hit)return null;
 let m=hit.object;
 while(m&&!m.userData.body)m=m.parent;
 return m?{m,b:m.userData.body,p:hit.point}:null
}
function zone(x,y,p){const a=project(p);return Math.hypot(a[0]-x,a[1]-y)}
function startHand(m,rotate=false){
 const b=m.userData.body,source=objP(b),orient=q().copy(b.quaternion);
 const base=supportDistance(m,orient);
 grip={b,m,source,orient,age:0,target:source.clone(),drop:source.clone().setY(source.y-base),rotate,moved:false,grabY:source.y,lastMove:t,releasing:false,raise:0,turn:0};
 disturb(b);return grip
}
function freeHand(h){
 if(!h||grip!==h)return;
 h.b.wakeUp();grip=null;
 if(h.send){
  const g=h.send;
  const delta=g.vel.sub(objPVel(h.b)).clampLength(0,min(73,1.85/h.b.mass));
  if(g.throwing)h.b.applyImpulse(rigid(delta.multiplyScalar(h.b.mass)),cv(.05,.027,.14));
  else if(g.slam)h.b.applyImpulse(cv(0,-h.b.mass*g.slam,0));
  beat(objP(h.b),h.b,g.force,g.wide)
 }
}
function objPVel(b){return vector(b.velocity)}
function aimGrip(a){
 const h=grip;if(!h||h.releasing)return;
 if(h.rotate)return;
 const base=screenPlane(a.x,a.y,h.grabY);
 if(a.offset)base.add(a.offset);
 const r=min(3.25,h.m.userData.r);
 base.x=clamp(base.x,edges.left+r,edges.right-r);base.z=clamp(base.z,edges.far+r,edges.near-r);
 const rad=Math.hypot(base.x-plate.position.x,base.z-plate.position.z);
 base.y=rad<13?platter.position.y+floorY(rad)+.17:0;
 h.drop.copy(base);h.moved=true;h.lastMove=t;
 h.raise=clamp(a.span/5)*1.27;
 const desired=a.turn+a.offsetTwist*clamp(a.dx/(W*.32),-1,1);
 h.orient.copy(rot(0,1,0,desired)).multiply(a.startQ).normalize()
}
function strength(a){
 const lever=1+.47*abs(a.offsetTwist||0);
 const length=max(a.span,abs(a.turn)*4.62);
 a.best=max(a.best,clamp(length*lever/6.5));
 if(a.best>.93&&!a.gold){a.gold=true;sfx('lid')}
 // Overstretch requires a distinct second pull past a detent.
 if(a.gold&&length>25&&!a.snapped&&a.age>.6&&(!a.slot||S.stage===6)){
  a.snapped=true;HeistSound.hit('break');spark(a.origin,.62);S.snap=1
 }
}
function wireHit(x,y){
 if(S.stage!==6)return null;
 let best=null,d=22;
 for(const o of activeTargets())for(const p of o.line||[]){
  const l=zone(x,y,p);if(l<d){best=o;d=l}
 }
 return best
}
function down(e){
 if(!e.isPrimary||paused||action||![0,2].includes(e.button))return;
 e.preventDefault();
 if(grip)freeHand(grip);
 const x=e.clientX,y=e.clientY;
 let obj=surface(x,y),slot=nearest(x,y);
 const pad=max(21,min(H,W)*.053);
 if(!slot||slotDist(slot,x,y)>pad)slot=wireHit(x,y);
 if([3,7].includes(S.stage)&&(obj||S.stage===7))slot=null;
 const fish=S.fish.find(r=>zone(x,y,r.p)<pad*1.29);
 const whale=S.started&&zone(x,y,whalePos)<pad*(K.whale>.47?2.56:1.09);
 const echo=S.stage===9&&zone(x,y,tin.position)<pad*1.9;
 if(S.duet&&!S.second&&!echo&&obj&&obj.b!==platter){S.second=obj.b;S.echoTime=t;S.echoRoot=objP(obj.b);tip('Тепер граємо вдвох!')}
 if(!obj&&!slot&&!fish&&!whale&&!echo){
  // Only the visible tablecloth is elastic. Empty background has no grip.
  tip(S.started?Voyage[S.stage][2]:'Візьми шматочок їжі або синю кришку',2.35);
  S.prompt=t;
  return
 }
 const useObject=obj&&(!slot&&!fish&&!whale||e.button===2||echo||S.stage===7&&obj.b!==platter);
 let b=useObject?obj.b:null;
 const origin=useObject?obj.p:slot?.w.clone()||fish?.p.clone()||(echo?tin.position:whalePos).clone();
 const a=action={id:e.pointerId,stage:S.stage,route:S.route,chain:0,startedAt:t,sx:x,sy:y,x,y,slot,fish:slot?null:fish,whale,echo,origin:origin.clone(),button:e.button,b,
  path:[[x,y]],dx:0,dy:0,length:0,span:0,age:0,best:0,gold:false,snapped:false,turn:0,lastT:performance.now(),velocity:v(),offsetTwist:0};
 S.until=0;makeFirstMove(origin);canvas.setPointerCapture(e.pointerId);
 canvas.style.cursor='grabbing';sfx(b?.actor===cap?'lid':'click');
 if(a.fish){a.fishTo=origin.clone();a.fish.placed=null}
 if(b===platter){
   plateGrip={move:!e.button,lean:!!e.button,x:mountPose.x,z:mountPose.z};
   a.mount={x:mountPose.x,z:mountPose.z}
 }else if(b){
   const h=startHand(obj.m,!!e.button);
   a.offset=objP(b).sub(screenPlane(x,y,h.grabY));a.offset.y=0;
   a.startQ=h.orient.clone();
   a.offsetTwist=clamp((origin.z-b.position.z)/max(1,obj.m.userData.r),-1,1)*.69;
 }else if(!a.fish&&slot&&S.stage===1){Melt.pulse(origin,.51)}
}
function move(e){
 const a=action,x=e.clientX,y=e.clientY;
 if(!a||e.pointerId!==a.id||paused)return;
 const ms=performance.now();
 const dx=x-a.x,dy=y-a.y,k=max(.1,min(W/60,H/39));
 const height=grip?.grabY||3.2;
 const delta=screenPlane(x,y,height).sub(screenPlane(a.x,a.y,height));
 a.velocity.lerp(delta.clone().multiplyScalar(1000/max(12,ms-a.lastT)),.59);
 if(ms-a.lastT>140)a.velocity.set(0,0,0);
 a.lastT=ms;
 a.x=x;a.y=y;
 a.dx=x-a.sx;a.dy=y-a.sy;
 a.length+=Math.hypot(dx,dy)/k;
 a.span=max(a.span,Math.hypot(a.dx,a.dy)/k);
 if(a.path.length>80)a.path.splice(1,1);
 a.path.push([x,y]);strength(a);
 if(a.fish){
  const altitude=clamp(a.origin.y-a.dy/k*.31,6,16.5);
  a.fishTo.copy(screenPlane(x,y,altitude));a.fishTo.x=clamp(a.fishTo.x,-21,21);
  a.fishTo.z=clamp(a.fishTo.z,-16,13)
 }
 if(plateGrip){
   if(plateGrip.move){
    const d=screenPlane(x,y,1).sub(screenPlane(a.sx,a.sy,1));
    plateGrip.x=a.mount.x+d.x;plateGrip.z=a.mount.z+d.z
   }else{
    plateGrip.roll=clamp(-a.dx/k*.032,-.5,.5);plateGrip.pitch=clamp(a.dy/k*.032,-.5,.5)
   }
 }else if(grip){
   if(grip.rotate){
    grip.orient.premultiply(rot(1,0,0,dy/k*.113)).premultiply(rot(0,0,1,-dx/k*.113)).normalize();
    grip.raise=grip.m===handle?3:1.1
   }else aimGrip(a)
 }
 if(S.stage===3&&a.stage===3&&a.route===S.route&&(a.fish||a.b&&a.b!==platter)&&a.length>2.2){
   // Catch the ring even when a rapid drag places two pointer events on either side.
   const r=max(31,min(W,H)*.075);
   for(const o of activeTargets()){
    const [ax,ay]=project(o.w);
    const u=clamp(((ax-x+dx)*dx+(ay-y+dy)*dy)/max(1,dx*dx+dy*dy));
    if(Math.hypot(ax-(x-dx+u*dx),ay-(y-dy+u*dy))<r&&slotDist(o,a.sx,a.sy)>r*.87){
     a.chain++;work(o,1,a,o.w);S.score+=(a.chain-1)*45;
     if(a.chain>1)tip('На одному подиху ×'+a.chain,1);
     if(S.stage!==3||a.route!==S.route)break
    }
   }
  }
 if(S.stage===5&&a.stage===5&&(a.slot||a.b||a.fish)){
  const turn=(dx-dy*.45)/k*(a.b===handle.userData.body?.27:.177);
  a.turned=true;setSpin(turn,a.origin);
  S.cityLean=clamp(S.cityLean+turn*.25,-.43,.43)
 }
 if(grip&&S.stage>=4&&S.stage<=6){
  const up=v(0,1,0).applyQuaternion(grip.orient);
  if(grip.m===tin)S.ebb=clamp(abs(up.x)+abs(up.z));
  if(typeOf(grip.b)==='bread')S.cityLean=clamp(up.x*.82+a.dx/W*.43,-.47,.47)
 }
}
function endPointer(e){
 if(!action||e.pointerId!==action.id)return;
 const a=action;
 if(a.x!==e.clientX||a.y!==e.clientY)move(e);
 const pt=grip?objP(grip.b):a.origin.clone();
 const tap=a.span<.65&&abs(a.turn)<.17;
 if(a.echo){S.duet=!S.duet;S.second=null;tip(S.duet?'Обери предмет для другої руки!':'Луна заснула',2.63)}
 if(a.fish&&a.fishTo){
   a.fish.side=a.fishTo.x<platter.position.x?-1:1;
   a.fish.placed=a.fishTo.clone();a.fish.placed.x=clamp(a.fish.placed.x,-17.7,17.7);
   a.fish.placed.y=max(7,a.fish.placed.y)
 }
 if(a.stage===S.stage)evaluate(a,pt);
 if(grip){
  const h=grip;
  if(tap&&a.button===2)h.orient.premultiply(rot(0,1,0,PI*.25));
  const fast=performance.now()-a.lastT<73&&a.velocity.length()>58&&a.age>.12;
  const launch=fast&&!a.button&&a.span>5&&a.span<19;
  const vel=a.velocity.clone().multiplyScalar(.43).clampLength(0,82);
  vel.y=clamp(vel.length()*.47,12,58);
  h.send={vel,throwing:launch,force:tap?.83:.51+a.best*.61,wide:tap,slam:a.button?0:12+23*a.best};
  h.releasing=true;h.releaseAge=h.age;h.raise=0;
  if(launch||tap||h.rotate)freeHand(h);
 }else beat(pt,null,tap?.85:.56+a.best*.64,tap);
 if(a.gold&&!a.snapped)ShowFX.emit('confetti',pt,.5);
 action=plateGrip=null;canvas.style.cursor='grab'
}
function cancelInput(){
 if(grip){grip.send=null;freeHand(grip)}
 action=plateGrip=null;canvas.style.cursor='grab'
}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',down);
canvas.addEventListener('pointermove',move);
canvas.addEventListener('pointerup',endPointer);
canvas.addEventListener('pointercancel',cancelInput);
canvas.addEventListener('lostpointercapture',e=>{if(action?.id===e.pointerId)cancelInput()});
window.addEventListener('blur',cancelInput);
canvas.addEventListener('wheel',e=>{
 e.preventDefault();if(paused||!e.deltaY)return;
 const x=e.clientX,y=e.clientY,turn=-Math.sign(e.deltaY)*clamp(abs(e.deltaY)*(e.deltaMode?.085:.0061),.19,1.17);
 const obj=surface(x,y);
 if(!obj&&S.stage!==5)return;
 makeFirstMove(obj?.p||plate.position);
 if(grip?.releasing)freeHand(grip);
 if(!grip&&!action&&obj&&obj.m!==plate){startHand(obj.m);grip.wheel=true}
 if(grip){
  if(grip.wheel)grip.expires=t+.19;
  grip.orient.premultiply(rot(0,1,0,turn));
 }else{mountPose.omega=clamp(mountPose.omega+turn*3,-8,8)}
 if(action){action.turn+=turn;strength(action);action.turned=true}
 if(S.stage===5)setSpin(-turn*1.65,obj?.p||plate.position);
 else if(S.stage===0&&obj?.m===cap){
  S.latch+=abs(turn)*.38;if(S.latch>=1)changeChapter(1,cap.position)
 }
},{passive:false});

let prior=-1,previousText='',statAt=0,shownTime=0,frameCount=0;
function uiText(id,str){const el=$(id);if(el.textContent!==str)el.textContent=str}
function hintSlot(){
 if(S.stage===0)return;
 return activeTargets()[0]
}
function ui(dt){
 const n=S.stage,pose=Voyage[n],first=S.started;
 const stepCode=first?n<9?'ПРИГОДА '+String(n+1).padStart(2,'0')+' / 09':'ЗІРОК  '+S.score:'ІКРА';
 uiText('count',stepCode);uiText('title',first?pose[0]:'Чхнути до зірок');
 const done=S.targets.filter(o=>o.done).length;
 uiText('value',n===3?(S.route*4+done)+' / 16':n===5?Math.floor(S.meter*100)+'%':n<9&&n>0?done+' / '+S.targets.length:'');
 const m=$('meter');
 m.style.transform='scaleX('+(n===0?S.latch:n===9?1:S.meter)+')';
 const ready=action?.gold&&!action.snapped;
 const relaxed=action?.gold&&action.span-Math.hypot(action.dx,action.dy)/max(.1,min(W/60,H/39))>action.span*.26;
 const guide=n===6&&relaxed&&!action.snapped?'Плавець тримає! Відпускай':n===9&&S.duet?S.second?'Луна допомагає! Тягни іншу їжу':'Торкнися їжі для другої руки':n===6&&ready?'Подай трохи назад і відпусти!':action?.snapped?'Обережно! Нитка зісковзує':ready&&![3,4,5,7].includes(n)?'Золото! Відпускай':n===0&&S.started?'Зніми синю кришку':pose[1];
 uiText('tip',guide);
 const note=action?'':t<S.until?S.feedback:t-max(S.lastGesture,S.stageAt)>7.6&&first&&!action&&n!==9?pose[2]:'';
 uiText('note',note);$('note').hidden=!note;
 $('again').hidden=n!==9;
 if(prior!==n){
  if(!calm&&prior!==-1)$('voyage').animate([{scale:'.76',opacity:.2},{scale:'1.07',opacity:1,offset:.52},{scale:'1'}],{duration:540});
  prior=n
 }
}
function targetRing(x,y,r,portion,color,small=false){
 ctx.save();ctx.translate(x,y);
 ctx.lineCap='round';
 ctx.strokeStyle='#1a123499';ctx.lineWidth=5;
 ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.stroke();
 ctx.lineWidth=2.05;ctx.strokeStyle=color;ctx.stroke();
 if(!small){
  const a=calm?0:.5+.5*sin(4.13*t);
  ctx.globalAlpha=.67-.39*a;ctx.lineWidth=1.48;ctx.beginPath();ctx.arc(0,0,r+3+6*a,0,tau);ctx.stroke()
 }
 if(portion>.01){
  ctx.globalAlpha=1;ctx.lineWidth=4.6;ctx.strokeStyle='#66fff1';
  ctx.beginPath();ctx.arc(0,0,r,-PI/2,tau*portion-PI/2);ctx.stroke()
 }
 ctx.restore()
}
function arrowMark(a,b){
 const x=b[0],y=b[1],D=Math.hypot(a[0]-x,a[1]-y);
 if(D<14)return;
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 const c=[(x+a[0])*.5,(y+a[1])*.5-min(42,D*.18)],angle=Math.atan2(y-c[1],x-c[0]);
 for(const j of [0,1]){
  ctx.strokeStyle=j?'#ffe59c':'#211332a6';ctx.lineWidth=j?2.75:5.55;
  ctx.setLineDash([5,10]);ctx.lineDashOffset=calm?0:-t*32;
  ctx.beginPath();ctx.moveTo(...a);ctx.quadraticCurveTo(...c,x,y);ctx.stroke();ctx.setLineDash([]);
  ctx.beginPath();ctx.moveTo(x-15*cos(angle-.66),y-15*sin(angle-.66));ctx.lineTo(x,y);
  ctx.lineTo(x-15*cos(angle+.66),y-15*sin(angle+.66));ctx.stroke()
 }
 ctx.restore()
}
function pathHint(o,force){
 const n=S.stage,c=n===6?[W*.5,H*.52]:project(locationOnPlate(0,4,0));
 let a,b;
 if(n===0){
  a=project(S.started?cap.position:groceries[10].position);
  b=S.started?[a[0]-W*.097,a[1]-H*.16]:project(toast.position);
 }else if(o){
   const dest=project(o.w);
   if(n===1||n===3||n===7){
    const m=n===1?toast:n===3?outriders[o.id%3]:groceries[3];
    a=project(m.position);
    if(Math.hypot(a[0]-dest[0],a[1]-dest[1])<H*.2)a=project(handle.position);
    b=dest
   }else{
    a=dest;
    const d=Math.atan2(a[1]-c[1],a[0]-c[0]);
    b=n===4?c:n===5?[a[0]+W*.189,a[1]-H*.055]:[clamp(a[0]+cos(d)*H*.186,W*.065,W*.93),clamp(a[1]+sin(d)*H*.18,H*.14,H*.83)];
    if(n===8&&Math.hypot(b[0]-a[0],b[1]-a[1])<32)b=[a[0]-W*.17,a[1]]
   }
 }
 if(!a||!b)return;
 const radius=clamp(H*.034,15,38);
 if(n===0||n===1||n===3||n===7)targetRing(...a,radius,0,'#ffdb70');
 if(force||n>0||S.started)arrowMark(a,b)
}
function marks(){
 ctx.clearRect(0,0,W,H);
 const n=S.stage,base=max(19,min(W,H)*.042),o=hintSlot();
 if(n>0&&n<9){
  for(const u of activeTargets()){
   const [x,y]=project(u.w);
   const r=base*(n===6?.85:n===1?.81:1);
   const close=action&&(slotDist(u,action.x,action.y)<H*.107||action.slot===u);
   targetRing(x,y,r,u.fill,close?'#60ffff':o===u?'#ffe07b':'#ffefbebb',o!==u)
  }
 }
 if(!action&&n<9&&(n===0||t-S.stageAt<4.26||t-S.lastWork>3.4||t-S.prompt<3.6))pathHint(o,t>1.31);
 if(action&&n<9&&action.span>.62){
  const a=action;
  const c=a.snapped?'#ff6650':a.gold?'#ffd046':'#66f9ff';
  targetRing(a.x,a.y,base*.65,a.best,c,true);
  ctx.save();ctx.translate(a.x,a.y);ctx.fillStyle=c;
  for(let i=0;i<10;i++){
   ctx.rotate(PI/5);ctx.globalAlpha=i<a.best*10?.96:.19;ctx.beginPath();
   ctx.ellipse(0,-base*.91,base*.13,base*.069,0,0,tau);ctx.fill()
  }
  ctx.restore()
 }
 if(n===9){
  const p=project(tin.position);
  if(!S.duet)targetRing(...p,base*1.9,0,'#79e8fd');
  if(S.second)targetRing(...project(objP(S.second)),base*.86,0,'#8efbff')
 }
}
function screenSize(){
 resize();
 const rs=min(1.6,window.devicePixelRatio||1);
 $('guide').width=Math.round(W*rs);$('guide').height=Math.round(H*rs);ctx.setTransform(rs,0,0,rs,0,0);
 lens(0)
}
function pause(value){
 paused=value;cancelInput();
 $('pauseLayer').hidden=!value;$('ui').inert=value;
 if(value){uiText('help',Voyage[S.stage][2]);if(enabled)audio.suspend()}
 else if(enabled)audio.resume();
 stamp=performance.now()
}
$('pause').onclick=()=>pause(true);
$('resume').onclick=()=>pause(false);
$('reset').onclick=$('again').onclick=()=>{restart();pause(false)};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('full').hidden=true}};
function reduce(yes){
 calm=yes;$('reduce').setAttribute('aria-pressed',yes);uiText('reduce',calm?'Звичайний рух':'Менше руху')
}
$('reduce').onclick=()=>reduce(!calm);
$('fpsButton').onclick=()=>{let a=$('fps');a.hidden=!a.hidden;uiText('fpsButton',a.hidden?'Показати FPS':'Сховати FPS')};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&S.started&&!paused)pause(true)});
window.addEventListener('resize',screenSize);

let stamp=performance.now(),slowFrames=0;
function restart(){
 cancelInput();fresh();prior=-1;party=0;spreadView=0;simTime=simulated=0;frameCount=statAt=0;
 resetBodies();resetMount();resetGrains();drawGrains();Melt.reset();ShowFX.reset();HeistSound.reset();
 planetarium.clear();grip=null;camera.updateMatrixWorld();
 for(const r of [guideFriend,...outriders,...hamlets])r.visible=false;
 for(const a of S.targets)a.line=null;
}
function tick(dt,elapsed){
 t+=dt;
 if(action)action.age+=dt;
 if(grip?.wheel&&t>=grip.expires)freeHand(grip);
 progressScene(dt);
 if(S.started)physicsStep(dt);
 if(S.started){drawGrains();HeistSound.tick(dt,min(8,S.stage),intensity)}
 lens(dt);
 updateStage(dt);
 Melt.update(dt,t,grip,K.awaken*(1-K.home*.53));
 strings.update();orbitalStep(dt);finaleEffects(dt);occlusion();
 ShowFX.update(dt,t,intensity*(calm?.31:1));
 draw();marks();ui(dt);
 frameCount++;statAt+=elapsed;
 if(statAt>=1){
  const fps=frameCount/statAt;
  uiText('fps',Math.round(fps)+' FPS');
  slowFrames=fps<43?slowFrames+1:0;
  if(slowFrames>=2&&renderScale>.66){renderScale*=.839;screenSize();slowFrames=0}
  frameCount=statAt=0
 }
}
function frame(now){
 const elapsed=(now-stamp)/1000;stamp=now;
 if(!document.hidden&&!paused&&elapsed>0)tick(min(.054,elapsed),elapsed);
 requestAnimationFrame(frame)
}
reduce(matchMedia('(prefers-reduced-motion: reduce)').matches);
screenSize();restart();tick(0,0);Rift.capture();
$('loading').style.opacity=0;setTimeout(()=>$('loading').hidden=true,375);
stamp=performance.now();requestAnimationFrame(frame);
})();
