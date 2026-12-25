/* Big scenes: weather, terrain, liquid metal, cloth, and two windows to look out of */
(function () {
  'use strict';
  const AG = window.AG, TAU = AG.TAU, clamp = AG.clamp, mod = AG.mod;

  AG.shader({
    id: 'storm-cell', flash: true, name: 'Storm Cell', cat: 'nature', desc: 'A lone thunderstorm turns slowly over the plains, lit from inside by its own lightning.', tags: ['storm', 'lightning', 'clouds', 'supercell', 'weather', 'plains'], scale: 0.42,
    opts: { bolts: [0, 2, 1, 'Lightning'], turn: [0, 3, 1, 'Rotation'], light: { sel: ['Last light', 'Moonlight', 'Green sky'], label: 'Light' } },
    frag: `
vec3 LP; float LI;
float wid(){return 5.2+.9*R.x/R.y;}
float dens(vec3 p,int fine){
 vec3 q=p; float r=length(q.xz),h=p.y; if(h<.55||h>5.6) return 0.;
 float rad=mix(3.7,2.3,S(.8,2.5,h)); rad=mix(rad,wid(),pow(S(2.9,4.7,h),1.6));
 if(r>rad*1.7) return 0.;
 float tw=T*.045*o_turn*(1.+1.6/(r+.7))+h*.35*S(3.4,.8,h); vec3 w=q; w.xz=rot(-tw)*w.xz;
 float n=fine>0?fbm3(w*vec3(.85,1.15,.85)+vec3(SEED,-T*.02,0.)):.62*vn3(w*vec3(.85,1.15,.85)+vec3(SEED,-T*.02,0.))+.16;
 float band=sin(h*8.5+n*4.+r*.7)*.13*S(3.2,1.2,h);
 float d=(rad-r)/rad*1.25+(n-.47)*2.1+band;
 d*=S(.62+.35*n,1.15,h)*S(5.5,4.7+.3*n,h);
 return clamp(d*1.9,0.,1.);
}
void bolt(float t){ LI=0.; LP=vec3(0.,2.5,0.); if(o_bolts<=0.) return; float per=2.3/o_bolts,c=floor(t/per),f=fract(t/per)*per,k=h11(c*7.7+SEED); if(k<.18) return; float d0=h11(c*3.1+SEED)*.5; f-=d0; if(f<0.) return;
 float fl=exp(-f*7.)+.75*exp(-max(0.,f-.13)*9.)*step(.13,f)+.4*exp(-max(0.,f-.31)*8.)*step(.31,f); vec2 a=h22(vec2(c,SEED)); LP=vec3((a.x-.5)*4.4,1.3+a.y*2.9,(h11(c+.4)-.65)*2.4); LI=fl*(.6+.8*h11(c*1.9)); }
void main(){
 vec2 p=(gl_FragCoord.xy-.5*R)/min(R.y,R.x*.95); if(R.x<R.y) p.y-=.10; bolt(T);
 vec3 ro=vec3(0.,.32,-11.5),rd=normalize(vec3(p.x,p.y+.19,1.32));
 vec3 skyT=o_light<.5?vec3(.034,.050,.092):o_light<1.5?vec3(.012,.02,.045):vec3(.03,.07,.075), skyH=o_light<.5?vec3(.62,.27,.12):o_light<1.5?vec3(.10,.15,.25):vec3(.30,.40,.24), sunC=o_light<.5?vec3(.86,.40,.22):o_light<1.5?vec3(.34,.44,.66):vec3(.55,.68,.42);
 vec3 sd=normalize(vec3(-.75,.16,-.35));
 float up=max(rd.y,0.); vec3 col=mix(skyH,skyT,1.-exp(-up*6.5)); col=mix(col,skyH*1.1,exp(-up*26.)*.55); col+=skyH*.35*exp(-abs(rd.x+1.1)*1.6)*exp(-up*8.);
 {vec2 st=rd.xy*230.;vec2 id=floor(st);float s=h21(id+SEED);if(s>.994&&rd.y>.12)col+=vec3(.7,.8,1.)*S(.45,0.,length(fract(st)-.5))*S(.12,.4,rd.y)*(.4+.6*h11(s*91.))*(o_light<.5?.45:1.);}
 float tr=1.; vec3 ac=vec3(0.);
 if(rd.y>-.02){ float t0=3.5,t1=21.; float dt=(t1-t0)/54., t=t0+dt*h21(gl_FragCoord.xy+fract(T)*37.);
  for(int i=0;i<54;i++){ vec3 q=ro+rd*t; if(q.y>5.7) break; float d=dens(q,1); if(d>.01){
    float sh=dens(q+sd*.55,0)*.9+dens(q+sd*1.4,0)*.7; float hy=S(.6,5.,q.y);
    vec3 am=mix(skyH*.05+vec3(.012,.016,.020),vec3(dot(skyT,vec3(.4)))*vec3(.9,.95,1.1)+vec3(.018,.021,.027),hy); vec3 li=am+sunC*exp(-sh*2.4)*(.10+.62*hy)*.80;
    vec3 dl=q-LP; li+=vec3(.72,.80,1.25)*LI*(3.6*exp(-dot(dl,dl)*.62)+.32*exp(-dot(dl,dl)*.09));
    float a=1.-exp(-d*dt*4.2); ac+=tr*a*li; tr*=1.-a; if(tr<.02) break; } t+=dt; } }
 col=col*tr+ac;
 /* rain under the base */
 {float x=p.x*8.7; float w=S(2.7,.3,abs(x-.8)); float rs=.55+.45*vn(vec2(x*7.+p.y*2.,T*1.6+p.y*3.)); float yb=S(-.20,-.02,p.y)*0.+S(.06,-.06,p.y)*S(-.24,-.17,p.y); col=mix(col,mix(vec3(.10,.12,.16),skyH*.32,.35)+vec3(.5,.55,.8)*LI*.10,w*rs*yb*.62);}
 /* a stroke that reaches the ground */
 if(LI>.02&&LP.y<2.5){float bx=LP.x*.112,y0=-.185,y1=.02,yy=clamp((p.y-y0)/(y1-y0),0.,1.); float j=0.,am=.030; vec2 q=vec2(p.y*22.,LP.x*9.); for(int i=0;i<4;i++){j+=(vn(q)-.5)*am;q*=2.1;am*=.55;} float d=abs(p.x-bx-j*(1.2-yy)); if(p.y<y1+.02&&p.y>y0) col+=vec3(.8,.87,1.2)*LI*(S(.0022,.0,d)*2.6+.0011/(d+.0022)*.55);}
 /* the plain */
 float hz=-.187+.004*vn(vec2(p.x*9.,SEED))+.0015*vn(vec2(p.x*60.,3.)); float tree=0.; {float tx=p.x*26.+SEED;float id=floor(tx);float has=step(.72,h11(id*1.7));float q=abs(fract(tx)-.5)*2.;tree=has*sqrt(max(0.,1.-q*q*1.6))*(.004+.009*h11(id*3.3))*(.8+.35*vn(vec2(p.x*420.,id)));}
 if(p.y<hz+tree){ float k=(hz+tree-p.y); vec3 gr=mix(vec3(.030,.034,.030),skyH*.085,S(.16,0.,k)); float z=.05/(hz-p.y+.008); float rowx=p.x*z; gr*=.72+.5*vn(vec2(rowx*36.,z*5.))+.18*sin(rowx*150.)*S(.9,.2,z); gr+=vec3(.35,.42,.62)*LI*.16*exp(-abs(p.x-LP.x*.1)*1.8)*(.35+S(0.,.12,k)); if(p.y>hz-.0006) gr=vec3(.012,.014,.016); col=gr;
  vec2 hp=(p-vec2(-.33,hz-.004)); float hs=max(abs(hp.x)-.010,abs(hp.y-.004)-.006); if(hs<0.) col=vec3(.01); if(max(abs(hp.x-.003)-.0016,abs(hp.y-.004)-.002)<0.) col=vec3(1.3,.8,.35); }
 col=aces(col*1.15); O=vec4(col+dither(),1.);
}`,
  });

  AG.shader({
    id: 'ferrofluid', name: 'Ferrofluid', cat: 'physics', desc: 'Black liquid metal grows spikes as a magnet passes, and follows the music when there is some.', tags: ['magnet', 'liquid', 'music', 'physics', 'black', 'metal'], scale: 0.6,
    opts: { spikes: [60, 420, 190, 'Spikes', 10], pull: [0.2, 2, 1, 'Magnet'], light: { sel: ['Studio', 'Palette', 'One lamp'], label: 'Lighting' }, pal: 'After hours' },
    frag: `
float CW,PH;
vec2 fib(vec3 p,float n){ const float PHI=1.61803399; float k=max(2.,floor(log2(n*PI*2.2360680*(1.-p.z*p.z)+1e-4)/log2(PHI+1.))); float Fk=pow(PHI,k)/2.2360680; vec2 F=vec2(floor(Fk+.5),floor(Fk*PHI+.5)); vec2 ka=2.*F/n,kb=TAU*(fract((F+1.)*PHI)-(PHI-1.)); mat2 iB=mat2(ka.y,-ka.x,kb.y,-kb.x)/(ka.y*kb.x-ka.x*kb.y); vec2 c=floor(iB*vec2(atan(p.y,p.x),p.z-1.+1./n)); float d=8.,j=0.; for(int s=0;s<4;s++){ float i=clamp(dot(F,vec2(float(s&1),float(s>>1))+c),0.,n-1.); float ph=TAU*fract(i*PHI),q=1.-(2.*i+1.)/n,st=sqrt(max(0.,1.-q*q)); vec3 v=vec3(cos(ph)*st,sin(ph)*st,q)-p; float sd=dot(v,v); if(sd<d){d=sd;j=i;} } return vec2(sqrt(d),j); }
vec3 mag(){float t=T*.42+PH;return normalize(vec3(cos(t)*1.1,sin(t*1.37)*.9,-.55+.7*sin(t*.61)));}
vec3 M;
float map(vec3 p){ float r=length(p); if(r>1.45) return r-1.35; vec3 n=p/max(r,1e-3); n.xz=rot(.25*T*.3+PH)*n.xz; vec3 m=M; m.xz=rot(.25*T*.3+PH)*m.xz; float f=S(-.55,1.,dot(n,m)); float beat=A.x*.65+A.w*.25; float st=o_pull*(.10+.30*f*f)*(.55+.45*sin(T*.9+PH*2.)*.5+.9*beat); vec2 q=fib(n.xzy,o_spikes); float w=2.1/sqrt(o_spikes); float k=clamp(1.-q.x/w,0.,1.); float sp=k*k*(1.6-.6*k)*st*(.75+.5*h11(q.y+1.)); float wob=.035*sin(n.x*3.+T*1.3)*sin(n.y*4.-T)+.05*f; return (r-.68-wob-sp)*.34; }
vec3 nor(vec3 p){vec2 e=vec2(.0022,-.0022);return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
float box(vec3 d,vec3 n,vec3 u,vec2 s,float soft){float k=dot(d,n);if(k<=0.)return 0.;vec3 q=d/k-n;vec3 v=cross(n,u);vec2 c=abs(vec2(dot(q,v),dot(q,u)))-s;return S(soft,0.,max(c.x,c.y));}
vec3 env(vec3 d){ vec3 a=o_light<.5?vec3(1.):P[1],b=o_light<.5?vec3(.55,.72,1.):P[2],c=o_light<.5?vec3(1.,.72,.5):P[4]; vec3 e=vec3(.012,.013,.018)+.03*b*S(-.2,1.,d.y); e+=a*2.5*box(d,normalize(vec3(-.45,.9,-.5)),normalize(vec3(.3,.45,.6)),vec2(.42,.16),.05); if(o_light<1.5){ e+=b*1.5*box(d,normalize(vec3(.95,.25,-.25)),vec3(0,1,0),vec2(.10,.75),.05); e+=c*1.2*box(d,normalize(vec3(-.95,-.05,.25)),vec3(0,1,0),vec2(.08,.85),.06); e+=b*.35*S(.55,1.,-d.y); } return e; }
void main(){
 vec2 p=(gl_FragCoord.xy-.5*R)/R.y; float asp=R.x/R.y,sm=max(1.,.86/asp),n=max(1.,floor(asp/1.45+.5)); CW=asp/n; float id=floor((p.x+asp*.5)/CW); vec2 q=vec2(p.x+asp*.5-(id+.5)*CW,p.y); PH=id*2.17+SEED; M=mag();
 vec3 ro=vec3(0.,.15,-3.4),rd=normalize(vec3(q.x*sm,q.y*sm-.02,1.32));
 vec3 bg=mix(P[0]*.55,vec3(.010,.011,.016),.5)+(o_light<.5?vec3(.05,.07,.11):P[2]*.13)*exp(-dot(p-vec2(0.,.1),p-vec2(0.,.1))*vec2(1.1).x/(.4+asp*.3)); vec3 col=bg;
 float t=1.9,h=0.;bool hit=false; for(int i=0;i<128;i++){h=map(ro+rd*t);if(h<.0008*t){hit=true;break;}t+=h;if(t>5.2)break;}
 float fy=-1.12;
 if(!hit&&rd.y<0.){ float tf=(fy-ro.y)/rd.y; vec3 f=ro+rd*tf; float d=length(f.xz); vec3 rr=reflect(rd,vec3(0,1,0)); float sh=S(.2,1.5,d); vec3 c2=bg*.55; float t2=.05; bool h2=false; if(d<2.2) for(int i=0;i<34;i++){float g=map(f+rr*t2);if(g<.006){h2=true;break;}t2+=g*1.6;if(t2>3.)break;} if(h2){vec3 q2=f+rr*t2;vec3 m2=nor(q2);c2=env(reflect(rr,m2))*.42+.004;} col=mix(c2*(.35+.65*sh),bg,S(.2,4.2,tf-3.)); }
 if(hit){ vec3 q3=ro+rd*t,m=nor(q3),r=reflect(rd,m); float fr=.09+.91*pow(1.-max(0.,dot(-rd,m)),5.); float ao=clamp(map(q3+m*.16)/(.16*.42),0.,1.); col=env(r)*(fr*.8+.30)*(.25+.75*ao)+vec3(.004,.005,.008); float tip=S(.80,1.12,length(q3)); col+=(o_light<.5?vec3(.35,.55,1.):P[3])*tip*A.x*.10; }
 col=aces(col*1.35); O=vec4(pow(col,vec3(.8))+dither(),1.);
}`,
  });

  AG.shader({
    id: 'above-the-clouds', name: 'Above the Clouds', cat: 'nature', desc: 'Peaks like islands in a slow white sea, from first light to the stars and round again.', tags: ['clouds', 'mountains', 'calm', 'sunrise', 'flight', 'sky'], scale: 0.4,
    opts: { time: { sel: ['Whole day', 'Sunrise', 'Midday', 'Dusk', 'Night'], label: 'Time of day' }, peaks: [0, 1.5, 1, 'Peaks'], puff: [0.5, 1.6, 1, 'Cloud height'] },
    frag: `
vec3 SD,SC,ZT,ZH; float NI;
void sky(){ float d=o_time<.5?fract(T/420.+h11(SEED)*.3+.02):o_time<1.5?.03:o_time<2.5?.25:o_time<3.5?.475:.75; float e=sin(d*TAU); SD=normalize(vec3(cos(d*TAU)*.95,max(e,-.25)*.8+.045,.75)); float day=S(-.05,.45,e),tw=S(-.32,.02,e)*S(.55,.05,e); NI=S(.02,-.3,e);
 ZT=mix(vec3(.010,.018,.050),vec3(.10,.27,.60),day)+vec3(.10,.07,.16)*tw; ZH=mix(vec3(.035,.055,.11),vec3(.62,.76,.90),day)+vec3(.85,.36,.16)*tw; SC=mix(vec3(1.25,.55,.26),vec3(.98,.93,.85),S(.05,.5,e))*(1.-NI)+vec3(.16,.22,.36)*NI; if(NI>.5) SD=normalize(vec3(-.45,.42,.8)); }
vec3 dome(vec3 d){ float y=max(d.y,0.); vec3 c=mix(ZH,ZT,1.-exp(-y*4.2)); float s=max(dot(d,SD),0.); c+=SC*(.55*pow(s,18.)+.25*pow(s,5.))*(1.-.75*NI); c+=SC*S(.9994,.9998,s)*(NI>.5?5.5:9.); if(NI>.05){vec2 q=d.xy/(d.z+.3)*150.;vec2 i=floor(q);float h=h21(i);if(h>.985)c+=NI*vec3(.8,.88,1.)*S(.5,.0,length(fract(q)-.5))*S(.02,.3,d.y)*(.3+.9*h11(h*77.))*(.8+.2*sin(T*2.+h*900.)); float mw=exp(-pow(dot(d.xy,vec2(.5,-.86))+.24,2.)*16.);c+=NI*vec3(.10,.11,.17)*mw*fbm(d.xy*7.+3.)*1.2;} return c; }
float rg(vec2 p){ float s=0.,a=.52,w=1.; for(int i=0;i<5;i++){ float n=1.-abs(vn(p)*2.-1.); n*=n; s+=a*n*w; w=clamp(n*1.6,0.,1.); p=rot(.7)*p*2.07+11.; a*=.5; } return s; }
float hill(vec2 p,float y){ float h=-2.; vec2 g=floor(p/7.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=g+vec2(x,y),w=p-(c+.5)*7.;if(dot(w,w)>62.)continue;vec2 r=h22(c+SEED);if(r.x*r.y+.18>.75*o_peaks+.08)continue;vec2 o=(c+.25+.5*r)*7.;vec2 q=rot(r.x*6.)*(p-o);float d=length(q*vec2(1.,.55+.4*r.y));h=max(h,(1.35+1.5*r.x)*o_peaks*exp(-d*d*.20)-.25-.10*d);} if(h<-1.) return h; float up=h*.62+max(h+.45,0.)*1.2-.22; if(y>up+.3) return up; /* well above it: no need for the rock's detail */ return h*.62+(h+.45)*rg(p*.52+vec2(3.,SEED))*1.15-.22; }
float cl(vec3 p,int o){ float top=(vn(p.xz*.21+SEED+T*.004)*.75+vn(p.xz*.62+SEED)*.35-.32)*1.15*o_puff-.12; float d=(top-p.y)*1.9; if(d<-1.1) return 0.; vec3 q=p*vec3(.85,1.25,.85)+vec3(T*.02,-T*.012,0.); float n=.55*vn3(q)+.28*vn3(q*2.1+4.); if(o>0) n+=.14*vn3(q*4.4+9.)+.06*vn3(q*9.); return clamp((d+(n-.47)*2.5)*1.6,0.,1.); }
void main(){
 vec2 p=(gl_FragCoord.xy-.5*R)/R.y; sky(); float z=T*.22; vec3 ro=vec3(sin(z*.05)*3.,1.42+.10*sin(T*.05),z),rd=normalize(vec3(p.x,p.y-.17,1.12)); rd.xz=rot(.10*sin(T*.023))*rd.xz; rd.xy=rot(.02*sin(T*.07))*rd.xy;
 vec3 col=dome(rd); float tm=60.;
 if(o_peaks>.01&&rd.y<.28){ float t=.6; float hi=2.0+2.6*o_peaks,tp=t,hp=1.; for(int i=0;i<72;i++){ vec3 q=ro+rd*t; if(q.y>hi||q.y<-.7) break; float h=q.y-hill(q.xz,q.y); if(h<.002*t){ tm=mix(tp,t,clamp(hp/max(hp-h,1e-4),0.,1.)); vec3 r=ro+rd*tm; h=r.y-hill(r.xz,-9.); tm+=clamp(h,-.05,.05)*.6; break; } tp=t; hp=h; t+=max(.02+.005*t,h*.42); if(t>42.) break; } if(tm<59.){ vec3 q=ro+rd*tm; float e=.008*tm+.012,h0=hill(q.xz,-9.); vec3 n=normalize(vec3(h0-hill(q.xz+vec2(e,0.),-9.),e,h0-hill(q.xz+vec2(0.,e),-9.))); float sn=S(.42,.70,n.y+.22*vn(q.xz*6.)-.10+.10*q.y); vec3 al=mix(vec3(.13,.125,.14),vec3(.86,.89,.95),sn); float df=max(dot(n,SD),0.); float sh=S(-.15,.35,q.y+SD.y*.8-hill(q.xz+SD.xz*.9,-9.)); col=al*(SC*df*sh*1.25+mix(ZH,ZT,.5)*(.30+.35*n.y)); col=mix(col,dome(normalize(vec3(rd.x,.02,rd.z))),1.-exp(-tm*.032)); } }
 float tr=1.;vec3 ac=vec3(0.); if(rd.y<.10){ float top=1.05*o_puff; float a=rd.y<0.?max(0.,(top-ro.y)/rd.y):0.; if(ro.y>top&&rd.y>=0.) a=1e3; float b=min(tm,a+13.+max(0.,30.*(rd.y+.10))); float n=28.,dt=max(.06,(b-a)/n),t=a+dt*h21(gl_FragCoord.xy+fract(T)*19.); vec3 far=dome(normalize(vec3(rd.x,.015,rd.z)));
  if(a<44.) for(int i=0;i<30;i++){ if(t>b||t>46.) break; vec3 q=ro+rd*t; float d=cl(q,t<9.?1:0); if(d>.01){ float s1=cl(q+normalize(SD+vec3(0,.35,0))*.30,0),s=s1*.45+cl(q+SD*.95,0)*.55; float df=clamp((d-s1)*1.0+.42,0.,1.); vec3 li=SC*df*(exp(-s*1.5)*.80+.10)+mix(ZH,ZT,.70)*(.10+.30*S(-.7,.5,q.y))*(.55+.45*df); li+=SC*pow(max(dot(rd,SD),0.),7.)*.55*exp(-s*1.2); li=mix(li,far,1.-exp(-t*.045)); float al=1.-exp(-d*dt*5.5); ac+=tr*al*li; tr*=1.-al; if(tr<.02) break; } t+=dt*(1.+t*.012); }
  float gone=S(24.,46.,b)*step(rd.y,.0); col=mix(col,far,gone*.9*step(59.,tm)); }
 col=col*tr+ac; col=aces(col*1.08); O=vec4(pow(col,vec3(.86))+dither(),1.);
}`,
  });

  AG.shader({
    id: 'gyroid', name: 'Gyroid', cat: 'science', desc: 'Drift through the endless curved lattice found in butterfly wings and 3D-printed infill.', tags: ['math', '3d printing', 'lattice', 'surface', 'tunnel', 'calm'], scale: 0.6,
    opts: { cell: [0.6, 1.8, 1, 'Cell size'], wall: [0.02, 0.4, 0.13, 'Wall'], skin: { sel: ['Pearl', 'Printed layers', 'Glowing edges'], label: 'Surface' }, pal: 'Ultraviolet' },
    frag: `
float K; float gy(vec3 p){return dot(sin(p),cos(p.yzx));}
float map(vec3 p){ vec3 q=p*K; float g=gy(q); float w=o_wall*(1.+.5*sin(p.z*.35+T*.2)); float d=(abs(g)-w*2.)/(K*1.75); float tun=.42-length(p.xy-vec2(sin(p.z*.31),cos(p.z*.27))*.55); return max(d,tun); }
void main(){
 vec2 p=(gl_FragCoord.xy-.5*R)/R.y; K=3.1/o_cell; float z=T*.32; vec3 ro=vec3(sin(z*.31)*.55,cos(z*.27)*.55,z),rd=normalize(vec3(p,.95)); rd.xy=rot(T*.035)*rd.xy; rd.xz=rot(.32*sin(T*.06))*rd.xz; rd.yz=rot(.22*sin(T*.047+1.))*rd.yz;
 float t=.05,gl=0.; bool hit=false; for(int i=0;i<110;i++){ float d=map(ro+rd*t); gl+=.012/(.03+abs(d)); if(d<.0008*t+.0005){hit=true;break;} t+=d*.62; if(t>13.)break; }
 vec3 fog=P[0]*.55; vec3 col=fog; vec3 lp=ro+vec3(0.,0.,2.7);
 if(hit){ vec3 q=ro+rd*t; vec2 e=vec2(.0015,-.0015); vec3 n=normalize(e.xyy*map(q+e.xyy)+e.yyx*map(q+e.yyx)+e.yxy*map(q+e.yxy)+e.xxx*map(q+e.xxx)); if(o_skin>.5&&o_skin<1.5) n=normalize(n+vec3(0.,.42*sin(q.y*150.),0.)*S(7.,1.5,t)); vec3 l=lp-q; float ld=length(l); l/=ld; float df=max(dot(n,l),0.),fr=pow(1.-max(dot(-rd,n),0.),3.); float side=S(-.2,.2,gy(q*K)); vec3 a=mix(pal(q.z*.045+.05),pal(q.z*.045+.38),side); float ao=clamp(.45+map(q+n*.14)*3.6,0.,1.); vec3 h=normalize(l-rd); float sp=pow(max(dot(n,h),0.),o_skin>.5?18.:70.);
  col=a*(df*2.2/(1.+ld*ld*.22)+.20+.18*n.y)*ao+sp*.9*ao/(1.+ld*.3)+pal(q.z*.045+.7)*fr*.55*ao; if(o_skin>1.5){ float ed=S(.10,.0,abs(abs(gy(q*K))-o_wall*2.)*.0+abs(.42-length(q.xy-vec2(sin(q.z*.31),cos(q.z*.27))*.55))); float ln=S(.07,.0,abs(fract(gy(q.zxy*K*.5)*1.5+T*.05)-.5)); col=a*.10*ao+pal(q.z*.06+T*.02)*(ed*1.8+ln*1.3)+fr*.35*a; }
  col=mix(col,fog,1.-exp(-t*t*.021)); }
 col+=pal(z*.045+.6)*gl*.0075; col+=pal(z*.045+.25)*.05*exp(-length(p)*2.2); col=aces(col*1.2); O=vec4(pow(col,vec3(.9))+dither(),1.);
}`,
  });

  AG.shader({
    id: 'silk', name: 'Silk', cat: 'art', desc: 'Heavy cloth folding over itself in a slow breeze. Dark, quiet and easy to fall asleep to.', tags: ['cloth', 'fabric', 'calm', 'soft', 'night', 'minimal'], scale: 0.6,
    opts: { folds: [0.5, 2, 1, 'Folds'], sheen: [0.2, 1.6, 1, 'Sheen'], weave: { on: true, label: 'Show the weave' }, pal: 'Cherry' },
    frag: `
float ht(vec2 p){ float t=T*.055; p*=o_folds; p=rot(-.42)*p; vec2 w=vec2(vn(p*.9+vec2(t,SEED)),vn(p*.9+vec2(SEED+7.,-t))); p+=(w-.5)*1.5; float a=sin(p.y*3.1+vn(p*vec2(.7,1.4)+t)*5.+t*2.2); float b=sin(p.y*7.3+p.x*.9+vn(p*vec2(.5,2.2)-t*1.3)*6.); float r=1.-sqrt(a*a+.012); return a*.34+b*.10*(.4+.6*w.x)+r*r*.16+vn(p*3.)*.05; }
void main(){
 vec2 p=(gl_FragCoord.xy-.5*R)/R.y; float e=.0035; float h=ht(p); vec2 g=vec2(ht(p+vec2(e,0.))-h,ht(p+vec2(0.,e))-h)/e; vec3 n=normalize(vec3(-g*.62,1.));
 vec3 l=normalize(vec3(-.55+.35*sin(T*.05),.62,.55)),v=vec3(0,0,1),hv=normalize(l+v); vec2 tg=normalize(vec2(g.y,-g.x)+1e-4); vec3 td=normalize(vec3(tg,dot(tg,g)*.3)); float th=dot(td,hv); float an=pow(max(0.,sqrt(max(0.,1.-th*th))),46.)*S(-.1,.55,dot(n,l)); float df=max(dot(n,l),0.);
 float k=p.x*.10+p.y*.05+h*.16+SEED; vec3 a=mix(P[1],P[2],S(.25,.75,.5+.5*sin(k*TAU*.5))); a=mix(a,P[3],.35*S(.4,1.,.5+.5*sin(k*5.+2.)));
 float cav=S(-.55,.25,h); vec3 col=a*(.035+.42*pow(df,1.7))*(.28+.72*cav); col+=mix(a,vec3(1.),.42)*an*.50*o_sheen*cav; col+=P[4]*pow(1.-n.z,2.6)*.20*o_sheen;
 if(o_weave>.5){ vec2 q=(gl_FragCoord.xy+g*2.)/max(1.,R.y/900.); q=rot(-.42)*q; float wv=sin(q.x*2.4)*sin(q.y*2.4); col*=1.+.05*wv; }
 col*=1.-.32*dot(p*vec2(.35,.9),p*vec2(.35,.9)); O=vec4(pow(aces(col*1.35),vec3(.92))+dither(),1.);
}`,
  });

  AG.shader({
    id: 'canyon-flight', name: 'Canyon Flight', cat: 'places', desc: 'Low over a river between banded walls, bend after bend, as the sun swings round.', tags: ['canyon', 'desert', 'river', 'flight', 'rock', 'landscape'], scale: 0.5,
    opts: { rock: { sel: ['Red sandstone', 'Grey slate', 'Another world'], label: 'Rock' }, wide: [0.6, 1.8, 1, 'Width'], hour: { sel: ['Turning', 'Morning', 'Noon', 'Evening'], label: 'Light' } },
    frag: `
float cx(float z){return sin(z*.115+SEED)*2.3+sin(z*.043+1.7)*4.6;}
float det;
float hgt(vec2 p){ float d=abs(p.x-cx(p.y))/o_wide; float n=vn(p*.42+SEED)*1.0+vn(p*1.05)*.5; float x=d+(n-.75)*1.25; float w=S(.55,3.3,x); float h=w*3.6+S(3.,9.,x)*1.3; h+=S(.45,1.,x)*(vn(p*2.6)*.26+vn(p*6.1)*.11*det); float s=.46; float f=h/s+.35*vn(p*.8); float st=(floor(f)+S(.30,.92,fract(f)))*s; h=mix(h,st,.74*S(.25,1.1,h)); return h-.20+.10*S(.9,.2,x)*0.-.10*S(.75,.35,x); }
vec3 nor(vec2 p,float e){return normalize(vec3(hgt(p-vec2(e,0.))-hgt(p+vec2(e,0.)),2.*e,hgt(p-vec2(0.,e))-hgt(p+vec2(0.,e))));}
vec3 L,LC,SKT,SKH;
vec3 sky(vec3 d){ vec3 c=mix(SKH,SKT,1.-exp(-max(d.y,0.)*3.6)); float s=max(dot(d,L),0.); c+=LC*(.22*pow(s,6.)+.5*pow(s,60.)+6.*S(.9993,.9997,s)); float cl=fbm(d.xz/(d.y+.16)*1.1+T*.008); c=mix(c,LC*.55+SKH*.5,S(.52,.86,cl)*S(.02,.3,d.y)*.6); return c; }
vec3 land(vec3 q,float t){ vec3 n=nor(q.xz,.004*t+.006); float y=q.y+vn(q.xz*.7)*.22; float b=vn(vec2(y*7.5,3.+SEED)),b2=vn(vec2(y*23.,9.)); vec3 A1,A2,A3; if(o_rock<.5){A1=vec3(.60,.25,.13);A2=vec3(.82,.50,.30);A3=vec3(.36,.13,.09);}else if(o_rock<1.5){A1=vec3(.27,.29,.32);A2=vec3(.47,.48,.49);A3=vec3(.14,.155,.18);}else{A1=vec3(.24,.20,.42);A2=vec3(.24,.55,.56);A3=vec3(.13,.09,.24);} vec3 a=mix(A1,A2,S(.35,.75,b)); a=mix(a,A3,S(.60,.85,b2)*.75); a*=.72+.5*vn(q.xz*9.+y*4.); float fl=S(.72,.95,n.y); vec3 sand=o_rock<.5?vec3(.74,.50,.33):o_rock<1.5?vec3(.40,.41,.36):vec3(.35,.40,.55); vec3 gr=o_rock<1.5?vec3(.24,.30,.13):vec3(.10,.42,.38); a=mix(a,mix(sand,gr,S(.45,.7,vn(q.xz*2.3))*S(1.1,.1,q.y)),fl*.75);
 float sh=1.,s=.06; for(int i=0;i<20;i++){ vec3 w=q+L*s; float d=w.y-hgt(w.xz); sh=min(sh,.5+9.*d/s); if(sh<.02||w.y>5.4) break; s+=clamp(d*.75,.07,.6);} sh=S(0.,1.,sh); float df=max(dot(n,L),0.); float ao=.42+.58*S(-.2,3.,q.y+.8); vec3 c=a*(LC*df*sh*1.55+SKT*(.30+.45*n.y)*ao+LC*A1*.22*max(0.,dot(n,normalize(vec3(-L.x,.2,-L.z))))*ao); return c; }
float march(vec3 ro,vec3 rd,float t,int n){ for(int i=0;i<n;i++){ vec3 q=ro+rd*t; float h=q.y-hgt(q.xz); if(h<.0018*t) return t; t+=clamp(h*.42,.012*t*.35+.004,1.6); if(t>42.||q.y>6.4) return -1.; } return t; }
void main(){
 vec2 p=(gl_FragCoord.xy-.5*R)/R.y; det=1.; float a=o_hour<.5?T*.012+SEED:o_hour<1.5?.5:o_hour<2.5?1.45:2.65; float el=.36+.36*sin(a); L=normalize(vec3(cos(a)*.85,el+.10,.62)); float lo=S(.62,.15,el); LC=mix(vec3(1.08,1.,.90),vec3(1.30,.68,.36),lo); SKT=o_rock<1.5?mix(vec3(.17,.36,.68),vec3(.19,.27,.50),lo):mix(vec3(.20,.14,.40),vec3(.13,.07,.27),lo); SKH=o_rock<1.5?mix(vec3(.66,.76,.86),vec3(.96,.62,.42),lo):mix(vec3(.42,.62,.72),vec3(.92,.48,.56),lo);
 float z=T*.62; vec3 ro=vec3(cx(z),.92+.16*sin(T*.11),z); vec3 to=vec3(cx(z+4.6)*.8+ro.x*.2,.98,z+4.6); vec3 f=normalize(to-ro); vec3 r=normalize(cross(vec3(0,1,0),f)); float rl=clamp((cx(z+3.)-2.*cx(z)+cx(z-3.))*-.055,-.22,.22); vec3 u=cross(f,r); vec2 q2=rot(rl)*p; vec3 rd=normalize(f*1.02+r*q2.x+u*(q2.y+.02));
 float t=march(ro,rd,.12,130); float tw=rd.y<0.?-ro.y/rd.y:1e3; vec3 col; vec3 sk=sky(rd);
 if(tw<1e2&&(t<0.||tw<t)){ vec3 q=ro+rd*tw; float fo=1./(1.+tw*.35); vec2 fl=vec2(q.x,q.z+T*.55); vec3 n=normalize(vec3((vn(fl*vec2(7.,2.4))-.5+.5*(vn(fl*vec2(17.,6.)+T)-.5))*.16*fo,1.,(vn(fl*vec2(6.,3.)+9.)-.5)*.12*fo)); vec3 rr=reflect(rd,n); rr.y=abs(rr.y); det=0.; float t2=march(q+vec3(0,.01,0),rr,.05,46); det=1.; vec3 rc=t2>0.?land(q+rr*t2,t2+tw)*.9:sky(rr); float fr=.10+.90*pow(1.-max(dot(-rd,n),0.),4.); vec3 deep=o_rock<.5?vec3(.13,.17,.13):o_rock<1.5?vec3(.05,.12,.14):vec3(.05,.16,.24); float dep=S(0.,.16,-hgt(q.xz)); col=mix(mix(deep*2.2,deep,dep)*(LC*.5+SKT*.6),rc,fr*.92+.05); col+=vec3(.9)*S(.55,.95,vn(fl*vec2(9.,3.)))*S(.06,.0,-hgt(q.xz))*.22; t=tw; }
 else if(t>0.) col=land(ro+rd*t,t); else { col=sk; t=60.; }
 if(t<59.) col=mix(col,sky(normalize(vec3(rd.x,.05,rd.z)))*.94,1.-exp(-t*t*.0016));
 col+=LC*.10*pow(max(dot(rd,L),0.),4.); col=aces(col*1.0); O=vec4(pow(col,vec3(.84))+dither(),1.);
}`,
  });

  AG.shader({
    id: 'window-seat', name: 'Window Seat', cat: 'places', desc: 'Somewhere over somewhere: city lights, cloud tops and a blinking wing, from a quiet cabin.', tags: ['airplane', 'travel', 'city lights', 'night', 'clouds', 'calm'], scale: 0.75,
    opts: { view: { sel: ['City at night', 'Cloud tops at sunrise', 'Moonlit coast'], label: 'Outside' }, wing: { on: true, label: 'Wing' }, seats: { sel: ['Fit the screen', 'One big window'], label: 'Windows' } },
    frag: `
float rr(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
/* lamps along streets on a ground plane, thinning out with distance */
vec3 town(vec2 g,float px){ vec3 c=vec3(0.); float f0=fbm(g*.045+SEED),dn=S(.36,.60,f0),core=S(.56,.74,f0); for(int k=0;k<2;k++){ float s=k==0?.55:.24; vec2 ar=floor(g/7.+.5*vn(g*.05)); vec2 q=rot(.35*h21(ar+SEED)+.2*float(k))*g/s,i=floor(q),f=fract(q)-.5; vec2 h=h22(i+float(k)*31.+SEED); float w=px/s,on=step(h.x,mix(.05,k==0?.80:.55,dn)); float a=S(.13+w*.7,.02,length(f+(h.yx-.5)*.25))/(1.+w*w*9.)+.10*min(1.,w*.8); vec3 ti=h.y<.60?vec3(1.,.58,.22):h.y<.86?vec3(1.,.84,.58):h.y<.96?vec3(.72,.86,1.):vec3(1.,.22,.15); c+=ti*a*on*(k==0?1.5:1.0)*mix(.10,1.,dn)*(.45+1.1*h.x); }
 vec2 m=rot(.42)*g/11.+.35*(vec2(vn(g*.05),vn(g*.05+9.))-.5); vec2 e=.5-abs(fract(m)-.5); for(int k=0;k<2;k++){ float d=k==0?e.x:e.y,al=k==0?m.y:m.x,w=px/11.; float dot2=S(.42,.15,abs(fract(al*30.+T*(k==0?.35:-.25))-.5)); c+=mix(vec3(1.,.56,.20),k==0?vec3(1.,.93,.80):vec3(1.,.30,.18),.45*dot2)*S(.012+w,.0,d)*(.30+.90*dot2/(1.+w*w*900.))*min(1.,.025/(w+.018))*mix(.22,1.,dn); }
 c+=vec3(1.,.60,.27)*(dn*.05+core*.12); return c; }
vec3 outside(vec2 p,vec2 fr){ float bank=.05*sin(T*.031); p=rot(bank)*p; float hz=.11+.012*sin(T*.05); float sp=T*.10; vec3 c; float y=p.y-hz;
 if(o_view<.5){ c=mix(vec3(.050,.055,.105),vec3(.006,.010,.030),S(0.,.55,y)); c+=vec3(.32,.15,.07)*exp(-abs(y)*16.)*.55; {vec2 s=p*210.;vec2 i=floor(s);float h=h21(i);if(y>.03&&h>.988)c+=vec3(.8,.88,1.)*S(.5,.05,length(fract(s)-.5))*S(.03,.3,y)*.8;}
  if(y<0.){ float d=.16/(-y+.0035); vec2 g=vec2(p.x*d*1.0+sp*1.6,d*1.25); float px=(d*d*3.2+d)/R.y; c=vec3(.010,.012,.022)+town(g*15.,px*15.)*exp(-d*.045); c=mix(c,vec3(.17,.09,.06),1.-exp(-max(0.,d-2.)*.030)); } }
 else if(o_view<1.5){ c=mix(vec3(1.02,.60,.34),vec3(.17,.30,.56),S(-.02,.52,y)); c+=vec3(1.,.42,.22)*exp(-abs(y)*9.)*.35; vec2 sn=vec2(-.32,hz+.045); float sd=length(p-sn); c+=vec3(1.,.72,.42)*(.020/(sd*sd+.018)*.55)+vec3(1.,.9,.7)*S(.034,.030,sd)*1.6;
  if(y<.02){ float d=.17/(max(-y,0.)+.012); vec2 g=vec2(p.x*d+sp,d*1.5); float h=fbm(g*.9+SEED),h2=fbm(g*.9+SEED+vec2(-.10,.16)); float li=clamp(.5+(h-h2)*4.2,0.,1.); vec3 k=mix(vec3(.36,.30,.46),vec3(1.05,.70,.50),li)*(.55+.62*h); float gap=S(.30,.42,h); k=mix(vec3(.12,.19,.33),k,gap); k=mix(k,vec3(.98,.63,.44),1.-exp(-d*.075)); c=mix(c,k,S(.016,-.010,y+.02*(fbm(vec2(p.x*7.+sp,2.))-.5))); } }
 else { vec2 mo=vec2(.24,hz+.21); float md=length(p-mo); c=mix(vec3(.075,.115,.20),vec3(.010,.020,.055),S(0.,.5,y))+vec3(.55,.66,.85)*(.0045/(md*md+.010))*.5+vec3(.95,.96,1.)*S(.026,.0245,md)*1.3; {vec2 s=p*200.;vec2 i=floor(s);float h=h21(i);if(y>.02&&h>.985)c+=vec3(.8,.88,1.)*S(.5,.05,length(fract(s)-.5))*.7*S(.02,.2,y);}
  if(y<0.){ float d=.16/(-y+.004); vec2 g=vec2(p.x*d+sp*1.3,d*1.3); float co=fbm(g*.16+SEED)-.47+.05*(fbm(g*1.3)-.5); vec2 rf=vec2((p.x-mo.x)*3.2,0.); float gl=exp(-rf.x*rf.x)*(.35+.65*S(.35,.75,vn(vec2(g.x*22.,g.y*30.+T*.7)))); vec3 sea=vec3(.012,.026,.055)+vec3(.50,.60,.78)*gl*.62*exp(-d*.02); vec3 ld=vec3(.010,.013,.018)+town(g*16.,(d*d*3.2+d)/R.y*16.)*.55*S(.0,.05,co); float sf=S(.010,.0,abs(co+.004*sin(T*.8+g.x*3.))); c=mix(sea,ld,S(0.,.006,co))+vec3(.42,.50,.62)*sf*.40*exp(-d*.05); c=mix(c,vec3(.075,.115,.20),1.-exp(-d*.030)); } }
 /* thin cloud sliding by, nearer than the ground */
 if(y<.05&&o_view!=1.){ float d=.075/(-y+.055); vec2 g=vec2(p.x*d+sp*2.6,d*2.); float k=S(.55,.80,fbm(g*1.6+SEED+4.)); vec3 kc=o_view<.5?vec3(.115,.085,.085):vec3(.20,.25,.35); c=mix(c,kc,k*.62*S(.05,-.06,y)); }
 if(o_wing>.5){ vec2 a=vec2(1.05,-.62),b=vec2(-.02,-.055); vec2 q=p-b; vec2 dr=normalize(a-b); float al=dot(q,dr),ac=dot(q,vec2(-dr.y,dr.x)); float ln=length(a-b); float wd=mix(.012,.21,clamp(al/ln,0.,1.4)); float m=max(abs(ac+wd*.35)-wd*.5,max(-al,al-ln*2.)); vec3 wc=o_view<.5?vec3(.030,.034,.048):o_view<1.5?vec3(.42,.36,.42):vec3(.075,.092,.13); float s=clamp((ac+wd*.85)/wd,0.,1.); wc*=.55+.75*s; wc+=(o_view>.5&&o_view<1.5?vec3(1.,.55,.30):vec3(.35,.42,.55))*S(.004,.0,abs(ac-wd*.13))*.45*step(0.,al); wc*=1.-.28*S(.0022,.0,abs(ac+wd*(.42)))-.16*S(.0016,.0,abs(fract(al*7.)-.5)*.14); float px=1.5/R.y;
  float wl=max(abs(ac-.034*S(.0,.05,-al+.03)-.022)-.026,abs(al+.004-(ac)*.42)-.011*(1.-ac*9.)); c=mix(c,wc*1.15,S(px,-px,wl)); c=mix(c,wc,S(px,-px,m)); float st=pow(max(0.,sin(T*2.4)),60.)+pow(max(0.,sin(T*2.4-.38)),60.); float dl=length(p-b-vec2(-.006,.006)); c+=vec3(.95,.97,1.)*st*(.0009/(dl*dl+.00035)+.05*exp(-dl*5.)); c+=vec3(.25,1.,.45)*.00007/(dl*dl+.00008); }
 return c; }
void main(){
 vec2 f=gl_FragCoord.xy; vec2 p=(f-.5*R)/R.y; float asp=R.x/R.y; float one=o_seats; float n=one>.5?1.:max(1.,floor(asp/.92+.5)); if(mod(n,2.)<.5&&n>2.) n+=0.; float cw=asp/n; float id=floor((p.x+asp*.5)/cw); vec2 q=vec2(p.x+asp*.5-(id+.5)*cw,p.y-.02);
 vec2 hb=one>.5?vec2(asp*.5-.13,.40):vec2(min(.265,cw*.33),.365); float rad=one>.5?.24:min(hb.x*.92,.245); float d=rr(q,hb,rad); float px=1.5/R.y;
 vec3 warm=o_view<.5?vec3(.060,.050,.052):o_view<1.5?vec3(.30,.235,.21):vec3(.050,.056,.072); float ws=vn(vec2(p.x*2.2,p.y*3.)+4.)*.10; vec3 wall=warm*(1.18-.55*abs(p.y-.05)+ws); wall*=1.-.05*vn(f*.5);
 float pn=abs(fract((p.x+asp*.5)/cw)-0.)*cw; pn=min(pn,cw-pn); wall*=1.-.40*S(.004,.0,pn); wall+=warm*.30*S(.006,.003,abs(pn-.007))*.5;
 vec3 gw=o_view<.5?vec3(.95,.55,.28):o_view<1.5?vec3(1.3,.72,.42):vec3(.45,.58,.85); wall+=gw*(o_view>.5&&o_view<1.5?.24:.045)*exp(-max(d,0.)*9.)*(1.05-.55*(q.y+.4));
 vec3 col=wall; float b1=.062; if(d<b1){ float k=clamp(d/b1,0.,1.); vec2 g=normalize(vec2(rr(q+vec2(.002,0.),hb,rad)-d,rr(q+vec2(0.,.002),hb,rad)-d)+1e-5); float lit=.5-.5*g.y*1.0; col=warm*(1.05+.65*lit*(1.-k)+.35*k)+gw*(o_view>.5&&o_view<1.5?.42:.075)*(1.-k)*(.25+.95*max(0.,-g.y)+.25*abs(g.x)); col*=1.-.38*S(.012,.0,abs(d-b1)); }
 float sd2=h11(id*3.7+SEED+.5); float shade=one>.5?0.:sd2<.30?.0:sd2<.55?.10:sd2<.72?.24:.05;
 if(d<0.){ vec2 w=vec2(p.x*.92,p.y); vec3 v=outside(w,f); v*=1.-.55*S(-.030,.0,d); vec2 gl=q-vec2(-hb.x*.35,hb.y*.45); v+=gw*.018*S(.35,.0,abs(gl.x+gl.y*.5)); float hole=length(q-vec2(0.,-hb.y+.045)); v=mix(v,v*.45,S(.0065,.0045,hole)); v+=warm*.4*S(.0015,.0,abs(hole-.006)); float fz=S(.10,.0,-d)*S(-.12,-.38,q.y); v=mix(v,v*.75+vec3(.20,.23,.27)*(o_view<.5?.35:o_view<1.5?1.1:.5),fz*(.35+.65*fbm(q*46.))*.75);
  float edge=hb.y-shade*2.*hb.y; if(q.y>edge){ v=warm*(1.25+.25*sin(q.y*0.))*(.95+.10*S(.0,.02,q.y-edge)); v*=1.-.30*S(.003,.0,abs(q.y-edge-.022)); v+=gw*.02; } else if(shade>0.) v*=1.-.35*S(.03,.0,edge-q.y); col=mix(col,v,S(px,-px,d)); }
 col*=1.-.20*dot(p*vec2(.32,.8),p*vec2(.32,.8)); O=vec4(pow(aces(col*1.35),vec3(.84))+dither(),1.);
}`,
  });

  /* ---------- a cabin at night: the window, what is outside it, and what stands on the sill ---------- */
  AG.add({
    id: 'cabin-window', name: 'Cabin Window', cat: 'winter', desc: 'Warm inside, snowing outside. A candle on the sill, frost on the glass, now and then a fox.', tags: ['snow', 'cosy', 'candle', 'forest', 'night', 'calm', 'winter'],
    opts: { snow: [0, 2, 1, 'Snowfall'], lights: { sel: ['Warm white', 'Coloured', 'None'], label: 'String lights' }, sky: { sel: ['Moon', 'Northern lights', 'Snow clouds'], label: 'Sky' } },
    make({ g, W, H, u, R, o, off, glow, circ }) {
      const n = Math.max(1, Math.round(W / H / 1.5)), cw = W / n, sill = H * 0.83, top = H * 0.075, fr = 26 * u, X = (i) => i * cw + cw * 0.1, ww = cw * 0.8, hh = sill - top, wood = (k, x, y, w, h, c, hor) => { k.save(); k.beginPath(); k.rect(x, y, w, h); k.clip(); k.fillStyle = c; k.fillRect(x, y, w, h); for (let i = 0; i < (hor ? h : w) / (3.2 * u); i++) { k.strokeStyle = `rgba(${R.b() ? '0,0,0' : '255,190,120'},${R() * 0.09})`; k.lineWidth = R.f(0.6, 2.4) * u; k.beginPath(); if (hor) { const yy = y + R() * h; k.moveTo(x, yy); for (let q = 0; q <= 8; q++) k.lineTo(x + w * q / 8, yy + Math.sin(q * 1.3 + i) * 2.5 * u); } else { const xx = x + R() * w; k.moveTo(xx, y); for (let q = 0; q <= 8; q++) k.lineTo(xx + Math.sin(q * 1.3 + i) * 2.5 * u, y + h * q / 8); } k.stroke(); } k.restore(); };
      /* outside: sky, hills and three depths of firs, each drawn once */
      const out = off(W, sill), k = out.g, hz = sill * 0.66, sk = k.createLinearGradient(0, 0, 0, hz * 1.1); (o.sky === 'Snow clouds' ? ['#1b2437', '#2c3a52', '#4a5a72'] : ['#060b1c', '#10203f', '#2b4668']).forEach((c, i) => sk.addColorStop(i / 2, c)); k.fillStyle = sk; k.fillRect(0, 0, W, sill);
      if (o.sky !== 'Snow clouds') for (let i = 0; i < 420 * W / H; i++) { k.fillStyle = `rgba(220,232,255,${0.15 + 0.75 * Math.pow(R(), 4)})`; k.beginPath(); k.arc(R() * W, R() * hz, R.f(0.5, 1.6) * u, 0, TAU); k.fill(); }
      const mx = W * (n > 1 ? 0.5 / n + Math.floor(n / 2) / n + 0.1 / n : 0.66), my = H * 0.24; if (o.sky === 'Moon') { const q = k.createRadialGradient(mx, my, 0, mx, my, 420 * u); q.addColorStop(0, 'rgba(190,210,255,.42)'); q.addColorStop(0.3, 'rgba(150,180,240,.13)'); q.addColorStop(1, 'rgba(120,160,230,0)'); k.fillStyle = q; k.fillRect(0, 0, W, sill); k.fillStyle = '#f3f5ff'; k.beginPath(); k.arc(mx, my, 44 * u, 0, TAU); k.fill(); k.fillStyle = 'rgba(170,185,215,.35)'; for (const [a, b, r] of [[-12, -10, 11], [14, 6, 8], [-4, 18, 7], [18, -16, 5]]) { k.beginPath(); k.arc(mx + a * u, my + b * u, r * u, 0, TAU); k.fill(); } }
      const hill = (y, a, f, c, s) => { k.fillStyle = c; k.beginPath(); k.moveTo(0, sill); for (let x = 0; x <= W + 8; x += 8) k.lineTo(x, y - a * AG.fbm(x * f / u + s, s, 0, 4)); k.lineTo(W, sill); k.fill(); };
      const fir = (x, y, h, c, sn) => { const w = h * 0.4; k.fillStyle = '#1a1512'; k.fillRect(x - h * 0.018, y - h * 0.1, h * 0.036, h * 0.12); for (let i = 0; i < 6; i++) { const f = i / 6, yy = y - h * 0.07 - h * 0.86 * f, ww2 = w * (1 - f * 0.86) * 0.5, hh2 = h * 0.27 * (1 - f * 0.35); k.fillStyle = c; k.beginPath(); k.moveTo(x, yy - hh2); k.quadraticCurveTo(x + ww2 * 0.35, yy - hh2 * 0.3, x + ww2, yy); k.quadraticCurveTo(x, yy + hh2 * 0.16, x - ww2, yy); k.quadraticCurveTo(x - ww2 * 0.35, yy - hh2 * 0.3, x, yy - hh2); k.fill(); k.strokeStyle = sn; k.lineCap = 'round'; k.lineWidth = h * 0.02; k.beginPath(); k.moveTo(x - ww2 * 0.88, yy - hh2 * 0.07); k.quadraticCurveTo(x - ww2 * 0.4, yy - hh2 * 0.24, x - ww2 * 0.08, yy - hh2 * 0.78); k.stroke(); } };
      hill(hz * 0.98, 190 * u, 0.0016, '#22375a', 3); hill(hz * 1.02, 120 * u, 0.003, '#2c456b', 8); for (let i = 0; i < 46 * W / H; i++) fir(R() * W, hz * 1.035 + R.f(-6, 10) * u, R.f(50, 95) * u, '#1b2d47', 'rgba(170,195,230,.28)'); hill(hz * 1.07, 26 * u, 0.002, '#7f9cc4', 21);
      const trees = []; for (let i = 0; i < 15 * W / H; i++) trees.push([R() * W, R.f(0, 1)]); trees.sort((a, b) => a[1] - b[1]); for (const [x, z] of trees) { const y = hz * 1.07 + (18 + 95 * z) * u, cx = mod(x, cw) / cw; if (cx > 0.36 && cx < 0.64 && z > 0.3) continue; const h = (170 + 300 * z) * u; k.fillStyle = 'rgba(30,50,90,.25)'; k.beginPath(); k.ellipse(x + h * 0.1, y + 4 * u, h * 0.24, h * 0.035, 0, 0, TAU); k.fill(); fir(x, y, h, AG.mix('#1d3340', '#0d1a22', z), `rgba(214,228,250,${0.45 + 0.4 * z})`); }
      { const q = k.createLinearGradient(0, hz * 1.1, 0, sill); q.addColorStop(0, 'rgba(190,210,240,0)'); q.addColorStop(1, 'rgba(226,236,252,.42)'); k.fillStyle = q; k.fillRect(0, hz * 1.1, W, sill); }
      /* the wall, with holes where the glass is */
      const wall = off(W, H), w = wall.g; { const pl = 128 * u; for (let y = 0, i = 0; y < H; y += pl, i++) { wood(w, 0, y, W, pl, ['#3b2416', '#41291a', '#372114'][i % 3], true); w.fillStyle = 'rgba(0,0,0,.42)'; w.fillRect(0, y + pl - 3 * u, W, 3 * u); w.fillStyle = 'rgba(255,190,120,.06)'; w.fillRect(0, y, W, 2 * u); } }
      for (let i = 0; i < n; i++) { const x = X(i); wood(w, x - fr * 1.5, top - fr * 1.5, ww + fr * 3, hh + fr * 1.5, '#5a3820', false); w.fillStyle = 'rgba(0,0,0,.3)'; w.fillRect(x - fr * 0.25, top - fr * 0.25, ww + fr * 0.5, hh + fr * 0.25); w.clearRect(x, top, ww, hh); const cols = 2, rows = 2; for (let c = 1; c < cols; c++) wood(w, x + ww * c / cols - 9 * u, top, 18 * u, hh, '#6a4427', false); for (let r = 1; r < rows; r++) wood(w, x, top + hh * r / rows - 8 * u, ww, 16 * u, '#6a4427', true); }
      wood(w, 0, sill, W, 34 * u, '#7a5030', true); w.fillStyle = 'rgba(255,210,150,.20)'; w.fillRect(0, sill, W, 3 * u); w.fillStyle = 'rgba(0,0,0,.35)'; w.fillRect(0, sill + 34 * u, W, 12 * u);
      /* frost creeping in from the corners of every pane, snow lying along the bars */
      const frost = off(W, H), f = frost.g; f.strokeStyle = 'rgba(225,238,255,.30)'; f.lineCap = 'round'; const fern = (x, y, a, l, d) => { if (d > 3 || l < 5 * u) return; let px = x, py = y; const st = 7; for (let s = 1; s <= st; s++) { a += R.f(-0.08, 0.08); const qx = px + Math.cos(a) * l / st, qy = py + Math.sin(a) * l / st; f.lineWidth = Math.max(0.6, (2.4 - d * 0.6) * u * (1 - s / st * 0.6)); f.beginPath(); f.moveTo(px, py); f.lineTo(qx, qy); f.stroke(); px = qx; py = qy; if (s < st) for (const sg of [-1, 1]) fern(px, py, a + sg * 1.02, l * 0.34 * (1 - s / st * 0.7), d + 1.4); } };
      for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) for (let r = 0; r < 2; r++) { const x = X(i) + ww * c / 2, y = top + hh * r / 2, a = ww / 2, b = hh / 2; f.save(); f.beginPath(); f.rect(x, y, a, b); f.clip(); for (const [qx, qy, an] of [[x, y + b, -0.8], [x + a, y + b, -2.34], [x, y, 0.8], [x + a, y, 2.34]]) { const m = qy > y ? 1 : 0.5, gr = f.createRadialGradient(qx, qy, 0, qx, qy, a * 0.42 * m); gr.addColorStop(0, 'rgba(222,236,255,.40)'); gr.addColorStop(1, 'rgba(222,236,255,0)'); f.fillStyle = gr; f.fillRect(x, y, a, b); for (let q = 0; q < 5 * m; q++) fern(qx, qy, an + R.f(-0.7, 0.7), R.f(80, 190) * u * m, 0); } f.fillStyle = 'rgba(240,246,255,.92)'; f.beginPath(); f.moveTo(x, y + b); const sh = R.f(9, 17) * u; for (let q = 0; q <= 20; q++) f.lineTo(x + a * q / 20, y + b - sh * (0.45 + 0.55 * Math.sin(Math.PI * q / 20) + 0.22 * AG.noise(q * 0.4, i + c + r))); f.lineTo(x + a, y + b); f.fill(); f.restore(); }
      const N = Math.floor(520 * W / H * o.snow), fl = AG.times(N, () => { const z = Math.pow(R(), 1.7); return { x: R() * W, y: R() * sill, z, r: (0.9 + 3.6 * z) * u, p: R() * TAU }; });
      const bulbs = []; if (o.lights !== 'None') for (let i = 0; i < n; i++) { const m = 9, x0 = X(i) - fr, x1 = X(i) + ww + fr, sag = 58 * u; for (let q = 0; q < m; q++) { const f2 = (q + 0.5) / m; bulbs.push({ x: x0 + (x1 - x0) * f2, y: top * 0.5 + sag * 4 * f2 * (1 - f2), c: o.lights === 'Coloured' ? ['#ff5a4a', '#ffd04a', '#58d06a', '#4aa8ff', '#ff7ad0'][(q + i) % 5] : '#ffc979', p: R() * 9 }); } }
      /* things on the sill, a different set under every window */
      const candle = (x, t, s) => { const h = 92 * s * u, cwid = 25 * s * u, y = sill + 6 * u; g.fillStyle = '#8a6a3a'; g.beginPath(); g.ellipse(x, y, cwid * 1.7, 7 * s * u, 0, 0, TAU); g.fill(); const q = g.createLinearGradient(x, y - h, x, y); q.addColorStop(0, '#fff0cf'); q.addColorStop(0.35, '#f3d9a8'); q.addColorStop(1, '#d9b882'); g.fillStyle = q; g.beginPath(); g.roundRect(x - cwid / 2, y - h, cwid, h, 5 * u); g.fill(); g.fillStyle = '#ffe9bd'; g.beginPath(); g.ellipse(x + cwid * 0.3, y - h + 10 * s * u, 4 * s * u, 14 * s * u, 0, 0, TAU); g.fill(); const fl2 = 0.85 + 0.15 * AG.noise(t * 5, x) + 0.06 * Math.sin(t * 23 + x), lean = AG.noise(t * 1.3, x + 9) * 5 * s * u, fy = y - h - 5 * s * u, fh = 44 * s * u * fl2; g.strokeStyle = '#2a1a10'; g.lineWidth = 2.4 * u; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + lean * 0.2, fy); g.stroke(); glow(x, fy - fh * 0.4, 330 * s * u * fl2, '#ff9a3a', 0.34); glow(x, fy - fh * 0.4, 110 * s * u * fl2, '#ffc46a', 0.55); g.fillStyle = '#ffb347'; g.beginPath(); g.moveTo(x + lean, fy - fh); g.bezierCurveTo(x + 13 * s * u, fy - fh * 0.35, x + 9 * s * u, fy + 3 * u, x, fy + 3 * u); g.bezierCurveTo(x - 9 * s * u, fy + 3 * u, x - 13 * s * u, fy - fh * 0.35, x + lean, fy - fh); g.fill(); g.fillStyle = '#fff6d8'; g.beginPath(); g.ellipse(x + lean * 0.3, fy - fh * 0.28, 4.6 * s * u, fh * 0.27, 0, 0, TAU); g.fill(); };
      const steam = (x, y, t) => { for (let i = 0; i < 9; i++) { const f2 = mod(t * 0.16 + i / 9, 1), a = Math.sin(f2 * Math.PI) * 0.10; circ(x + Math.sin(f2 * 5 + i * 2 + t * 0.4) * 13 * u * f2, y - f2 * 150 * u, (7 + 24 * f2) * u, `rgba(255,240,225,${a})`); } };
      const mug = (x, t, c) => { const y = sill + 6 * u, w2 = 62 * u, h = 66 * u; steam(x, y - h, t); g.strokeStyle = c; g.lineWidth = 10 * u; g.beginPath(); g.arc(x + w2 * 0.5, y - h * 0.5, 17 * u, -1.4, 1.4); g.stroke(); const q = g.createLinearGradient(x - w2 / 2, 0, x + w2 / 2, 0); q.addColorStop(0, AG.mix(c, '#000000', 0.25)); q.addColorStop(0.4, c); q.addColorStop(1, AG.mix(c, '#000000', 0.4)); g.fillStyle = q; g.beginPath(); g.roundRect(x - w2 / 2, y - h, w2, h, [3 * u, 3 * u, 12 * u, 12 * u]); g.fill(); g.fillStyle = '#3a1f12'; g.beginPath(); g.ellipse(x, y - h + 2 * u, w2 * 0.46, 6 * u, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x - 14 * u + i * 14 * u, y - h * 0.62); g.lineTo(x - 7 * u + i * 14 * u, y - h * 0.42); g.lineTo(x - 21 * u + i * 14 * u, y - h * 0.42); g.fill(); } };
      const books = (x) => { let y = sill + 6 * u; for (const [bw, bh, c] of [[178, 27, '#7a2f2a'], [160, 23, '#2f5a55'], [138, 29, '#c08a3a']]) { y -= bh * u; g.fillStyle = c; g.beginPath(); g.roundRect(x - bw * u / 2, y, bw * u, bh * u, 3 * u); g.fill(); g.fillStyle = 'rgba(255,230,180,.55)'; g.fillRect(x - bw * u * 0.36, y + bh * u * 0.2, 4 * u, bh * u * 0.6); g.fillRect(x + bw * u * 0.33, y + bh * u * 0.2, 4 * u, bh * u * 0.6); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - bw * u / 2, y + bh * u - 3 * u, bw * u, 3 * u); } };
      const plant = (x, t) => { const y = sill + 6 * u; g.fillStyle = '#b0603c'; g.beginPath(); g.moveTo(x - 36 * u, y - 58 * u); g.lineTo(x + 36 * u, y - 58 * u); g.lineTo(x + 27 * u, y); g.lineTo(x - 27 * u, y); g.fill(); g.fillStyle = '#c67450'; g.fillRect(x - 41 * u, y - 68 * u, 82 * u, 15 * u); for (let i = 0; i < 11; i++) { const a = -1.57 + (i - 5) * 0.23 + Math.sin(t * 0.5 + i) * 0.015, l = (95 + 45 * Math.sin(i * 2.1)) * u; g.strokeStyle = i % 2 ? '#3f7a4a' : '#2f6440'; g.lineWidth = 9 * u; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + (i - 5) * 4 * u, y - 64 * u); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y - 64 * u + Math.sin(a) * l * 0.7, x + Math.cos(a) * l * 1.05, y - 60 * u + Math.sin(a) * l); g.stroke(); } };
      let fox = { t: -R.f(3, 9), d: 1, w: R.i(0, n - 1) }; const drawFox = (t, dt) => { fox.t += dt; if (fox.t < 0) return; const p = fox.t / 15; if (p > 1) { fox = { t: -R.f(18, 50), d: R.s(), w: R.i(0, n - 1) }; return; } const stop = clamp((p - 0.42) / 0.16), q = p < 0.42 ? p / 0.84 : p < 0.58 ? 0.5 : 0.5 + (p - 0.58) / 0.84, x = X(fox.w) + ww * (fox.d > 0 ? -0.1 + 1.2 * q : 1.1 - 1.2 * q), y = hz * 1.07 + 78 * u + Math.sin(q * 9) * 5 * u, go = stop > 0 && stop < 1 ? 0 : 1, s = 0.95 * u, c = '#c8672e'; g.save(); g.translate(x, y); g.scale(fox.d * s, s); g.fillStyle = 'rgba(40,60,100,.25)'; g.beginPath(); g.ellipse(0, 3, 40, 5, 0, 0, TAU); g.fill(); g.strokeStyle = '#5a2c18'; g.lineWidth = 6; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { const a = go * Math.sin(t * 9 + i * 1.7) * 0.5, lx = [-20, -15, 16, 21][i]; g.beginPath(); g.moveTo(lx, -18); g.lineTo(lx + Math.sin(a) * 15, 0); g.stroke(); } g.fillStyle = c; g.beginPath(); g.ellipse(0, -25, 30, 12, -0.03, 0, TAU); g.fill(); g.beginPath(); g.moveTo(-24, -29); g.quadraticCurveTo(-52, -34 + Math.sin(t * 3) * 4, -68, -17 + Math.sin(t * 3) * 5); g.quadraticCurveTo(-46, -12, -24, -21); g.fill(); g.fillStyle = '#f3ead8'; g.beginPath(); g.ellipse(-61, -18.5 + Math.sin(t * 3) * 5, 9, 5, 0.3, 0, TAU); g.fill(); g.save(); g.translate(28, -33); g.rotate(go ? 0.05 : -0.22); g.fillStyle = c; g.beginPath(); g.ellipse(4, -2, 13, 10, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(11, -7); g.lineTo(29, 1); g.lineTo(9, 6); g.fill(); g.beginPath(); g.moveTo(-5, -8); g.lineTo(-3, -23); g.lineTo(5, -10); g.fill(); g.beginPath(); g.moveTo(4, -10); g.lineTo(9, -23); g.lineTo(12, -7); g.fill(); g.fillStyle = '#f3ead8'; g.beginPath(); g.moveTo(10, 1); g.lineTo(28, 2); g.lineTo(8, 8); g.fill(); circ(28, 1, 2.6, '#1a1210'); circ(12, -3.5, 1.8, '#1a1210'); g.restore(); g.restore(); };
      const au = o.sky === 'Northern lights' ? off(Math.ceil(W / 6), Math.ceil(hz / 6)) : null;
      return { draw(t, dt) {
        g.drawImage(out.c, 0, 0);
        if (au) { const a = au.g, aw = au.w, ah = au.h; a.globalCompositeOperation = 'copy'; a.fillStyle = 'rgba(0,0,0,0)'; a.fillRect(0, 0, aw, ah); a.globalCompositeOperation = 'lighter'; for (let b = 0; b < 3; b++) for (let x = 0; x < aw; x += 2) { const v = x * 6 / u, y = ah * (0.62 - 0.13 * b) + AG.noise(v * 0.0016 + b * 9, t * 0.035) * ah * 0.34, i = clamp(0.35 + 0.8 * AG.noise(v * 0.004 + t * 0.05, b * 5 + t * 0.03) + 0.25 * AG.noise(v * 0.03, t * 0.3)), h = ah * (0.38 + 0.2 * AG.noise(v * 0.006, b + t * 0.04)), q = a.createLinearGradient(0, y - h, 0, y); q.addColorStop(0, 'rgba(120,70,220,0)'); q.addColorStop(0.5, `rgba(70,150,200,${0.10 * i})`); q.addColorStop(0.92, `rgba(70,255,170,${0.42 * i})`); q.addColorStop(1, 'rgba(70,255,170,0)'); a.fillStyle = q; a.fillRect(x, y - h, 2, h); } g.save(); g.globalCompositeOperation = 'lighter'; g.imageSmoothingQuality = 'high'; g.beginPath(); g.rect(0, 0, W, hz * 0.9); g.clip(); g.drawImage(au.c, 0, 0, W, hz); g.restore(); }
        drawFox(t, dt);
        const wind = 26 * AG.noise(t * 0.07, 3); for (let pass = 0; pass < 3; pass++) { g.fillStyle = ['rgba(190,208,238,.55)', 'rgba(222,232,250,.75)', 'rgba(250,252,255,.92)'][pass]; g.beginPath(); for (const s of fl) { const b = s.z < 0.33 ? 0 : s.z < 0.72 ? 1 : 2; if (b !== pass) continue; s.y += (26 + 92 * s.z) * u * dt; s.x += (wind * (0.4 + s.z) + Math.sin(t * 0.9 + s.p) * 13) * u * dt; if (s.y > sill) { s.y = -6 * u; s.x = R() * W; } s.x = mod(s.x, W); g.moveTo(s.x + s.r, s.y); g.arc(s.x, s.y, s.r, 0, TAU); } g.fill(); }
        g.drawImage(frost.c, 0, 0); g.drawImage(wall.c, 0, 0);
        const fk = 0.9 + 0.1 * AG.noise(t * 3.1, 1); for (let i = 0; i < n; i++) { const x = X(i); glow(x + ww * 0.5, H * 1.02, cw * 0.72 * fk, '#d9691f', 0.20); }
        if (bulbs.length) { g.strokeStyle = '#1c120c'; g.lineWidth = 3 * u; for (let i = 0; i < n; i++) { const x0 = X(i) - fr, x1 = X(i) + ww + fr; g.beginPath(); g.moveTo(x0, top * 0.5 - 6 * u); g.quadraticCurveTo((x0 + x1) / 2, top * 0.5 + 110 * u, x1, top * 0.5 - 6 * u); g.stroke(); } for (const b of bulbs) { const a = 0.75 + 0.25 * Math.sin(t * 0.8 + b.p); glow(b.x, b.y + 9 * u, 78 * u, b.c, 0.5 * a); g.fillStyle = b.c; g.beginPath(); g.ellipse(b.x, b.y + 9 * u, 7 * u, 11 * u, 0, 0, TAU); g.fill(); circ(b.x - 2 * u, b.y + 6 * u, 3 * u, 'rgba(255,255,255,.7)'); } }
        for (let i = 0; i < n; i++) { const x = X(i), s = i % 3; if (s === 0) { books(x + ww * 0.8); candle(x + ww * 0.2, t, 1.1); candle(x + ww * 0.275, t + 40, 0.72); mug(x + ww * 0.62, t, '#b8443a'); } else if (s === 1) { plant(x + ww * 0.17, t); candle(x + ww * 0.8, t + 9, 1); candle(x + ww * 0.725, t + 77, 1.25); } else { mug(x + ww * 0.24, t, '#3f6f78'); books(x + ww * 0.42); candle(x + ww * 0.83, t + 21, 1.15); } }
      } };
    },
  });
})();
