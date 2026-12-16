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
  photoShader=new T.ShaderMaterial({ uniforms:{dynamics:{value:new T.Vector4()},origin:{value:new T.Vector2(.5,.5)},shine:{value:null},intensity:{value:0},flash:{value:0},frame:{value:buffer.texture}, zMap:{value:buffer.depthTexture},stepUV:{value:new T.Vector2()},focus:{value:32},pixels:{value:1}},
  vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform sampler2D frame,zMap,shine; uniform float intensity,flash;
uniform vec2 stepUV,origin;
uniform vec4 dynamics;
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
 // A short refractive shock follows the actual impact. Wind smears only
 // the edges of the city so the moving cargo stays sharp under the cursor.
 vec2 dist=u-origin;
 float lens=length(dist*vec2(dynamics.w,1.));
 float wake=exp(-pow(12.*abs(lens-dynamics.y),2.))*dynamics.x;
 float streak=dynamics.z*smoothstep(.13,.58,length(edge));
 if(streak+wake>.002){
   vec2 vec=dist*wake*.026+edge*streak*.041;
   vec3 aa=.28*texture2D(frame,u-vec*.19).rgb+.28*texture2D(frame,u-vec*.46).rgb+
           .24*texture2D(frame,u-vec*.78).rgb+.20*texture2D(frame,u-vec).rgb;
   aa.r=mix(aa.r,texture2D(frame,u-vec*1.12).r,.42);
   aa.b=mix(aa.b,texture2D(frame,u+vec*.29).b,.48);
   rgb=mix(rgb,aa,clamp(.54*streak+.83*wake,0.,.86));
   rgb+=vec3(.095,.068,.023)*wake;
 }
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

// Finish settling on the actual surface materials once, off camera. Save the
// resulting support graph so dislodging one piece doesn't wake a preloaded pile.
function settlePhotograph(){
 resetBodies();resetMount();wakePile();
 for(let i=0;i<185;i++){
  advance();polishContacts();
  if(objects.every(b=>b.sleepState===2))break
 }
 originalLinks=Array.from(connections.values());
 for(const b of objects){
  b.actor.userData.home.copy(b.position);
  b.actor.userData.homeQ.copy(b.quaternion)
 }
 simTime=0;resetBodies();resetMount()
}
settlePhotograph();

// Sound starts enabled. Unlock Web Audio on a gesture without starting the simulation.
let audio=null,mixBus,noiseData,enabled=true;
const audioReady=()=>enabled&&!paused&&audio?.state==='running'&&mixBus&&noiseData;
function soundButton(){
 const button=$('sound');
 button.setAttribute('aria-pressed',String(enabled));
 button.setAttribute('aria-label',button.title=(enabled?'Вимкнути':'Увімкнути')+' звук');
 $('speaker').setAttribute('d',enabled?'M21 10q5 5 0 10m4-14q8 9 0 18':'m21 12 6 6m0-6-6 6')
}
function wakeSound(){
 if(!enabled||paused)return;
 try{
  if(!audio){
   audio=new (window.AudioContext||window.webkitAudioContext)();
   mixBus=audio.createGain();mixBus.gain.value=.36;mixBus.connect(audio.destination);
   noiseData=audio.createBuffer(1,audio.sampleRate*.55,audio.sampleRate);
   const samples=noiseData.getChannelData(0);
   for(let i=0;i<samples.length;i++)samples[i]=rnd()*2-1
  }
  // A browser can defer playback until pointerup, especially on touch.
  if(audio.state!=='running')audio.resume().catch(()=>{})
 }catch{
  enabled=false;soundButton();$('sound').hidden=true
 }
}
function suspendSound(){
 if(audio)audio.suspend().catch(()=>{})
}
canvas.addEventListener('pointerdown',wakeSound);
canvas.addEventListener('pointerup',wakeSound);

function tone(from,to,duration,level,type='sine',offset=0){
 if(!audioReady())return;
 const osc=audio.createOscillator(),vol=audio.createGain(),t=audio.currentTime+offset;
 osc.type=type;osc.frequency.setValueAtTime(from,t);osc.frequency.exponentialRampToValueAtTime(to,t+duration);
 vol.gain.setValueAtTime(.0001,t);vol.gain.exponentialRampToValueAtTime(level,t+.008);vol.gain.exponentialRampToValueAtTime(.0001,t+duration);
 osc.connect(vol);vol.connect(mixBus);osc.start(t);osc.stop(t+duration+.007)
}
function crackle(freq,duration,level,offset=0){
 if(!audioReady())return;
 const noiseNode=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain(),t=audio.currentTime+offset;
 filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=.7;
 noiseNode.buffer=noiseData;noiseNode.connect(filter);filter.connect(gain);gain.connect(mixBus);
 gain.gain.setValueAtTime(level,t);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
 noiseNode.start(t);noiseNode.stop(t+duration)
}
function sfx(name,amount=1){
 if(!audioReady())return;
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
 enabled=!enabled;soundButton();
 if(enabled){wakeSound();sfx('click')}else suspendSound()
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
 const ready=audioReady;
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
const S={},K={},mouse={x:0,y:0,on:false,moved:-99},brush=v(),heart=v(),crack=v();
const full=v(0,1,0);
function fresh(){
 Object.assign(S,{
  live:false,kind:null,firstWake:false,dirty:true,tried:false,focusMesh:null,stage:0,at:0,pressure:0,bridgeLoad:0,steerAnchor:0,diveAnchor:0,
  impactWork:0,stageLoad:0,hitEnergy:0,releaseAt:-5,earlyFriction:0,lastSpill:0,glide:0,dir:1,bank:0,flow:0,face:0,jetScale:0,shockSize:0,
  sourcePower:0,maxWork:0,waveClock:0,tiltX:0,tiltZ:0,accum:0,where:v(),shove:v(),manualDrive:0,spinBias:0,
  tapAt:-20,tapX:0,tapY:0,work:0,score:0,lastHand:-99,lastInput:-99,lastHit:-10,lastNote:-10,
  force:0,bump:0,punch:0,blast:0,jet:0,row:0,knock:0,swing:0,salt:0,toast:'',until:0,
  dist:0,speed:51,steer:0,lateral:0,dive:0,fall:0,impact:0,success:false,bridge:1,
  power:0,peel:0,wall:0,rescue:0,street:0,block:0,lap:0,brushFrom:0,heavy:false,
  twist:0,actionAt:-42,charge:0,shards:0,cross:0,tipMass:0,shots:0,fuel:0,planet:0,
  tape:0,reel:0,reelCount:0,drop:0,hitAt:-9,pendingDrop:false,lastPop:-20,focus:-99,preview:0,freeze:0,
  outcome:[],strokes:[],cracks:[],motes:[],burns:[],events:[],trail:[],trophies:[],manual:0,
  recent:null,springSpot:null,jetTarget:null,jetOrigin:null,nextJet:Infinity,afterShock:0,cycle:0,combo:0,spin:1,breath:0,nextShot:0,streak:0,lastImprint:-99,
  strike:0,shotWork:0,shotAt:-99,hit:0,burstAt:-99,catchAt:-99,rapid:0
 });
 Object.assign(K,{fly:0,ocean:0,stars:0,dome:0,room:0,pressure:0,texture:0,home:0,water:0,
  rim:0,break:0,melt:0,wind:0,degree:0,release:0,open:0,flash:0});
 Object.assign(mouse,{x:W*.5,y:H*.5,on:false,moved:-99});
 t=rumble=intensity=0;grip=plateGrip=action=null;heart.set(0,1,0);brush.set(0,0,0);crack.set(-4,0,1);
}
// The low end of this curve belongs to the hand, not the storm.
const loadLevel=()=>S.stage===0?S.work:1;
const pressureAt=(low,high)=>ramp(low,high,loadLevel());
const hydraulic=()=>pressureAt(.17,.86);
function oilAt(p,value,kind){
 if(typeof Oil!=='undefined'&&S.live&&(S.stage===0||S.stage===5))Oil.touch(vector(p),clamp(value),kind)
}
function note(text,life=1.4){S.toast=text;S.until=t+life}
function waveAt(p,power=1){
 Melt.pulse(p,power);ShowFX.emit('shock',p,power*.73);rumble=max(rumble,.23*power)
}
function spark(p,power=1){
 ShowFX.emit('sparks',p,power);rumble=max(rumble,.28*power)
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
  if(p.y>4.84||p.y<-.36)return;
  const r2=p.x*p.x+p.z*p.z;if(r2>13.14**2)return;
  const r=Math.sqrt(r2),h=floorY(r);
  if(p.y<h-.57)return;
  // Only loose parcels touching the film are affected. The oil returns
  // a local contact elevation in cm and applies small tangential impulses.
  const film=typeof Oil!=='undefined'&&Oil.flow?Oil.flow(a,p,r,h,step):0;
  if(p.y>h+film+R)return;
  const slope=r<6.36?0:.5836*Math.pow(clamp((r-6.36)/6.64),.73)/r;
  contact(a,platter,normal.set(-p.x*slope,1,-p.z*slope).normalize().applyQuaternion(platter.quaternion),h+film+R-p.y,.315,.099)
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
   // Viscous entrainment relative to the rotating glass. The drag is
   // strongest on a gentle tilt, vanishes on inversion and never seals
   // the lip. Undisturbed or fully stirred vessels use the normal solver.
   const work=typeof S==='undefined'||S.stage!==0?1:clamp(S.work||0);
   const vertical=upWorld.copy(up).applyQuaternion(jar.quaternion).y;
   const tack=(1-ramp(.05,.58,work))*ramp(.995,.63,vertical)*ramp(-.45,.23,vertical);
   const mixGlass=1-exp(-step*16*tack);
   for(const a of grains){
    const u=a.vel,p=a.p;
    if(a.inside&&locked)continue;
    u.addScaledVector(kitchen.gravity,step*(a.inside?1-settle:1));
    if(a.inside&&mixGlass>0){
     speed.crossVectors(jar.angularVelocity,offset.copy(p).sub(jar.position)).add(jar.velocity);
     u.lerp(speed,mixGlass)
    }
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
 // The solid pass remains unchanged on the table and in the recorded
 // take. Beyond the rim we draw each loose parcel in the slipstream once.
 // No render-space motion is written to grains, the take or the jar mass.
 const pigment=mesh.instanceColor.array.slice(),flightQ=q(),probe=v();
 const flight=grains.map((_,i)=>({
  at:-1,p:v(),u:v(),side:1,sea:false,
  spread:((i+7)*.618033989)%1,
  spray:((i+2)*.414213562)%1,
  trail:((i+8)*.324717957)%1
 }));
 const airMat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:`varying vec3 n,c;
   void main(){
    n=normalMatrix*normal;c=instanceColor;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
   }`,
  fragmentShader:`varying vec3 n,c;
   void main(){
    vec3 a=normalize(n);
    float glint=pow(max(0.,dot(a,normalize(vec3(-.32,.52,.7)))),19.);
    vec3 salmon=mix(vec3(.98,.21,.053),vec3(1.,.57,.14),c.y);
    vec3 rgb=salmon*(.6+.21*a.y+.22*a.z)+vec3(.9,.88,.66)*glint;
    rgb+=vec3(.09,.28,.39)*c.z*(1.-max(0.,a.z));
    gl_FragColor=vec4(rgb,c.x*(.48+.52*max(0.,a.z)));
   }`
 });
 const wake=new T.InstancedMesh(geom,airMat,count),color=new T.Color();
 wake.count=0;wake.name='Offboard roe';wake.visible=false;wake.frustumCulled=false;
 wake.renderOrder=4;wake.raycast=()=>{};scene.add(wake);
 let sorting=false;
 function draw(){
  const stage=typeof S==='undefined'?0:S.stage;
  const aboard=stage===1?K.fly>.073:stage===2||stage===3;
  wake.visible=false;wake.count=0;
  mx.makeScale(R,R,R);
  if(!aboard){
   if(sorting){
    for(const f of flight)f.at=-1;
    mesh.instanceColor.array.set(pigment);
    mesh.instanceColor.needsUpdate=true;
    sorting=false
   }
   mesh.count=count;
   for(let i=0;i<count;i++){mx.setPosition(grains[i].p);mesh.setMatrixAt(i,mx)}
   mesh.instanceMatrix.needsUpdate=true;
   return
  }
  sorting=true;
  flightQ.copy(platter.quaternion).invert();
  const colors=mesh.instanceColor.array,sea=stage===2||K.ocean>.14;
  let solids=0;
  for(let i=0;i<count;i++){
   const a=grains[i],f=flight[i];
   if(a.inside)f.at=-1;
   else if(f.at<0){
    // Reject the invisible rectangular floor even under a tilted plate.
    const p=probe.copy(a.p).sub(platter.position).applyQuaternion(flightQ);
    const radius=Math.hypot(p.x,p.z);
    if(radius>13.12||p.y<floorY(radius)-.26){
     f.at=simTime;f.sea=sea;
     // On a full spill, most droplets disperse within the first few
     // frames. Only a sparse fraction is entrained in the longer wake.
     f.brief=spilled>150&&f.spray<.79;
     f.p.copy(a.p);f.u.copy(a.vel).clampLength(0,41);
     f.side=a.p.x<platter.position.x?-1:1
    }
   }
   if(f.at>=0)continue;
   mx.setPosition(a.p);mesh.setMatrixAt(solids,mx);
   const k=solids++*3;
   colors[k]=pigment[i*3];colors[k+1]=pigment[i*3+1];colors[k+2]=pigment[i*3+2]
  }
  mesh.count=solids;mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  if(stage===3)return;
  for(let i=0;i<count;i++){
   const f=flight[i];
   if(f.at<0)continue;
   const age=simTime-f.at,water=f.sea||sea;
   const life=water?.27+.23*f.trail:f.brief?.075+.16*f.trail:.32+.77*f.trail;
   if(age>=life)continue;
   const u=age/life,launch=(1-exp(-age*7))*.143;
   const p=f.p,a=f.spread-.5,b=f.spray-.5;
   const sweep=clamp(age*2.4),tail=sweep*(2-sweep);
   let x=p.x+launch*f.u.x,z=p.z+launch*f.u.z,y=p.y+launch*f.u.y;
   if(water){
    x+=age*(a*9+3.6*sin(p.z*.42));
    z+=age*(b*9+2.6*cos(p.x*.39));
    y+=age*(4+9*f.spray-109*age)
   }else{
    // Two converging side wakes. The airflow moves toward +Z in the
    // local chase camera; turbulence gives way to ballistic descent.
    const drift=sin(p.z*.31+age*6+f.spray*1.6);
    const lane=platter.position.x+f.side*(14.1+a*5+drift*1.45);
    x=mix(x,lane,tail*.89);
    z+=age*(11+18*f.spray+16*age)+a*tail*5;
    y+=age*(12+13*f.spread-43*age)+tail*drift*.82
   }
   const fade=1-ramp(.07,1,u);
   const size=R*fade*(1-.31*tail),alpha=fade*(1-.65*tail);
   if(size<.019||alpha<.021)continue;
   mx.makeScale(size,size*(1+.21*tail),size*(1+(water?.14:.78)*tail));
   mx.setPosition(x,y,z);
   wake.setMatrixAt(wake.count,mx);wake.setColorAt(wake.count++,color.setRGB(alpha,f.spray,water?1:0))
  }
  if(wake.count){
   wake.visible=true;wake.instanceMatrix.needsUpdate=wake.instanceColor.needsUpdate=true
  }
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
    // Internal pressure ejects grains through the neck.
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
   function resume(){
   heldTime=stillTime=0;idle=locked=false;
   lastJar.copy(jar.position);lastQ.copy(jar.quaternion);setMass()
 }
 function stirFilm(){if(spilled){idle=false;stillTime=0}}
 return {reset:insideReset,step:update,draw,slip,mesh,mx,pop,resume,stirFilm}
})();
const grainCount=grains.length,grainMesh=roeSim.mesh,grainMX=roeSim.mx;
let spilled=0;
function resetGrains(){roeSim.reset()}
function stepRoe(){roeSim.step()}
function drawGrains(){roeSim.draw()}
function roeSlip(x,z){return roeSim.slip(x,z)}

// The meniscus is a periodic chain of 40 elastic segments. Under a moving
// hand a short liquid bridge follows the lift, then drains into the rim.
const Oil=(()=>{
 const N=40,turn=N/tau,skin=new Float32Array(N),rate=new Float32Array(N),
  wet=new Float32Array(N),signal=new Float32Array(N);
 const root=new T.Group();root.name='Oil';scene.add(root);root.visible=false;
 const inv=q(),worldQ=q(),tmp=v(),p=v(),base=v(),tip=v(),slope=v(),normal=v();
 const dir=v(),cross=v(),along=v(),bside=v(),loc=v(),bq=q(),bead=v();
 const jar=tin.userData.body;
 const dripStart=v(),dripEnd=v(),crumbPos=v(),pullPos=v(),flowVec=v(),jarLocal=v();
 const ringlets=Array.from({length:5},()=>({age:2,p:v()}));
 let e=0,clock=0,brightness=0,ringId=0,lastRub=-1,grab=null,pull=0,heat=0;
 let pearl=.06,spin=0,charge=0,drain=0;
 const world=(x,y,z)=>p.set(x,y,z).applyQuaternion(worldQ).add(platter.position);
 const polar=(r,a,y=0)=>world(r*cos(a),floorY(r)+y,r*sin(a));
 function frame(){
  worldQ.copy(platter.quaternion);inv.copy(worldQ).invert();
  jarLocal.copy(jar.position).sub(platter.position).applyQuaternion(inv)
 }
 function wrap(a){return a-N*Math.floor(a/N)}
 function diff(a,b){return Math.atan2(sin(a-b),cos(a-b))}
 function read(arr,a){
  const i=wrap(a*turn),k=Math.floor(i);return mix(arr[k],arr[(k+1)%N],i-k)
 }
 function hit(angle,strength){
  const x=wrap(angle*turn);
  for(let i=0;i<N;i++){
   const delta=abs(i-x),dist=min(delta,N-delta);
   const f=exp(-dist*dist/(1.06+1.54*e));
   rate[i]=clamp(rate[i]+f*(2.95+e*10.4)*strength,-10,15);
   wet[i]=min(1,wet[i]+f*strength*.83)
  }
  spin=clamp(spin+strength*(.7+1.32*e)*cos(angle-.52),-4,4);
  charge=max(charge,clamp(strength));
  if(e>.25&&typeof roeSim!=='undefined')roeSim.stirFilm?.()
 }
 // Dynamic strips share one indexed buffer. Coordinates are world-space
 // so one ribbon can end on the glass while the other end rides the plate.
 const maxRows=1110,cols=11,capacity=maxRows*cols;
 const g=new T.BufferGeometry(),tris=[];
 const attr=name=>{
  const data=new T.Float32BufferAttribute(new Float32Array(3*capacity),3);
  g.setAttribute(name,data);return data
 };
 const xyz=attr('position'),norm=attr('normal'),volume=attr('volume');
 for(let k=0;k<maxRows-1;k++)for(let j=0;j<cols-1;j++){
  const i=k*cols+j;tris.push(i,i+cols,i+1,i+cols,i+1,i+cols+1)
 }
 g.setIndex(tris);
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,
  vertexShader:`
   attribute vec3 volume;
   varying vec3 eye,n,liquid;
   void main(){
    eye=cameraPosition-position;
    n=normal;liquid=volume;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 eye,n,liquid;
   void main(){
    float a=liquid.y;
    if(a<.003)discard;
    vec3 V=normalize(eye),N=normalize(n);
    if(dot(N,V)<0.)N=-N;
    vec3 R=reflect(-V,N);
    float side=abs(liquid.x),film=liquid.z;
    float sf=1.-clamp(dot(N,V),0.,1.);
    float fres=sf*sf*sf;
    float sun=clamp(dot(N,normalize(vec3(-.46,.82,-.32))),0.,1.);
    float thin=1.-smoothstep(.4,.99,side);
    vec3 honey=mix(vec3(.76,.31,.032),vec3(1.,.83,.36),.4+.56*sun);
    vec3 oil=mix(honey,vec3(.94,.492,.087),.51*fres+.22*(1.-thin));
    float gloss=pow(max(0.,dot(R,normalize(vec3(-.44,.74,-.5)))),36.);
    vec2 pane=abs(R.xz-vec2(.08,-.69));
    float box=1.-smoothstep(.0,.064,max(pane.x-.41,pane.y-.068));
    float glint=exp(-2.2*abs(R.y-.36))*pow(max(0.,R.x),14.);
    float streak=smoothstep(.15,.42,abs(sin(R.x*22.+.41)));
    float edge=exp(-200.*pow(abs(side-.78),2.));
    float hot=gloss+.86*box*(.79+.21*streak)+.47*glint;
    oil+=vec3(1.,.99,.92)*(hot*.93+.27*edge+.30*fres);
    oil+=vec3(.14,.19,.23)*glint;
    float alpha=.34+.26*thin+.42*fres+hot*.56+.19*edge;
    if(film>1.5){
     // Travelling pearl: deeper amber core and a focused side caustic.
     oil=mix(oil,vec3(.93,.395,.031),.51*thin)+vec3(.18,.15,.06)*sun;
     oil+=vec3(.93,.96,1.)*hot*.69;alpha=.91;
    }else if(film<.5){
     alpha*=1.-smoothstep(.82,1.,side);
    }
    gl_FragColor=vec4(oil,clamp(alpha*a,0.,.99));
   }`
 });
 material.forceSinglePass=true;
 const object=new T.Mesh(g,material);object.frustumCulled=false;object.renderOrder=5;
 object.raycast=()=>{};root.add(object);
 let row=0;
 function write(k,value,across,opacity,kind){
  xyz.setXYZ(k,value.x,value.y,value.z);volume.setXYZ(k,across,opacity*brightness,kind)
 }
 function patch(n,kind,build){
  // Duplicate end rows so successive disconnected strips have zero area.
  if(row+n+4>=maxRows)return;
  const first=row;
  for(let i=0;i<=n;i++){
   const k=(first+i)*cols;
   build(i/n,k)
  }
  const last=first+n;
  for(let i=first;i<=last;i++){
   const before=max(i-1,first)*cols,after=min(i+1,last)*cols;
   for(let j=0;j<cols;j++){
    const o=i*cols+j;
    const left=kind>0&&j===0?o+cols-2:max(o-1,i*cols);
    const right=kind>0&&j===cols-1?o-cols+2:min(o+1,i*cols+cols-1);
    along.fromBufferAttribute(xyz,after+j).sub(tmp.fromBufferAttribute(xyz,before+j));
    cross.fromBufferAttribute(xyz,right).sub(tmp.fromBufferAttribute(xyz,left));
    normal.crossVectors(along,cross);
    if(normal.lengthSq()<1e-13)normal.set(0,1,0);else normal.normalize();
    norm.setXYZ(o,normal.x,normal.y,normal.z)
   }
  }
  if(first>0)for(let j=0;j<cols;j++){
   const i=(first-1)*cols+j;
   xyz.copyAt(i,xyz,i+cols);norm.copyAt(i,norm,i+cols);
   volume.setXYZ(i,0,0,0)
  }
  for(let j=0;j<cols;j++){
   const i=(last+1)*cols+j;
   xyz.copyAt(i,xyz,i-cols);norm.copyAt(i,norm,i-cols);volume.setXYZ(i,0,0,0)
  }
  row=last+3
 }
 function rope(count,path,weight,tint=1){
  const x0=v(),x1=v(),previous=v(),side=v(),y=v();
  let radius=0,alpha=0;
  patch(count,tint,(f,k)=>{
   path(f,base);path(clamp(f-.002),x0);path(clamp(f+.002),x1);
   dir.subVectors(x1,x0).normalize();
   if(f===0)previous.set(0,1,0);
   if(abs(dir.dot(previous))>.96)previous.set(1,0,0);
   side.crossVectors(dir,previous).normalize();y.crossVectors(side,dir).normalize();
   previous.copy(y);
   [radius,alpha]=weight(f);
   for(let j=0;j<cols;j++){
    const a=j*tau/(cols-1);
    tmp.copy(base).addScaledVector(y,cos(a)*radius).addScaledVector(side,sin(a)*radius);
    write(k+j,tmp,.65*sin(a),alpha,tint)
   }
  })
 }
 function lens(center,r,alpha){
  if(alpha<.008||r<.012)return;
  patch(16,2,(f,k)=>{
   const h=cos(f*PI),radius=r*max(.006,sin(f*PI));
   for(let j=0;j<cols;j++){
    const a=tau*j/(cols-1);
    tmp.set(cos(a)*radius,.87*r*h,sin(a)*radius).add(center);
    write(k+j,tmp,.54*abs(h),alpha,2)
   }
  })
 }
 const flecks=Array.from({length:32},(_,i)=>({id:i,age:40}));
 const crumbs=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.ShaderMaterial({
  vertexShader:`varying vec3 N;void main(){
    N=mat3(instanceMatrix)*normal;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  }`,
  fragmentShader:`varying vec3 N;void main(){
   float L=dot(normalize(N),vec3(.53,.78,-.32));
   gl_FragColor=vec4(vec3(.84,.43,.14)*(.82+.41*L)+.17*max(0.,L),1.);
  }`
 }),flecks.length);
 crumbs.count=0;crumbs.frustumCulled=false;crumbs.raycast=()=>{};root.add(crumbs);
 let nextFleck=0;
 const mx=new T.Matrix4(),spinAxis=v(.4,.5,.7).normalize();
 function speck(x,z,amount){
  const f=flecks[nextFleck++%flecks.length];
  f.x=x;f.z=z;f.age=0;f.size=.039+.041*amount+.021*sin(32*f.id);
  f.dx=sin(f.id*37.21)*(.9+2*amount);f.dz=cos(f.id*2.39)*(1.3+2*amount)
 }
 function crumbsAt(dt){
  let count=0;
  for(const f of flecks){
   f.age+=dt;if(f.age>9)continue;
   const speed=exp(-f.age*2.7);
   const r=Math.hypot(f.x,f.z),a=Math.atan2(f.z,f.x),flow=read(rate,a)*.086;
   f.x+=dt*(f.dx*speed-flow*sin(a));f.z+=dt*(f.dz*speed+flow*cos(a));
   if(r>12.94)continue;
   const size=f.size*ramp(9,7,f.age);
   crumbPos.copy(world(f.x,floorY(r)+size+.025+lift(a,r),f.z));
   mx.compose(crumbPos,bq.setFromAxisAngle(spinAxis,f.id+f.age*8*speed),tmp.set(size*1.34,size*.81,size));
   crumbs.setMatrixAt(count++,mx)
  }
  crumbs.count=count;crumbs.visible=!!count;crumbs.instanceMatrix.needsUpdate=!!count
 }
 // Meniscus width grows inward. The nearest sector widens to form a
 // shallow pocket. The same height profile supports the real particles.
 function pocket(a){return ramp(.35,.61,e)*exp(-4.27*diff(a,1.5)**2)}
 function edge(a){return 12.87}
 function breadth(a){
  return .17+(.28+.82*e)*read(wet,a)+.52*e+.21*abs(read(skin,a))+2.88*pocket(a)
 }
 function lift(a,r){
  const f=clamp((edge(a)-r)/breadth(a));
  const wave=read(skin,a);
  const height=max(.014,.044+read(wet,a)*.093+.14*e+wave*.74+.27*pocket(a));
  return height*pow(max(0,4*f*(1-f)),.78)
 }
 function drawRim(){
  patch(200,0,(f,k)=>{
   const a=f*tau,outer=edge(a),width=breadth(a);
   const height=max(.014,.044+read(wet,a)*.093+.14*e+read(skin,a)*.74+.27*pocket(a));
   const amount=clamp(read(wet,a)*1.04+ramp(.23,.78,e)*.71+.61*pocket(a)+abs(read(skin,a)));
   for(let j=0;j<cols;j++){
    const t=j/(cols-1),r=outer-width*t;
    write(k+j,polar(r,a,.018+height*pow(max(0,4*t*(1-t)),.78)),2*t-1,amount,0)
   }
  })
 }
 function flow(a,local,r,h,dt){
  if((S.stage!==0&&S.stage!==5)||!root.visible||e<=.25||r<6.62||r>13||local.y>h+1.8)return 0;
  const angle=Math.atan2(local.z,local.x);
  const z=lift(angle,r)*ramp(.25,.41,e);
  const reach=pocket(angle)*ramp(6.64,8.13,r);
  if((z<.002&&reach<.06)||local.y>h+z+.72)return z;
  const sector=Math.round(wrap(angle*turn))%N;
  const influence=max(clamp(z*4.7),sqrt(reach));
  const crest=rate[sector];
  const nx=local.x/r,nz=local.z/r;
  const vel=flowVec.copy(a.vel).applyQuaternion(inv);
  // Viscous shear plus capillary retention in the groove. Bound every
  // acceleration, so even a crowded sector cannot launch a parcel.
  const radial=(vel.x*nx+vel.z*nz),spinV=nz*vel.x-nx*vel.z;
  const radius=10.35+.25*skin[sector];
  const pull=reach*clamp(399+285*(radius-r)-32*radial,-720,830);
  if(reach>.12){
   const damping=reach*min(.71,dt*49);
   const v0=clamp(6+13*(radius-r),-13,19);
   const bias=(v0-radial)*damping;
   const shear=spinV*damping*.88;
   flowVec.set(nx*bias-nz*shear,-vel.y*damping*.47,nz*bias+nx*shear);
   a.vel.add(flowVec.applyQuaternion(worldQ))
  }
  const alongWave=clamp(spinV*5+110*(skin[(sector+N-1)%N]-skin[(sector+1)%N])-11*spin,-175,175);
  const force=clamp(crest*64,-120,312);
  if(vel.y< -15&&e>.4&&local.y<h+z+.39)
   rate[sector]=max(-3,rate[sector]+max(-.32,vel.y*.0024)*influence);
  flowVec.set(nx*pull-nz*alongWave,force,nz*pull+nx*alongWave).applyQuaternion(worldQ);
  a.vel.addScaledVector(flowVec,dt*influence);
  return z
 }
 function drawWave(r){
  const t=r.age/r.life,x=r.p.x,z=r.p.z;
  const radius=r.age*r.speed+.06;
  const width=.21+.42*r.amount+.18*t;
  const peak=(.078+.12*r.amount)*(1-t);
  patch(71,0,(f,k)=>{
   const a=tau*f,c=cos(a),s=sin(a);
   for(let j=0;j<cols;j++){
    const n=j/(cols-1)*2-1,d=radius+n*width;
    const X=x+c*d,Z=z+s*d,R=Math.hypot(X,Z);
    const on=r.out?ramp(13,13.62,R):ramp(13,12.65,R);
    const alpha=ramp(1,.53,t)*ramp(-.05,.09,t)*on*.96;
    const h=(1-n*n)*peak;
    world(X,(r.out?0:floorY(R))+.036+h,Z);
    if(r.out)p.y=h+.052;
    write(k+j,p,n,alpha,0)
   }
  })
 }
 function bridgePath(f,out){
  out.copy(dripStart).lerp(dripEnd,f);
  const bow=sin(PI*f);
  out.z+=.64*bow;out.x+=.13*bow;
  out.y=max(.085,out.y-bow*.67)
 }
 function bridge(dt){
  const a=Math.atan2(jarLocal.z,jarLocal.x)+.38;
  const s=ramp(.115,.231,e);
  const dist=Math.hypot(jarLocal.x,jarLocal.z);
  const visible=s*ramp(13.45,16.3,dist)*ramp(36,29,dist);
  const follow=diff(a,pearl);
  if(visible>.03){
   spin+=dt*follow*8*visible;
   dripStart.copy(polar(12.65,a,.16+lift(a,12.65)));
   dripEnd.copy(jar.position);
   slope.subVectors(dripStart,dripEnd);slope.y=0;slope.normalize();
   dripEnd.addScaledVector(slope,3.77);
   dripEnd.y=clamp(jar.position.y-2.78,.17,max(.23,dripStart.y-.12));
   rope(42,(f,out)=>bridgePath(f*s,out),f=>[
    (.083+.14*e+.091*charge+.18*pow(1-f,6)+.12*pow(f,6))*(1+.084*cos(f*13.-drain*6.28)),visible
   ]);
   if(drain<1.2&&drain>0){
    bridgePath(clamp(drain)*s,bead);
    lens(bead,(.13+.19*e+.13*charge)*ramp(1.2,.88,drain),visible);
    drain+=dt*(1.03+e*.49)
   }
  }
  if(e<.09)return;
  const r=12.87-breadth(pearl)*.39;
  bead.copy(polar(r,pearl,.146+lift(pearl,r)));
  lens(bead,(.133+.184*e+.086*charge)*ramp(.09,.17,e),.97)
 }
 function neck(dt){
  const b=typeof grip!=='undefined'?grip?.b:null;
  if(b&&b!==platter&&(clock-lastRub<.45||grab===b)){
   const rr=b.actor?.userData.r||1;
   const size=b.actor.userData.key==='bread'?.46:b.actor.userData.key==='lid'?.29:min(.74,rr*.58);
   const pos=tip.copy(b.position);
   pos.y-=size;
   if(!grab||grab!==b)pullPos.copy(pos).sub(platter.position).applyQuaternion(inv);
   grab=b;pull=1;
   localNeck(pos,dt)
  }else{
   pull=max(0,pull-dt*5.5);
   if(pull>0){localNeck(tip,dt)}
   else grab=null
  }
 }
 const neckBase=v(),neckTip=v(),moving=v();
 function localNeck(pos,dt){
  moving.copy(pos).sub(platter.position).applyQuaternion(inv);
  pullPos.lerp(moving,1-exp(-dt*5.7));
  const r=Math.hypot(pullPos.x,pullPos.z);
  neckBase.copy(world(pullPos.x,floorY(r)+.035,pullPos.z));
  if(r>13)neckBase.y=.065;
  neckTip.copy(pos).lerp(neckBase,1-pull);
  const h=neckBase.distanceTo(neckTip);
  if(h<.21||h>12)return;
  const alpha=ramp(12,6.3,h)*pull;
  rope(18,(f,out)=>{
   out.copy(neckBase).lerp(neckTip,f);
   out.y-=min(h*.092,.51)*sin(f*PI)
  },f=>[(.066+.092*e+.39*pow(1-f,5)+.15*pow(f,4))*pull,alpha])
 }
 function touch(point,power=0,kind='rub'){
  if(!point||!Number.isFinite(point.x+point.y+point.z))return;
  if(S.stage!==0&&S.stage!==5)return;
  frame();
  loc.copy(point).sub(platter.position).applyQuaternion(inv);
  const r=Math.hypot(loc.x,loc.z);
  const raw=clamp(power);
  if(kind==='rub'){
   lastRub=clock;
   if(clock-(touch.last??-100)<.116)return;
   touch.last=clock
  }
  const angle=Math.atan2(loc.z,loc.x);
  const wave=ringlets[ringId++%ringlets.length];
  wave.age=0;wave.out=r>13.17;wave.p.copy(loc);wave.angle=angle;
  wave.rub=kind==='rub';wave.back=kind==='pulse';
  wave.amount=(.27+.71*raw)*(wave.rub?.47:1);
  wave.speed=wave.rub?8.4:16.3;
  const rimTime=(abs(12.42-r)+.08)/wave.speed;
  wave.life=wave.rub?.38:max(rimTime+.132,.51);
  wave.arrival=wave.rub?Infinity:rimTime;
  wave.pending=true;
  if(!wave.rub){
   if(!heat)pearl=angle;
   heat=max(.21,raw);
   if(e>.115)drain=.001
  }
  if(!wave.out&&(!wave.rub||raw>.31)){
   speck(loc.x,loc.z,raw);if(!wave.rub)speck(loc.x+.14,loc.z-.11,raw)
  }
 }
 function integrate(dt){
  const spring=114+e*690;
  for(let i=0;i<N;i++){
   const left=(i+N-1)%N,right=(i+1)%N;
   const bend=skin[left]+skin[right]-2*skin[i];
   const transfer=rate[left]+rate[right]-2*rate[i];
   signal[i]=spring*bend-21*skin[i]+transfer*.63-(6.97-3.5*e)*rate[i]
  }
  for(let i=0;i<N;i++){
   rate[i]=clamp(rate[i]+dt*signal[i],-14,16);
   skin[i]=clamp(skin[i]+dt*rate[i],-.31,1.13);
   if(abs(skin[i])>.02)wet[i]=min(1,wet[i]+dt*abs(skin[i])*(1+e*4))
  }
  const liftA=read(skin,pearl-.08)-read(skin,pearl+.08);
  spin=clamp((spin+dt*liftA*18)*exp(-dt*1.86),-4,4);
  pearl+=spin*dt
 }
 function update(dt,energy){
  const previous=e;
  const ok=S.stage===0||S.stage===1||S.stage===5;
  const strength=ok?clamp(energy||0):0;
  // Early tactile response is faster than the work gates for the channel and the roe bed.
  e=S.stage===0?min(strength,clamp(S.work)):strength;
  root.visible=e>.00001;
  if(!root.visible)return;
  const d=clamp(dt,0,.066);
  clock+=d;frame();row=0;brightness=ramp(.0,.023,strength)*(S.stage===1?ramp(.01,.78,strength):1);
  charge*=exp(-2.8*d);
  if(previous<.16&&e>=.16)drain=.001;
  if(previous<.36&&e>=.36)roeSim.stirFilm?.();
  for(const r of ringlets)if(r.age<=r.life){
   r.age+=d;
   if(r.pending&&r.age>=r.arrival){
    r.pending=false;
    hit(r.angle,r.amount);
    if(e>.26&&r.back){
      hit(1.49,.57*e);
      drain=.001
    }
   }
   if(r.age<r.life)drawWave(r)
  }
  const steps=max(1,Math.ceil(120*d));
  for(let k=0;k<steps;k++)integrate(d/steps);
  drawRim();bridge(d);neck(d);crumbsAt(d);
  g.setDrawRange(0,max(0,row-3)*(cols-1)*6);
  xyz.needsUpdate=volume.needsUpdate=norm.needsUpdate=true
 }
 function reset(){
  heat=clock=brightness=e=ringId=pull=spin=charge=drain=nextFleck=0;
  pearl=.06;lastRub=touch.last=-10;grab=null;
  wet.fill(0);rate.fill(0);skin.fill(0);signal.fill(0);
  g.setDrawRange(0,0);root.visible=false;crumbs.count=0;
  for(const r of ringlets){r.age=2;r.life=0}
  for(const f of flecks)f.age=40
 }
 reset();
 return {reset,touch,update,flow}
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

// The sky, the roe sea and a city built on the thread of the same jar.
const Panorama=(()=>{
 const whole=new T.Group(),city=new T.Group();
 whole.visible=false; whole.add(city);scene.add(whole);
 const uniforms={};
 for(const name of ['uT','uSpin','uRoll','uOpen','uDive','uNight','uFlash','uFly','uCurrent','uChase'])uniforms[name]={value:0};
 const globals=`
 uniform float uT,uSpin,uRoll,uOpen,uDive,uNight,uFlash,uFly,uCurrent,uChase;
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
   vec2 delta=p-mix(vec2(-.291,.054),vec2(-.077,.132),uChase);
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
   sky=mix(sky,vec3(1.,.995,.793),(1.-smoothstep(.045,.0467,d-.035*uChase))*(.97-.21*smoothstep(.60,.68,cloud)));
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

 function update({dt=0,time=0,fly=0,spin=0,roll=0,open=0,whale=0,stars=0,flash=0,tide=0,chase=0}={}){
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
   uniforms.uChase.value=chase;
   uniforms.uFlash.value=flash;
 }
 return {update};
})();

// Endless run along the inside of the jar. Distances below are in centimetres.
// Each batch uses station coordinates. Only the station under the camera
// changes from frame to frame, including during a very long unattended run.
const Skyline=(()=>{
 const run=new T.Group();
 scene.add(run);run.visible=false;
 const uniforms={};
 for(const key of ['uTime','station','offsetX','altitude','rise','flood','fracture','shock','clean','pulse'])
   uniforms[key]={value:0};
 let state=2109741;
 function roll(){
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   return state/4294967296;
 }
 const shared=`
 uniform float uTime,station,offsetX,altitude,rise,flood,fracture,shock,clean,pulse;
 const float pi=3.1415926536;
 const float twopi=6.2831853072;
 const vec3 gold=vec3(1.23,.659,.113);
 const vec3 cyan=vec3(.044,.879,1.073);
 const vec3 red=vec3(1.12,.168,.084);
 const vec3 orchid=vec3(1.,.117,.553);
 const vec3 sun=vec3(1.,.882,.537);
 float sq(float x){return x*x;}
 float rand2(vec2 p){
   vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
   a+=dot(a,a.yzx+33.33);
   return fract((a.x+a.y)*a.z);
 }
 mat2 turn(float t){float c=cos(t),s=sin(t);return mat2(c,s,-s,c);}
 float lane(float dist){return 20.24*sin(dist*(2.37/160.));}
 // A wide sunlit avenue gradually folds in around the line of flight.
 // The safe lane and the arch use the same margins as impactBridge().
 float easeIn(){return 1.-smoothstep(.05,.74,fracture);}
 float safeWidth(){return 23.*(.53+.32*easeIn());}
 float diveLimit(){return 10.*(.66-.21*easeIn());}
 float avenue(){return 15.*easeIn();}
 float electric(){return smoothstep(.08,.77,fracture);}
 float wrapZ(float d){return 77.-mod(d-station+77.,640.);}
 float heave(){return altitude-124.*(1.-rise)-139.*flood;}
 vec3 aerial(vec3 c,float z){
   float haze=smoothstep(30.,500.,-z);
   vec3 mist=mix(vec3(.41,.141,.282),vec3(.955,.467,.292),haze);
   vec3 day=vec3(.056,.015,.014)+c*vec3(.93,.854,.83);
   return mix(mix(day,c,electric())*(1.+.053*pulse),mist,.88*haze);
 }
 `;
 const advection=`
   float line(float x,float w){
     return 1.-smoothstep(w,w+max(.0001,.77*fwidth(x)),abs(x));
   }
   float dash(float s,float w){
     return line(fract(s+.5)-.5,w);
   }
 `;
 function batch(geo,vs,fs,records=null,extra={}){
   const material=new T.ShaderMaterial({
     uniforms,vertexShader:shared+vs,fragmentShader:shared+advection+fs,...extra
   });
   const m=records?new T.InstancedMesh(geo,material,records.length/16):new T.Mesh(geo,material);
   if(records)m.instanceMatrix.array.set(records);
   m.frustumCulled=false;
   run.add(m);
   return m;
 }
 // The asphalt folds towards the pole of the nearest arch. Luminous lines
 // are projections of the path, so bends and bridge openings cannot disagree.
 const asphalt=`varying vec3 tile; varying float tear;`;
 batch(new T.PlaneGeometry(2,2,68,168),asphalt+`
 void main(){
   float x=96.*position.x;
   float z=-263.-326.*position.y;
   float roadX=x+.087*lane(station-z);
   float phase=station-z;
   float r=max(0.,abs(x)-avenue());
   float channel=sin(.084*phase+3.*sin(.03*phase))*.5+.5;
   float center=lane(phase);
   float scar=abs(roadX-center);
   float seam=smoothstep(.27,1.,fracture);
   float wave=1.51*sin(.07*phase+.21*x+uTime*2.1)+.69*cos(.27*phase-.36*x-uTime);
   float edge=smoothstep(26.,50.,r);
   float y=-14.7+(.13-.106*easeIn())*wave+edge*(4.21+.27*wave);
   y+=seam*(1.74*wave+edge*5.7-3.64*exp(-.013*scar*scar));
   y+=8.*smoothstep(97.,425.,-z);
   tile=vec3(roadX,z,phase);
   tear=channel;
   gl_Position=projectionMatrix*viewMatrix*vec4(roadX-offsetX,y+heave(),z,1.);
 }`,asphalt+`
 void main(){
   float x=tile.x,z=tile.y,s=tile.z;
   float side=abs(x), dx=abs(x-lane(s));
   float noise=rand2(floor(vec2(x*12.,s*2.5)));
   float ripple=.27*sin(.18*s+.35*x)+.46*sin(.47*s-.13*x)+noise*.81;
   float refX=x+ripple*(.15+.46*fracture);
   float bands=rand2(floor(vec2(refX*.62,s*.023)));
   float highlight=rand2(floor(vec2(refX*1.24,s*.018)));
   vec3 c=vec3(.051,.039,.107)+vec3(.064,.102,.141)*bands;
   c+=mix(cyan,orchid,smoothstep(.21,.7,bands))*sq(highlight)*(.024+.194*smoothstep(8.,36.,side));
   c+=vec3(.24,.096,.066)*exp(-.003*sq(refX+.072*(47.-z)))*(.3+.7*noise);
   c+=easeIn()*(vec3(.094,.047,.067)+vec3(.25,.107,.025)*exp(-.0014*sq(refX+.072*(47.-z))));
   float edge=abs(side-43.-avenue());
   float traffic=dash((s+uTime*41.)/38.,.167);
   vec3 rail=mix(vec3(.943,.477,.197),mix(cyan,red,step(0.,x)),.24+.76*electric())*(.49+.51*electric());
   c+=rail*(line(edge,.166)+.39*exp(-.125*sq(edge))+.63*line(edge-1.1,.09));
   c+=rail*.91*line(edge-4.3,.61)*traffic;
   c+=sun*.71*dash(s*.127,.036)*line(edge,2.17);
   c+=gold*(.15+.23*electric())*dash(side*.078,.0035);
   c+=vec3(.27,.14,.134)*dash(s/32.,.007)*(.33+.67*electric());
   // Streamers etched in wet black enamel, flowing through the safe opening.
   float guide=abs(dx-safeWidth());
   float flow=.47+.53*dash((s-29.*uTime)/17.,.177);
   c+=gold*(line(guide,.127+.08*easeIn())*flow+exp(-.21*sq(guide))*.194);
   float chevron=abs(fract((s+dx*.54)/25.)-.51)*25.;
   c+=sun*line(chevron,.38+.17*easeIn())*line(dx,5.2+2.1*easeIn())*(.67+.16*easeIn());
   // Fine copper ribs across a bend articulate its banking direction.
   float bend=abs(fract((s-.48*guide)/15.)-.5)*15.;
   float outer=step(safeWidth(),dx);
   c+=sun*line(bend,.145)*line(guide,2.72)*outer*easeIn()*.57;
   // A hairline fracture spreads into a flooded river. Each breach remains
   // attached to its own station as the player flies past.
   float delta=x-lane(s)-3.6*sin(s*.113)-.61*sin(.642*s);
   float breach=smoothstep(.22,.985,fracture);
   float width=breach*(2.7+4.2*tear+breach*7.);
   float river=abs(delta+ripple)-width;
   float lip=1.-smoothstep(-.8,.8,river);
   vec2 bead=vec2(refX*.78,s*.91);
   bead.x+=.5*mod(floor(bead.y),2.);
   vec2 cell=2.*fract(bead)-1.;
   float l=dot(cell,cell);
   vec3 hot=mix(vec3(.302,.047,.101),red*1.15,1.-smoothstep(.19,1.,l));
   hot+=sun*.82*exp(-15.*dot(cell+.3,cell+.3));
   c=mix(c,hot,lip*smoothstep(.19,.53,fracture));
   c+=gold*exp(-.58*abs(river))*.88*breach;
   c+=cyan*line(abs(river)-1.2,.07)*breach*.63;
   gl_FragColor=vec4(aerial(c,z),1.);
 }`,null,{side:T.DoubleSide});

 // Three tiers of masonry, illuminated offices, art-deco copper crowns,
 // eaves and gilded house signs. A row uses one instance stream regardless
 // of the number of different architectural details.
 const blocks=[],lights=[];
 function box(x,s,y,w,d,h,kind,color,seed,taper=1,foot=x){
   blocks.push(x,s,y,kind,w,d,h,taper,color,seed,foot,0,0,0,0,1);
 }
 function lamp(x,s,y,r,hue,kind=0,foot=x,key=0){
   lights.push(x,s,y,r,hue,roll()*6.28,kind,foot,key,0,0,0,0,0,0,1);
 }
 for(const sign of [-1,1]){
   for(let tier=0;tier<3;tier++){
     let count=[38,29,20][tier];
     for(let i=0;i<count;i++){
       const pitch=640/count,s=(i+.3+roll()*.14)*pitch;
       const tint=roll(),seed=roll(),tower=roll()<.31+tier*.28;
       const width=[11,17,25][tier]+roll()*6,deep=(.69+roll()*.237)*pitch;
       const x=sign*([57,78,109][tier]+roll()*3.65);
       const height=9.+tier*13+roll()*(tier===0?18:31)+(tower?11+tier*8:0);
       box(x,s,-22,width,deep,height+22,0,tint,seed);
       box(x,s,height-.56,width+1,deep+1,.79,2,tint,seed);
       const outer=x-sign*(width*.5+.08);
       box(outer,s+deep*.46,-14,.29,.25,height+14,2,tint,seed,1,x);
       if(tower){
         box(x,s,height,width*.75,deep*.75,3.1,0,tint,seed);
         box(x,s,height+3.,width*.79,deep*.79,.51,2,tint,seed);
         box(x,s,height+3.51,width*.698,deep*.698,7.+tier*2,3,tint,seed,.27);
         box(x,s,height+10.5+tier*2,.54,.54,4.53,2,tint,seed,.16);
         lamp(x,s,height+15.1+tier*2,4.51,tint,0,x,seed);
       }else{
         box(x,s,height+.24,width*1.09,deep*1.07,5.6,1,tint,seed,.035);
         box(x+width*.27,s+2.,height+.24,1.14,1.37,5.73,5,tint,seed,1,x);
       }
       if(tier===0){
         if(roll()>.47){
           const off=outer-sign*3.46,y=height-15.2;
           box(off,s,y,7.43,1.06,14.7,4,tint,seed,1,x);
           box(off,s,y+14.51,7.7,1.2,.32,2,tint,seed,1,x);
           box(off,s,y-.15,7.7,1.2,.32,2,tint,seed,1,x);
           lamp(off,s-1,y+14.63,2.61,tint,0,x,seed);
         }
         const px=sign*41.6;
         box(px,s,-16,.21,.26,12.5,5,tint,seed);
         box(px,s,-4.,.39,.46,2.05,2,.45,seed);
         lamp(px,s,-2.86,2.56,.34,0,px,seed);
       }
     }
   }
 }
 // Opposing express trains pass beneath the parapets. Their windows are
 // attached to the carriage, their light trails to the camera-facing end.
 for(const dir of [-1,1])for(let k=0;k<9;k++){
   const s=(k+roll()*.34)*640/9;
   const x=dir*(36.8+roll()*1.4);
   const tone=dir<0?.07:.68;
   for(let j=0;j<3;j++){
     const d=s+8.44*j;
     box(x,d,-11.7,2.43,8.2,1.45,6,tone,0,.89);
     box(x,d,-10.27,2.,7.36,1.29,7,tone,0,.76);
     box(x,d,-8.99,1.65,7.49,.21,8,tone,0);
   }
   box(x,s-4.245,-10.94,2.29,.18,.57,8,tone,0);
   for(const side of [-1,1])box(x+side*.83,s-7.3,-11.01,.16,6.03,.13,8,tone,0);
 }
 const facades=`
 varying vec4 wall;
 varying vec4 meta;
 varying vec3 normalW;
 `;
 const houseMotion=`
 float shoulder(float x,float z,float key){
   float wave=(.19+.63*electric())*sin(.083*(station-z)-1.6*uTime+key*4.);
   float shove=smoothstep(36.,55.,abs(x))*7.9*exp(-.00054*sq(z+9.))*max(0.,sign(x)*offsetX/23.);
   return sign(x)*(avenue()+wave+shove-12.*fracture*smoothstep(89.,118.,abs(x))*.36)+.21*lane(station-z);
 }
 float heightAt(float h,float foot){
   float stretch=mix(.49,.615,smoothstep(64.,83.,abs(foot)));
   return h-easeIn()*stretch*max(0.,h+8.)*smoothstep(43.,51.,abs(foot));
 }
 `;
 batch(new T.BoxGeometry(1,1,1),facades+houseMotion+`
 void main(){
   vec4 base=instanceMatrix[0],size=instanceMatrix[1],paint=instanceMatrix[2];
   float z=wrapZ(base.y);
   bool express=base.w>5.5;
   if(express)z=wrapZ(base.y+sign(base.x)*uTime*34.);
   float up=position.y+.5;
   vec3 p=vec3(base.x,base.z,z);
   float taper=mix(1.,size.w,up);
   p.x+=position.x*size.x*taper;
   p.z+=position.z*size.y*(base.w==1.?1.:taper);
   p.y=heightAt(p.y+up*size.z,paint.z);
   p.x+=shoulder(paint.z,z,paint.y)-offsetX;
   float bend=smoothstep(.12,1.,fracture)*sin(.047*(station-z)+uTime*.64);
   p.x-=sign(paint.z)*max(0.,p.y)*(.046+.117*bend);
   p.y+=heave()+(.35+.77*electric())*sin(.074*(station-z)+paint.y*5.-uTime*.58);
   p.y-=flood*max(0.,p.y+30.)+fracture*fracture*6.3;
   if(express){
     p.x-=.21*lane(station-z);
     p.y+=.56*sin(station*.09-z*.09)+2.7*fracture;
   }
   vec3 n=normal;
   n.y+=(1.-size.w)*.72*(abs(n.x)+(base.w==1.?0.:abs(n.z)));
   normalW=normalize(n);
   float width=abs(n.x)>.5?size.y:size.x;
   wall=vec4(uv*vec2(width,size.z),up,p.z);
   meta=vec4(base.w,paint.x,paint.y,uv.x);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,facades+`
 vec3 signBoard(vec2 p,float seed,vec3 lamp){
   p=vec2((p.x-.5)*2.,(p.y-.5)*3.84);
   vec3 c=vec3(.038,.024,.105);
   float border=min(.91-abs(p.x),1.81-abs(p.y));
   c+=lamp*(line(border,.024)+.31*exp(-8.*abs(border)));
   vec2 q=p-vec2(.0,.73);
   float d=length(q);
   float light=line(d-.629,.024);
   if(seed<.5){
     // Little fish of the original tin, reduced to a luminous tube outline.
     vec2 k=q+vec2(.102,.0);
     light+=line(length(k*vec2(.89,1.29))-.29,.027);
     light+=line(abs(q.y)-.62*(q.x-.17),.026)*step(.17,q.x)*step(q.x,.475);
     light+=line(q.x-.475,.029)*step(abs(q.y),.182);
     light+=1.-smoothstep(.054,.078,length(q+vec2(.23,-.04)));
   }else{
     vec2 k=turn(.23*uTime)*q;
     light+=line(length(k-vec2(.125,.0))-.321,.029)+line(length(k+vec2(.125,.0))-.321,.029);
   }
   float y=p.y+.26;
   float scroll=floor(-y/.465);
   float arrow=line(fract((y+.57*abs(p.x))/.465)-.5,.061)*step(abs(p.x),.47);
   arrow*=step(-1.37,y)*step(y,-.021)*(.54+.46*sin(2.*scroll+5.*uTime));
   return c+lamp*light+sun*arrow;
 }
 void main(){
   vec3 n=normalW;
   float seed=meta.z,tint=meta.y,style=meta.x;
   float sky=max(0.,dot(n,vec3(-.58,.5,-.64)));
   vec3 lamp=tint<.27?cyan:tint<.58?gold:tint<.77?orchid:vec3(.395,.504,1.24);
   lamp=mix(mix(vec3(.81,.523,.25),lamp,.26)*.77,lamp,electric());
   vec3 c=mix(vec3(.031,.086,.167),vec3(.163,.047,.143),seed);
   c+=.22*lamp*(.12+.48*sky)+vec3(.39,.125,.072)*sky;
   if(style<.5){
     vec2 g=wall.xy*vec2(.702+seed*.28,.457);
     vec2 id=floor(g),f=abs(fract(g)-.5);
     vec2 px=clamp(fwidth(g)*.52,.012,.31);
     float r=rand2(id+tint*4.18);
     float v=smoothstep(.26,.87,r+.114*sin(1.53*uTime+7.*r+seed));
     vec2 win=1.-smoothstep(vec2(.328,.255)-px,vec2(.328,.255)+px,f);
     float hue=rand2(vec2(floor(g.y),seed));
     vec3 color=mix(lamp,sun,step(.49,hue)*.77);
     c*=.46+.57*wall.z;
     c+=win.x*win.y*(.054+v*.82)*color*(.47+.53*electric());
     float lineGlow=.07*step(.73,seed)*exp(-7.*abs(f.y-.44));
     c+=lamp*lineGlow+sun*.105*pow(wall.z,8.);
     c+=gold*exp(-115.*min(meta.w,1.-meta.w))*.44;
   }else if(style<1.5){
     c=mix(vec3(.57,.101,.091),vec3(.028,.31,.399),step(.47,tint))*(.49+sky+.15*sin(wall.y*6.7))+.06*lamp;
   }else if(style<2.5)c=lamp*(.72+.36*sky);
   else if(style<3.5)c=lamp*(.35+.38*wall.z+.3*sky)+gold*.24*step(.76,fract(wall.x*.8));
   else if(style<4.5&&n.z>.5)c=signBoard(vec2(meta.w,wall.z),seed,lamp);
   else if(style>5.5){
     c=lamp*(.29+.41*wall.z);
     if(style>6.5)c=vec3(.044,.049,.132)+sun*.88*line(wall.z-.5,.23)*dash(wall.x*.77,.32);
     if(style>7.5)c=mix(lamp,sun,.14)*1.28;
   }
   gl_FragColor=vec4(aerial(c,wall.w),1.);
 }`,blocks);

 // A cable-stayed span bends away from the same throat that the motion
 // controller tests. Every beam is expressed as endpoints in the
 // cross section, with a separate depth and edge treatment.
 const spans=[];
 function beam(x,y,X,Y,depth,width,thick,style,section=0){
   if(Math.hypot(X-x,Y-y)<.0001)return;
   spans.push(x,y,X,Y,depth,width,thick,style,section,roll(),0,0,0,0,0,1);
 }
 function arch(radius,depth,width,thick,style){
   const count=32;
   for(let j=0;j<count;j++){
     const a=j*Math.PI/count,b=(j+1)*Math.PI/count;
     beam(radius*Math.cos(a),3.2+14.2*Math.sin(a)*(radius/15.5),
          radius*Math.cos(b),3.2+14.2*Math.sin(b)*(radius/15.5),
          depth,width,thick,style,1);
   }
 }
 arch(17.05,0,3.03,4.47,0);
 arch(15.62,2.3,.286,.47,2);
 arch(18.34,2.21,.42,.46,1);
 arch(15.68,-2.23,.43,.55,1);
 for(let j=1;j<24;j++){
   const a=j*Math.PI/24,x=Math.cos(a),y=Math.sin(a);
   beam(x*16.27,3.2+14.97*y,x*17.69,3.2+16.32*y,2.32,.38,.21,3,1);
 }
 for(const sign of [-1,1]){
   function half(x,y,X,Y,z,w,d,k,section){
     beam(sign*x,y,sign*X,Y,z,w,d,k,section);
   }
   half(16.69,3.,20.4,29.8,0,3.23,5.1,0);
   half(15.19,3.12,19.08,29.,2.61,.32,.62,2);
   half(18.39,3.12,21.91,29.,2.61,.32,.63,1);
   half(20.2,29.66,20.2,35.44,0,1.14,1.4,1);
   half(19.1,28.4,21.4,28.4,2.66,.76,.25,3);
   half(18.6,29.2,22.3,29.2,2.66,.4,.25,3);
   half(18.6,30.4,22.3,30.4,0,.51,2.06,1);
   half(20.2,35.36,20.2,36.51,0,.45,.44,3);
   half(20.2,29.3,9.7,17.1,-1.,.138,.23,1);
   half(20.2,25.3,12.37,15.81,-1.,.1,.21,2);
   half(20.2,21.2,14.46,13.7,-1.,.11,.21,1);
   // A raised deck, flexible ribs and close-set hanging strings. On a
   // dive the low fringe really passes above the player.
   for(let j=0;j<15;j++){
     const x=17.2+3.15*j,X=x+3.18;
     half(x,10.87,X,10.87,0,2.82,4.23,0,2);
     half(x,9.35,X,9.35,2.17,.26,.42,1,2);
     half(x,12.25,X,12.25,2.23,.25,.42,2,2);
     half(x,10.12,X,11.79,2.19,.228,.23,3,2);
     half(x,10.08,x,.32+.29*Math.sin(j*1.94),.52,.253,.42,4,3);
     half(x,.28,x,1.36,1.,.65,.72,1,3);
     if(j>1)half(20.32,28.63,x,12.4,-1,.093,.25,j%3===0?2:1,4);
   }
 }
 // The gap phase is evaluated from the integer station, never by integrating
 // a second speed or guessing which bridge was just crossed.
 const bridgeSet=[];
 for(let k=0;k<4;k++)for(let i=0;i<spans.length;i+=16){
   for(let j=0;j<16;j++)bridgeSet.push(j===10?k:spans[i+j]);
 }
 const spanVars=`
 varying vec3 beamKind;
 varying vec2 pass;
 varying vec3 flank;
 `;
 batch(new T.BoxGeometry(1,1,1),spanVars+`
 void main(){
   vec4 panel=instanceMatrix[0];
   vec4 dims=instanceMatrix[1];
   vec4 properties=instanceMatrix[2];
   float id=floor((station+69.)/160.)+properties.z;
   float z=station-id*160.;
   vec2 axis=normalize(panel.zw-panel.xy);
   vec2 n=vec2(-axis.y,axis.x);
   vec2 mid=.5*(panel.xy+panel.zw);
   vec2 xy=mid+axis*position.x*(length(panel.zw-panel.xy)+.062)+n*position.y*dims.y;
   float aim=lane(id*160.)-offsetX;
   float safe=max(1.-smoothstep(safeWidth()-.35,safeWidth()+.35,abs(aim)),smoothstep(diveLimit()-.25,diveLimit()+.25,altitude));
   float nearBand=smoothstep(-109.,-8.,z);
   if(z>0.)safe=clean;
   // The arch broadens about its own centre. Its centre itself never shifts.
   float opening=safeWidth()-12.19;
   xy.x+=clamp(xy.x/15.5,-1.,1.)*opening;
   xy.x+=sign(xy.x)*24.*smoothstep(22.,63.,abs(xy.x));
   float localX=mid.x+clamp(mid.x/15.5,-1.,1.)*opening+aim;
   float crossOver=smoothstep(-14.,7.,z);
   float shear=(1.-smoothstep(9.,27.,abs(localX)))*crossOver;
   float at=smoothstep(-6.,10.,z);
   float shot=properties.y;
   float body=properties.x;
   float loose=step(1.51,body);
   float smack=loose*shear*(1.-safe)*(.43+.57*electric());
   float yank=at*(1.-safe)*loose*(.38+.62*electric());
   float kick=sign(mid.x);
   // At first the arch and the loose stays visibly take the wind.
   // In a dive the hem fans upwards, showing a second way under the span.
   float dive=smoothstep(.1,diveLimit(),altitude);
   float lift=easeIn()*(2.12+nearBand*1.48);
   xy.y+=lift+nearBand*dive*max(0.,1.-abs(localX)*.043)*2.15;
   if(body==3.){
     float slack=1.-smoothstep(.5,10.,xy.y-lift);
     float wind=sin(2.*uTime+mid.x*.41);
     xy.x+=slack*(.58*sin(shot*6.28+uTime*4.)+smack*9.*kick+dive*nearBand*kick*1.36);
     xy.y+=slack*(wind*.59+safe*nearBand*1.23+13.*smack+1.36*nearBand*dive);
     z+=slack*smack*8.;
   }
   // Preserve both shoulders of the opening until they sweep past the lens.
   float collapse=smoothstep(-1.,20.,z);
   float profile=mod(id,3.);
   // Copper arch, pointed span, or broad crown. Endpoints stay put.
   if(body==1.){
     float u=clamp(abs(xy.x)/18.,0.,1.);
     float f=1.-u;
     if(profile<.5)xy.y+=pow(f,4.)*5.3;
     else if(profile>1.5)xy.y+=sin(pi*u)*2.8;
   }
   xy.y+=safe*nearBand*(body==1.?1.3:0.)+6.1*shear+collapse*(28.+19.*shot*(.18+.82*electric()));
   xy.x+=kick*collapse*(16.+8.*shot);
   xy+=vec2(kick*(6.+18.*shot),7.+23.*shot)*(yank*.55+smack*.67);
   xy.y+=.28*sin(.56*mid.x+uTime*2.34)*loose*nearBand;
   float zz=z+dims.x+position.z*dims.z;
   vec3 p=vec3(aim+xy.x,heave()+xy.y,zz);
   p.y-=flood*max(0.,p.y+30.);
   flank=normal;
   beamKind=vec3(dims.w,zz,shot);
   pass=vec2(safe,nearBand);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   if(id<.5||z>40.)gl_Position=vec4(3.,3.,3.,1.);
 }`,spanVars+`
 void main(){
   float type=beamKind.x;
   float shine=.59+.38*abs(flank.z)+.17*flank.y;
   vec3 signal=mix(mix(gold,orchid,electric()),cyan,pass.x);
   vec3 c=mix(vec3(.052,.037,.131),vec3(.221,.157,.296),beamKind.z);
   if(type<.5)c+=signal*(.17+.36*pass.y)*.28;
   else if(type<1.5)c=gold*(.89+.23*beamKind.z);
   else if(type<2.5)c=mix(cyan,signal,.91*pass.y)*(1.+.27*pass.y);
   else if(type<3.5)c=mix(vec3(.24,.34,.596),sun,.5+.5*sin(beamKind.z*7.+uTime*(1.43+1.57*electric())));
   else c=mix(red,cyan,pass.x*.8)*(.77+.22*beamKind.z)+gold*.28;
   gl_FragColor=vec4(aerial(c*shine,beamKind.y),1.);
 }`,bridgeSet);

 // Water jets are ballistic sprays anchored to the advancing river, rather
 // than camera overlays. The sideways component keeps the centre navigable.
 const drops=[];
 for(let j=0;j<34;j++){
   const s=.45+640*j/34,side=j%2===0?1:-1;
   const intensity=.26+roll()*.74;
   for(let k=0;k<52;k++){
     drops.push(s,side,intensity,roll(),roll(),roll(),roll(),roll(),0,0,0,0,0,0,0,1);
   }
 }
 const beadVars=`
 varying vec2 unit;
 varying vec3 style;
 `;
 batch(new T.PlaneGeometry(2,2),beadVars+`
 void main(){
   vec4 data=instanceMatrix[0],a=instanceMatrix[1];
   float z=wrapZ(data.x);
   float life=fract(uTime*(.84+.42*data.z)+data.w);
   float energy=smoothstep(.22,.99,fracture)+.11*data.z;
   float drive=smoothstep(.17+data.z*.46,.41+data.z*.46,fracture+.073*shock);
   float d=station-z;
   float waterX=lane(d)+3.6*sin(d*.113)+.61*sin(.642*d);
   float stream=4.*life*(1.-life);
   float h=stream*(3.+energy*31.)*drive*(.55+.45*a.x);
   float spread=life*(4.+energy*23.);
   vec3 p=vec3(waterX+data.y*(2.+spread*(a.y+.41))-offsetX,
     -15.1+h+heave()+flood*64.,z+(a.z-.5)*spread);
   float diameter=(.095+.49*a.w)*(.3+.7*energy)*drive;
   vec4 vp=viewMatrix*vec4(p,1.);
   vp.xy+=position.xy*diameter;
   unit=position.xy;style=vec3(a.z,a.w,p.z);
   gl_Position=projectionMatrix*vp;
 }`,beadVars+`
 void main(){
   float r=dot(unit,unit);
   if(r>1.)discard;
   float shine=exp(-23.*dot(unit+vec2(.33,-.31),unit+vec2(.33,-.31)));
   vec3 c=mix(red,gold,style.x*.72)*(.57+.39*unit.y+.18*r);
   c+=vec3(1.,.954,.691)*shine+red*.48*exp(-9.*abs(r-.84));
   gl_FragColor=vec4(aerial(c,style.z),1.);
 }`,drops);

 // The brightest pixels are pooled into one optical pass. It includes the
 // city lights, particles in the air and the two distinct responses to a span.
 for(let i=0;i<202;i++){
   const sign=i%2===0?1:-1;
   lamp(sign*(21.+roll()*26.),roll()*640,-9.+roll()*41.,.49+roll()*.71,roll(),1);
 }
 for(let i=0;i<200;i++)lamp(roll(),roll(),roll(),.32+roll()*.67,roll(),2);
 const lensVars=`
 varying vec2 q;
 varying vec3 lit;
 varying vec2 size;
 `;
 const flares=batch(new T.PlaneGeometry(2,2),lensVars+houseMotion+`
 void main(){
   vec4 a=instanceMatrix[0],b=instanceMatrix[1];
   float z=wrapZ(a.y);
   float glint=.73+.27*sin(3.1*uTime+b.y);
   vec3 p=vec3(a.x-offsetX,a.z+heave(),z);
   vec2 scale=vec2(a.w);
   vec3 color=b.x>.67?cyan:sun;
   float phase=0.;
   float strength=1.;
   if(b.z<.5){
     float key=instanceMatrix[2].x;
     p.x+=shoulder(b.w,z,key);
     float bend=smoothstep(.12,1.,fracture)*sin(.047*(station-z)+uTime*.64);
     p.x-=sign(b.w)*max(0.,a.z)*(.046+.117*bend);
     p.y+=heightAt(a.z,b.w)-a.z;
     p.y+=(.35+.77*electric())*sin(.074*(station-z)+key*5.-uTime*.58);
     p.y-=flood*max(0.,p.y+30.)+fracture*fracture*6.3;
   }else if(b.z<1.5){
     float angle=sign(p.x);
     p.y+=2.2*sin(uTime*1.21+b.y);
     p.x+=lane(station-z)*.18;
     scale=vec2(.14,.66+1.24*electric())*a.w;
     phase=-atan(p.x,p.y-20.)+.052*angle;
     strength=.23+.38*electric();
   }else{
     float signX=sign(a.x-.5);
     float age=1.-shock;
     float reach=age*(12.+a.z*23.);
     p.x=signX*(8.4+reach*(.5+b.x));
     p.y=2.14+altitude*.39+5.*a.z+reach*(.45+a.y*.69)-age*age*18.;
     p.z=3.-34.*a.y+13.*age;
     p.y-=flood*78.;
     float r=shock*(1.-smoothstep(.71,1.,age));
     scale=vec2(.37,2.44)*a.w*r;
     phase=-signX*(.19+1.04*a.z);
     strength=r*(.49+.97*electric());
     color=mix(mix(red,gold,b.x),mix(cyan,sun,b.x),clean);
   }
   vec4 vp=viewMatrix*vec4(p,1.);
   vp.xy+=turn(phase)*position.xy*scale;
   q=position.xy;
   lit=color;
   size=vec2(glint*strength*(1.-smoothstep(85.,363.,-z))*(1.-flood),b.z);
   gl_Position=projectionMatrix*vp;
 }`,lensVars+`
 void main(){
   float r=dot(q,q);
   float v=exp(-3.*r-64.*min(sq(q.x),sq(q.y)));
   float glow=size.y<.5?.33*exp(-5.6*r)+exp(-72.*r)+.29*v:exp(-6.*r);
   gl_FragColor=vec4(lit,min(1.,size.x*glow));
 }`,lights,{transparent:true,depthWrite:false,blending:2});
 flares.renderOrder=-64;

 function update({time=0,fly=0,ocean=0,travel=0,steer=0,dive=0,damage=0,impact=0,success=false,flash=0}={}){
   run.visible=fly>.001&&ocean<.999;
   if(!run.visible)return;
   const p=Math.min(1,Math.max(0,fly*1.24));
   uniforms.rise.value=1-(1-p)**3;
   uniforms.flood.value=ocean*ocean*(3.-2.*ocean);
   uniforms.uTime.value=time;
   uniforms.station.value=travel;
   uniforms.offsetX.value=23*steer;
   uniforms.altitude.value=10*dive;
   uniforms.fracture.value=damage;
   uniforms.shock.value=impact;
   uniforms.clean.value=success?1:0;
   uniforms.pulse.value=flash;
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
    aspect:{value:1},clockTime:{value:0},amount:{value:0},turn:{value:0},flare:{value:0},gap:{value:0},gravity:{value:new T.Vector4(.5,.5,0,0)},kick:{value:0}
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
      uniform float aspect,clockTime,amount,turn,flare,gap,kick;
      uniform vec4 gravity;
      uniform sampler2D cloudMap,sparkMap,fishMap;
      mat2 spin(float a){
        float c=cos(a),s=sin(a);
        return mat2(c,s,-s,c);
      }
      float fall(float t){return exp(-t*t);}
      void main(){
        float tm=clockTime;
        // The sky starts as an exposed pocket of cool water and starlight.
        // The player opens progressively deeper layers of the same spiral.
        float depthPhase=smoothstep(.014,.69,gap);
        float outer=smoothstep(.22,.69,gap);
        // Bend the sky itself under the pointer. A broad distortion is perceptible
        // on hover, a dense accretion disc coalesces as the gesture gains mass.
        vec2 g=(st-gravity.xy)*vec2(aspect,1.);
        float mass=gravity.z*(.66+.34*depthPhase), presence=gravity.w;
        float rs=.012+.019*mass+.005*kick;
        float r=length(g)+.00001;
        float weight=presence*exp(-r*(15.-7.*mass));
        vec2 p=(st-vec2(.5,.68-(.09+.074*depthPhase)*smoothstep(.19,1.,amount)))*vec2(aspect,1.);
        p+=spin(weight*(.49+1.4*mass))*(g/r)*weight*(.047+.153*mass);
        p*=1.32-.32*depthPhase;
        p-=g/r*fall((r-.045-.39*(1.-kick))*17.)*kick*.071;
        float radius=length(p);
        float aperture=.026+gap*.33;
        float edge=radius-aperture;
        float shock=fall(edge*15.);
        // The tear drags the nearby dust tangentially. Far stars stay steady.
        vec2 sky=spin(.006*tm+.050*turn)*p;
        float farStars=.51+.49*depthPhase;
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
        col+=farStars*starsA*(.69+.31*sin(tm*2.8+noiseA.a*22.));
        col+=farStars*starsB*(.22+.47*dust.y)*(.52+.48*noiseA.b);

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
        float cloud=(.56*broad+1.58*ridge+.68*second+.61*streamer)*disc*(.42+.58*depthPhase);
        float glow=cloud*(.22+1.41*knot)*(.59+.69*filaments.a);
        col+=armColour*glow;
        col+=vec3(.33,.12,.61)*broad*disc*filaments.z*farStars;
        float lane=fall((path+.039+.027*filaments.x)/(.012+.052*d));
        col*=1.-.72*lane*(.28+.67*veil.a);

        // Glints are advected with the same winding as the luminous dust.
        vec3 grains=texture2D(sparkMap,1.32*grain+vec2(.431,.782)).rgb;
        col+=grains*(.13+4.82*cloud)*mix(vec3(1.,.676,.34),vec3(.70,.88,1.),smoothstep(.10,.51,d));
        float flash=.67+.17*sin(tm*1.32)+.67*flare;
        float core=.24+.76*depthPhase;
        col+=vec3(1.,.459,.12)*exp(-8.5*d)*1.4*core;
        col+=vec3(1.,.86,.58)*fall(d*18.)*(1.45+flash)*core;
        col+=vec3(1.,.86,.55)*fall(q.y*174.)*exp(-7.1*abs(q.x))*flash*core;

        // Golden drawn constellations drift on the outer shell, away from the
        // centre of the opening. Their brightness follows the player's pull.
        vec2 net=spin(.069*sin(tm*.19)+.092*sin(turn*.54))*p;
        net+=.009*vec2(sin(4.*p.y+.63*tm),cos(3.*p.x+.61*tm));
        net*=1.-.055*flare;
        vec2 uv=net*vec2(.5,1.)+.5;
        vec3 figure=texture2D(fishMap,uv).rgb;
        float glimmer=.89+.13*sin(tm*1.83+8.*net.x)+.37*flare;
        col+=figure*glimmer*(.64+.36*amount)*outer;

        float tear=abs(edge+gap*.022*(dust.z-.5));
        float rim=(.43*shock+1.2*exp(-125.*tear))*smoothstep(.0,.31,gap);
        col+=rim*mix(vec3(1.,.57,.124),vec3(.28,.91,1.),dust.g)*(.36+veil.z);
        col=mix(col*vec3(.71,.85,.99),col,depthPhase);
        vec2 disk=spin(-.34-.08*sin(tm*.71))*g;
        disk.y*=1.57;
        float dist=length(disk);
        float theta=atan(disk.y,disk.x+.000001);
        float threads=.5+.5*cos(theta*5.+dist*352.+tm*7.4-4.*mass);
        float spindle=exp(-dist*(33.-12.*mass))*(.28+.72*threads);
        vec3 ion=mix(vec3(.18,.79,1.),vec3(1.,.48,.081),.5+.5*cos(theta+tm));
        col+=presence*(.23+mass)*(spindle*ion*2.4+vec3(.18,.38,.92)*fall((dist-rs*2.1)*185.));
        col+=ion*presence*fall((r-rs)*381.)*(1.12+mass*.62);
        col=mix(col,vec3(.008,.005,.028),presence*(1.-smoothstep(.61*rs,rs,r)));
        col*=1.+.18*flare;
        col=col/(1.+.21*col);
        gl_FragColor=vec4(col*smoothstep(0.,.78,amount),1.);
      }`
  });
  const dome=new T.Mesh(new T.PlaneGeometry(2,2),material);
  dome.frustumCulled=false;dome.visible=false;dome.renderOrder=-100;
  dome.name='spiral-sky';scene.add(dome);
  function update(time,stars,twist=0,pulse=0,rift=0,well=null){
    dome.visible=stars>0;
    if(!dome.visible)return;
    uniforms.aspect.value=camera.aspect;
    uniforms.clockTime.value=time;
    uniforms.amount.value=clamp(stars);
    uniforms.turn.value=twist;
    uniforms.flare.value=clamp(pulse);
    uniforms.gap.value=clamp(rift);
    if(well)uniforms.gravity.value.set(well.u,well.v,well.mass,well.alpha);
    else uniforms.gravity.value.set(.5,.5,0,0);
    uniforms.kick.value=well?well.kick:0;
  }
  return {update};
})();

// A split free surface, its carved glass channels and a ballistic spray pool.
// Coordinates stay in the same centimetre frame as the porcelain and food.
const Tide=(()=>{
 const root=new T.Group();root.name='Tide';root.visible=false;scene.add(root);
 let seed=314150926;
 function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 function texture(pixels,w,h,wrap=false){
  const tex=new T.DataTexture(pixels,w,h);
  tex.magFilter=tex.minFilter=1006;
  if(wrap){
   tex.wrapS=tex.wrapT=T.RepeatWrapping;
   tex.generateMipmaps=true;tex.minFilter=T.LinearMipMapLinearFilter
  }
  tex.needsUpdate=true;
  return tex
 }
 // A periodic hemisphere field. Start with a loose hexagonal packing and
 // fill its interstices with smaller beads. RG = slope, B = relief, A = roe hue.
 function pearls(){
  const w=768,n=20,rows=22,bytes=new Uint8Array(w*w*4),discs=[];
  for(let i=0;i<bytes.length;i+=4)bytes[i]=bytes[i+1]=128;
  function add(x,y,r){
   for(let j=0;j<discs.length;j++){
    const q=discs[j],a=abs(q.x-x),b=abs(q.y-y);
    const dx=min(a,w-a),dy=min(b,w-b);
    if(dx>r+q.r||dy>r+q.r)continue;
    r=min(r,sqrt(dx*dx+dy*dy)-q.r+.8);
    if(r<4.5)return
   }
   discs.push({x,y,r});
   const c=40+random()*215;
   for(let j=Math.floor(y-r);j<=y+r;j++)for(let i=Math.floor(x-r);i<=x+r;i++){
    const u=(i-x)/r,v=(j-y)/r,z=1-u*u-v*v;
    if(z<=0)continue;
    const k=(((j+w)%w)*w+(i+w)%w)*4;
    if(bytes[k+2]>sqrt(z)*255)continue;
    bytes[k]=128+126*u;bytes[k+1]=128+126*v;
    bytes[k+2]=255*sqrt(z);bytes[k+3]=c
   }
  }
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++)add((w+(i+(j%2)*.5+random()*.66)*w/n)%w,(j+random()*.58)*w/rows,11.65+random()*12.1);
  for(let i=0;i<7800;i++)add(w*random(),w*random(),5+random()*8);
  return texture(bytes,w,w,true)
 }
 const Wm=768,Hm=480,s=6,map=new Uint8Array(Wm*Hm*4),surfaceMap=texture(map,Wm,Hm);
 const records=Array.from({length:7},()=>new T.Vector4(0,0,40,0));
 const headings=records.map(()=>new T.Vector2(0,1));
 const lenses=Array.from({length:4},()=>new T.Vector4(0,0,40,0));
 let nextLens=0;
 const U={bead:{value:pearls()},groove:{value:surfaceMap},age:{value:0},phase:{value:0},
  entry:{value:0},tear:{value:0},ruin:{value:0},beat:{value:0},press:{value:new T.Vector4()},
  wake:{value:records},bias:{value:headings},current:{value:new T.Vector4()},strokeNo:{value:0},
  lensPool:{value:lenses},vessel:{value:new T.Vector4(0,-2,0,0)}};
 const common=`
 uniform sampler2D bead,groove;
 uniform float age,phase,entry,tear,ruin,beat,strokeNo;
 uniform vec4 press,current,vessel,lensPool[4];
 uniform vec4 wake[7];uniform vec2 bias[7];
 varying vec3 world,flowData,wash,polish;
 varying vec2 chart,eddy,bulge;
 varying float side,seam;
 const float TAU=6.283185307;
 mat2 turnT(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
 vec2 coords(vec2 p){return p/vec2(128.,80.)+.5;}
 float bell(float x){return exp(-x*x);}
 float fault(float z){return sin(z*.29)*1.84+.73*sin(z*.87)+.35*sin(z*1.64);}
 float halfGap(float z){return tear*(78.+sin(z*.112)*5.+smoothstep(.2,.82,tear)*21.);}
 float forceT(){return smoothstep(.045,.825,ruin);}
 float waterT(){return smoothstep(.045,.69,ruin);}
 vec2 spin(vec2 p,vec2 core,float k){
  vec2 a=p-core;float r=dot(a,a)*.0023;
  return core+turnT(k*exp(-r))*a;
 }
 `;
 const vertex=common+`
 void main(){
  float signX=position.y;
  float seamX=fault(position.z);
  float xx=position.x+seamX*exp(-.00085*position.x*position.x);
  chart=vec2(xx,position.z);
  side=signX;seam=abs(position.x);
  vec2 p=chart;
  float force=forceT();
  float range=length(p);
  float outer=smoothstep(7.,22.,range);
  float ix=1.-smoothstep(53.,78.,range);
  vec2 g=spin(p,vec2(-24.,-7.+5.*cos(age*.34)),force*(1.45+.32*sin(age*.55)));
  g=spin(g,vec2(24.,6.+7.*sin(age*.29)),force*(-1.39+.33*cos(age*.53)));
  g+=vec2(.89*sin(.23*g.y+age*.86)+.62*cos(.16*g.x-.48*age),.85*cos(.14*g.x+age*.74));
  // Counterflow compresses a glass dome, whose centre magnifies the
  // very same field of pearls that displaces the surface.
  bulge=vec2(0.);
  polish=vec3(0.);
  for(int i=0;i<4;i++){
    vec4 l=lensPool[i];
    if(l.z>=3.4)continue;
    vec2 delta=p-l.xy;
    float rad=(2.67+3.13*l.w)*(1.+.16*l.z);
    float h=dot(delta,delta)/(rad*rad);
    float load=smoothstep(.0,.14,l.z)*(1.-smoothstep(.4,3.4,l.z))*l.w;
    float dome=max(0.,1.-h);
    float rim=bell(4.12*(h-.82));
    float k=load*dome*dome;
    g-=delta*.77*k;
    vec2 H=delta/rad;
    vec2 gleam=H+vec2(.35,.56);
    float slope=dot(H,vec2(-.56,-.83));
    float cover=1.-smoothstep(.49,1.,h);
    polish+=load*vec3(cover,rim*clamp(slope+.14,0.,1.),
                exp(-31.*dot(gleam,gleam))+.43*bell((slope+.64)*9.)*cover);
    bulge+=vec2(k,rim*load);
  }
  bulge=min(bulge,vec2(1.36));
  eddy=g;
  // Two coherent streams meet on a moving sinuous front.
  float lane=4.7*sin(.12*g.x+age*.46)+2.8*cos(.21*g.x-age*.73);
  float transverse=g.y-lane;
  float arcA=sin(.29*g.y+.08*g.x-1.33*age);
  float arcB=cos(.19*g.x-.17*g.y+.93*age);
  float ridge=arcA*.59+arcB*.38+.28*sin(.55*g.y+.17*g.x-age*1.78);
  float sweepA=bell((g.y-13.+.33*g.x+4.*sin(age*.52+g.x*.21))*.32);
  float sweepB=bell((g.y+13.+.27*g.x+3.*cos(age*.46-g.x*.25))*.39);
  vec2 da=p-current.xy,db=p-current.zw;
  vec2 surge=vec2(exp(-dot(da,da)*.021),exp(-dot(db,db)*.021));
  vec2 crest=(vec2(sweepA,sweepB)*.51+surge)*force;
  float lift=dot(crest,vec2(1.25,1.33));
  for(int i=0;i<7;i++){
   vec4 r=wake[i];
   if(r.z>3.6)continue;
   vec2 delta=p-r.xy;float R=length(delta),wide=step(0.,r.w);
   float facing=dot(delta,bias[i])/(R+.001);
   float fade=exp(-r.z*.91)*abs(r.w)*mix(1.,smoothstep(-.9,.24,facing),wide);
   float dr=R-r.z*(20.+8.*wide)-.8;
   float k=bell(dr/(1.48+.97*wide));
   lift+=fade*(3.94*k-.72*bell(.5*dr+1.75)+.63*bell(.72*dr+4.8));
   crest+=fade*k*mix(vec2(1.13,.18),vec2(.29,1.28),wide);
  }
  vec4 ink=texture2D(groove,coords(p));
  float cut=ink.r;
  vec2 to=p-press.xy;
  float head=exp(-dot(to,to)/mix(7.,24.,press.w))*press.z;
  float depth=(1.56*cut-.62*bell((cut-.27)*7.))*(.4+.6*force);
  float dome=(.24+.76*ruin)*(.095*pow(max(0.,range-12.),1.54));
  float h=-1.85+(.49+.51*outer)*ridge*(.064+.936*force)-depth;
  h+=bulge.x*3.83-bulge.y*.52;
  h+=min(5.3,lift)*(.11+.89*outer);
  // Displace the surface itself by the same packed lens field used by
  // the fragment shader, leaving the cut channels unbroken.
  vec2 dropUV=g/34.8;
  float lens=mix(texture2D(bead,dropUV+vec2(.117,.020)*age).b,
                 texture2D(bead,dropUV-vec2(.124,.025)*age).b,
                 smoothstep(-2.8,2.8,transverse));
  h+=(lens-.55)*.16*(1.-cut)*force;
  float bevel=min(29.,dome*ruin);
  h-=bevel;
  h+=(.53+1.4*force)*head+.84*beat*ix;
  float halfPeel=sin(3.14159*tear)*exp(-.046*seam);
  h+=halfPeel*(6.+2.*cos(.4*p.y));
  h-=43.*(1.-entry)+tear*13.;
  // Perspective compensation keeps grooves beneath the hand while the
  // dome bows away. The two lips then slide and roll independently.
  float scale=1.+bevel/72.;
  world=vec3(xx*scale+halfGap(p.y)*signX,h,p.y*scale+signX*tear*4.);
  wash=vec3(crest,head);
  flowData=vec3(transverse,ridge,outer);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`;

 const fragment=common+`
 vec3 hashT(vec2 p){
  vec3 x=fract(p.xyx*vec3(.1031,.103,.0973));
  x+=dot(x,x.yzx+33.33);return fract((x.xxy+x.yzz)*x.zyx);
 }
 float sparks(vec2 p){
  vec2 i=floor(p);vec3 h=hashT(i);
  vec2 d=abs(fract(p)-.16-.68*h.xy);
  float r=dot(d,d);
  float l=exp(-370.*r)+.32*exp(-37.*r);
  l+=.37*exp(-min(d.x,d.y)*72.-max(d.x,d.y)*8.);
  return l*smoothstep(.51,.91,h.z)*(.76+.23*sin(11.*h.x+age*3.1));
 }
 vec3 hueEgg(vec4 sphere,vec3 vEye,vec3 N,float glow,float cyan){
  vec2 d=(sphere.xy-.502)*2.02;
  float z=sphere.b;
  vec3 n=normalize(vec3(d.x,max(.035,z),d.y)+N*.24);
  vec3 ref=reflect(-vEye,n);
  float light=dot(n,vec3(-.48,.76,-.43));
  float facing=max(.001,dot(n,vEye));
  float rim=pow(1.-min(1.,facing),2.7);
  vec2 pupil=d+.22*vEye.xz-.19*N.xz+.12*vec2(sin(21.*sphere.a),cos(13.*sphere.a));
  float oil=exp(-5.5*dot(pupil,pupil));
  float seed=1.-smoothstep(.15,.23,length(pupil));
  vec3 rich=mix(vec3(.53,.031,.012),vec3(1.,.39,.024),smoothstep(.13,1.,sphere.a));
  vec3 col=rich*(.51+.32*light+.18*glow+.18*z);
  col+=vec3(.21,.134,.004)*oil+vec3(.12,.101,.025)*seed;
  col+=vec3(.27,.117,.047)*bell((z-.34)*7.)*(.46+.54*light);
  col+=vec3(.76,.33,.082)*rim;
  // A broad softbox, its sharp edge, and a second cyan reflected strip.
  float panel=dot(ref,normalize(vec3(-.61,.56,-.52)));
  float glare=smoothstep(.895,.989,panel)+.46*pow(max(.0,panel),89.);
  float bar=bell((ref.x+.34*ref.z-.52)*12.)*smoothstep(-.12,.61,ref.y);
  col+=vec3(.3,.71,.88)*bar*(.11+.76*cyan);
  col+=vec3(1.,.95,.74)*glare*(.21+.53*z);
  col+=vec3(.96,.55,.16)*max(.0,-light)*(.44+.51*z);
  return col;
 }
 // The avenue has just sunk. Its sunset and a few broken rows of windows
 // remain reflected at the far end of the pool, between capillary ripples.
 vec3 stillPool(vec2 p,vec3 N,vec3 below,float glimmer){
   vec2 v=p-vessel.xy;
   float trail=smoothstep(3.,14.,v.y);
   float behind=max(0.,v.y-6.);
   float curve=1.85*sin(.156*behind-age*1.23)*smoothstep(1.,26.,behind);
   float wakeX=v.x-curve-vessel.z*behind*.018;
   float distanceSide=abs(wakeX)-7.8-.32*behind;
   float weave=sin(.49*p.x+age+.37*sin(.36*p.y))+.35*sin(.92*p.x-.51*age+.77*p.y);
   float rings=sin(.94*p.y+weave*.79-1.41*age);
   vec2 q=p+vec2(.32*weave+.38*glimmer,.26*weave+.39*rings)+N.xz*3.4;
   float sx=q.x+18.,sy=q.y+19.;
   float dusk=exp(-.00131*sx*sx-.00241*sy*sy);
   float path=bell(.15*(sx+.56*weave))*(.66+.22*glimmer+.11*rings);
   float daylight=smoothstep(-22.,33.,q.y);
   vec3 c=mix(vec3(.135,.154,.282),vec3(.019,.226,.282),daylight);
   c+=vec3(.353,.121,.115)*dusk+vec3(.373,.181,.085)*path;
   c+=vec3(.38,.36,.22)*(1.-smoothstep(3.65,4.53,length(vec2(sx,sy))));
   c+=vec3(.11,.085,.058)*pow(max(0.,.49+.49*rings),5.)*(.37+.53*dusk);
   // Buildings and columns of light are inverted with respect to the city view.
   float key=floor((q.x+.24*weave)/4.);
   vec3 blocks=hashT(vec2(key,3.));
   float reach=-27.8+blocks.x*11.-dusk*3.4;
   float shadow=1.-smoothstep(reach-.5,reach+1.3,q.y);
   float panes=hashT(floor(vec2(q.x*1.38,q.y*.69))).y;
   float slat=bell(6.*(fract(q.x*1.38)-.5));
   vec3 gleam=mix(vec3(.12,.74,.88),vec3(1.,.526,.131),blocks.z);
   c=mix(c,vec3(.045,.046,.143)+.53*gleam*slat*smoothstep(.42,.96,panes),shadow*.54);
   c+=gleam*bell(3.4*(fract(q.x/4.)-.29))*exp(-abs(q.y-reach)*.13)*blocks.y*.42;
   c+=.17*below;
   float bank=length(v);
   float echo=bell((bank-13.8-.39*weave)*1.9)+.49*bell((bank-15.2-.39*weave)*2.4);
   float crest=distanceSide-.39*weave;
   float stream=bell(3.74*crest)+.52*bell(3.61*(crest-1.21))+.2*bell(1.69*(crest-2.5));
   float streak=bell(3.2*wakeX)+.31*bell(wakeX*.61);
   float glint=.56+.26*sin(v.y*1.87-age*5.)+.18*rings;
   c+=vec3(.37,.83,.99)*(.28*echo+trail*stream*glint);
   c+=vec3(1.,.685,.268)*trail*streak*(.68+.29*rings);
   return c*(.85+.15*smoothstep(5.,17.,bank));
 }
 void main(){
  vec2 p=chart;vec3 eye=normalize(cameraPosition-world);
  vec3 N=normalize(cross(dFdx(world),dFdy(world)));
  if(N.y<0.)N=-N;
  float regime=smoothstep(-2.8,2.8,flowData.x);
  float flick=sin(eddy.x*.55+eddy.y*1.55+age*2.2);
  float rip=sin(.53*eddy.y-.31*eddy.x-age*1.37)+.57*flick;
  vec2 uv=eddy/34.8;
  vec2 front=uv+vec2(age*.117,.020*age);
  vec2 back=uv-vec2(age*.124,.025*age);
  vec4 a=texture2D(bead,front),b=texture2D(bead,back);
  float w=smoothstep(-.12,.12,regime-.5+.27*(b.b-a.b)+.12*rip);
  vec4 roe=mix(a,b,w);
  vec4 deep=texture2D(bead,uv*1.52+vec2(.037*age+N.x*.026,.024*age+N.z*.02));
  vec4 ink=texture2D(groove,coords(p));
  float hue=clamp(.45+.28*flowData.y+.16*rip,0.,1.);
  float fres=pow(1.-clamp(dot(eye,N),.0,1.),2.);
  float wakeGold=clamp(wash.x+.04*rip,0.,1.5),wakeBlue=clamp(wash.y-.04*rip,0.,1.5);
  vec3 abyss=mix(vec3(.13,.006,.027),vec3(.46,.06,.024),deep.b);
  abyss+=vec3(.02,.104,.137)*(1.-hue);
  abyss+=vec3(.22,.076,.028)*smoothstep(.81,.99,deep.b);
  vec3 amber=hueEgg(roe,eye,N,hue,wakeBlue+.28);
  vec3 col=mix(abyss,amber,smoothstep(.028,.32,roe.b));
  // A transparent layer of liquid gathers in waves across the pearls.
  vec3 mirror=reflect(-eye,N);
  float sheen=pow(max(.0,dot(mirror,normalize(vec3(.42,.68,.60)))),12.);
  float white=pow(max(.0,dot(mirror,normalize(vec3(-.33,.91,-.29)))),32.);
  col*=.41+.45*hue+.2*max(.0,N.y);
  col+=vec3(.135,.078,.035)*(fres+white)+vec3(.094,.18,.25)*sheen;
  float river=bell((flowData.x+.65*rip)*.49);
  float caustic=bell(flick*3.1+rip);
  float lustre=clamp(.4+.3*roe.a+.28*roe.b+.12*rip,0.,1.);
  float foam=pow(clamp(deep.b*.53+roe.b*.42+.24*rip,.0,1.),3.);
  vec3 gold=vec3(1.,.62,.095),aqua=vec3(.039,.868,1.);
  float blue=clamp(wakeBlue+.28*river+.23*fres,0.,1.);
  col=mix(col,col*vec3(.07,.66,.78)+vec3(.017,.14,.22),blue*.89);
  col+=aqua*(.73*blue*lustre+.27*sheen*blue+.19*river*caustic);
  col+=gold*wakeGold*(.24+.71*lustre);
  col+=vec3(1.,.968,.88)*(foam*.81+caustic*.18)*max(wakeBlue,wakeGold);
  // Fine lines of reflected light travel in opposite directions.
  float thread=clamp(.5+.5*sin(flowData.x*3.3+age*2.04+.41*rip),0.,1.);
  float rush=bell((flowData.x+.46*rip)*.32);
  col*=.65+.35*flowData.z;
  col=mix(col,col*vec3(.24,.51,.77),.51*rush);
  col+=vec3(.035,.58,.71)*pow(thread,11.)*rush*(.48+.42*deep.b);
  col+=vec3(.11,.58,.77)*blue*pow(max(0.,1.-abs(flick)),8.);
  if(ruin<.725){
    vec3 lake=stillPool(p,N,clamp(col,0.,1.),rip*.59);
    vec3 foamTint=mix(aqua,gold,smoothstep(-.14,.14,wakeGold-wakeBlue));
    lake+=foamTint*.74*max(wakeBlue,wakeGold);
    col=mix(lake,col,waterT());
  }
  float coating=min(1.,polish.x);
  col=mix(col,col*vec3(.28,.55,.89)+vec3(.028,.08,.19),coating);
  col+=vec3(.23,.56,.92)*bulge.y*.59;
  col+=vec3(.43,.82,.94)*polish.y*.84+vec3(.93,.88,.704)*polish.z;
  // The latest three brush paths retain heat. Their edges harden into
  // cool, refracting glass with a narrow view down to a field of stars.
  float f=ink.r;
  float recent=1.-smoothstep(2.1,2.9,strokeNo-ink.g*255.);
  float heavy=ink.b;
  float flow=age*3.4+ink.a*20.;
  float fringe=bell((f-.20)*9.);
  float rim=bell((f-.425)*18.)+.63*bell((f-.62)*36.);
  vec3 halo=mix(vec3(.195,.72,.89),mix(vec3(1.,.63,.086),vec3(.75,.99,1.0),heavy),recent);
  vec3 glass=mix(vec3(.031,.039,.127),vec3(.087,.184,.23),hue);
  glass+=vec3(.042,.051,.089)*deep.b+.21*halo*(.72+.27*sin(flow))*(1.-f);
  vec2 starsAt=(p+.86*eye.xz+.22*N.xz)*.56;
  float stars=sparks(starsAt)+.57*sparks(starsAt*1.84+.274);
  vec3 flashStars=vec3(.79,.88,1.)*stars*(.6+ruin)*smoothstep(.22,.67,ruin);
  glass+=flashStars+.14*vec3(.13,.12,.76)*caustic;
  col+=coating*flashStars;
  glass+=halo*(.25+.35*recent)*bell((f-.99)*25.)*(1.-heavy);
  glass+=vec3(.057,.14,.21)*(1.-recent)*deep.b;
  col=mix(col,glass,smoothstep(.18,.52,f)*(.68+.29*recent));
  col+=halo*(fringe*(.13+recent*.39)+rim*(.19+.48*recent));
  col+=halo*rim*pow(.5+.5*cos(flow),9.)*.46;
  col+=vec3(1.,.89,.64)*(wash.z*.44+beat*.063);
  float rift=smoothstep(.01,.12,tear);
  float melt=exp(-seam*.46)*rift;
  col=mix(col,col*vec3(.86,.65,.65)+vec3(.31,.17,.04),ruin*.12);
  col+=melt*mix(aqua,gold,step(.0,side))*(1.35+.74*foam);
  col+=melt*.74*vec3(1.,.96,.86)*smoothstep(.72,.99,roe.b);
  float shell=smoothstep(22.,59.,length(p));
  col*=1.-(.19+.45*ruin)*shell;
  col+=ruin*shell*(.034+.38*fres)*aqua;
  // Compress the bright shoulder before the shared bloom pass.
  vec3 high=max(col-.63,vec3(0.));
  col=min(col,vec3(.63))+high/(1.+2.48*high);
  gl_FragColor=vec4(col,smoothstep(.0,.45,entry));
 }`;
 // Two indexed halves share one draw. The split follows a curved fault in
 // the undeformed chart so scratches remain registered as the shell opens.
 function makeOcean(){
  const nx=135,nz=168,rows=nz+1,cols=nx+1;
  const xyz=new Float32Array(2*rows*cols*3),tri=[];
  let m=0;
  for(const side of [-1,1]){
   for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    const i=m/3;
    xyz[m++]=side*x*101/nx;xyz[m++]=side;xyz[m++]=(z/nz-.5)*121;
    if(x<nx&&z<nz)tri.push(i,i+1,i+cols,i+cols,i+1,i+cols+1)
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(tri);
  const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:U,side:T.DoubleSide,transparent:true,depthWrite:true});
  mat.forceSinglePass=true;
  const m0=new T.Mesh(g,mat);m0.frustumCulled=false;m0.renderOrder=-39;m0.raycast=()=>{};
  root.add(m0)
 }
 makeOcean();

 // One batch of gravity-driven drops, foam and meteors. Each camera-
 // facing quad has its own projected direction and an analytic wet lens.
 const maxDrops=1152,drops=Array.from({length:maxDrops},()=>({life:0}));
 const g=new T.BufferGeometry(),faces=[];
 const attr=(name,n)=>{
  const a=new T.Float32BufferAttribute(new Float32Array(n*4*maxDrops),n);
  g.setAttribute(name,a);return a
 };
 const center=attr('position',3),grain=attr('grain',4),shape=attr('form',4);
 for(let i=0;i<maxDrops;i++){
  const k=i*4;faces.push(k,k+1,k+2,k+2,k+1,k+3)
 }
 g.setIndex(faces);
 const sprayMat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:`
   attribute vec4 grain,form;
   varying vec2 st;
   varying vec2 kind;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    vec2 x=form.xy;
    p.xy+=vec2(-x.y,x.x)*grain.z+form.zw*grain.w;
    st=grain.zw;kind=grain.xy;
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`
   varying vec2 st;
   varying vec2 kind;
   void main(){
    vec2 s=st*1.68;float r=dot(s,s);
    float z=sqrt(max(0.,1.-r));
    float rim=pow(1.-z,2.);
    float shine=exp(-17.*dot(s+vec2(.26,-.35),s+vec2(.26,-.35)));
    vec3 honey=vec3(1.,.57,.035),ice=vec3(.085,.86,1.);
    vec3 color=kind.x<.5?honey:kind.x<1.5?ice:kind.x<2.5?vec3(.96,.19,.027):vec3(.86,.93,1.);
    vec3 wet=color*(.74+.33*z+.44*rim)+vec3(.94,.89,.72)*(1.19*shine+.36*rim);
    float aura=.41*exp(-.94*r),a=1.-smoothstep(.76,1.,r);
    float star=exp(-abs(s.x)*24.-abs(s.y)*1.68)+exp(-abs(s.y)*24.-abs(s.x)*2.);
    if(kind.x>2.5){
     a=clamp(1.28*star+exp(-5.1*r),.0,1.);
     wet=vec3(1.,.93,.68)+ice*.7*a;
    }
    gl_FragColor=vec4(wet,kind.y*max(a,aura));
   }`
 });
 const dropsMesh=new T.Mesh(g,sprayMat);
 dropsMesh.frustumCulled=false;dropsMesh.renderOrder=3;dropsMesh.raycast=()=>{};root.add(dropsMesh);
 let head=0,simulationTime=0,level=0,slow=1,weather=0,carry=0;
 const energyAt=()=>.26+.7*ramp(.04,.86,level);
 function spray(x,y,z,dx,dy,dz,size,kind,duration,gravity=178){
  const a=drops[head++%maxDrops];
  a.x=x;a.y=y;a.z=z;a.dx=dx;a.dy=dy;a.dz=dz;a.size=size;a.kind=kind;
  a.g=gravity;a.life=a.span=duration;a.bounced=false
 }
 function flight(dt,ocean,stars){
  let n=0;
  const e=camera.matrixWorld.elements;
  for(let i=0;i<maxDrops;i++){
   const a=drops[i];
   if(a.life<=0)continue;
   a.life-=dt;
   a.x+=a.dx*dt;a.z+=a.dz*dt;a.y+=(a.dy-.5*a.g*dt)*dt;a.dy-=a.g*dt;
   const sea=seaLevel(a.x,a.z);
   if(a.y<sea&&a.dy<0&&stars<.04){
    if(a.bounced||a.size<.37||a.kind>2){a.life=0;continue}
    a.dy=-a.dy*.32;a.y=sea+.02;a.dx*=.68;a.dz*=.68;
    a.bounced=true;a.size*=.56;a.life=min(a.life,.32)
   }
   if(a.life<=0||a.y< -35)continue;
   const vx=e[0]*a.dx+e[1]*a.dy+e[2]*a.dz;
   const vy=e[4]*a.dx+e[5]*a.dy+e[6]*a.dz;
   const len=sqrt(vx*vx+vy*vy+.001);
   const alpha=ramp(0,.12,a.life)*ramp(0,.28,ocean)*ramp(1,.72,stars)*.89;
   const size=a.size*(a.kind===3?1.04+.24*sin(a.life*34):1)*min(1,a.life*8);
   const stretch=size*(1+min(a.kind===3?3.7:1.16,len*.016));
   const x=vx/len,y=vy/len;
   for(let j=0;j<4;j++){
    center.setXYZ(n,a.x,a.y,a.z);grain.setXYZW(n,a.kind,alpha,j&1?1:-1,j>1?1:-1);
    shape.setXYZW(n,x*size,y*size,-x*stretch,-y*stretch);n++
   }
  }
  dropsMesh.visible=n>0;
  if(n){g.setDrawRange(0,n/4*6);center.needsUpdate=grain.needsUpdate=shape.needsUpdate=true}
 }
 const jets=Array.from({length:5},()=>({age:5}));
 let jetIndex=0,waveIndex=0;
 function surge(x,z,heavy,power,bearing){
  const i=waveIndex++%records.length;
  const energy=energyAt();
  records[i].set(x,z,0,(heavy?1:-1)*(.5+.76*power)*slow*energy);
  headings[i].set(cos(bearing),sin(bearing));
  const jet=jets[jetIndex++%jets.length];
  Object.assign(jet,{age:0,x,z,power,bearing,heavy,budget:0,energy});
  const n=(heavy?147:87)*slow*energy*energy;
  for(let i=0;i<n;i++){
   const a=bearing+(random()-.5)*(heavy?4.68:tau);
   const speed=(heavy?22:7)+random()*(heavy?23:17),lift=13+random()*(heavy?37:59);
   const color=i%9===0?3:i%6===0?2:heavy?1:0;
   spray(x,-.5,z,cos(a)*speed*energy,lift*energy,sin(a)*speed*energy,(random()**2*.64+.104)*energy,color,.99)
  }
 }
 function sprayJets(dt){
  for(const j of jets){
   if(j.age>=1.22)continue;
   j.age+=dt;
   const u=j.age/(j.heavy?.79:1.22),energy=max(0,1-u*u);
   j.budget+=dt*slow*energy*j.energy*j.energy*(j.heavy?273:151);
   while(j.budget>1){
    j.budget--;
    const a=j.bearing+(j.heavy?(random()-.5)*4.38:u*15.8+(random()-.5)*.5);
    const r=j.heavy?2+j.age*27*j.energy:1.65*energy;
    const h=(j.heavy?3.3*energy:1.6)*j.energy;
    const x=j.x+cos(a)*r,z=j.z+sin(a)*r;
    const vx=(j.heavy?25:11)*(1+random()*.42)*j.energy;
    const speedY=(j.heavy?29:61)*(1+random()*.16)*energy*(.82+.21*j.power)*j.energy;
    spray(x,seaLevel(x,z)+h,z,cos(a)*vx,speedY,sin(a)*vx,.21+random()*.48,random()<.15?3:j.heavy?1:0,1)
   }
  }
 }
 // A jet is sampled at different ages along its length. For a rotating
 // nozzle each section preserves its launch bearing and falls under the
 // same gravity as the loose beads. A heavy hit instead rolls into foam.
 const bands=7,segments=96,nVert=jets.length*bands*2*(segments+1);
 const laceGeometry=new T.BufferGeometry(),facesJet=[];
 const jetPos=new T.Float32BufferAttribute(new Float32Array(nVert*3),3);
 const jetUv=new T.Float32BufferAttribute(new Float32Array(nVert*4),4);
 laceGeometry.setAttribute('position',jetPos);laceGeometry.setAttribute('liquid',jetUv);
 for(let n=0;n<jets.length*bands;n++)for(let i=0;i<segments;i++){
  const k=(n*(segments+1)+i)*2;
  facesJet.push(k,k+1,k+2,k+2,k+1,k+3)
 }
 laceGeometry.setIndex(facesJet);
 const jetMat=new T.ShaderMaterial({
  uniforms:{clockT:U.age},side:T.DoubleSide,transparent:true,depthWrite:false,
  vertexShader:`attribute vec4 liquid;
   varying vec4 filament;
   void main(){
    filament=liquid;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec4 filament;uniform float clockT;
   void main(){
    float lane=filament.x,across=filament.y,white=filament.z;
    float wave=5.*lane-8.*clockT;
    float rib=sin(lane*80.+4.*sin(wave));
    float width=abs(across+.07*rib);
    float lip=exp(-143.*pow(abs(across-.39-.11*rib),2.));
    float wire=.36+.64*pow(.5+.5*cos(lane*127.+wave),3.);
    float hot=exp(-38.*width*width);
    vec3 honey=vec3(1.,.44,.036),ice=vec3(.034,.88,1.);
    vec3 base=mix(honey,ice,white);
    vec3 color=base*(.61+.18*rib+.29*wire);
    color+=vec3(1.,.97,.83)*(lip+.72*hot+.57*white*wire);
    color+=vec3(1.,.98,.76)*wire*exp(-84.*pow(abs(across+.77),2.));
    gl_FragColor=vec4(color,filament.w*(1.-smoothstep(.54,1.,width))*(.69+.3*wire));
   }`
 });
 jetMat.forceSinglePass=true;
 const spouts=new T.Mesh(laceGeometry,jetMat);
 spouts.visible=false;spouts.frustumCulled=false;spouts.raycast=()=>{};
 spouts.renderOrder=2;root.add(spouts);
 function fountain(stars){
  let cursor=0;
  const fade=slow*ramp(.46,.06,stars);
  if(fade>.01)for(const j of jets){
   const age=j.age;
   if(age<=0||age>=1.22)continue;
   for(let k=0;k<bands;k++){
    const heavy=j.heavy;
    if(heavy&&k>3)break;
    const lead=age-k*.041;
    if(lead<=0)break;
    const intensity=ramp(.0,.086,lead)*ramp(1.2,.63,age)*fade*j.energy*.87;
    const height=(51+11*cos(k*1.8)+7*j.power)*j.energy;
    const travel=(22+6*sin(k*1.46))*j.energy;
    for(let i=0;i<=segments;i++){
     const f=i/segments,bell=sin(f*PI);
     let x,z,y,alpha,width,theta;
     if(heavy){
      theta=j.bearing+(f-.5)*4.94+.14*sin(f*9.-age*2.7);
      const ripple=sin(theta*13.4-4.*age)+.41*cos(theta*29.-age*12.);
      const r=1.7+(lead*27.+.59*ripple+3.*bell)*j.energy;
      x=j.x+r*cos(theta);z=j.z+r*sin(theta);
      y=seaLevel(x,z)+(4.2+.81*ripple)*smooth(lead*7.1)*(1.-.13*k)*j.energy;
      width=(1.16+.39*ripple)*(.73+.27*bell)*(k===0?1.39:.73);
      alpha=intensity*pow(max(0,bell),.38)*(k===0?1:.84-.13*k)
     }else{
      const flightTime=f*min(lead,2*height/178);
      const launch=lead-flightTime;
      const a=j.bearing+k*tau/bands+launch*6.83;
      const range=flightTime*travel;
      x=j.x+cos(a)*range;z=j.z+sin(a)*range;
      y=seaLevel(x,z)+height*flightTime-89*flightTime*flightTime;
      theta=a+PI*.5-Math.atan(6.83*flightTime);
      width=(.89-.61*f)*(.86+.25*sin(31*launch+k));
      alpha=intensity*ramp(1,.79,f)*ramp(.86,.41,launch)
     }
     for(const side of [-1,1]){
      jetPos.setXYZ(cursor,x+cos(theta)*side*width,y+.12*side,z+sin(theta)*side*width);
      jetUv.setXYZW(cursor,f+k*.17,side,heavy?1:0,alpha);cursor++
     }
    }
   }
  }
  spouts.visible=cursor>0;
  if(cursor>0){
   laceGeometry.setDrawRange(0,cursor*3*segments/(segments+1));
   jetPos.needsUpdate=jetUv.needsUpdate=true
  }
 }
 // The chart stores a radial cross-section, stroke sequence, weight and
 // along-stroke phase. It costs the same to draw after a thousand gestures.
 let serial=0,length=0,last=null,heading=0,dirty=false;
 // Swells arriving against a brush compress into a lens. With the flow
 // the same motion carries a slim crest farther along its original bearing.
 function meet(x,z,dx,dz,d,heavy){
   if(d<.06||level<.132)return;
   const lane=4.7*sin(.12*x+simulationTime*.46)+2.8*cos(.21*x-simulationTime*.73);
   const slope=.564*cos(.12*x+simulationTime*.46)-.588*sin(.21*x-simulationTime*.73);
   const flow=(z>lane?1:-1)*(dx+dz*slope)/(d*sqrt(1+slope*slope));
   const k=(clamp(Math.floor((z+40)*s),0,Hm-1)*Wm+clamp(Math.floor((x+64)*s),0,Wm-1))*4;
   const crossing=map[k]>71&&map[k+1]!==serial;
   let compression=max(0,-flow);
   if(crossing)compression=max(.93,compression);
   for(const w of records){
     if(w.z>1.45)continue;
     const wx=x-w.x,wz=z-w.y,r=Math.hypot(wx,wz);
     if(r<.2)continue;
     const front=.8+w.z*(w.w>=0?28:20);
     if(abs(r-front)<2.2)compression=max(compression,-(wx*dx+wz*dz)/(r*d));
   }
   const power=ramp(.132,.65,level)*(.59+.41*compression);
   if(compression>.38){
     if(lenses.some(l=>l.z<1.91&&Math.hypot(l.x-x,l.y-z)<9.8))return;
     const target=lenses[nextLens++%lenses.length];
     target.set(x,z,0,power*(heavy?1.08:.92));
   }else if(flow>.45&&length>1.6){
     const previous=records[(waveIndex+records.length-1)%records.length];
     if(previous.z<.21)return;
     const i=waveIndex++%records.length;
     records[i].set(x+1.2*dx/d,z+1.2*dz/d,0,(heavy?.55:.32)*power);
     headings[i].set(dx/d,dz/d);
   }
 }
 function trace(x,z,heavy,power){
  if(!last){
   if(++serial>250){
    for(let i=1;i<map.length;i+=4)map[i]=max(0,map[i]-247);
    serial=4
   }
   U.strokeNo.value=serial;length=0;
   heading=Math.atan2(z,x);
   last={x,z}
  }
  const dx=x-last.x,dz=z-last.z;
  const d=Math.hypot(dx,dz),steps=max(1,Math.ceil(d*2.6));
  meet(x,z,dx,dz,d,heavy);
  if(d>.12)heading=Math.atan2(dz,dx);
  const width=(heavy?3.64:1.59)*(.88+.22*power)*s;
  for(let n=1;n<=steps;n++){
   const a=n/steps;
   const px=(mix(last.x,x,a)+64)*s-.5,py=(mix(last.z,z,a)+40)*s-.5;
   for(let j=max(0,Math.floor(py-width));j<=min(Hm-1,py+width);j++){
    for(let i=max(0,Math.floor(px-width));i<=min(Wm-1,px+width);i++){
     const r=(i-px)**2+(j-py)**2;
     if(r>width*width)continue;
     const k=(j*Wm+i)*4;
     const h=Math.round(255*(1-sqrt(r)/width));
     if(h<map[k]&&map[k+1]===serial||h<map[k]*.79)continue;
     map[k]=h;map[k+1]=serial;map[k+2]=heavy?255:0;map[k+3]=((length+d*a)*6)%256
    }
   }
  }
  length+=d;last.x=x;last.z=z;dirty=true
 }
 function seaLevel(x,z){
  return -1.43
 }
 function stroke(p,heavy=false,power=.5){
  if(!p||!Number.isFinite(p.x+p.z))return;
  const x=clamp(p.x,-63,63),z=clamp(p.z,-39,39);
  trace(x,z,heavy,clamp(power));
  const energy=energyAt();
  for(let i=0;i<(heavy?9:5)*slow*energy;i++){
   const a=heading+(i%2?1:-1)*(1.24+random()*1.8);
   const speed=5+random()*18;
   spray(x,seaLevel(x,z)+1.13,z,cos(a)*speed*energy,(12+random()*24)*energy,sin(a)*speed*energy,(.12+random()*.41)*energy,i%6?heavy?1:0:3,.67)
  }
 }
 function release(p,heavy=false,power=.75){
  if(!p||!Number.isFinite(p.x+p.z)){last=null;return}
  const x=clamp(p.x,-63,63),z=clamp(p.z,-39,39);
  trace(x,z,heavy,clamp(power));surge(x,z,heavy,clamp(power),heading);
  last=null
 }

 // Waves keep colliding without a pointer. A pair of opposed streams
 // throws a fountain alternately above and below the breakfast.
 let foam=0,shards=0;
 function update({time=0,dt=0,ocean=0,stars=0,damage=0,tip=null,held=false,heavy=false,pulse=0,calm=false}){
  root.visible=ocean>=.01&&stars<.999;
  if(!root.visible)return;
  level=clamp(damage);slow=calm?.42:1;weather=ramp(.063,.74,level);
  const d=clamp(dt,0,.075)*slow;
  const cycle=3.48,before=simulationTime;
  simulationTime+=d*(.34+.74*weather);
  const t=simulationTime,stage=Math.floor(t/cycle),u=t/cycle-stage;
  const phase=.5*(1-cos(PI*u)),z=12.9*cos(PI*t/cycle);
  const sweep=sin(u*PI);
  const x=61-60*phase;
  const ripple=sin(t*2.3)*3.74;
  U.current.value.set(-x,z+ripple*sweep+4.4*sweep,x,z-ripple*sweep-4.4*sweep);
  U.age.value=t;U.phase.value=u;
  U.entry.value=clamp(ocean);U.tear.value=ramp(.01,.95,stars);
  U.ruin.value=level;U.beat.value=clamp(pulse)*energyAt();
  const center=typeof plate!=='undefined'?plate.position:null;
  const px=center?.x||0,pz=center?.z||0;
  const hull=U.vessel.value;
  const yaw=clamp((px-hull.x)/max(.001,dt),-6.,6.);
  carry+=(yaw-carry)*(1-exp(-d*2.3));
  hull.set(px,pz,carry,0);
  U.press.value.set(tip?.x||0,tip?.z||0,held&&tip?1:0,heavy?1:0);
  for(const r of records)r.z+=d;
  for(const a of lenses)a.z+=d;
  if(dirty){surfaceMap.needsUpdate=true;dirty=false}
  if(stars<.08){
   if(stage>Math.floor(before/cycle)&&ocean>.4&&level>.31)surge(0,z,stage%2===0,.86,stage%2===0?-1.56:1.55);
   foam+=d*(86+58*level+97*phase)*weather;
   while(foam>=1){
    foam--;
    const side=random()<.5?1:-1;
    const X=side*x+(random()-.5)*5,Z=z-side*(ripple+4.4)*sweep+(random()-.5)*4.8;
    spray(X,seaLevel(X,Z)+1.1,Z,-side*(8+random()*15),8+random()*18,random()*15-7,.18+.38*random(),side>0?1:0,.55)
   }
   if(tip&&held&&level>.11){
    const a=t*12.4;
    spray(tip.x,0,tip.z,cos(a)*13,(35+5*sin(t*7))*energyAt(),sin(a)*13,.46*energyAt(),heavy?1:0,.6)
   }
  }
  if(stars>.01){
   const f=U.tear.value;
   shards+=clamp(dt,0,.075)*slow*(555+350*level)*ramp(1,.57,f);
   while(shards>=1){
    shards--;
    const side=random()<.5?1:-1,Z=(random()-.5)*77;
    const fault=sin(.29*Z)*1.84+.73*sin(.87*Z)+.35*sin(1.64*Z);
    const X=fault+side*f*(78+sin(.112*Z)*5+ramp(.2,.82,f)*21);
    spray(X,4-10*f,Z+side*f*4,-side*(6+random()*29),3+random()*23,-9+random()*30,.18+random()*.89,random()<.76?3:side>0?0:1,1.8,44)
   }
  }
  sprayJets(d);fountain(stars);flight(d,ocean,stars)
 }
 function reset(){
  head=waveIndex=jetIndex=nextLens=0;seed=1971943;
  weather=carry=0;U.vessel.value.set(0,-2,0,0);
  last=null;serial=length=heading=simulationTime=foam=shards=level=0;
  root.visible=dropsMesh.visible=spouts.visible=false;
  map.fill(0);dirty=true;U.strokeNo.value=0;
  for(const r of records)r.set(0,0,40,0);
  for(const a of lenses)a.set(0,0,40,0);
  for(const a of drops)a.life=0;
  for(const j of jets)j.age=5
 }
 reset();
 return {reset,update,stroke,release}
})();

// The entire gravity well lives in a camera-aligned plane. The depth of each
// orb changes with its orbit; its projected collision radius stays exact.
const Gravity=(()=>{
 const unit=56,N=256,sq=x=>x*x;
 const arena=group(scene),skyQuad=new T.PlaneGeometry(2,2);
 const finger=v(),fling=v(),releasePoint=v(),well={u:.5,v:.5,mass:0,alpha:0,kick:0};
 let rx=44,ry=24,held=false,active=false,calm=false,hand=0,spin=0,fade=0;
 let now=0,lastBurst=-4,flash=0,pressure=0,depth=0,preview=[],events=[];
 // Dormant models are never candidates for gravity, collisions or aim.
 // Unlocks are measured in permanent enamel loss, never elapsed time.
 const bodies=[],list=[],faultLevels=[0,.036,.103,.187,.286,.394,.502,.628,.758];
 const lastStroke=v(),wakeVelocity=v(),firstImpact=v();
 let hasStroke=false,openingTwist=0,hasImpact=false,energy=0;
 const pilot=e=>e.id===0?1-ramp(.035,.25,pressure):0;
 function axes(){
   rx=max(5.7,unit*.448*W/H);ry=unit*.433;
 }
 function sampleOcean(pointer,dt,twist){
   openingTwist=twist;
   if(!pointer||!Number.isFinite(pointer.x)||!Number.isFinite(pointer.y))return;
   const x=(pointer.x-W*.5)*unit/H,y=(.5-pointer.y/H)*unit;
   if(hasStroke&&dt>.00001){
     const vx=x-lastStroke.x,vy=y-lastStroke.y;
     if(vx*vx+vy*vy>.00001){
       wakeVelocity.lerp(v(vx/dt,vy/dt).clampLength(0,43),1-exp(-dt*39));
     }else wakeVelocity.multiplyScalar(exp(-dt*3.75))
   }
   lastStroke.set(x,y,0);hasStroke=true
 }
 arena.visible=false;
 function world(p,z=64){
   const size=2*z*Math.tan(camera.fov*PI/360)/unit;
   return v(p.x*size,p.y*size,-z).applyMatrix4(camera.matrixWorld)
 }
 // Each sample of the metal lip carries displacement, velocity, temperature
 // and permanent loss of enamel. Only a player-launched comet can leave a fault.
 const bend=new Float32Array(N),momentum=new Float32Array(N),heat=new Float32Array(N);
 const cracks=new Float32Array(N),sight=new Float32Array(N),pixels=new Uint8Array(4*N);
 const enamel=new T.DataTexture(pixels,N,1);
 enamel.wrapS=T.RepeatWrapping;enamel.minFilter=enamel.magFilter=1006;
 enamel.generateMipmaps=false;
 const frame=new T.WebGLRenderTarget(1280,720,{depthBuffer:true});
 const rimVars={home:{value:frame.texture},faults:{value:enamel},ratios:{value:new T.Vector2()},
    hole:{value:0},clock:{value:0},homeBlend:{value:0},alpha:{value:0},
    focusPoint:{value:new T.Vector2()},ratio:{value:1},hasHand:{value:0}};
 const shell=mesh(skyQuad,new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:rimVars,
   vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,.996,1.);}`,
   fragmentShader:`
    varying vec2 uv0;
    uniform sampler2D home,faults;
    uniform float clock,hole,homeBlend,alpha,ratio,hasHand;
    uniform vec2 ratios,focusPoint;
    float beam(float x,float k){return exp(-abs(x)*k);}
    float band(float r,float a,float b){return smoothstep(a-.002,a,r)*(1.-smoothstep(b,b+.002,r));}
    void main(){
      vec2 p=(uv0-.5)/ratios;
      float theta=atan(p.y,p.x+.000001);
      vec4 wave=texture2D(faults,vec2(.5+theta*.159154943,.5));
      float heat=wave.g,chip=wave.b,aim=wave.a;
      float r=length(p),pulse=wave.r*2.-1.;
      float flex=.047*pulse+.013*chip;
      float y=r-1.-flex-homeBlend*.7;
      // Smooth rolled steel, chipped cobalt lacquer and the fluted grip.
      float rail=band(y,-.012,.089);
      float ridge=pow(.5+.5*cos(theta*169.),3.);
      float spec=pow(.5+.5*cos(theta*3.1+.29*clock),18.);
      vec3 blue=mix(vec3(.017,.049,.174),vec3(.038,.219,.66),smoothstep(.013,.063,y));
      blue+=vec3(.22,.37,.47)*(ridge*.64+.053)*band(y,.012,.066);
      blue+=spec*vec3(.51,.67,.71)*(.38+.6*ridge);
      float chrome=beam(y-.002,296.)+beam(y-.072,262.)+.6*beam(y-.084,320.);
      blue+=chrome*vec3(.6,.83,1.07);
      float nick=(.5+.5*sin(theta*123.+y*146.))*chip;
      blue=mix(blue,vec3(.084,.015,.084),smoothstep(.36,.82,nick));
      float frost=abs(pulse)*smoothstep(0.,.23,hole);
      vec3 fire=vec3(1.,.37,.038)*heat+vec3(1.,.84,.23)*aim+vec3(.12,.51,1.)*frost;
      blue+=fire*(.4+.8*ridge);
      float friction=beam(y,19.)*(.21+heat+aim*.53);
      float fog=beam(y+.002,88.)*(.19+.28*hole);
      float outside=smoothstep(.055,.119,y)*.73;
      vec3 rim=mix(vec3(.014,.012,.081),blue,rail);
      rim+=(fire+vec3(.12,.38,.91))*(fog+friction*1.22);

      // The returning table is a real render of the first frame. Thin faults
      // widen into a continuous broken aperture, then leave the rewind unobstructed.
      float torn=.015*sin(17.*theta+clock*.36)+.009*sin(theta*49.-clock*.45)+.026*cos(theta*8.);
      float aperture=hole*hole*.63+.058*hole+homeBlend*1.36;
      float radius=aperture+torn*hole+.102*chip*hole;
      float border=r-radius;
      float edge=beam(border,142.)+.38*beam(border+.018,113.);
      float cut=(1.-smoothstep(-.004,.005,border))*smoothstep(.012,.11,hole+homeBlend);
      // Fine fissures grow in from the sectors struck by launched bodies.
      // The table stays rigid behind their irregular silhouettes.
      float splinter=theta*6.20704+.116*sin(r*24.-theta*4.)+.064*cos(r*55.+theta*13.);
      float fissure=abs(fract(splinter)-.5);
      float extent=smoothstep(.16,.8,chip)*band(r,.97-.46*hole-.15*chip,.991);
      float lip=.012+.032*hole*chip;
      cut=max(cut,extent*(1.-smoothstep(lip,lip+.021,fissure)));
      edge+=extent*(.46+heat)*beam(fissure-lip,23.);
      vec2 photoUV=.5+(uv0-.5)/max(.19,min(1.,aperture+.26));
      vec3 room=texture2D(home,clamp(photoUV,.002,.998)).rgb;
      vec3 outline=mix(vec3(.23,.77,1.),vec3(1.,.61,.08),chip+.24);
      float ringA=clamp(rail+outside+friction+fog,0.,1.);
      float visible=max(cut,max(ringA,edge*smoothstep(.05,.25,hole)));
      vec3 colour=mix(rim,room,cut);
      colour+=edge*outline*smoothstep(.03,.18,hole);
      float finger=length((uv0-focusPoint)*vec2(ratio,1.));
      visible*=1.-hasHand*(1.-smoothstep(.025,.101,finger))*(1.-homeBlend);
      gl_FragColor=vec4(colour,alpha*visible*min(1.,.59+.41*smoothstep(.005,.39,hole)+.7*(heat+aim)));
    }`
 }),arena);
 shell.renderOrder=-35;shell.frustumCulled=false;
 function capture(){
   const previous=render.getRenderTarget(),prior=arena.visible;
   arena.visible=false;
   try{
     render.setRenderTarget(frame);render.render(scene,camera)
   }finally{render.setRenderTarget(previous);arena.visible=prior}
 }
 function atAngle(p){
   return Math.round((.5+Math.atan2(p.y/ry,p.x/rx)/tau)*N)&(N-1)
 }
 function metalStep(dt){
   for(let i=0;i<N;i++){
     const lap=bend[(i+1)&255]+bend[(i+255)&255]-2*bend[i];
     momentum[i]+=(lap*5200-bend[i]*112-momentum[i]*5.72)*dt;
   }
   for(let i=0;i<N;i++){
     bend[i]=clamp(bend[i]+momentum[i]*dt,-1,1);
     heat[i]*=exp(-dt*3.9)
   }
 }
 function paintMetal(dome){
   for(let i=0;i<N;i++){
     pixels[4*i]=127.5+127*bend[i];
     pixels[4*i+1]=heat[i]*255;
     pixels[4*i+2]=cracks[i]*255;
     pixels[4*i+3]=sight[i]*255
   }
   enamel.needsUpdate=true;
   rimVars.ratios.value.set(rx*H/(unit*W),ry/unit);
   rimVars.focusPoint.value.set(well.u,well.v);
   rimVars.ratio.value=W/H;rimVars.hasHand.value=well.alpha;
   rimVars.clock.value=now;rimVars.hole.value=pressure;
   rimVars.homeBlend.value=dome;rimVars.alpha.value=fade
 }
 // A single GPU batch carries all the dust. Broad streams feed the well,
 // and the recently released wake expands about its own fixed launch point.
 const streams=2100,trail=new T.BufferGeometry(),grain=[],idx=[];
 for(let i=0;i<streams;i++){
    const n=i*4;
    grain.push(-1,-1,i,1,-1,i,-1,1,i,1,1,i);
    idx.push(n,n+1,n+2,n+2,n+1,n+3)
 }
 trail.setAttribute('position',new T.Float32BufferAttribute(grain,3));trail.setIndex(idx);
 const dustVars={hub:{value:new T.Vector2()},blastOrigin:{value:new T.Vector2()},
   scaleToClip:{value:new T.Vector2()},drive:{value:new T.Vector4()},noiseTime:{value:0},density:{value:0}};
 const dust=mesh(trail,new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:2,uniforms:dustVars,
   vertexShader:`
    uniform vec2 hub,blastOrigin,scaleToClip;
    uniform vec4 drive;
    uniform float noiseTime,density;
    varying vec4 color;
    varying vec2 tex;
    float hash(float x){return fract(sin(x*171.313)*4118.84);}
    void main(){
      float id=position.z,j=hash(id+2.),k=hash(id+65.),z=hash(id+491.);
      float hold=drive.x,wake=drive.y,drift=drive.z,hand=drive.w;
      float lane=mod(id,11.);
      float a=lane*.5712+noiseTime*.26+2.64*(z-.5)*(.26+.74*j);
      float f=fract(j-drift*(.69+.39*k));
      float r=1.34+pow(f,1.63)*(10.+27.*k+hold*6.);
      float alpha=smoothstep(.03,.25,f)*(1.-smoothstep(.64,1.,f))*(.3+z);
      a-=2.28*log(.35+r)+.7*hold*f;
      float w=.023+.076*k*k;
      float l=w*1.4+(.13+.69*hold)*f*f;
      float twist=.96+hold*.23;
      vec2 origin=hub;
      if(id>=1660.){
        // Fountain of ejecta, independent of the next mouse movement.
        origin=blastOrigin;
        f=1.-wake;
        r=1.2+f*(6.+47.*k);
        a=j*6.28318+.47*k+.51*f;
        alpha=wake*wake*(.51+z);
        l=.21+1.71*k;
        twist=.08;
      }
      vec2 u=vec2(cos(a),sin(a));
      vec2 p=origin+r*u;
      vec2 d=vec2(cos(a-twist),sin(a-twist));
      p+=d*position.x*l+vec2(-d.y,d.x)*position.y*w;
      vec2 clip=p*scaleToClip;
      alpha*=1.-smoothstep(.89,1.04,length(clip));
      alpha*=smoothstep(.94+hold*.5,1.68+hold*1.02,length(p-hub));
      vec3 ink=mix(vec3(.11,.66,1.),vec3(.91,.44,1.),k);
      ink=mix(ink,vec3(1.,.79,.28),step(.53,j));
      color=vec4(ink,density*alpha*mix(.14+.24*hand,.97,hold));
      if(id>=1660.)color.a=density*alpha;
      tex=position.xy;
      gl_Position=vec4(clip,.985,1.);
    }`,
   fragmentShader:`varying vec4 color;varying vec2 tex;
    void main(){
      float x=dot(tex,tex);
      gl_FragColor=vec4(color.rgb+vec3(.27,.21,.15)*exp(-11.*x),color.a*exp(-2.42*x));
    }`
 }),arena);
 dust.frustumCulled=false;dust.renderOrder=-18;
 let flow=0;
 function drawDust(dt){
   flow+=dt*(.058+.062*energy+.42*well.mass)*(calm?.68:1);
   dustVars.hub.value.set(finger.x,finger.y);
   dustVars.blastOrigin.value.set(releasePoint.x,releasePoint.y);
   dustVars.scaleToClip.value.set(2*H/(W*unit),2/unit);
   dustVars.drive.value.set(well.mass,well.kick,flow,well.alpha);
   dustVars.noiseTime.value=now;dustVars.density.value=fade*(calm?.43:1)*mix(.24+.21*well.mass,1,energy)
 }

 // Use the actual model geometry, not the cyclic actor metadata. The bounding
 // radius is computed from every vertex, including fork tines and crust.
 const bubbleGeometry=new T.SphereGeometry(1,32,18);
 const orbGlass=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:2,uniforms:{energized:{value:0}},
   vertexShader:`varying vec3 n,eye;
    void main(){n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
   fragmentShader:`uniform float energized;varying vec3 n,eye;
    void main(){
      vec3 a=normalize(n);float k=abs(dot(a,normalize(eye)));
      float rim=pow(1.-k,2.3);
      vec3 shade=.53+.47*cos(8.*k+2.9*a.y+vec3(.16,2.85,4.52));
      float key=pow(max(0.,dot(a,normalize(vec3(-.46,.75,.31)))),63.);
      shade=mix(shade,vec3(1.5,.73,.085),energized);
      gl_FragColor=vec4(shade+vec3(.25,.22,.43)+key,clamp(.022+(.9+energized)*rim+key,.0,1.));
    }`});
 const fill=paint(0xe84826,{shine:31,rim:.14,spec:.15});
 const nectar=new T.CylinderGeometry(3.475,3.38,5.81,48);
 function copyParts(actor,out){
   for(const child of actor.children){
     if(child.geometry&&child.geometry.attributes.position.count<18)continue;
     const part=child.isMesh?mesh(child.geometry,child.material,out):group(out);
     part.position.copy(child.position);part.quaternion.copy(child.quaternion);
     part.scale.copy(child.scale);if(child.children.length)copyParts(child,part)
   }
 }
 function make(actor,id,R){
    const root=group(arena),copy=group(root);
    copyParts(actor,copy);
    if(actor===tin){
      mesh(nectar,fill,copy,0,.15,0);
      copyParts(cap,group(copy,0,3.474,0))
    }
    copy.updateMatrixWorld(true);
    let r=0;const p=v();
    copy.traverse(child=>{
      if(!child.isMesh)return;
      const pos=child.geometry.attributes.position;
      for(let i=0;i<pos.count;i++){
        p.set(pos.getX(i),pos.getY(i),pos.getZ(i)).applyMatrix4(child.matrixWorld);
        r=max(r,p.lengthSq())
      }
    });
    copy.scale.setScalar(R*.93/max(.1,sqrt(r)));
    const halo=orbGlass.clone();
    mesh(bubbleGeometry,halo,root).scale.setScalar(R);
    const kind=actor.userData.key;
    const density=kind==='jar'?1.49:kind==='bread'?1.15:kind==='tomato'?.97:.79;
    const e={id,root,copy,halo,kind,R,r:R,mass:R*R*density,p:v(),velocity:v(),hit:0,trail:[],
      spin:0,roll:0,dir:id%3===0||id===5?-1:1,shot:0,flight:0,cool:new WeakMap(),pull:0};
    root.visible=false;
    bodies.push(e)
 }
 function seedOrbit(e,angle,first){
    const r=e.R*min(1,W/H*1.33);
    e.r=r;e.hit=e.shot=e.flight=e.pull=0;
    e.trail.length=0;e.cool=new WeakMap();
    e.roll=angle;e.spin=e.dir*.68;e.growth=first?1:0;
    if(first){
      // Carry the last water stroke into view, not the old pointer-down
      // position. If at rest, the tomato lifts from the breakfast itself.
      const origin=groceries[2].position.clone().project(camera);
      const p=hasStroke?lastStroke:v(origin.x*W*unit/(2*H),origin.y*unit*.5);
      e.p.copy(p);
      if(!Number.isFinite(e.p.x+e.p.y))e.p.set(0,0,0);
      const speed=wakeVelocity.length();
      const cross=e.p.x*wakeVelocity.y-e.p.y*wakeVelocity.x;
      e.dir=Math.sign(abs(cross)>.2?cross:openingTwist)||1;
      const a=speed>.15?Math.atan2(wakeVelocity.y,wakeVelocity.x):angle;
      // The lens must not cover the planet on first contact.
      e.p.x+=cos(a)*(r+2.5);e.p.y+=sin(a)*(r+2.5);
      const dist=Math.hypot(e.p.x/(rx-r-1),e.p.y/(ry-r-1));
      if(dist>.88)e.p.multiplyScalar(.88/dist);
      e.velocity.set(cos(a),sin(a),0).multiplyScalar(clamp(speed*.81,6.9,31));
    }else{
      // A new body peels away from the last impact, recoiling inward.
      // If several faults were crossed together, use separate segments.
      const c=cos(angle),s=sin(angle);
      e.p.set((rx-r)*c*.96,(ry-r)*s*.96,0);
      e.velocity.set(-c*14-s*e.dir*10,-s*14+c*e.dir*10,0)
    }
    list.push(e)
 }
 function prepare(twist){
   if(!bodies.length){
     const actors=[groceries[2],groceries[7],toast,tin,handle,cap,groceries[0],groceries[4],middle];
     const sizes=[2.54,2.27,3.25,3.19,3.83,2.61,2.32,2.42,3.00];
     for(let i=0;i<actors.length;i++)make(actors[i],i,sizes[i])
   }
   list.length=0;
   for(const e of bodies)e.root.visible=false;
   seedOrbit(bodies[0],.55+twist*.13,true);
   active=true
 }
 function openFaults(){
   let spread=0;
   while(list.length<bodies.length&&pressure>=faultLevels[list.length]){
     // A powerful first throw can prime the pressure meter before contact.
     // Keep the trajectory legible until that mass actually hits the dome.
     if(list.length===1&&!hasImpact&&list[0].shot>0)break;
     const origin=hasImpact?Math.atan2(firstImpact.y/ry,firstImpact.x/rx):list.length*2.4+.73;
     let angle=origin+spread*1.71;
     const R=bodies[list.length].R;
     for(let i=0;i<9;i++){
       const x=(rx-R)*cos(angle),y=(ry-R)*sin(angle);
       if(!list.some(e=>sq(e.p.x-x)+sq(e.p.y-y)<sq(R+e.r+1)))break;
       angle=origin+(i%2===0?.24:-.24)*(1+(i>>1))+spread*1.71
     }
     seedOrbit(bodies[list.length],angle,false);
     spread++
   }
 }
 function place(){
   const fov=2*Math.tan(camera.fov*PI/360)/unit;
   for(const e of list){
     const z=64+9*cos(spin+e.id*1.52+e.p.y*.082)+3*sin(now*.37+e.id);
     const size=z*fov*fade*e.r/e.R;
     const pulse=1-e.hit*.19;
     e.halo.uniforms.energized.value=clamp(e.shot+e.hit*.66+(preview.some(shot=>shot.e===e)?.63:0));
     e.root.position.copy(world(e.p,z));
     e.root.quaternion.copy(camera.quaternion);
     e.copy.rotation.set(.94+.37*sin(now*.67+e.id),e.roll*.56,.51*cos(e.roll+.71*e.id));
     e.root.scale.set(size*pulse,size/pulse,size);
     e.root.visible=size>.0001
   }
 }
 // Thin and broad components of a streak share a single additive draw.
 const capacity=3200,track=new T.BufferGeometry();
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
 }),arena);
 arcs.visible=false;arcs.frustumCulled=false;arcs.renderOrder=-12;
 let count=0;
 function stroke(a,b,w,k,c){
   k*=fade;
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
     const wobble=sin(f*PI)*(.48*sin(hit.key+i*7.51)+.34*cos(i*12.2+now*5));
     q.x-=n.y*wobble;q.y+=n.x*wobble;
     const shine=(1-age)*(.72+.28*cos(f*8-age*12))*hit.scale;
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
   // A single curving strand demonstrates the connection before the first
   // shot, including when the pointer is far away from the tomato.
   if(list.length&&list[0].shot===0&&pressure<.24&&well.alpha>.13){
     const e=list[0],d=e.p.clone().sub(finger),length=d.length();
     const a=v(),b=v();
     if(length>e.r+1.31){
       const nx=d.x/length,ny=d.y/length,curve=e.dir*min(4.7,length*.19);
       const start=1.05+well.mass,end=length-e.r;
       a.copy(finger).addScaledVector(d,start/length);
       for(let j=1;j<=32;j++){
         const h=j/32,s=sin(h*PI)*curve;
         b.copy(finger).addScaledVector(d,mix(start,end,h)/length);
         b.x-=ny*s;b.y+=nx*s;
         const bead=pow(.5+.5*cos(10.3*h+now*5.7),6);
         const intensity=pilot(e)*well.alpha*(held?.73:.35);
         stroke(a,b,.21+bead*.22,intensity*(.47+bead),held?.17:.86);
         a.copy(b)
       }
     }
   }
   for(const e of list){
     const path=e.trail;
     if(!path.length||now-path[path.length-1].time>.031)path.push({time:now,p:e.p.clone()});
     while(path.length&&now-path[0].time>.49)path.shift();
     if(calm)continue;
     for(let j=1;j<path.length;j++){
       const prev=path[j-1].p,q=path[j].p;
       if(q.distanceTo(e.p)<e.r*.79)continue;
       const age=(now-path[j].time)/.49;
       const k=(1-age)*clamp(e.velocity.length()*.025)*(.44+e.hit*.4);
       stroke(prev,q,(.59-age*.35)*(e.shot>0?1.85:1),k*(e.shot>0?1.68:1),e.shot>0?.1:e.id%2);
       if(j%4===0)jewel(q,.23,k,.18)
     }
   }
   events=events.filter(hit=>now-hit.start<1.09);
   for(const hit of events){
     const age=(now-hit.start)/1.09,from=hit.center;
     const gain=(1-age)*(calm?.54:1)*hit.scale;
     if(hit.a&&hit.b&&hit.scale>.41)lightning(hit.a.p,hit.b.p,hit,age);
     const radius=(1-exp(-age*5))*hit.reach;
     let prior;
     const rays=Math.round(4+8*hit.scale);
     for(let i=0;i<rays;i++){
       const a=hit.key+i*tau/rays+age*.26,span=radius*(.57+.38*sq(cos(i*7.79)));
       const p=v(from.x+span*cos(a),from.y+span*sin(a));
       if(prior&&i%4&&hit.scale>.5)stroke(prior,p,.24,.53*gain,hit.tint);
       jewel(p,(.22+.49*sq(sin(i*13.5)))*gain,gain,hit.tint);prior=p
     }
     jewel(from,3.7*exp(-age*6),gain,1-hit.tint)
   }
   // Each release forecast is the first free-flight intersection with the lip.
   // The shots can still ricochet from another body before reaching it.
   sight.fill(0);
   for(let k=0;k<preview.length;k++){
     const {e,velocity}=preview[k];
     const edge=intersect(e,velocity);
     const slot=atAngle(edge);
     const weight=k<2?.93:.41;
     for(let j=-8;j<=8;j++){
       const i=(slot+j)&255;sight[i]=max(sight[i],weight*exp(-j*j*.079))
     }
     if(k>=3)continue;
     const dir=edge.clone().sub(e.p),distance=dir.length();
     if(distance<e.r*.6)continue;
     dir.normalize();
     const steps=min(38,Math.ceil(distance/1.35));
     const a=v(),b=v();
     for(let i=0;i<steps;i++){
       const h=(i+(now*2.7%1))/steps;
       if(h*distance<e.r)continue;
       a.copy(e.p).addScaledVector(dir,h*distance);
       b.copy(a).addScaledVector(dir,distance/steps*.57);
       if(a.distanceTo(finger)>1.35)stroke(a,b,.18+.17*h,weight*.86,k===0?.07:.74)
     }
     jewel(edge,.76,weight,k===0?.05:.75)
   }
   // A thin rotating crescent remains visible over the home aperture.
   if(well.alpha>.06){
     const r=.83+well.mass*1.16,pos=v(),next=v();
     for(let i=0;i<58;i++){
       const a=now*1.8+i*tau/58,b=a+tau/58;
       const c=.5+.48*cos(a-now*4);
       pos.set(finger.x+r*cos(a),finger.y+r*sin(a),0);
       next.set(finger.x+r*cos(b),finger.y+r*sin(b),0);
       stroke(pos,next,.17+.16*c,well.alpha*(.31+c*.69),c)
     }
   }
   arcs.visible=count>0;
   if(count){track.setDrawRange(0,count*6);xy.needsUpdate=tint.needsUpdate=true}
 }
 function addEvent(center,k,a,b,manual=false){
   const scale=manual?mix(.43,1,energy):mix(.18,.92,energy);
   const hit={a,b,center,start:now,key:now*3.53,reach:(3.5+k*4.9)*scale,
       tint:manual?.09:.96,scale};
   events.push(hit);if(events.length>9)events.shift();
   if(now-lastBurst>mix(.32,.092,energy)&&fade>.52&&(manual||pressure>.18)){
      lastBurst=now;
      const at=world(center);
      ShowFX.emit('sparks',at,k*scale*(calm?.34:.85));
      if(k>.58&&!calm&&pressure>.41)ShowFX.emit('fireworks',at,k*.67*energy)
   }
 }
 function impact(e,point,speed){
   const i=atAngle(point);
   const weight=clamp(speed/35,.09,1);
   const manual=e.shot>0&&e.flight>0&&speed>0&&pressure<.9999&&depth<.01;
   const strength=manual?clamp(e.shot*(.44+speed/128)*sqrt(e.mass/8),.15,1):0;
   const pay=manual?strength:(.08+.27*energy)*weight;
   for(let j=-10;j<=10;j++){
     const u=(i+j)&255,k=exp(-j*j*.095);
     momentum[u]+=pay*k*(calm?6.1:14.2);
     if(manual)heat[u]=max(heat[u],k*(.69+.31*strength));
     if(manual)cracks[u]=clamp(cracks[u]+(.39+.86*strength)*k);
   }
   if(manual||speed>6.5&&pressure>.04){
     e.hit=max(.29,weight);e.spin+=clamp(e.dir*speed*.038,-2.7,2.7);
     addEvent(point,manual?.77+.23*strength:weight*.65,null,null,manual);
   }
   // Spend the packet once. Subsequent rim contacts are purely elastic.
   e.shot=0;e.flight=0;
   if(manual){
     firstImpact.copy(point);hasImpact=true;
     flash=max(flash,(.36+.41*strength)*(.35+.65*energy));
     rumble=max(rumble,calm?.024:strength*(.05+.13*energy));
     hitDome(strength,clamp(W*.5+point.x*H/unit,0,W),clamp(H*.5-point.y*H/unit,0,H))
   }
 }
 function collide(a,b){
   const delta=b.p.clone().sub(a.p);
   const radius=a.r+b.r;
   if(delta.lengthSq()>=radius*radius)return;
   const d=delta.length();
   if(d>.001)delta.multiplyScalar(1/d);else delta.set(1,0,0);
   const share=b.mass/(a.mass+b.mass);
   a.p.addScaledVector(delta,-(radius-d)*share);
   b.p.addScaledVector(delta,(radius-d)*(1-share));
   const speed=a.velocity.clone().sub(b.velocity).dot(delta);
   if(speed<0)return;
   const impulse=(a.kind===b.kind?1.74:1.93)*speed;
   a.velocity.addScaledVector(delta,-impulse*share);
   b.velocity.addScaledVector(delta,impulse*(1-share));
   // Transfer a launch to its recipient in a head-on collision. Never duplicate
   // the energy packet, even when a moving planet starts an extended chain.
   if(speed>12&&!!a.shot!==!!b.shot){
     const src=a.shot?a:b,dst=src===a?b:a;
     if(dst.velocity.lengthSq()>src.velocity.lengthSq()){
       dst.shot=src.shot*.95;dst.flight=src.flight;src.shot=0;src.flight=0
     }
   }
   if(speed<3.55||(a.cool.get(b)||0)>now)return;
   a.cool.set(b,now+.31);
   a.hit=b.hit=clamp(speed/28,.21,1);
   a.spin=clamp(a.spin+speed*.09,-3.4,3.4);
   b.spin=clamp(b.spin-speed*.078,-3.4,3.4);
   const contact=a.p.clone().addScaledVector(delta,a.r);
   addEvent(contact,a.hit,a,b,!!(a.shot||b.shot));
   flash=max(flash,(.04+.25*energy)*a.hit)
 }
 // The collision surface and the preview share the same ellipse.
 function intersect(e,vel){
    const a=rx-e.r,b=ry-e.r;
    const x=e.p.x/a,y=e.p.y/b,dx=vel.x/a,dy=vel.y/b;
    const B=x*dx+y*dy,A=dx*dx+dy*dy,C=x*x+y*y-1;
    const f=(-B+sqrt(max(0,B*B-A*C)))/max(.00001,A);
    return v(rx*(x+f*dx),ry*(y+f*dy))
 }
 function contain(e){
    const a=rx-e.r,b=ry-e.r,x=e.p.x/a,y=e.p.y/b;
    const d=x*x+y*y;
    if(d<=1)return;
    const scale=1/sqrt(d);
    e.p.multiplyScalar(scale);
    const normal=v(x/a,y/b).normalize(),speed=e.velocity.dot(normal);
    if(speed<=0)return;
    const point=v(rx*x*scale,ry*y*scale);
    e.velocity.addScaledVector(normal,-1.86*speed);
    impact(e,point,speed)
 }
 function step(dt){
   const fingerGuard=.81+1.05*well.mass;
   for(const e of list){
     const lead=pilot(e);
     e.growth=clamp(e.growth+dt*4.2);
     // Age the packet only while it is actually in flight. A press and
     // release arriving before the first star frame must survive clock resets.
     if(e.shot>0){
       e.flight=max(0,e.flight-dt);
       if(!e.flight)e.shot=0
     }
     const dx=e.p.x-finger.x,dy=e.p.y-finger.y;
     const range=max(.01,Math.hypot(dx,dy));
     const close=1-ramp(2.9,18.6,range);
     const suction=held?smooth(hand*.76+close*.27):0;
     e.pull=mix(e.pull,suction,1-exp(-dt*(held?8:4.6)));
     e.r=e.R*min(1,W/H*1.33)*(1+.24*lead)*(1-(.48-.16*lead)*e.pull*close)*smooth(e.growth);
     if(e.shot>0){
        // Free flight. No target interpolation after release.
        e.velocity.multiplyScalar(exp(-.093*dt))
     }else{
        const phi=Math.atan2(e.p.y/ry,e.p.x/rx);
        const variation=sin(now*(.92+.044*e.id)+e.id*2.381);
        const orbit=.61-.21*lead+variation*(.156-.073*lead)+.048*sin(e.roll+phi*2);
        const speed=(calm?.66:1)*mix(8.6,14.2+e.id%3*3.16+pressure*6.3,1-lead)+1.6*variation;
        const tangent=v(-rx*sin(phi),ry*cos(phi)).normalize();
        const aim=v(rx*cos(phi)*orbit,ry*sin(phi)*orbit);
        const acceleration=aim.sub(e.p).multiplyScalar(5.6)
          .addScaledVector(tangent,e.dir*speed*2.6).addScaledVector(e.velocity,-2.12);
        if(held){
          // A spring in the radial direction and an independent tangential
          // force create winding instead of a stack at the cursor.
          const strength=clamp(.18+.88*hand+.18*close+.85*lead);
          const nx=dx/range,ny=dy/range;
          const radialVelocity=e.velocity.x*nx+e.velocity.y*ny;
          const orbitSpeed=(17.4+hand*10.5+e.id*.56-lead*4.6)*e.dir;
          const ideal=2.6+e.r+e.id%3*.78;
          const radial=clamp((ideal-range)*(26.3+94*lead)-radialVelocity*(6.95+11.6*lead),-310-545*lead,231);
          const sideways=(orbitSpeed-(-e.velocity.x*ny+e.velocity.y*nx))*(4.9+8.27*lead);
          acceleration.multiplyScalar(1-strength).addScaledVector(
            v(nx*radial-ny*sideways,ny*radial+nx*sideways),strength);
          if(lead>0)acceleration.addScaledVector(fling,lead*5.8);
        }else{
          const pull=well.alpha*exp(-range*mix(.114,.086,lead))*(1+lead*.93);
          acceleration.x-=dx*3.86*pull;
          acceleration.y-=dy*3.86*pull
        }
        e.velocity.addScaledVector(acceleration,dt).clampLength(0,73);
     }
     e.p.addScaledVector(e.velocity,dt);
     e.spin=mix(e.spin,e.dir*(.53+e.pull),1-exp(-dt*1.87));
     e.roll+=dt*e.spin;e.hit*=exp(-8.52*dt)
   }
   for(let i=0;i<list.length;i++){
      for(let j=i+1;j<list.length;j++)collide(list[i],list[j])
   }
   for(const e of list){
      if(held&&!e.shot){
        const offset=e.p.clone().sub(finger),gap=e.r+fingerGuard;
        if(offset.lengthSq()<gap*gap){
           if(offset.lengthSq()<.0001)offset.set(1,0,0);
           offset.normalize();
           e.p.copy(finger).addScaledVector(offset,gap);
           e.velocity.addScaledVector(offset,-min(0,e.velocity.dot(offset)))
        }
      }
      contain(e)
   }
   metalStep(dt)
 }

 function guide(x,y){
    finger.set((x-W*.5)*unit/H,(.5-y/H)*unit,0);
    const offset=Math.hypot(finger.x/(rx-1),finger.y/(ry-1));
    if(offset>1)finger.multiplyScalar(1/offset)
 }
 // Pick the nearest masses, then compose tangential speed and the player's
 // flick. This same velocity feeds both the sight and the physical release.
 function launch(q,swipe){
    const motion=swipe.clone().clampLength(0,97);
    const flingRatio=clamp(motion.length()/69);
    const n=1+Math.round(clamp(.92*q+.21*flingRatio)*5);
    return list.filter(e=>e.growth>.53).sort((a,b)=>a.p.distanceToSquared(finger)-b.p.distanceToSquared(finger))
      .slice(0,n).map((e,k)=>{
        const offset=e.p.clone().sub(finger);
        const range=offset.length();
        if(range<.001)offset.set(1,0,0);
        offset.normalize();
        const dir=v(-offset.y*e.dir,offset.x*e.dir);
        const stored=clamp(1.18-range/44,.39,1);
        const energy=clamp(.36+.44*q+.28*flingRatio+.13*stored-k*.028,.25,1);
        const velocity=dir.multiplyScalar(35+energy*44)
          .addScaledVector(e.velocity,.36).addScaledVector(motion,.94)
          .addScaledVector(offset,9+7*q);
        if(velocity.lengthSq()<.01)velocity.set(1,0,0);
        velocity.setLength(max(rx*1.05,38+energy*47+flingRatio*31));
        return {e,energy,velocity}
      })
 }
 function press(x,y){
   axes();held=true;guide(x,y);fling.set(0,0,0);well.alpha=1;
   hand=.02
 }
 function release(x,y,vx=0,vy=0,charge=0){
   if(!held)return;
   held=false;axes();guide(x,y);
   if(charge===0&&!vx&&!vy){
     // pointercancel and release of a grip carried over from the ocean
     preview=[];hand=0;fling.set(0,0,0);return
   }
   if(!active){
     if(!hasStroke){lastStroke.copy(finger);hasStroke=true}
     prepare(openingTwist)
   }
   const q=clamp(charge);
   fling.set(vx*unit/H,-vy*unit/H,0);
   for(const shot of launch(q,fling)){
     const e=shot.e;
     e.velocity.copy(shot.velocity);e.shot=shot.energy;e.flight=2.48;
     e.spin=e.dir*(2+shot.energy*2.31);e.hit=.54
   }
   preview=[];releasePoint.copy(finger);
   well.kick=.38+.62*energy;hand=0;
   flash=max(flash,(.17+q*.24)*(.42+.58*energy))
 }
 function reset(){
   active=held=hasImpact=hasStroke=false;hand=spin=flow=depth=fade=pressure=flash=now=energy=openingTwist=0;
   for(const e of list)e.root.visible=false;
   list.length=0;wakeVelocity.set(0,0,0);lastStroke.set(0,0,0);firstImpact.set(0,0,0);
   lastBurst=-4;events=[];preview=[];
   for(const a of [bend,momentum,heat,cracks,sight])a.fill(0);
   well.mass=well.kick=well.alpha=0;well.u=well.v=.5;
   finger.set(0,0,0);fling.set(0,0,0);releasePoint.set(0,0,0);
   arena.visible=arcs.visible=false;
   Galaxy.update(0,0)
 }
 function update(state){
   const {time,dt,stars,dome=0,pointer,charge=0,twist=0}=state;
   now=time;calm=!!state.calm;depth=clamp(dome);pressure=clamp(state.pressure||0);
   if(stars<=0||depth>=1){
     if(active||arena.visible||hasStroke||held)reset();
     return
   }
   axes();
   const delta=clamp(dt,0,.09);
   const livePointer=pointer&&Number.isFinite(pointer.x)&&Number.isFinite(pointer.y)
     &&pointer.x>=0&&pointer.y>=0&&pointer.x<=W&&pointer.y<=H;
   // Ocean preview can stay on screen indefinitely. It supplies inertia, but
   // it must never simulate a hidden scrum or spend an incoming gesture.
   if(!active&&stars<=.15&&!held){
     sampleOcean(livePointer?pointer:null,delta,twist);
     Galaxy.update(now,stars,twist*.57,0,0,well);
     return
   }
   if(!active){
     if(livePointer)sampleOcean(pointer,delta,twist);
     if(held&&!hasStroke){lastStroke.copy(finger);hasStroke=true}
     prepare(twist)
   }
   energy=ramp(.01,.76,pressure);
   const ready=held||list[0].shot>0;
   fade=max(ramp(.15,.70,stars),ready?.49:0)*(1-ramp(.19,.996,depth));
   arena.visible=fade>.003;
   const lastX=finger.x,lastY=finger.y;
   if(livePointer){
     guide(pointer.x,pointer.y);
     if(!held&&delta>0){
       const f=exp(-delta*18);
       finger.x=mix(finger.x,lastX,f);finger.y=mix(finger.y,lastY,f)
     }
   }else if(!held){
     finger.lerp(v(1.61*sin(now*.29),1.29*cos(now*.37)),1-exp(-delta*2.73))
   }
   if(held&&delta>.00001){
      const velocity=v((finger.x-lastX)/delta,(finger.y-lastY)/delta,0);
      fling.lerp(velocity,1-exp(-delta*21)).clampLength(0,127)
   }
   const idle=!held&&!livePointer;
   const drift=idle?(.14+.12*sin(now*2.21))*(.52+.48*energy):0;
   hand=held?clamp(charge):0;
   well.u=.5+finger.x*H/(W*unit);well.v=.5+finger.y/unit;
   well.alpha=fade*(held?1:idle?.42:.69);
   well.mass=mix(well.mass,held?.23+.77*hand:drift,1-exp(-delta*11));
   well.kick*=exp(-4.66*delta);flash*=exp(-4.73*delta);
   spin+=delta*(.14+.18*energy+well.mass*(.36+.28*energy))*(calm?.52:1);
   openFaults();
   const steps=max(1,Math.ceil(delta*120));
   for(let i=0;i<steps;i++)step(delta/steps);
   preview=held?launch(hand,fling):[];
   place();
   paintLinks();paintMetal(depth);drawDust(delta);
   const pulse=clamp((flash+(state.flash||0)*(.18+.82*energy))*(calm?.31:1));
   Galaxy.update(calm?now*.53:now,stars*(1-depth),twist*.57+spin*.41,pulse,pressure*.91,well)
 }
 return {reset,capture,update,press,release}
})();

// A single camera follows the same local table coordinates from the initial
// photograph to the chase, above the ocean and back through the rim.
let setupZoom=0;
function lens(dt){
 const fly=smooth(ramp(.063,.965,K.fly)),up=smooth(K.ocean);
 const reel=K.home;
 const distance=mix(34.73,48.7,setupZoom);
 const hold=action&&S.stage===0, settled=S.stage===4||S.stage===5;
 if(!hold)setupZoom=damp(setupZoom,settled?.66:K.room,2.9,dt);
 let target=v(mix(-.32,0,setupZoom),mix(2.44,3.23,setupZoom),mix(.34,-1.75,setupZoom));
 const angle=.8-.085*setupZoom;
 const pos=target.clone().add(v(0,distance*sin(angle),distance*cos(angle)));
 const swing=calm?.32:1;
 const cr=v(2.53*S.steer,20-S.dive*3.5+.66*sin(2.9*t)*swing,47);
 const aim=v(-1.67*S.steer,4-2*S.dive,-10);
 pos.lerp(cr,fly);target.lerp(aim,fly);
 pos.lerp(v(0,71,1),up);target.lerp(v(0,0,0),up);
 camera.position.copy(pos);camera.lookAt(target);
 camera.rotateZ((-S.steer*.047-S.lateral*.01)*fly*(1-up)*swing);
 camera.aspect=W/H;
 const squeeze=clamp(camera.aspect/1.23,.4,1);
 const first=min(H*1.64,W*.913)*(1-setupZoom*.11);
 const chase=.5*H/Math.tan(28*PI/180)*mix(.66,1,squeeze);
 const water=.5*H/Math.tan(24*PI/180)*max(.63,squeeze);
 const focal=mix(mix(first,chase,fly),water,up);
 camera.fov=Math.atan(.5*H/focal)*360/PI;
 camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 photoShader.uniforms.pixels.value=focal*buffer.width/W;
 photoShader.uniforms.focus.value=pos.distanceTo(target)
}
// END LENS

const quarters=[0,1,2].map(i=>Roof.make(i));
const Cargo=(()=>{
 const ringMat=new T.ShaderMaterial({
  transparent:true,side:T.DoubleSide,depthWrite:false,blending:2,
  uniforms:{uTime:{value:0},uAmt:{value:0},uWind:{value:0}},
  vertexShader:`varying vec2 st;uniform float uTime,uWind;
    void main(){vec3 p=position;st=uv;
    p.y+=.34*sin(uTime*4.+p.x+uv.y*2.)+(.22+uWind*.17)*sin(uTime*2.+p.z*.4);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`varying vec2 st;uniform float uTime,uAmt;
    void main(){
     float f=fract(33.*st.x-uTime*.35);
     float wire=smoothstep(.84,.96,f);
     float rim=pow(st.y,9.)+pow(1.-st.y,13.);
     float field=pow(.5+.5*cos(st.y*48.+st.x*25.13+uTime*4.),8.);
     vec3 color=mix(vec3(1.,.425,.04),vec3(.09,.93,1.),st.y);
     gl_FragColor=vec4(color,(.034+rim*.58+wire*.112+.102*field)*uAmt);
    }`
 });
 const net=mesh(grid(108,18,(u,w)=>{
  const a=u*tau;
  return [cos(a)*(13+w*12),-.65+.22*cos(a*3)*w+1.6*w*w,-1.41+sin(a)*(10.1+w*9.21)]
 }),ringMat);
 function update(){
  const show=K.stars<.68||K.dome>.28;
  const scale=1-ramp(.26,.71,K.stars)*(1-ramp(.08,.6,K.dome));
  for(const m of canGrab){
   m.visible=show||grip?.m===m;
   m.scale.setScalar(grip?.m===m&&S.stage<3?1:max(.0001,scale))
  }
  grainMesh.visible=show&&scale>.41;
  const a=ramp(.045,.43,K.fly)*(1-ramp(.08,.89,K.ocean));
  net.visible=a>.01;ringMat.uniforms.uAmt.value=a;ringMat.uniforms.uWind.value=S.dive;ringMat.uniforms.uTime.value=t;
  net.rotation.z=mountPose.roll*.53;
  for(let i=0;i<3;i++){
   const g=quarters[i];
   g.visible=show&&S.block>i&&S.stage!==4;
   if(!g.visible)continue;
   const bread=slices[i];
   g.position.copy(bread.position);
   g.quaternion.copy(bread.quaternion);
   if(v(0,1,0).applyQuaternion(g.quaternion).y<0)g.rotateX(PI);
   g.translateY(bread.userData.thick*.5+.05);
   g.rotateY(i*.61);g.scale.setScalar(scale*(.78+.23*S.impact))
  }
  Roof.update(t,rumble)
 }
 return {update}
})();
function updateStage(dt){
 const n=S.stage,fx=calm?.37:1;
 const away=ramp(.071,.74,K.fly);
 apartment.position.y=-66*away;apartment.position.z=6*away;
 apartment.visible=away<.998;
 const homeScale=ramp(.1,.85,K.room);
 coaster.position.y=.19+.66*K.texture;
 napkin.position.y=.4+.57*K.texture;
 rail.position.y=.4+.47*K.texture;
 pad.position.x=-23-homeScale*6.4;rail.position.z=-14.38-7*homeScale;
 lightRig.mix.value=.083+.86*intensity;
 lightRig.light.value.set(1.16,.84-.25*K.fly,.59+.46*K.ocean);
 lightRig.sheen.value.set(.09+.72*K.stars,.75,1);
 lightRig.direction.value.set(.39+.5*sin(S.twist),.67,-.62);
 lightRig.pulse.value=rumble*.81+K.fly*.39;
 const flash=rumble*fx;
 const fly=n>2?0:K.fly;
 Panorama.update({dt,time:t,fly,whale:1,chase:1-K.ocean,open:K.ocean,stars:K.stars,flash});
 Skyline.update({dt,time:t,fly,ocean:K.ocean,travel:S.dist,steer:S.steer,dive:S.dive,damage:K.break,impact:S.impact,gap:sin(S.bridge*2.37)*.88,success:S.success,flash});
 Room.update(t,K.fly*1.4,K.room);
 const p=screenPlane(mouse.x,mouse.y,0);
 if(!action||n!==2)brush.copy(p);
 Tide.update({time:t,dt,ocean:n>=4?0:K.ocean,stars:K.stars,damage:K.water,tip:brush,held:!!action&&n===2,heavy:S.heavy,pulse:max(S.blast,S.punch),calm});
 Gravity.update({time:t,dt,stars:K.stars,dome:K.dome,pointer:mouse.on&&t-mouse.moved<4||action?mouse:null,pressure:K.rim,charge:n===3?S.charge:0,flash,twist:S.twist,calm});
 Cargo.update();Board.update();Wake.update(dt);
 const distort=photoShader.uniforms.dynamics.value,origin=photoShader.uniforms.origin.value;
 const r=calm?0:clamp(max(S.impact*.82,S.blast,S.punch*.52,S.drop));
 const air=ramp(.27,.8,K.fly)*(1-ramp(0,.57,K.ocean));
 const trail=calm?0:clamp(air*(.14+.53*S.dive+.33*S.impact)+S.blast*.37);
 distort.set(r,(1-r)*.94,trail,W/H);
 if(n===2){origin.set(clamp(mouse.x/W),clamp(1-mouse.y/H))}
 else if(n===0&&S.manual&&t-S.lastImprint<.92){
   const [x,y]=project(heart);origin.set(clamp(x/W),clamp(1-y/H))
 }else origin.set(.5,.54)
}

// A veneer of individual wooden keys. The moving ribbons of the city are
// visible through the cracks long before the street reaches the camera.
const Board=(()=>{
 const root=group(desk),keys=[];
 desk.children[0].visible=false;
 const gapMaterial=new T.ShaderMaterial({
  uniforms:{clock:{value:0},heat:{value:0}},
  vertexShader:`varying vec2 uvMap;
   void main(){uvMap=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float clock,heat;varying vec2 uvMap;
   void main(){
    vec2 f=uvMap*.86;f.x+=clock*6.;
    float lane=.48+.52*sin(uvMap.y*3.);
    float lamps=pow(.5+.5*cos(f.x+sin(f.y*7.8)*3.),6.);
    float spark=smoothstep(.25,.88,lamps);
    vec3 hue=mix(vec3(.04,.64,1.),vec3(1.,.35,.019),lane);
    gl_FragColor=vec4(hue*(.41+lamps*.67+heat*.35)+spark*vec3(.73,.61,.32),1.);
   }`
 });
 const seam=mesh(grid(1,1,(u,z)=>[(u-.5)*85.9,-.41,z*78.6-39.5],true),gapMaterial,root);
 const under=paint(0x61361c,{shine:35,spec:.09});
 for(let i=0;i<18;i++){
  const center=-39.6+(i+.5)*4.38,o=group(root,0,0,center);
  const wood=mesh(grid(64,4,(u,z)=>[(u-.5)*86,0,(z-.5)*4.381,u*2.59,(center+(z-.5)*4.38+50.47)*1.75/64],true),oakMat,o);
  const depth=mesh(new T.BoxGeometry(85.99,.32,4.32),under,o,0,-.176,0);
  keys.push(o)
 }
 function update(){
  const d=K.texture,flight=ramp(.07,.45,K.fly),a=K.melt;
  seam.visible=flight<.73&&(d>.004||S.stage===5);
  gapMaterial.uniforms.clock.value=t;gapMaterial.uniforms.heat.value=d;
  lip.visible=false;
  for(let i=0;i<keys.length;i++){
   const o=keys[i],b=planks[i],j=i-9;
   const damage=(S.stage===5?.056:d)*(.49+.56*b.damage);
   const prying=ramp(.018,.45,K.fly+damage*.081)*(.64+.36*cos(i*1.73));
   const ring=max(0,1-.21*abs(j));
   o.rotation.x=.087*b.y+flight*(i%2?.9:-.93);
   o.rotation.z=.0135*b.y+.012*damage*cos(i*.36+t*.38)+flight*.64*sin(i*1.21);
   o.position.y=b.y*.44-.035*abs(j)*damage-flight*(11+7*cos(i*.79));
   o.position.x=flight*sin(i*.75)*7.4;
   o.scale.z=1- .007*d-.026*b.damage*(1-K.home)*ramp(.0,.27,d)-.21*damage*ring-.37*prying;
   o.position.z=-39.6+(i+.5)*4.38+flight*j*1.9;
  }
 }
 return {update}
})();
const Reel=(()=>{
 const uni={amount:{value:0},progress:{value:0},spin:{value:0},ratio:{value:1},time:{value:0}};
 const rim=mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:uni,transparent:true,depthTest:false,depthWrite:false,
  vertexShader:`varying vec2 st;
  void main(){st=position.xy;gl_Position=vec4(st,0.,1.);}`,
  fragmentShader:`varying vec2 st; uniform float amount,progress,spin,ratio,time;
   void main(){
    vec2 v=st;v.x*=min(1.69,max(.81,ratio));
    float a=atan(v.y,v.x),r=length(v);
    float ring=1.58-.79*amount;
    float s=r-ring;
    if(s<-.075)discard;
    float k=pow(.5+.5*cos((a+spin)*164.),3.);
    float roll=.52+.41*cos(a*3.+3.*progress)+.18*k;
    vec3 col=mix(vec3(.021,.028,.088),vec3(.035,.14,.53),clamp(.97-s*1.7,0.,1.))*roll;
    col+=vec3(.19,.42,.92)*(exp(-77.*abs(s-.044))+.38*exp(-98.*abs(s-.133))+.2*exp(-67.*abs(s-.32)));
    col+=vec3(.34,.51,.85)*(.46*k+.22)*smoothstep(.08,.12,s)*(1.-smoothstep(.27,.31,s));
    col+=vec3(1.,.73,.19)*exp(-88.*abs(s-.013))*(.62+.4*cos(a*5.+spin));
    col+=vec3(.37,.53,.92)*exp(-3.*abs(a+.43))*exp(-2.*s);
    float tear=clamp(.5+.5*cos((a-spin)*7.),0.,1.);
    float op=smoothstep(-.008,.005,s)+.44*exp(-58.*abs(s));
    gl_FragColor=vec4(col,clamp(op,0.,1.)*amount);
   }`
 }));rim.renderOrder=340;rim.frustumCulled=false;
 function update(){
   uni.ratio.value=W/H;uni.amount.value=K.dome;uni.progress.value=S.tape;uni.spin.value=S.tape*2.1;
   uni.time.value=t;rim.visible=K.dome>.018
 }
 return {update}
})();

// World-space afterimages both identify fast cargo and extend its pickable tail.
const Wake=(()=>{
 const G=new T.BufferGeometry(),N=680;
 const xy=new T.Float32BufferAttribute(new Float32Array(N*3*4),3);
 const shades=new T.Float32BufferAttribute(new Float32Array(N*4*4),4);
 G.setAttribute('position',xy);G.setAttribute('tone',shades);
 const idx=[];for(let i=0;i<N*4;i+=4)idx.push(i,i+1,i+2,i+2,i+1,i+3);G.setIndex(idx);
 const arrow=mesh(G,new T.ShaderMaterial({
  transparent:true,side:T.DoubleSide,blending:2,depthWrite:false,
  vertexShader:`attribute vec4 tone;varying vec4 light;
   void main(){light=tone;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec4 light;void main(){
   float rr=light.a*light.a;
   vec3 c=light.rgb*(.37*exp(-rr*4.)+.91*exp(-rr*53.));
   gl_FragColor=vec4(c,1.);
  }`
 }));arrow.frustumCulled=false;arrow.renderOrder=33;
 const hue=[v(1,.39,.032),v(.073,.84,.98),v(1,.77,.19),v(.95,.12,.36),v(.26,.34,1)];
 const view=v(),along=v(),lat=v();
 let size=0;
 function band(a,b,w,c,k=1){
  if(size>=N||k<=.005)return;
  const n=size++*4;
  lat.crossVectors(along.subVectors(b,a),view.subVectors(camera.position,a)).normalize().multiplyScalar(w);
  for(let i=0;i<4;i++){
   const dir=i%2?-1:1,u=i<2?a:b;
   xy.setXYZ(n+i,u.x+dir*lat.x,u.y+dir*lat.y,u.z+dir*lat.z);
   shades.setXYZW(n+i,c.x*k,c.y*k,c.z*k,dir)
  }
 }
 const orb=new T.InstancedMesh(new T.SphereGeometry(1,9,6),new T.ShaderMaterial({
   vertexShader:`varying vec3 n;varying vec3 c;void main(){n=normalMatrix*normal;c=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec3 n; varying vec3 c; void main(){
    vec3 u=normalize(n);
    float l=clamp(dot(u,normalize(vec3(-.42,.51,.81))),0.,1.);
    gl_FragColor=vec4(c*(.54+.66*l)+.81*pow(l,22.)+.23*(1.-u.z),1.);
   }`
 }),264);
 const mx=new T.Matrix4(),tint=new T.Color();
 orb.frustumCulled=false;scene.add(orb);
 function glint(p,r,c){
   if(orb.count>=264)return;
   mx.makeScale(r,r,r);mx.setPosition(p);
   orb.setMatrixAt(orb.count,mx);orb.setColorAt(orb.count++,tint.setRGB(c.x,c.y,c.z))
 }
 function curve(a,b,r,c,k,amp,delta=0){
  let prev=a;
  for(let j=1;j<=22;j++){
   const u=j/22,a1=sin(u*PI),p=a.clone().lerp(b,u);
   p.y+=a1*amp;p.x+=delta*a1*sin(t*2+u*9);
   band(prev,p,r,c,k);prev=p
  }
 }
 function update(dt){
   size=orb.count=0;
   const visible=S.stage<3||S.stage>=4,swell=pressureAt(.16,.78);
   if(visible)for(const [b,h] of trace){
    if(h.stamp>t){h.trail=[];h.stamp=0}
    const capTime=calm?.096:.238,p=objP(b);
    if((!h.stamp||t-h.stamp>.016)&&b.velocity.length()>14){h.trail.push({p,time:t});h.stamp=t}
    while(h.trail.length&&t-h.trail[0].time>capTime)h.trail.shift();
    const tail=h.trail,c=typeOf(b)==='tomato'?hue[3]:typeOf(b)==='fork'?hue[1]:hue[2];
    for(let j=1;j<tail.length;j++){
      const p=tail[j-1].p,r=tail[j].p,d=1-(t-tail[j].time)/capTime;
      if(p.distanceTo(r)<8)band(p,r,d*.74,c,d*.67*swell)
    }
   }
   if(S.stage===0||S.stage===5){
    const dt=t-S.burstAt;
    if(S.jetTarget&&S.jetOrigin&&S.jetScale>.001&&dt>=0&&dt<.61){
     const a=S.jetOrigin,b=S.jetTarget;
     for(let j=0;j<Math.round(61*S.jetScale);j++){
       const s=clamp((dt-.13*j/61)/.267);
       if(s<=0||s>=1)continue;
       const p=a.clone().lerp(b,s);
       p.y+=sin(s*PI)*(4+.68*sin(j*43.8));p.x+=sin(j*1.74)*.62;p.z+=cos(j*4.3)*.48;
       glint(p,.23+.12*cos(j),hue[j%3===0?2:0])
     }
     curve(a,b,.26,hue[0],ramp(.51,.08,dt)*.7*S.jetScale,4.3,.14)
    }
    for(let j=0;j<S.cracks.length;j++){
      const o=S.cracks[j],p=o.p.clone().setY(.035);
      const w=clamp(.45+S.work);
      for(let i=0;i<14;i++){
       const d=(sin(i*11+j*3.87)*.69+.65)*w;
       const q=p.clone().add(v(.84*d+.33*cos(j+i),0,-.63*d+.31*sin(i*8.7+j)));
       band(p,q,.207,hue[j%2?2:1],.35+.47*w+.16*sin(i*.43-5*t));p.copy(q)
      }
    }
    if(swell>.05&&mouse.on&&t-mouse.moved<1.22&&!action){
      const p=screenPlane(mouse.x,mouse.y,2),alpha=swell*(1-ramp(.68,1.22,t-mouse.moved));
      for(let j=0;j<22;j++){
        const a=j*2.4+3*t,r=.67+.084*j;glint(p.clone().add(v(sin(a)*r,cos(a+j*t*.32)*.84,cos(a)*r)),alpha*(.061+.043*sin(j)),hue[2])
      }
    }
    if(action&&action.span>.36&&swell>.05){
      const a=action.origin,b=grip?objP(grip.b):worldLim(screenPlane(action.x,action.y,2),1.8);
      curve(a,b,.54,hue[2],swell*.88,.89,.09)
    }
   }
   if(S.stage===1||S.stage===2&&K.ocean<.8){
    const fade=ramp(.076,.64,K.fly)*(1-ramp(.21,.83,K.ocean)),g=S.steer;
    const at=locationOnPlate(0,3,0);
    for(const i of [-1,1]){
     const end=locationOnPlate(i*10.4,2.7,2.27);
     const nose=locationOnPlate(0,3.51,-12.7);
     const top=locationOnPlate(i*7.2,9.3-5.3*S.dive,-6.5);
     curve(end,top,.24,hue[i===1?0:1],fade,.26);
     curve(top,nose,.28,hue[2],fade,-.24);
     for(let j=0;j<3;j++){
      let p=end;
      for(let k=1;k<=12;k++){
       const u=k/12;
       const pt=end.clone().add(v(i*u*(1.4+j*1.84)-g*6*u*u,2.4*u*sin(j+u*5.4+t*4),u*28));
       band(p,pt,1.24,hue[i===1?j%2+2:j%2],.77*(1-u)*fade*(.67+S.impact));p=pt
      }
     }
    }
    const streaks=calm?22:76;
    for(let i=0;i<streaks;i++){
     const f=(i*.505471+S.dist*.0061)%1;
     const top=v(sin(i*2.4)*28,-3+sin(i*3.8)*7+24*(1-f),-32+f*54);
     glint(top,.078+.08*(i%5)*.31,hue[i%2]);
     band(top,top.clone().add(v(0,-1.2,3.43)),.16,hue[i%2],.46*fade)
    }
    if(S.street){
     let prev=at;
     for(let j=1;j<=58;j++){
       const u=j/58;
       const next=at.clone().add(v(8*sin(t*2+u*10)*u+15*u*g,5*u+u*4*cos(u*12+t*3),u*(25+S.street*1.5)));
       band(prev,next,1.15,hue[2],fade*(1-u));prev=next
     }
    }
   }
   if(S.stage===5&&S.drop>.015){
    for(let i=0;i<120;i++){
      const a=t*1.41+i*2.4,r=(1+cos(i*3.83))*9;
      const p=v(sin(a)*r,((t-S.at)*38+i*7.14)%14,cos(a)*r-3);
      glint(p,.26*S.drop,hue[i%5])
    }
   }
   G.setDrawRange(0,size*6);arrow.visible=!!size;xy.needsUpdate=shades.needsUpdate=true;
   orb.visible=!!orb.count;orb.instanceMatrix.needsUpdate=true;
   if(orb.instanceColor)orb.instanceColor.needsUpdate=true;
   Reel.update()
 }
 return {update}
})();

// Pose history of this run, including the grains, in the centimetre frame.
// We preallocate the take; no frame images, media files or network.
const take=(()=>{
 const cast=objects.concat([platter]),stride=cast.length*13+grains.length*4,capacity=576;
 const data=new Float32Array(stride*capacity);
 // Leave the opening in place. Coalesce older motion between the
 // first pull and the last collapse. Motionless minutes cost no frames.
 let length=0,last=-9,frame=0,lastAction=0;
 const stamps=new Float64Array(capacity);
 function clear(){length=0;last=-9;frame=lastAction=0;record()}
 function reduceMiddle(){
  let write=96;
  for(let read=96;read<length;read++){
   if(read<length-156&&read%2)continue;
   stamps[write]=stamps[read];
   data.copyWithin(write*stride,read*stride,(read+1)*stride);write++
  }
  length=write
 }
 function record(){
  if(S.stage||t-last<1/30-.001)return;
  if(length){
   let moving=lastAction!==S.manual;
   for(let i=0;!moving&&i<cast.length;i++){
    const b=cast[i],idx=(length-1)*stride+13*i,p=b.position;
    if(sq(data[idx]-p.x)+sq(data[idx+1]-p.y)+sq(data[idx+2]-p.z)>.0016||b.angularVelocity.length()>1.5)moving=true
   }
   if(!moving&&!grains.some(a=>!a.inside&&a.vel.lengthSq()>144))return;
  }
  if(length===capacity)reduceMiddle();
  stamps[length]=t;lastAction=S.manual;
  let k=stride*length++;
  last=t;
  for(const b of cast){
   for(const p of [b.position,b.quaternion,b.velocity,b.angularVelocity]){
    data[k++]=p.x;data[k++]=p.y;data[k++]=p.z;
    if(p===b.quaternion)data[k++]=p.w
   }
  }
  for(const a of grains){const p=a.p;data[k++]=p.x;data[k++]=p.y;data[k++]=p.z;data[k++]=a.inside?1:0}
 }
 const q0=q(),q1=q();
 function seek(u,snap=false){
  if(!length)return;
  frame=clamp(u)*(length-1);
  const index=snap?Math.round(frame):Math.floor(frame);
  const f=snap||stamps[index+1]-stamps[index]>.26?0:frame-index;
  let k=index*stride;
  const off=index===length-1?0:stride;
  const num=()=>{const i=k++;return mix(data[i],data[i+off],f)};
  for(const b of cast){
    b.position.set(num(),num(),num());
    q0.set(data[k],data[k+1],data[k+2],data[k+3]);k+=off;
    q1.set(data[k],data[k+1],data[k+2],data[k+3]);k+=4-off;
    b.quaternion.copy(q0.slerp(q1,f));
    b.velocity.set(num(),num(),num());b.angularVelocity.set(num(),num(),num());
    b.aabbNeedsUpdate=true
  }
  spilled=0;
  for(const a of grains){
   a.p.set(num(),num(),num());a.inside=num()>=.5;if(!a.inside)spilled++;
   a.vel.set(0,0,0)
  }
  syncPose();drawGrains()
 }
 return {clear,record,seek,duration:()=>length/30}
})();
function seekRecording(u){take.seek(u)}
function releaseRecording(){
 take.seek(S.tape,true);
 const p=platter.position;
 const forward=v(0,0,1).applyQuaternion(plate.quaternion);
 Object.assign(mountPose,{x:p.x,z:p.z,vx:0,vz:0,roll:0,pitch:0,yaw:Math.atan2(forward.x,forward.z),omega:S.spin*1.49,
    lastY:p.y,lift:p.y,height:p.y,vHeight:0,vRoll:0,vPitch:0});
 connections.clear();kitchen.broadphase.dirty=true;wakePile();roeSim.resume();
 for(const b of objects){
  b.torque.setZero();b.force.setZero();
  if(typeOf(b)==='tomato'||typeOf(b)==='cheese'){
    b.applyImpulse(cv(b.mass*S.spin*12,b.mass*(39+rnd()*43),b.mass*rng()*31))
  }
 }
 Melt.reset();waveAt(plate.position,1.55);sfx('boing');
}

// Only deliberate input and the physical consequences of a recent
// intervention can leave an irreversible mark. Other events are reversible.
function mark(power,p,mode=0){
 if(power<=0||S.stage>=4||S.work>=1||!Number.isFinite(power))return;
 if(!S.live)return;
 const prior=S.work;
 // One throw can dent an area and propagate several contacts, but cannot
 // burn through the whole table. Resting against the hand does no work.
 if(S.stage===0)power=min(power,max(0,S.maxWork-S.work));
 if(power<=0)return;
 S.work=clamp(prior+power);
 S.score+=Math.round((S.work-prior)*1000)+mode*7;
 S.lastImprint=t;S.strike=pressureAt(.22,.81);
 if(p&&Number.isFinite(p.x))heart.copy(p);
 if(Math.floor(S.work*5)>Math.floor(prior*5)&&S.work<1){
   if(S.stage||S.work>.32)HeistSound.hit('step');
   const contact=pressureAt(.31,.87);
   rumble=max(.37*contact,rumble);
   if(S.stage===0)S.punch=max(S.punch,.64*contact)
 }
}
function transition(to){
 const prev=S.stage;
 S.streak=0;
 S.outcome[prev]={score:S.score,t:t-S.at};
 S.stage=to;S.at=t;S.work=0;S.combo=0;S.strike=0;S.until=0;S.blast=1;S.power=0;S.charge=0;S.lastImprint=t;
 rumble=.83;
 HeistSound.hit(to===5?'victory':to===3?'finale':'upgrade');
 if(to===1){
  S.steer=clamp(crack.x/28,-.65,.65);S.lateral=S.swing*.16;
  S.side=1;S.impact=.14;S.success=true;S.bridgeLoad=0;plateGrip=null;
  for(let i=-1;i<=1;i++){
    const pt=v(i*14,1,-8);spark(pt,1.52);ShowFX.emit('dust',pt,1.62)
  }
  kick(platter.position,null,1.25,true)
 }
 if(to===2){
  S.nextJet=t+1.1;
  S.heavy=S.block>S.street;S.twist=S.steer*1.6+S.swing*.41;
  S.brushFrom=S.steer;S.impact=.26;S.punch=.24;
  brush.copy(screenPlane(mouse.x,mouse.y,.01));S.strokes.length=0;
  S.firstWake=true
 }
 if(to===3){
  S.planet=1;S.shotAt=-99;
  S.burns.length=0;
  if(action)Gravity.press(mouse.x,mouse.y)
 }
 if(to===4){
  S.reel=1;S.reelCount++;S.reelAnchor=t;S.tape=0;S.pendingDrop=false;
  stopGrip();plateGrip=null
 }
 if(to===5){
  S.drop=1;S.nextJet=t+.61;S.cycle=0;
  releaseRecording();S.impact=1;
  for(let j=0;j<4;j++)ShowFX.emit('fireworks',v(rng()*15,7,rng()*8),1.23)
 }
 if(action){
  const a=action;
  a.x0=a.x;a.y0=a.y;a.distance=a.span=a.held=a.wheel=a.mouseSpeed=0;a.segment=to;
  a.last=a.birth=t;a.unit=0;a.fresh=false;a.steering=S.steer;a.altitude=S.dive;a.velocity.set(0,0,0);a.velocityX=a.velocityY=0;a.lastPoint=null;a.fromScreen=null;a.pendingLen=0;a.stored=0;a.pay=0;a.tail=null;
  a.offset?.set(0,0,0);a.noDrop=true;
  if(grip)a.anchor=objP(grip.b);
 }
}
function impactBridge(index,manual){
 const gap=sin(index*2.37)*.88;
 const ease=1-ramp(.05,.74,K.break);
 const catchLine=abs(S.steer-gap)<.53+.32*ease||S.dive>.66-.21*ease;
 S.success=catchLine;S.impact=1;
 const edge=clamp(gap-S.steer,-1,1);
 const at=v(edge*15,3,-10);
 if(catchLine){
  S.swing=mix(S.swing,edge*3,.33);
  S.fall=-2.17;ShowFX.emit('shock',at,.9);sfx('lid')
 }else{
  S.lateral+=.77*Math.sign(edge||1);S.punch=.74;
  kick(at,null,.73,true);spark(at,1.3);ShowFX.emit('crumb',at,1.2);sfx('clink')
 }
 if(manual){
   if(catchLine)S.street++;else S.block++;
   S.trophies.push({type:catchLine?'street':'block',at:t,from:at});
   if(S.trophies.length>5)S.trophies.shift();
   S.heavy=!catchLine;
   mark(catchLine?.062:.048,at,2);
   S.streak=catchLine?S.streak+1:0;
   S.score+=catchLine?75+min(6,S.streak)*16:27;
   S.hitAt=t;
 }
}
function motor(dt){
 const a=action,hand=a&&a.segment===1&&a.fresh;
 const gap=.88*sin(S.bridge*2.37);
 const rank=ramp(.03,.91,S.work);
 const u=1-(160*S.bridge-S.dist)/160,bank=sin(t*1.71+S.bridge*.71);
 const crosswind=.59*sin(t*1.24)+.31*sin(t*.74+1);
 let x=hand?clamp(a.steering+(a.x-a.x0)/W*3.08,-1,1):crosswind*(.36+.69*rank);
 let y=hand?clamp(a.altitude+(a.y-a.y0)/H*2.16):(.33+.21*sin(t*2.62)+.24*bank)*(.53+.47*rank);
 if(!hand&&u>.81)y+=.25*ramp(.81,.99,u);
 const f=hand?typeOf(a.b)==='tomato'?1.27:1:.74;
 S.lateral+=((x-S.steer)*54*f-S.lateral*10)*dt;
 S.steer=clamp(S.steer+S.lateral*dt,-1.04,1.04);
 S.fall+=((y-S.dive)*60-S.fall*11)*dt;S.dive=clamp(S.dive+S.fall*dt,0,1);
 const wanted=36+S.work*43+S.dive*16+S.impact*15;
 S.speed=damp(S.speed,wanted,3,dt);
 S.dist+=S.speed*dt;
 if(S.dist>=160*S.bridge){
  impactBridge(S.bridge++,!!hand&&S.bridgeLoad>.12);
  S.bridgeLoad=0;
 }

 S.hit=damp(S.hit,clamp(abs(S.steer)*.48+S.dive*.59),4,dt);
}
function waterWork(p,amount,kind){
 const a=action;
 if(!a||a.segment!==2||amount<=0)return;
 const heavy=S.heavy;const power=clamp(amount/6+.25,.23,1);
 const isNew=S.strokes.every(e=>t-e.t<.2||pxz(e.p,p)>4);
 let cross=false;
 for(let j=S.strokes.length-1;j>=0;j--){
  const older=S.strokes[j];if(t-older.t<.36||pxz(p,older.p)>2.72)continue;
  if(t-S.cross>.47&&a.distance>1.5&&amount>.46){cross=true;S.cross=t}break
 }
 S.strokes.push({p:p.clone(),t});if(S.strokes.length>180)S.strokes.shift();
 S.twist+=clamp((p.x*a.dz-p.z*a.dx)*.00065,-.12,.12);
 const score=amount*(heavy?.00124:.00111)*(1+.034*min(6,heavy?S.block:S.street))*(isNew?1:.58);
 mark(min(.016,score)+(cross?.028:0),p,cross?3:0);
 if(cross){S.score+=47;Tide.release(p,heavy,1);S.punch=1;HeistSound.hit('shock');pushSea(p,1.26)}
 Tide.stroke(p,heavy,power);
}
function hitDome(power,x,y){
 if(S.stage!==3||t-S.shotAt>2.6||S.shotWork>=.079)return;
 const gain=min(.079-S.shotWork,.0136*clamp(power,.26,1));
 S.shotWork+=gain;
 mark(gain,null,1);S.shards++;S.score+=Math.round(power*12);S.blast=max(S.blast,power*.54);
 S.burns.push({x,y,t,power});if(S.burns.length>9)S.burns.shift();
 if(t-S.lastHit>.13){S.lastHit=t;HeistSound.hit('break')}
}
function sceneStep(dt){
 const n=S.stage,now=t-S.at;
 function shift(k,val,rate){K[k]=damp(K[k],val,rate,dt);if(abs(K[k]-val)<.0002)K[k]=val}
 const street=n===1,water=n===2,stars=n===3;
 shift('room',n===0?ramp(.076,.84,S.work):n===5?.58:1,1.65);
 shift('fly',n>=1&&n<=3?1:n===0?.071*ramp(.52,.98,S.work):0,n===4?3.3:1.68);
 shift('ocean',n>=2&&n<=3?1:street?.093*ramp(.73,1,S.work):0,n===4?3.22:1.7);
 shift('stars',stars?1:n===4?1-ramp(.4,1.62,now):water?.146*ramp(.64,1,S.work):0,2.89);
 shift('dome',n===4?1:0,2.7);
 shift('home',n===4||n===5?1:0,2.22);
 shift('water',n===2?S.work:n===3?1:0,3);
 if(n===2&&S.firstWake&&K.ocean>.61){
  S.firstWake=false;
  const x=clamp(S.brushFrom,-1,1);
  for(let j=0;j<=14;j++){
   const u=j/14;
   Tide.stroke(v(x*13+2*sin(3*u),0,25-u*19),S.heavy,.32+.3*u)
  }
  Tide.release(v(x*13,0,6),S.heavy,.25)
 }
 shift('texture',n===0?ramp(.36,.98,S.work):n===1?1:0,3);
 shift('pressure',n===0?S.work:n===5?.48:.67,3.6);
 shift('melt',n===0?.92*ramp(.21,.81,S.work):n===5?.53:.97,2.6);
 shift('break',n===1?S.work:n===2?1:0,3.1);
 shift('rim',stars?S.work:n===4?1:0,3.1);
 shift('wind',S.speed/97,3.4);
 shift('release',n===5?1:0,2.89);
 intensity=clamp(.091+.42*K.fly+.19*K.ocean+.24*K.stars+.16*S.work+.23*K.home);
 const hand=action;
 if(hand){
   hand.held+=dt;
   S.charge=hand.noDrop?0:clamp(max(n===3?hand.held*.84:0,hand.span*.094,hand.distance*.054));
   if((n!==0||S.work>.25)&&S.charge>=.912&&hand.unit<.9)HeistSound.hit('step');
   hand.unit=S.charge
 }else S.charge=0;
 if(street)motor(dt);
 if(n===4){
   if(!hand||hand.noDrop)S.tape=.5-.5*cos(max(0,t-S.reelAnchor-.63)*.67);
   if(K.dome>.56){seekRecording(S.tape);if(S.pendingDrop){S.pendingDrop=false;transition(5)}}
 }
 for(const key of ['blast','jet','impact','drop','punch','strike','bump','rapid','force'])S[key]*=exp(-dt*({'drop':.89,'blast':3.1,'impact':3.25,'punch':5,'strike':4.8}[key]||5));
 rumble*=exp(-dt*5.6);S.swing*=exp(-dt*1.47);
 if(S.work>=1&&n<4)transition(n+1)
}

const worldLim=(p,h=0)=>v(clamp(p.x,-20,20),h,clamp(p.z,-17,14));
function syncPose(){
 plate.position.copy(platter.position);plate.quaternion.copy(platter.quaternion);plate.updateMatrixWorld(true);
 syncObjects()
}
function punt(b,vx,vy,vz,leverage=.24){
 if(!b||grip?.b===b||b===platter)return;
 disturb(b);
 const m=b.mass;
 b.applyImpulse(cv(vx*m,vy*m,vz*m),cv(leverage,.047,leverage*-.42))
}
function kick(p,except,k=1,wide=false){
 // A shock field transfers impulse to resting food, never to the hand.
 const radius=wide?14.8:9.67;
 for(const b of objects){
  if(b===except||b===grip?.b)continue;
  const d=objP(b).sub(p);
  const power=k*(1-ramp(1,radius,d.length()))/(1+b.mass*8.9);
  if(power<.056)continue;
  d.y=0;d.normalize();
  punt(b,d.x*23*power,57*power,d.z*23*power)
 }
 waveAt(vector(p),k)
}
function flingGrains(pos,scale,turn){
 for(const a of grains)if(!a.inside){
  const d=a.p.clone().sub(pos);d.y=0;
  const ds=d.lengthSq();if(ds>249)continue;
  const power=scale/(1+.031*ds);
  a.vel.add(v((d.x*.75-d.z*turn)*6,31+rnd()*69,(d.z*.75+d.x*turn)*6).multiplyScalar(power));
 }
}
const keyZ=p=>clamp(Math.floor((p.x*sin(.696)+p.z*cos(.696)+39.6)/4.38),0,17);
const planks=Array.from({length:18},()=>({load:0,speed:0,y:0,life:0,damage:0}));
function ringBoard(p,k,player=false){
 const n=keyZ(p);
 for(let j=0;j<18;j++){
  const b=planks[j],gain=max(0,1-abs(n-j)*.31)*k;
  b.speed+=gain*8.3;b.life=max(b.life,gain);
  if(player)b.damage=clamp(b.damage+.21*gain)
 }
 if(player&&loadLevel()>.36){crack.copy(p);crack.y=0;S.cracks.push({p:crack.clone(),t,energy:k});if(S.cracks.length>12)S.cracks.shift()}
}
function collision(body,c){
 if(![0,1,2,5].includes(S.stage)||!S.live||S.stage===0&&S.work<.23)return;
 const impact=abs(c.contact.getImpactVelocityAlongNormal());
 if(impact<38)return;
 const tr=trace.get(body);if(t-tr.bounce<.134)return;
 tr.bounce=t;
 const p=objP(body).add(vector(c.contact.bi===body?c.contact.ri:c.contact.rj));
 const energy=clamp(impact/98,.2,1.41)*pressureAt(.21,.79),mine=S.stage===0&&t-tr.touch<.52&&S.work<.91;
 if(t-S.lastHit>.088){
  S.lastHit=t;
  sfx(['jar','lid','fork'].includes(typeOf(body))?'clink':'tap',energy*.55);
  if(typeOf(body)==='bread'||typeOf(body)==='cheese')ShowFX.emit('crumb',p,energy)
 }
 if(S.stage===0||S.stage===5){
  ringBoard(p,energy*.53,mine&&S.work>.43);S.bump=max(S.bump,energy*.54);
  if(mine&&energy>.12&&tr.earned<.026){
   const payoff=min(.026-tr.earned,.017*energy*clamp(body.mass/.022,.57,1.38));
   tr.earned+=payoff;mark(payoff,p);S.score+=Math.round(energy*18);spark(p,.42)
  }
 }
}
for(const body of objects)body.addEventListener('collide',e=>collision(body,e));
function pushSea(p,k){
 flingGrains(p,k,S.twist>0?.8:-.8);
 for(const b of objects){
  if(b===grip?.b)continue;
  const dist=objP(b).sub(p);dist.y=0;
  const q=k/(.89+dist.lengthSq()*.0081);
  if(q>.09){dist.normalize();punt(b,q*dist.x*32,32*q,q*dist.z*32,.15)}
 }
}
// The initial pop lands on a different object after the player moves it.
// A pressure wave runs through the grains and along the cutlery in three beats.
function cascade(source,target,strength,side){
  // Energy from a buckling slat throws the exposed object towards the
  // neighbouring key. A covered piece stays put and the wave passes it.
  const candidates=objects.slice(0,15).filter(b=>b!==grip?.b);
  if(!candidates.length)return;
  const open=candidates.filter(b=>!objects.some(other=>other!==b&&other.position.y>b.position.y+.31&&
   pxz(other.position,b.position)<min(4,other.actor.userData.r*.92)));
  const clear=open.filter(b=>b.position.y<10.4&&abs(b.velocity.y)<42);
  const pool=clear.length?clear:open.length?open:candidates;
  const priority=b=>pxz(b.position,source)-.48*b.position.y+(S.recent===b?20:0)+(b.velocity.y>10?14:0);
  pool.sort((a,b)=>priority(a)-priority(b));
  const lead=pool[0],p=lead.position;
  S.recent=lead;
  const dx=target.x-p.x,dz=target.z-p.z;
  const ceiling=sqrt(max(12,2*gravity*(edges.ceiling-p.y-2.3)));
  const push=min(ceiling,strength*(106+15*abs(sin(simTime*3.87))));
  const pm=clamp(strength,0,1);
  punt(lead,pm*clamp(4.6*dx+side*9,-57,57),push-lead.velocity.y*.8,pm*clamp(4.5*dz,-42,42),side*.42*pm);
  ringBoard(p,.87*pm);flingGrains(p,.62*strength,side);
  ShowFX.emit('crumb',objP(lead),.54*strength);
  S.springSpot=objP(lead);
 }
function tideEnergy(){
 if(S.stage===0)return clamp(.19*ramp(0,.052,S.work)+.81*ramp(.061,.87,S.work));
 return S.stage===1?.95*(1-ramp(.05,.89,K.fly)):S.stage===5?.43:0
}
function closestLoad(p,skip){
 let winner=null,best=Infinity;
 for(const b of objects.slice(0,15)){
  if(b===skip||b===grip?.b)continue;
  const d=pxz(p,b.position)-b.position.y*.55;
  if(d<best){best=d;winner=b}
 }
 return winner
}
// One level of stored pressure supports an entire reversible cycle.
// The cycle cannot alter S.work. Higher energy unfolds more linked contacts.
function storm(dt){
 if(!S.live||S.stage!==0&&S.stage!==5)return;
 const e=S.stage===5?.93:S.work;
 S.flow=damp(S.flow,0,2.4,dt);
 if(e<.115)return;
 const b=cap.userData.body,j=tin.userData.body,fp=handle.userData.body;
 const gentle=calm?.71:1,power=gentle*(grip?.78:1);
 const early=e<.28,middle=e<.54,hot=ramp(.46,.87,e),surge=ramp(.68,.965,e);
 const interval=mix(3.8,2.14,ramp(.18,.84,e))*(calm?1.43:1);
 // A new pressure band cannot inherit an event that was already due.
 if(!Number.isFinite(S.nextJet))S.nextJet=t+.48;
 const sector=locationOnPlate(1+1.91*sin(S.cycle*1.8),3.34,10.47);
 if(t>=S.nextJet){
  S.cycle++;S.nextJet=t+interval;S.burstAt=t;
  S.jetScale=hot*hot;S.jet=hot;S.punch=hot*.53;
  const sign=S.cycle%2?1:-1,side=locationOnPlate(sign*7.2,2,6.5);
  S.springSpot=side;
  oilAt(S.where,.25+e*.61,'pulse');
  if(early){
   if(!action)Melt.pulse(S.where,.18*ramp(.17,.28,e));
   return
  }
  if(middle){
   // Isolate the response to the nearest exposed neighbour.
   const point=S.cycle%2?S.where:locationOnPlate(S.cycle%4?7:-7,3,6);
   const one=closestLoad(point,S.recent);
   if(one){
    const p=objP(one),dir=vector(platter.position).sub(p);dir.y=0;
    if(dir.length()<9.7)dir.multiplyScalar(-1);
    dir.normalize();
    const speed=mix(10,44,ramp(.28,.53,e));
    punt(one,dir.x*speed*power,speed*1.24*power,dir.z*speed*power,.13);
    S.recent=one;oilAt(p,.27,'pulse');Melt.pulse(p,.33);
    if(e>.38)ringBoard(p,.27)
   }
   const gap=b.position.distanceTo(j.position);
   if(e>.356&&gap<5&&b!==grip?.b){
    punt(b,-14,43+24*ramp(.355,.48,e),-3,.062);
    sfx('lid')
   }
   if(e>.35){
    S.jetTarget=sector;S.jetOrigin=objP(j).add(v(0,3.25,0).applyQuaternion(j.quaternion));S.afterShock=1
   }
   return
  }
  const toLid=objP(j).sub(b.position);
  const above=b.position.distanceTo(j.position)<5.4;
  const strong=power*mix(.33,1,hot);
  punt(b,above?-23*hot:clamp(toLid.x*1.37,-38,38)*hot,strong*(above?109:81),clamp((toLid.z-2)*1.75,-29,29)*hot,.23);
  const target=closestLoad(side,null);
  S.jetOrigin=objP(j).add(v(0,3.25,0).applyQuaternion(j.quaternion));
  S.jetTarget=e<.645?sector:objP(target);
  S.afterShock=1;
  ShowFX.emit('dust',S.jetOrigin,hot*.73);if(hot>.64)spark(S.jetOrigin,.39*hot);
  sfx('spit')
 }
 const d=t-S.burstAt;
 if(S.afterShock===1&&d>(middle?.047:.105)){
  const open=b.position.distanceTo(j.position)>3.91;
  if(open)roeSim.pop(middle?1+Math.floor(ramp(.35,.56,e)*4):Math.round(6+23*hot),S.jetTarget);
  if(!open||spilled>grainCount-15)flingGrains(S.jetTarget,.22+hot*.66,S.spin);
  oilAt(S.jetTarget,.44,'pulse');
  if(middle){
   // The first drops describe a single short arc. A full fountain is
   // reserved for the later phase, even if the lid was removed by hand.
   S.afterShock=0;return
  }
  S.afterShock=2;
  if(S.jetOrigin){
   flingGrains(S.jetOrigin,.7*hot,1);
   ShowFX.emit('shock',S.jetOrigin,.53*hot)
  }
 }
 const strength=power*mix(.29,1,hot);
 if(S.afterShock===2&&d>.337){
  S.afterShock=3;
  const at=S.jetTarget||sector;
  cascade(at,fp.position,strength,S.spin);oilAt(at,strength,'pulse');
  if(hot>.37)waveAt(at,.77*hot)
 }
 if(S.afterShock===3&&d>.73){
  S.afterShock=e<.615?0:4;
  if(hot>.27){
   const p=objP(fp);
   punt(fp,clamp(-p.x*.9,-21,21)*hot,74*strength,-p.z*1.32*hot,1.9*hot);
   ringBoard(p,.64*hot);sfx('clink')
  }
 }
 if(S.afterShock===4&&d>1.12){
  S.afterShock=e<.714?0:5;
  const p=locationOnPlate(S.cycle%2?-6:6,3,-1);
  cascade(p,platter.position,.89*strength,-S.spin);
  Melt.pulse(p,.83*hot);S.punch=.51*hot
 }
 if(S.afterShock===5&&d>1.58){
  S.afterShock=0;
  const side=S.cycle%2?-1:1;
  cascade(locationOnPlate(side*8,3,5),locationOnPlate(-side*7,5,-3),strength*.95,-side);
  if(!action){S.punch=.72*hot;S.swing=side*.91*hot;mountPose.omega+=side*.6*surge}
 }
}
function motionControl(){
 const input=plateGrip?{...plateGrip}:{};
 const n=S.stage,wild=calm?.55:1;
 if(n===0||n===5){
  // Spring impulse has an attack and a release, followed by a quiet interval.
  const e=hydraulic();
  if(plateGrip&&n===0){
   const limit=.08+e*.39;
   input.roll=clamp(input.roll||0,-limit,limit);
   input.pitch=clamp(input.pitch||0,-limit,limit)
  }
  if(!plateGrip&&n===0&&e>0){
   let mass=0,mx=0,mz=0;
   for(const b of objects){
    if(grip?.b===b)continue;
    const dx=b.position.x-platter.position.x,dz=b.position.z-platter.position.z;
    if(dx*dx+dz*dz<153){mass+=b.mass;mx+=dx*b.mass;mz+=dz*b.mass}
   }
   const scale=.014*e/(mass+.13);
   S.tiltX=damp(S.tiltX,clamp(-mx*scale,-.085,.085),4.9,step);
   S.tiltZ=damp(S.tiltZ,clamp(mz*scale,-.085,.085),4.9,step);
   input.lean=true;input.roll=S.tiltX;input.pitch=S.tiltZ
  }
  mountPose.lift=min(2.8,S.punch*2.64*wild*e);
  if(S.force>.15&&!plateGrip)mountPose.omega=clamp(mountPose.omega+step*S.swing*2.1,-7,7);
 }else if(n===1){
  input.move=input.lean=true;input.x=-1.4+S.steer*4;input.z=-1+1.7*S.dive;
  input.roll=wild*clamp(-S.lateral*.071-S.steer*.11,-.31,.31)*(.59+.41*ramp(.0,.77,S.work));
  input.pitch=.14-.19*S.dive+S.impact*.1;
  mountPose.lift=clamp(1.48+cos(t*2.46)*(.34+.37*S.work)-S.dive*1.28+S.impact*(.74+1.25*S.work),0,4)
 }else if(n===2){
  input.move=input.lean=true;input.x=cos(t*.523)*4.2;input.z=-2+sin(t*.68)*2.12;
  const tide=.22+.78*ramp(.01,.78,S.work);input.pitch=.085*tide*sin(t*2.56);input.roll=wild*.088*tide*cos(t*1.95);
  mountPose.lift=clamp(1.24+sin(t*2.21)*.71+1.73*S.punch,0,4);
  mountPose.omega+=step*(sin(t*.7)*1.31+S.swing*.46)
 }else mountPose.lift=0;
 neutralStep(input);
 // Non-inertial frame on the deck. Centrifugal impulses steer the loose cargo.
 if(n===1||n===2)for(const b of objects){
  if(grip?.b===b)continue;
  const p=b.position;
  const w=n===1?(-S.lateral*126-S.steer*39):(-p.z*(5+24*S.work)*cos(t*1.6));
  const a=n===1?-71+S.impact*342:p.x*(4+23*S.work)*sin(t*1.74);
  b.force.x+=b.mass*(w-p.x*20);b.force.z+=b.mass*(a-p.z*20);
  if(abs(w)+abs(a)>184&&b.sleepState===2)b.wakeUp()
 }
}
function physicsStep(dt){
 if(S.stage===4||S.stage===3&&K.stars>.986&&!grip)return;
 storm(dt);
 if(S.stage===2&&t>S.nextJet){
  S.nextJet=t+mix(3.26,1.39,S.work);const p=v(21*sin(2.73*t),1,11*cos(t*2.67));
  pushSea(p,.27+.94*S.work);S.punch=.19+.81*S.work
 }
 simulated+=min(.065,dt);
 while(simulated>=step){
   motionControl();
   if(grip)pullHand();
   Melt.step(step,grip,K.melt*clamp(1-K.fly*.56-K.ocean*.39));
   advance();polishContacts();stepRoe();measureHand();simulated-=step;
   for(const b of planks){
     b.speed+=(-370*b.y-16*b.speed)*step;
     b.y=clamp(b.y+step*b.speed,-.49,.98);b.life*=exp(-step*3.8)
   }
 }
 syncPose();drawGrains();
 if(!S.stage)take.record()
}

function pullHand(){
 const h=grip,b=h.b,m=h.m,h0=supportDistance(m,h.orient);
 h.age+=step;b.wakeUp();
 const goal=h.target.copy(h.drop),dx=goal.x-b.position.x,dz=goal.z-b.position.z,gap=Math.hypot(dx,dz);
 const travel=ramp(.14,3.5,gap);
 const still=1-ramp(.09,.24,t-h.lastMove);
 const fall=h.releasing&&current.normal>.11?ramp(0,.13,h.age-h.releaseAge):0;
 const drive=hydraulic(),liftIn=ramp(.006,.16,h.age);
 const carry=h.rotate?.37:0;
 const elevation=liftIn*mix(.095+carry,h.rotate?3.2:1.68,drive);
 goal.y+=h0+mix(elevation,.065,fall)+h.raise;
 if(!h.moved)goal.y=max(h.grabY+elevation+h.raise,goal.y);
 // A lateral roll stays on the supporting surface. Resistance from an
 // obstruction engages the fingers gradually, instead of a canned hop.
 if(h.moved){
  const original=(h.support||0)+h0;
  const obstacle=gap>.51&&Math.hypot(b.velocity.x,b.velocity.z)<max(4,10*gap);
  h.clearance=damp(h.clearance||0,obstacle?1.75+.8*drive:0,obstacle?9:14,step);
  const keep=(1-fall)*max(0,original-goal.y);
  goal.y+=keep+(1-fall)*h.clearance;
  if(drive>.05&&gap>.52){
   const bowlHeight=platter.position.y+3.09;
   const abovePlate=ramp(16,13,Math.hypot(goal.x-platter.position.x,goal.z-platter.position.z));
   const clear=max(h.grabY+1.07,bowlHeight*abovePlate+h0+.55);
   goal.y=mix(goal.y,max(goal.y,clear),drive*max(travel*.9,still*.5))
  }
 }
 if(m===handle&&h.rotate)goal.y=max(goal.y,h0+.7+drive*3.66);
 const topExtent=supportDistance(m,rot(1,0,0,PI).multiply(h.orient));
 goal.y=clamp(goal.y,min(8.1,h0+.01),max(8.1,edges.ceiling-topExtent-.08));
 const error=goal.clone().sub(vector(b.position));
 const spring=mix(m===tin?19:m===handle?17:26,m===tin?29:m===handle?27:41,drive);
 let vGoal=error.clone().multiplyScalar(spring);
 const lift=ramp(.008,.068,h.age);
 vGoal.x*=lift;vGoal.z*=lift;
 if(m===handle)vGoal.y=clamp(vGoal.y,-46,46);
 const speed=mix(m===tin?26:m===handle?25:36,m===tin?78:m===handle?66:114,drive);
 vGoal.y=clamp(vGoal.y,-speed*.65,speed*.65);
 vGoal.clampLength(0,speed);
 const change=vGoal.sub(vector(b.velocity)).multiplyScalar(1-exp(-step*spring*2.39));
 change.addScaledVector(kitchen.gravity,-step);
 change.clampLength(0,min(29,step*509/b.mass));
 b.applyImpulse(rigid(change.multiplyScalar(b.mass)));
 // A limited angular servo simulates the fingers holding the object.
 const er=h.orient.clone().multiply(q().copy(b.quaternion).invert()).normalize();
 const axis=v(er.x,er.y,er.z);
 const angle=2*Math.atan2(axis.length(),abs(er.w));
 if(axis.lengthSq()>1e-9)axis.setLength((er.w<0?-1:1)*min(5.45+8.91*drive,angle*32));
 b.angularVelocity.lerp(rigid(axis),1-exp(-step*86),b.angularVelocity);
 if(h.releasing&&((fall>.9&&gap<.32&&abs(error.y)<.69)||h.age-h.releaseAge>mix(.74,.5,drive)))freeHand(h)
}

const picker=new T.Raycaster();
function screenPlane(x,y,h){
 picker.setFromCamera(zoomTo(x,y),camera);
 const {origin:o,direction:d}=picker.ray;
 const p=o.clone().addScaledVector(d,(h-o.y)/min(-.048,d.y));
 p.y=h;return p
}
function pickUp(x,y){
 picker.setFromCamera(zoomTo(x,y),camera);
 const hits=picker.intersectObjects(canGrab.filter(m=>m.visible),true);
 let seen;
 if(hits.length){
   let m=hits[0].object;
   while(m&&!m.userData.body)m=m.parent;
   if(m&&m!==plate)return {m,b:m.userData.body,p:hits[0].point};
   if(m)seen={m,b:platter,p:hits[0].point}
 }
 let catchBody=null,score=max(17,H*.031);
 if(S.stage===0||S.stage===5)for(const [b,track] of trace){
   for(const rec of track.trail){
    const [sx,sy]=project(rec.p),d=Math.hypot(x-sx,y-sy);
    if(t-rec.time<.164&&d<score){score=d;catchBody=b}
   }
 }
 return catchBody?{m:catchBody.actor,b:catchBody,p:objP(catchBody)}:seen
}
function startHand(m,rotate=false){
 const b=m.userData.body,source=objP(b),orient=q().copy(b.quaternion);
 const base=supportDistance(m,orient);
 grip={b,m,source,orient,age:0,target:v(),drop:source.clone().setY(source.y-base),rotate,moved:false,grabY:source.y,lastMove:t,releasing:false,raise:0};
 disturb(b);
 return grip
}
function stopGrip(){if(grip){grip.b.wakeUp();grip=null}}
function freeHand(h){
 if(!h||grip!==h)return;
 const b=h.b;
 stopGrip();
 if(h.release){
  const k=h.release;
  if(k.toss){
   // Preserve the direction at release. Never add vertical speed to a placement.
   const delta=k.vel.clone().sub(vector(b.velocity));
   delta.clampLength(0,min(k.limit,3.9/b.mass));
   b.applyImpulse(rigid(delta.multiplyScalar(b.mass)),cv(.06,.087,.079))
  }
  const swing=k.power*k.level;
  if(swing>.22)kick(objP(b),b,swing*.71,k.wide)
 }
}
function aimGrip(a){
 const h=grip;
 if(!h||h.releasing||h.rotate||!a||!h.moved)return;
 const height=h.grabY;
 const base=screenPlane(a.x,a.y,height).add(a.offset);
 const side=min(3.28,h.m.userData.r);
 const rad=Math.hypot(base.x-platter.position.x,base.z-platter.position.z);
 base.x=clamp(base.x,edges.left+side,edges.right-side);
 base.z=clamp(base.z,edges.far+side,edges.near-side);
 base.y=rad<13.1?platter.position.y+floorY(rad)+.047:0;
 h.drop.copy(base);
 h.raise=clamp(a.span/6)*1.24*hydraulic();
 if(S.stage===1)h.raise+=clamp(1-a.y/H)*2.7;
 if(S.stage===2)h.raise=1.43;
 if(a.q){
  const yaw=a.wheel+a.lever*clamp((a.x-a.x0)/(W*.31),-1,1);
  h.orient.copy(rot(0,1,0,yaw)).multiply(a.q);
  if(typeOf(h.b)==='tomato'){
   const roll=v(h.b.position.z-h.source.z,0,h.source.x-h.b.position.x);
   const angle=roll.length()/h.m.userData.r;
   if(angle>.001)h.orient.premultiply(q().setFromAxisAngle(roll.normalize(),angle))
  }
 }
}
function capturePos(e){
 S.dirty=true;
 mouse.x=clamp(e.clientX,0,W);mouse.y=clamp(e.clientY,0,H);mouse.on=true;mouse.moved=t;
}
function seaMark(a,d,force=false){
 const v0=screenPlane(a.x,a.y,0);v0.x=clamp(v0.x,-64,64);v0.z=clamp(v0.z,-39,39);brush.copy(v0);
 const previous=a.fromScreen?screenPlane(a.fromScreen.x,a.fromScreen.y,0):v0;
 previous.x=clamp(previous.x,-64,64);previous.z=clamp(previous.z,-39,39);
 const len=min(previous.distanceTo(v0),2.46*(d+(a.pendingLen||0)));
 if(a.lastPoint&&len<.01)return;
 if(len<.86&&!force){a.pendingLen=(a.pendingLen||0)+d;return}
 const count=min(36,max(1,Math.ceil(len/1.76)));
 const z=v();
 for(let i=1;i<=count;i++){
   z.copy(previous).lerp(v0,i/count);
   waterWork(z,max(.34,len/count),a.b)
 }
 a.lastPoint=v0;a.fromScreen={x:a.x,y:a.y};a.pendingLen=0;
}
// Until a real object travels under a held pointer, the player is looking
// at the photograph. A pointer-down is only a reversible local preview.
const threshold=5;
function initiate(a,hit){
 const n=S.stage,m=hit?.m,b=hit?.b,x=a.x0,y=a.y0,p=a.origin;
 a.pending=false;a.ms=performance.now();a.velocity.set(0,0,0);
 a.steering=S.steer;a.altitude=S.dive;a.fresh=true;
 if(!S.live){
  S.live=true;S.firstAt=0;t=simTime=simulated=0;S.until=0;
 }
 S.lastInput=S.lastHand=t;S.manual++;S.charge=0;
 if(n===0){
  S.kind=typeOf(b);
  a.baseWork=S.work;
  S.maxWork=min(S.work+(S.manual===1?.062:.088+.065*hydraulic()),S.work<.902?.958:1);
  S.releaseAt=-40;S.contactLoad=0;
  a.sample=b?objP(b):p.clone();a.contact=p.clone();
  a.paid=0;a.physical=0;a.turned=0;a.pressed=0;a.activePath=0;
  S.where.copy(p);S.lastGesture=t;
 }
 if(n===4){sfx('click');return}
 if(n===3){Gravity.press(x,y);HeistSound.hit('step');return}
 if(n===2){
  if(hit&&m!==plate)S.heavy=typeOf(b)==='bread'||typeOf(b)==='jar'||typeOf(b)==='tomato';
  seaMark(a,0,true)
 }
 if(n===5){ringBoard(p,.59);Melt.pulse(p,.69)}
 if(n===1){S.bridgeLoad=0;S.force=.46}
 if(hit&&b===platter&&(n===0||n===5)){
  plateGrip={move:!a.button,lean:!!a.button,x:mountPose.x,z:mountPose.z};
  a.start={x:mountPose.x,z:mountPose.z}
 }else if(hit&&b!==platter){
  const h=startHand(m,!!a.button);
  a.q=h.orient.clone();a.offset=objP(b).sub(screenPlane(x,y,h.grabY));a.offset.y=0;
  a.lever=clamp((p.z-b.position.z)/max(1,m.userData.r),-1,1)*.76;
  h.support=h.drop.y;h.clearance=0;h.opening=n===0&&S.manual===1;
  h.lastPos=h.source.clone();h.strain=0;
  S.catchAt=t
 }
 sfx(m===cap?'lid':'click')
}
function down(e){
 if(paused||action||!e.isPrimary||![0,2].includes(e.button))return;
 e.preventDefault();capturePos(e);
 if(grip)freeHand(grip);
 const x=mouse.x,y=mouse.y,n=S.stage;
 const hit=n<3||n===5?pickUp(x,y):null;
 const p=hit?hit.p:worldLim(screenPlane(x,y,.32),.32);
 const a=action={id:e.pointerId,segment:n,birth:t,last:t,origin:p.clone(),x0:x,y0:y,x,y,dx:0,dz:0,span:0,wheel:0,held:0,unit:0,pay:0,
  startReel:S.tape,b:hit?.b||null,button:e.button,distance:0,velocity:v(),lastPoint:null,offset:v(),q:null,lever:0,ms:performance.now(),fresh:false,noDrop:false,hit,pending:true};
 canvas.setPointerCapture(e.pointerId);
 canvas.style.cursor=hit||n>0?'grabbing':'default';
 if(n!==0||S.live)initiate(a,hit)
}
function finishProbe(e){
 if(!action?.pending)return;
 action=null;canvas.style.cursor='grab';S.tried=S.dirty=true;S.focusMesh=null;
}
function followProbe(a,x,y){
 if(!a.hit){
   const hit=pickUp(x,y);
   if(!hit)return false;
   a.hit=hit;a.b=hit.b;a.origin=hit.p.clone();a.x0=a.x=x;a.y0=a.y=y;
   canvas.style.cursor='grabbing';return false
 }
 if(Math.hypot(x-a.x0,y-a.y0)<threshold)return false;
 initiate(a,a.hit);
 return true
}
function deposit(a,p,units){
 if(S.stage!==0||!S.live||!a.fresh||units<=0)return;
 const distance=min(units,2);
 const b=a.b;
 const load=b?clamp(sqrt(max(.011,b.mass)/.023),.79,1.58):.59;
 const onPlate=b===platter?1.28:load;
 const spent=min(distance,max(0,a.distance*1.5+min(5,a.turned*4)-a.paid));
 if(spent<=0)return;
 a.paid+=spent;
 const before=S.work;
 mark(spent*onPlate*.00355,p);
 if(S.work===before)return;
 S.where.lerp(p,.39);
 S.flow=clamp(S.flow+spent*.048);S.lastGesture=t;
 if(t-(a.lastOil??-4)>.025){
  a.lastOil=t;oilAt(p,min(1,.12+S.flow*.53),'rub')
 }
 if(S.work>.38&&a.paid>(a.scuff||0)+2.51){
   a.scuff=a.paid;
   ringBoard(p,.69*hydraulic(),true)
 }
}
function measureHand(){
 const a=action;
 if(S.stage||!a||a.pending||!a.b||!a.fresh||t-a.last>.235)return;
 const p=objP(a.b),travel=pxz(a.sample,p);
 const paid=travel+.44*abs(a.sample.y-p.y);
 a.sample.copy(p);
 if(paid>.0007){deposit(a,p,paid);a.physical+=paid}
}
function kitchenMove(a,loc,dx,dy,d){
 const energy=hydraulic();
 S.force=max(S.force,energy);
 const push=((a.x-W*.5)*dy-(a.y-H*.5)*dx)*39/(W*H);
 S.swing=clamp(S.swing+push*energy,-5.8,5.8);
 if(abs(push)>.047)S.spin=Math.sign(push);
 if(!grip&&!plateGrip){
  deposit(a,loc,d);
  if(a.distance-(a.pounded||0)>3){
    a.pounded=a.distance;
    if(energy>.21)ringBoard(loc,.81*energy,true);
    if(energy>.52){kick(loc,null,.52*energy,false);flingGrains(loc,.74*energy,S.spin)}
  }
 }
}

function move(e){
 capturePos(e);
 const a=action,x=mouse.x,y=mouse.y;
 if(!S.live&&!a&&!paused){
  const focus=pickUp(x,y)?.m||null;
  canvas.style.cursor=focus?'grab':'default';
  S.dirty=S.dirty||focus!==S.focusMesh;S.focusMesh=focus;return
 }
 if(paused||!a||e.pointerId!==a.id)return;
 if(a.pending&&!followProbe(a,x,y))return;
 const dx=x-a.x,dy=y-a.y;
 if(abs(dx)+abs(dy)<.001)return;
 const ms=performance.now(),k=max(.5,min(W/56,H/40)),n=S.stage;
 const height=grip?.grabY||2;
 const v0=screenPlane(x,y,height),delta=v0.clone().sub(screenPlane(a.x,a.y,height));
 const hz=1000/max(10,ms-a.ms);
 a.velocity.lerp(delta.clone().multiplyScalar(hz),.54);
 a.x=x;a.y=y;a.ms=ms;a.fresh=true;a.noDrop=false;
 a.dx=dx/k;a.dz=dy/k;
 a.velocityX=mix(a.velocityX||0,dx*hz,.68);a.velocityY=mix(a.velocityY||0,dy*hz,.68);
 const d=Math.hypot(dx,dy)/k;
 a.distance+=d;
 a.span=max(a.span,Math.hypot(x-a.x0,y-a.y0)/k);
 a.last=t;S.lastHand=S.lastInput=t;
 const loc=worldLim(v0,.33);
 if(n===4){S.tape=clamp(a.startReel+(x-a.x0)/(W*.69));return}
 if(n===3){
   S.twist+=clamp((dx*(.5-y/H)-dy*(.5-x/W))*.004,-.14,.14);
   return
 }
 if(n===0||n===5){
   if(n===0)kitchenMove(a,loc,dx,dy,d);
   else if(a.distance>(a.pounded||0)+3){
    a.pounded=a.distance;ringBoard(loc,.73,true);kick(loc,null,.6,false);flingGrains(loc,.74,S.spin)
   }
 }else if(n===1){
  const effort=(abs(dx)+abs(dy)*.88)/(W+H);
  S.bridgeLoad=clamp(S.bridgeLoad+5.7*effort);
  mark(effort*.059,loc);
  S.force=1;S.swing=clamp(S.swing+dx/k*.31,-3,3)
 }else if(n===2){seaMark(a,d)}

 if(plateGrip){
  if(plateGrip.move){
   const mov=screenPlane(x,y,1).sub(screenPlane(a.x0,a.y0,1));
   plateGrip.x=a.start.x+mov.x;plateGrip.z=a.start.z+mov.z
  }else{
   plateGrip.roll=clamp(-(x-a.x0)*.032/k,-.46,.46);
   plateGrip.pitch=clamp((y-a.y0)*.032/k,-.46,.46)
  }
 }
 if(grip&&a.b===grip.b){
  grip.lastMove=t;
  if(grip.rotate){
   grip.orient.premultiply(rot(1,0,0,dy/k*.111)).premultiply(rot(0,0,1,-dx/k*.111)).normalize();
   grip.raise=grip.m===handle?3.21:1.1
  }else {grip.moved=true;aimGrip(a)}
 }
}
function broadGrip(a){return a.b&&['fork','bread','jar'].includes(typeOf(a.b))}
function releaseKitchen(a,point,power,tap){
 const speed=performance.now()-a.ms<89&&!tap?min(105,a.velocity.length()):0;
 const lever=min(1,abs(a.wheel)*.66+a.turned*.55);
 const travel=clamp(max(a.span*.16,a.distance*.066,lever));
 // Account for a loaded spring even if down, move and up arrived between
 // solver steps. Displacement itself is measured after each physics step.
 const pinch=grip?clamp(grip.drop.distanceTo(grip.m.position)/9):0;
 const effort=tap?.3:clamp(.23+.51*travel+.13*pinch+.13*lever);
 const delta=tap?(a.b?.017:.011):.027*effort+.021*clamp(speed/87)+min(.011,.002*a.physical);
 const old=S.work;
 mark(delta,point);S.releaseAt=t;S.lastPop=t;S.where.copy(point);
 S.wavePower=max(.17,effort);S.lastGesture=t;
 oilAt(point,.31+.47*travel,'release');
 const level=hydraulic();
 if(S.work>.26){
  if(a.b&&trace.has(a.b)&&speed>24)Object.assign(trace.get(a.b),{touch:t,earned:0});
  ringBoard(point,(.12+.94*level)*effort,S.work>.38);
  if(level>.37){
    S.punch=max(S.punch,.66*effort*level);
    flingGrains(point,level*effort,S.spin);
    if(!grip)kick(point,null,.89*effort*level,true);
    if(speed>63&&S.work>.61)spark(point,level*.62)
  }
 }
 if(!grip)return;
 const h=grip;
 const outgoing=clamp((speed-20)/70),moving=speed>24&&!tap&&!a.button;
 const toss=moving&&S.work>.155&&h.age>.045;
 const vel=a.velocity.clone().multiplyScalar(.48+.13*level).clampLength(0,32+69*level);
 vel.y=moving?max(0,h.b.velocity.y*.66)+level*vel.length()*.53:0;
 h.release={toss,power:outgoing,level,wide:broadGrip(a),limit:14+79*level,vel};
 h.releasing=true;h.releaseAge=h.age;h.raise=0;
 if(tap||h.age>.05&&moving||h.rotate)freeHand(h);
}
function endPointer(e){
 const a=action;if(!a||a.id!==e.pointerId)return;
 if(abs(e.clientX-a.x)+abs(e.clientY-a.y)>1)move(e);
 if(a.pending){finishProbe(e);return}
 const n=S.stage,tipPoint=worldLim(screenPlane(a.x,a.y,0),.34);
 const at=grip?objP(grip.b):tipPoint;
 const power=clamp(max(S.charge,a.span*.115,a.distance*.055,n===3?a.held*.54:0),.12,1);
 const tap=a.span<.58&&abs(a.wheel)<.16;
 const sweet=power>.88;
 if(a.noDrop&&n===3)Gravity.release(a.x,a.y,0,0,0);
 if(n===0){
  releaseKitchen(a,at,power,tap);action=plateGrip=null;canvas.style.cursor='grab';S.charge=0;return
 }
 if(n===3&&a.noDrop)Gravity.release(a.x,a.y,0,0,0);
 if(!a.noDrop){
  const repeat=a.span<.64&&S.tapAt!=null&&t-S.tapAt<.86&&Math.hypot(a.x-S.tapX,a.y-S.tapY)<max(42,H*.103);
  S.tapAt=t;S.tapX=a.x;S.tapY=a.y;
  const forceFactor=repeat?.46:1;
  S.lastHand=S.lastInput=t;
  if(n===4){
   S.spin=clamp((a.x/W-.5)*3,-1,1)||.7;
   if(tap)S.tape=clamp(a.startReel);
   if(K.dome>.25)transition(5);else S.pendingDrop=true;
  }else if(n===3){
   let vx=a.velocityX||0,vy=a.velocityY||0;
   if(performance.now()-a.ms>120){vx=(a.x-a.x0)*.38;vy=(a.y-a.y0)*.38}
   S.shots++;S.shotAt=t;S.shotWork=0;
   S.twist+=Math.sign(vx||1)*power*.24;
   Gravity.release(a.x,a.y,vx,vy,power);
   mark((.017+power*.023)*forceFactor,null);
   S.blast=(.34+power*.45)*(.2+.8*ramp(.0,.73,S.work));HeistSound.hit('shock')
  }else if(n===2){
   seaMark(a,0,true);
   Tide.release(brush,S.heavy,power*mix(.47,1,ramp(.02,.57,S.work)));pushSea(brush,(.75+power*.76)*mix(.41,1,ramp(.08,.78,S.work)));
   S.punch=power*mix(.32,1,S.work);S.blast=power*(.17+.32*S.work);
   mark((.019+.011*power)*forceFactor,brush);sfx('spit')
  }else if(n===1){
   mark((.009+power*.008)*forceFactor,at);
   S.fall=-1.51-2.17*power;S.impact=max(S.impact,.37*power);
   S.punch=power*.73
  }else if(n===5&&a.b===cap.userData.body&&tap){
   transition(4)
  }else{

   S.punch=.68+power*.54;S.force=1;
   ringBoard(at,1.23*power+.53,true);flingGrains(at,power+.49,S.spin);
   if(!grip)kick(at,null,.91+.52*power,true);
   if(sweet){spark(at,.74);HeistSound.hit('rescue')}
  }
 }
 if(grip){
   const h=grip;
   if(a.noDrop||n>=3)stopGrip();
   else{
    if(tap&&a.button===2)h.orient.premultiply(rot(0,1,0,PI/4));
    const strong=performance.now()-a.ms<88&&a.velocity.length()>55&&a.held>.084&&!a.button;
    const vel=a.velocity.clone().multiplyScalar(.53).clampLength(0,92);
    vel.y=clamp(vel.length()*.68+23,26,87);
    h.release={toss:strong,limit:118,level:1,power:.46+.81*power,wide:broadGrip(a),vel};
    h.releasing=true;h.releaseAge=h.age;h.raise=0;
    if(tap||h.rotate||strong)freeHand(h)
   }
 }
 action=plateGrip=null;canvas.style.cursor='grab';S.charge=0
}
function cancelInput(){
 S.focusMesh=null;S.dirty=true;
 if(S.stage===3&&action)Gravity.release(mouse.x,mouse.y,0,0,0);
 stopGrip();action=plateGrip=null;S.charge=0;canvas.style.cursor='grab'
}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',down);
canvas.addEventListener('pointermove',move);
canvas.addEventListener('pointerup',endPointer);
canvas.addEventListener('pointercancel',cancelInput);
canvas.addEventListener('lostpointercapture',e=>{if(action?.id===e.pointerId)cancelInput()});
canvas.addEventListener('pointerleave',()=>{if(!action){mouse.on=false;S.focusMesh=null;S.dirty=true}});
window.addEventListener('blur',cancelInput);
canvas.addEventListener('wheel',e=>{
 e.preventDefault();if(paused||!e.deltaY)return;capturePos(e);
 const w=-Math.sign(e.deltaY)*clamp(abs(e.deltaY)*(e.deltaMode?.085:.0061),.19,1.17);
 if(S.stage===4){S.tape=clamp(S.tape+w*.128);S.reelAnchor=t-Math.acos(clamp((0.5-S.tape)/.5,-1,1))/.67-.63;return}
 if(S.stage===3){S.twist+=w*.36;return}
 if(!S.live)return;
 const obj=pickUp(mouse.x,mouse.y);
 if(grip?.releasing)freeHand(grip);
 if(!grip&&!action&&obj&&obj.m!==plate){startHand(obj.m);grip.wheel=true}
 if(grip){
   if(grip.wheel)grip.expires=t+.19;
   grip.orient.premultiply(rot(0,1,0,w))
 }else mountPose.omega=clamp(mountPose.omega+3.4*w,-7,7);
 if(action){action.wheel+=w;action.noDrop=false}
 S.lastInput=t;S.swing=w*1.57;
 if(S.stage===0&&obj){
  if(!action){S.maxWork=min(.96,S.work+.013*abs(w));S.maxWork=max(S.work,S.maxWork)}
  mark(.013*abs(w),obj.p);oilAt(obj.p,.27,'rub');S.punch=.39*hydraulic()
 }
 if(S.stage===2)S.heavy=w<0
},{passive:false});

let prior=-1,frameCount=0,statAt=0;
function uiText(id,value){const el=$(id);if(el.textContent!==String(value))el.textContent=value}
const hints=['Кидай їжу й розколюй стіл','Веди тарілку • Вниз — пірнай','Малюй хвилями','Збери планети й відпусти','Веди вбік і відпусти','Кришка відмотує час'];
const colors=['#ffcb57','#6ef0fc','#ffaf61','#e4a1ff','#9defff','#ffdb6d'];
function ui(){
 const i=S.stage,title=Passage[i],amount=clamp(i===4?S.tape:i===5?1:S.work);
 const since=t-S.at;
 uiText('count','ІКРА   /   '+(i===5?'ФІНАЛ':'0'+(i+1)));
 uiText('title',i?title[0]:!S.live?'Сніданок':S.work<.17?'Перекат':S.work<.36?'Хвиля':S.work<.64?'Тиск':'Розлом');
 $('track').setAttribute('stroke-dasharray',(amount*100).toFixed(1)+' 100');
 $('needle').style.transform='rotate('+(amount*266+S.charge*6+S.bump*4)+'deg)';
 const intro=since<3.86&&i!==5,help=t-S.lastHand>6.3&&since>4.7,stationary=i>=4||i===0&&(!S.live||S.work<.12&&!action||S.work>.89);
 const introText=!S.live?action?.pending&&action.b?'Веди, не відпускаючи':S.tried?'Затисни помідор і потягни':'Потягни помідор':
  S.work<.115?S.kind==='tomato'?'Покоти ще трохи':'Посунь іншу річ':S.work<.28?'Розгойдай тарілку':S.work<.48?'Проведи вздовж краю тарілки':S.work<.72?'Кидай їжу на дошки':'Розколи стіл!';
 uiText('tip',i===0?introText:i===3&&S.work<.08?'Притягни помідор і відпусти':i===2&&action?S.heavy?'Цунамі':'Лезо':i===4&&action?'Відпусти':hints[i]);
 uiText('value',i===4?Math.round(S.tape*100)+'%':i===5?S.score:'');
 $('mission').classList.toggle('quiet',!stationary&&!help&&!intro&&!(i===2&&action));
 const win=i===1&&t-S.hitAt<1.16;
 $('note').hidden=!win&&t>=S.until;
 uiText('note',win?(S.success?'Проскочив!  +1 стрічка':'Зачепив!  +1 квартал'):S.toast);
 $('again').hidden=i!==5;
 if(prior!==i){
   document.documentElement.style.setProperty('--sun',colors[i]);
   if(prior>=0&&!calm)$('voyage').animate([{scale:'.79',opacity:.1},{scale:'1.04',opacity:1,offset:.55},{scale:'1'}],{duration:420});
   prior=i
 }
}
// Projected cues are attached to material motion. No checkpoints or mandatory hits.
function marks(){
 ctx.clearRect(0,0,W,H);
 const unit=max(.42,min(H/720,W/1100));
 const n=S.stage,age=t-S.at;
 if(!S.live){invite();return}
 if(action&&n!==4&&n!==3&&(n!==0||S.work>.28)){
  const x=action.x,y=action.y,q=S.charge;
  ctx.save();ctx.translate(x,y);ctx.scale(unit,unit);
  ctx.globalCompositeOperation='lighter';
  ctx.strokeStyle=q>.9?'#ffbe34':'#72c1df';ctx.lineWidth=2.35;
  for(let j=0;j<12;j++){
   ctx.rotate(tau/12);ctx.globalAlpha=j/12<q?.88:.27;
   ctx.beginPath();ctx.moveTo(0,-19);ctx.lineTo(0,-22-6*q);ctx.stroke()
  }
  ctx.restore()
 }
 if(n===4&&K.dome>.28){
  const a=W*.28,b=W*.72,y=H*.826;
  ctx.save();ctx.lineCap='round';ctx.lineWidth=2*unit;
  ctx.strokeStyle='#181f3b';ctx.beginPath();ctx.moveTo(a,y);ctx.lineTo(b,y);ctx.stroke();
  ctx.fillStyle='#e3f8ff';ctx.globalAlpha=K.dome;
  for(let i=0;i<=56;i++){
    const x=mix(a,b,i/56),h=i%7===0?11:4;ctx.fillRect(x,y-h*unit,unit*1.67,unit*h*2)
  }
  ctx.fillStyle='#ffd05a';ctx.fillRect(mix(a,b,S.tape)-3*unit,y-16*unit,6*unit,32*unit);
  ctx.restore()
 }
 if(n===5||n===0&&S.work<.19||action||t-S.lastHand<5.8||age<2.55||calm)return;
 const u=((age-2.55)%6.4)/2.9;if(u>1)return;
 const c=project(plate.position);
 const ax=n===0?project(groceries[3].position):[W*.5,H*.5];
 const path=new Path2D();
 function demo(j){
  if(n===0)return [ax[0]+W*.144*j,ax[1]-H*(.17*j+.087*sin(j*PI))];
  if(n===1)return [c[0]-W*.19*cos(j*PI),H*(.52+.17*sin(j*tau))];
  if(n===2)return [W*(.49+.23*sin(j*tau)),H*(.5-.172*sin(2*j*tau))];
  if(n===3)return [W*(.44+.14*pow(j,4)),H*(.56-.12*pow(j,4))];
  return [W*(.27+.46*j),.795*H]
 }
 ctx.save();ctx.globalAlpha=sin(PI*u)*.86;ctx.lineCap='round';
 for(let i=0;i<=27;i++){
   const [x,y]=demo(max(0,u-.013*(27-i)));if(!i)path.moveTo(x,y);else path.lineTo(x,y)
 }
 ctx.strokeStyle='#24162485';ctx.lineWidth=5*unit;ctx.stroke(path);
 ctx.strokeStyle=colors[n];ctx.lineWidth=2.57*unit;ctx.stroke(path);
 const [x,y]=demo(u);ctx.translate(x,y);ctx.scale(unit,unit);
 const cursor=new Path2D('M0 0L22 16L12 17L17 26L12 29L7 19L0 25Z');
 ctx.strokeStyle='#141029';ctx.lineWidth=3.4;ctx.stroke(cursor);
 ctx.fillStyle='#fff0ba';ctx.fill(cursor);ctx.restore()
}
// The only invitation at rest is a single, still illustration beside a
// visible tomato. It is neither a button nor a compulsory destination.
const palm=new Path2D('M -11 3 L -13 -9 Q -13 -13 -9 -12 L -6 -4 L -7 -17 C -7 -21 -2 -21 -1 -18 L 1 -6 L 2 -21 C 2 -25 8 -25 8 -20 L 8 -5 L 11 -16 Q 14 -21 17 -16 L 15 -1 L 18 -8 Q 22 -12 24 -8 L 21 5 Q 20 12 15 17 L 13 22 L -1 22 L -3 17 L -17 6 Q -22 -1 -16 -2 Z');
function invite(){
 if(action?.pending&&action.b)return;
 const item=groceries[1],p=project(item.position),u=clamp(min(W/1280,H/720),.51,1.94);
 ctx.save();ctx.translate(p[0]-6*u,p[1]+12*u);
 ctx.scale(u,u);ctx.rotate(-.29);
 ctx.strokeStyle='#180c11';ctx.lineWidth=3.4;ctx.lineJoin=ctx.lineCap='round';
 ctx.shadowColor='#14081177';ctx.shadowBlur=5;ctx.shadowOffsetY=2;
 ctx.fillStyle='#fff3cd';ctx.fill(palm);ctx.stroke(palm);
 ctx.shadowColor='transparent';ctx.rotate(.29);
 for(let j=0;j<2;j++){
  ctx.lineWidth=j?3:6;ctx.strokeStyle=j?'#ffcd61':'#2a130e';
  ctx.beginPath();ctx.moveTo(-18,6);ctx.quadraticCurveTo(-41,12,-66,16);
  ctx.moveTo(-56,5);ctx.lineTo(-67,16);ctx.lineTo(-54,23);ctx.stroke()
 }
 ctx.restore()
}
function previewFrame(){
 if(!S.dirty)return;
 S.dirty=false;
 // A press gives only a tiny local squeeze, restored before the next pick.
 const trial=action?.pending?action.b?.actor:null;
 const obj=trial||S.focusMesh;
 updateStage(0);
 Melt.update(0,0,null,0);Oil.update(0,0);ShowFX.update(0,0,0);
 if(obj&&obj!==plate){
  if(trial){
   const squish=typeOf(action.b)==='tomato'?.052:.022;
   obj.scale.set(1+squish*.54,1-squish,1+squish*.54)
  }
  obj.traverse(m=>{if(m.material?.uniforms?.glow)m.material.uniforms.glow.value=trial?.123:.065})
 }
 occlusion();draw();marks();ui();
 if(obj&&obj!==plate){
  obj.scale.setScalar(1);obj.updateMatrixWorld(true);
  obj.traverse(m=>{if(m.material?.uniforms?.glow)m.material.uniforms.glow.value=0})
 }
}
function screenSize(){
 resize();
 const rs=min(1.5,window.devicePixelRatio||1);
 $('guide').width=Math.round(W*rs);$('guide').height=Math.round(H*rs);ctx.setTransform(rs,0,0,rs,0,0);
 lens(0);S.dirty=true
}
function pause(value){
 paused=value;cancelInput();$('pauseLayer').hidden=!value;$('ui').inert=value;
 if(value){uiText('help',!S.live?'Візьми помідор або інший предмет і трохи посунь. Відпусти, щоб він покотився.':Passage[S.stage][2]);suspendSound()}
 else if(audio)wakeSound();
 stamp=performance.now()
}
$('pause').onclick=()=>pause(true);$('resume').onclick=()=>pause(false);
$('reset').onclick=$('again').onclick=()=>{restart();pause(false)};
$('full').onclick=async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen()}catch{$('full').hidden=true}};
function reduce(yes){calm=yes;$('reduce').setAttribute('aria-pressed',yes);uiText('reduce',calm?'Звичайний рух':'Менше руху')}
$('reduce').onclick=()=>reduce(!calm);
$('fpsButton').onclick=()=>{let a=$('fps');a.hidden=!a.hidden;uiText('fpsButton',a.hidden?'Показати FPS':'Сховати FPS')};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&S.live&&!paused)pause(true)});
window.addEventListener('resize',screenSize);

let stamp=performance.now(),slowFrames=0;
function restart(){
 cancelInput();fresh();prior=-1;setupZoom=0;simTime=simulated=0;frameCount=statAt=0;
 resetBodies();resetMount();resetGrains();drawGrains();Melt.reset();ShowFX.reset();HeistSound.reset();
 for(const info of trace.values()){info.stamp=-1;info.bounce=-10;info.trail=[];info.touch=-30;info.earned=0}
 for(const b of planks)Object.assign(b,{load:0,speed:0,y:0,life:0,damage:0});
 for(const a of canGrab){a.scale.setScalar(1);a.visible=true}
 for(const m of quarters)m.visible=false;
 Tide.reset();Gravity.reset();take.clear();syncPose();
 if(typeof Oil!=='undefined')Oil.reset()
}
function tick(dt,elapsed){
 if(!S.live){
  // No physics time, pressure, animation or recorded frames during a preview.
  t=0;lens(0);
  if(typeof previewFrame==='function')previewFrame();
  return
 }
 t+=dt;
 if(grip?.wheel&&t>=grip.expires)freeHand(grip);
 sceneStep(dt);lens(dt);
 if(grip&&action)aimGrip(action);
 physicsStep(dt);
 if(enabled)HeistSound.tick(dt,[0,3,5,8,1,7][S.stage],intensity);
 updateStage(dt);
 const film=S.stage===4,fade=ramp(.54,.09,K.stars);
 const melt=film?0:K.melt*fade*max(.04,1-.51*K.fly-.44*K.ocean);
 Melt.update(dt,t,grip,melt>.03?melt:0);
 Oil.update(dt,tideEnergy());
 occlusion();
 ShowFX.update(dt,t,intensity*(calm?.25:1));
 draw();marks();ui();
 frameCount++;statAt+=elapsed;
 if(statAt>=1){
  const rate=frameCount/statAt;uiText('fps',Math.round(rate)+' FPS');
  slowFrames=rate<43?slowFrames+1:0;
  if(slowFrames>=2&&renderScale>.66){renderScale*=.84;screenSize();slowFrames=0}
  frameCount=statAt=0
 }
}
function frame(now){
 const elapsed=(now-stamp)/1000;stamp=now;
 if(!document.hidden&&!paused&&elapsed>0)tick(min(.054,elapsed),elapsed);
 requestAnimationFrame(frame)
}
reduce(matchMedia('(prefers-reduced-motion: reduce)').matches);
screenSize();restart();tick(0,0);Gravity.capture();
$('loading').style.opacity=0;setTimeout(()=>$('loading').hidden=true,375);
stamp=performance.now();requestAnimationFrame(frame);
})();
