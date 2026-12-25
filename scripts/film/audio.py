import numpy as np, json, sys
from scipy.signal import butter, sosfilt, fftconvolve
SR=48000; DUR=100.5; N=int(SR*DUR); rng=np.random.default_rng(4)
T=dict(drop=4,home=8,loan=14,cow=30,refi=37,pbi=43,sql=48,snow=55.5,bank=60.5,suites=71,ops=83.5,prod=88,end=92.5,stop=99)
BEAT=.5
dry=np.zeros((N,2)); wet=np.zeros((N,2)); mus=np.zeros((N,2)); musw=np.zeros((N,2)); drums=np.zeros((N,2))
def add(buf,x,t,g=1,pan=0):
    i=int(t*SR); 
    if x.ndim==1: x=np.stack([x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)],1)*1.2
    if i<0: x=x[-i:]; i=0
    j=min(N,i+len(x)); 
    if j>i: buf[i:j]+=x[:j-i]*g
def tt(d): return np.arange(int(d*SR))/SR
def filt(x,f,kind='low',o=2): return sosfilt(butter(o,f,kind,fs=SR,output='sos'),x,axis=0)
def env(n,a,r):
    e=np.ones(n); a=int(a*SR); r=int(r*SR); e[:a]=np.linspace(0,1,a) if a else 1; 
    if r: e[-r:]*=np.linspace(1,0,r)**2
    return e
def mid(n): return 440*2**((n-69)/12)
# ---- instruments
def kick():
    t=tt(.42); f=46+120*np.exp(-t*34); return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*9)+.25*filt(rng.normal(size=len(t)),3000,'high')*np.exp(-t*260)
def clap():
    t=tt(.3); x=filt(rng.normal(size=len(t)),[900,5200],'band'); e=sum(np.where(t>=d,np.exp(-(t-d)*(60 if d<.02 else 17)),0) for d in (0,.011,.023)); return x*e*.5
def hat(d=.05): t=tt(d+.05); return filt(rng.normal(size=len(t)),6500,'high')*np.exp(-t/d*3)*.75
def pluck(f,d=.7,b=1.0):
    t=tt(d); x=sum(np.sin(2*np.pi*f*k*t+k)*np.exp(-t*(4+k*3.2/b))/k**1.15 for k in range(1,9)); return x*env(len(t),.003,.05)*.4
def pad(notes,d,bright=900):
    t=tt(d); L=np.zeros(len(t)); R=np.zeros(len(t))
    for n in notes:
        for dt in (-.07,.0,.08):
            f=mid(n+dt); p=rng.random()*6.28
            s=sum(np.sin(2*np.pi*f*k*t+p*k)/k for k in range(1,10))
            if dt<=0: L+=s*(1 if dt<0 else .7)
            if dt>=0: R+=s*(1 if dt>0 else .7)
    x=np.stack([L,R],1); x=filt(x,bright); return x*env(len(t),min(.8,d*.3),min(1.2,d*.35))[:,None]/len(notes)*.35
def bass(f,d): t=tt(d); x=np.sin(2*np.pi*f*t)+.35*np.tanh(3*np.sin(2*np.pi*f*t))*np.exp(-t*3)+.12*np.sin(4*np.pi*f*t); return x*env(len(t),.006,.06)*.5
def whoosh(d=.9,peak=.6,lo=300,hi=6000):
    n=int(d*SR); x=rng.normal(size=(n,2)); u=np.linspace(0,1,n); out=np.zeros((n,2)); B=2048; w=np.hanning(B)[:,None]
    for i in range(0,n-B,B//4):
        k=u[i+B//2]; c=lo*(hi/lo)**(np.exp(-((k-peak)/.28)**2)); s=x[i:i+B]*w; F=np.fft.rfft(s,axis=0); f=np.fft.rfftfreq(B,1/SR); F*=np.exp(-(np.log2((f+1)/c)/.8)**2)[:,None]; out[i:i+B]+=np.fft.irfft(F,B,axis=0)*w
    e=np.where(u<peak,(u/peak)**2.2,((1-u)/(1-peak))**1.6); pan=np.linspace(.85,-.85,n); out*=e[:,None]*np.stack([1+pan*.6,1-pan*.6],1); return out/np.abs(out).max()*.55
def boom(d=2.4): t=tt(d); f=34+70*np.exp(-t*9); x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*1.9); nz=filt(rng.normal(size=len(t)),1400)*np.exp(-t*6)*.45; return np.tanh(1.5*(x+nz))*.8
def riser(d): n=int(d*SR); u=np.linspace(0,1,n); x=filt(rng.normal(size=(n,2)),500,'high'); t=np.arange(n)/SR; tone=np.sin(2*np.pi*np.cumsum(110*4**u)/SR)[:,None]*.25; return (x*.22+tone)*(u**2.6)[:,None]
def tick(f=2600): t=tt(.05); return (np.sin(2*np.pi*f*t)*np.exp(-t*150)+.5*filt(rng.normal(size=len(t)),3000,'high')*np.exp(-t*400))*.5
def bell(f,d=1.8): t=tt(d); return (np.sin(2*np.pi*f*t)+.45*np.sin(2*np.pi*2.0*f*t)*np.exp(-t*3)+.2*np.sin(2*np.pi*3.01*f*t)*np.exp(-t*6))*np.exp(-t*3.2)*env(len(t),.002,.1)*.35
K,C,H,HO=kick(),clap(),hat(.04),hat(.16)
# ---- harmony: Am9 – Fmaj7 – C – G, four seconds each, counted from the drop
CH=[[57,60,64,71],[53,57,60,64],[55,60,64,67],[55,59,62,69]]; RT=[33,29,36,31]
def at(t): return int((t-4)//4)%4
SC=[0,3,1,2,3,1,2,0]
kicks=[]
def groove(a,b,k=1,cl=1,hh=1,bs=1,ar=1,arb=1.0,half=0):
    t=a
    while t<b-1e-6:
        q=round((t-a)/BEAT*4)/4; s=round((t-4)/.125); beat=(s%16)/4
        ch=CH[at(t)]; r=RT[at(t)]
        if k and ((s%4==0 and not half) or (half and s%16 in (0,10))): add(drums,K,t,k); kicks.append(t)
        if cl and s%8==4: add(drums,C,t,cl*.6); add(wet,C,t,cl*.1)
        if hh and s%2==0: add(drums,HO if s%4==2 else H,t,hh*(.42 if s%4==2 else .25),.25)
        if hh and s%2==1 and hh>.8: add(drums,H,t,.12,-.3)
        if bs and s%2==0 and (s%8) not in (0,): add(mus,bass(mid(r+(12 if s%16 in (6,14) else 0)),.23),t,bs*.62)
        elif bs and s%8==0: add(mus,bass(mid(r),.4),t,bs*.75)
        if ar: 
            n=ch[SC[s%8]]+12+(12 if s%16 in (3,7,11,14) else 0); x=pluck(mid(n),.55,arb); add(mus,x,t,ar*.42,.55*np.sin(s*1.7)); add(musw,x,t,ar*.26,-.5*np.sin(s*1.7))
        t+=.125
def pads(a,b,g=1,br=900):
    t=a
    while t<b-1e-6:
        e=min(b,4+4*((t-4)//4+1)); x=pad(CH[at(t)],e-t+.9,br); add(mus,x,t,g*.30); add(musw,x,t,g*.26); t=e
# ---- arrangement
d=pad([33,45,52],5.0,320); add(mus,d,0,.3); add(musw,d,0,.25)
for i in range(7): add(drums,K,.5+i*.5,.22 if i%2 else .34)
add(musw,bell(mid(76)),.75,.5); add(musw,bell(mid(71)),2.0,.4); add(dry,riser(2.4),1.6,.55)
pads(4,14,1,1400); groove(4,8,.85,0,.4,.8,1,1.2,half=1); groove(8,14,.95,.55,.7,.9,.8,.9)
pads(14,27.6,.8,800); groove(14,16,0,0,.4,.7,.5,.7); groove(16,27.5,.85,.5,.75,.95,.6,.75)
x=pad([33,45,51,52],2.6,700); add(mus,x,27.7,.3); add(musw,x,27.7,.3)
pads(30,37,.9,1000); groove(30,37,0,0,.2,.3,.4,.6)
for i in range(14): add(drums,K,30+i*.5,.3)
pads(37,60.5,.75,1300); groove(37,43,.95,.7,.9,1,.8,1); groove(43,48,.95,.8,1,1,.9,1.1); groove(48,55.5,.85,.5,.8,1,.7,.9); groove(55.5,60.3,.95,.8,1,1,.9,1.1)
pads(60.5,71,1.15,2000); groove(60.5,66,.7,0,.35,.7,1,1.5,half=1); groove(66,70.5,.8,.4,.6,.8,1,1.5)
pads(71,83.5,.9,2200); groove(71,83.5,1.05,.95,1,1.1,1,1.4)
pads(83.5,92.5,1,1500); groove(83.5,88,.9,.6,.8,.9,.9,1.1); groove(88,92,.9,.6,.8,.9,1,1.3)
x=pad([45,57,60,64,71],7.6,1700); add(mus,x,92.5,.5); add(musw,x,92.5,.6); add(mus,bass(55,5)*np.exp(-tt(5)*.6),92.5,.8)
for i,n in enumerate([69,76,81,83,88]): b=bell(mid(n),3); add(musw,b,93.6+i*.25,.45); add(dry,b,93.6+i*.25,.14,(-1)**i*.4)
# ---- hits on the picture
for t,g in [(4,1),(30,.6),(71,.7),(83.5,.6),(92.5,1)]: add(dry,boom(),t-.01,.75*g); add(wet,boom(1.5),t,.22*g)
for t,g in [(7.0,.8),(13.55,.8),(16.1,.4),(42.6,.9),(47.6,.9),(55.1,.9),(60.0,.8),(66.1,.45),(69.7,.9),(87.5,.9),(29.6,1),(36.6,.7),(92.0,.9)]: w=whoosh(1.0,.55); add(dry,w,t,.62*g); add(wet,w,t,.16*g)
for i in range(1,5): w=whoosh(.7,.6,500,8000); add(dry,w if i%2 else w[:,::-1],71+i*2.5-.42,.6); add(drums,C,71+i*2.5,.55); add(dry,boom(.9),71+i*2.5,.32)
for t,d in [(35.4,1.6),(69.0,2.0),(90.7,1.8)]: add(dry,riser(d),t,.4)
al=np.concatenate([np.sin(2*np.pi*f*tt(.11))*env(int(.11*SR),.004,.03) for f in (622,466,622,466)]); add(dry,al,27.7,.2); add(wet,al,27.7,.2); add(dry,boom(1.8),27.7,.7)
for b,v in [(31.9,(1,1,1)),(34.4,(1,1,0))]:
    for i,ok in enumerate(v):
        x=bell(mid([72,76,79][i]),1.1) if ok else bell(mid(56),1.2)+bell(mid(62),1.2); add(dry,x,b+i*.28,.42); add(wet,x,b+i*.28,.3)
x=sum(bell(mid(n),2) for n in (72,79,84)); add(dry,x,32.88,.3); add(wet,x,32.88,.35); add(dry,boom(.9),35.35,.4)
try:
    for t,i in json.load(open('sfx.json'))['clicks']: add(dry,tick(2300 if i.startswith('bank') else 1700),t,.5); add(wet,tick(),t,.05)
    a,b=json.load(open('sfx.json'))['type']; t=a
    while t<b: add(dry,tick(2800+900*rng.random()),t,.13+.08*rng.random(),rng.random()*.6-.3); t+=.045+.03*rng.random()
except FileNotFoundError: print('no sfx yet')
# ---- glue: duck the music under the kick, add a room, tame the peaks
duck=np.ones(N); L=int(.26*SR); shape=1-.52*np.exp(-np.linspace(0,5,L))
for k in kicks: i=int(k*SR); j=min(N,i+L); duck[i:j]=np.minimum(duck[i:j],shape[:j-i])
ir=rng.normal(size=(int(2.6*SR),2))*np.exp(-np.linspace(0,7.5,int(2.6*SR)))[:,None]; ir=filt(filt(ir,5200),220,'high'); ir/=np.sqrt((ir**2).sum(0))
rev=np.stack([fftconvolve(wet[:,c]+musw[:,c]*duck,ir[:,c])[:N] for c in (0,1)],1)
mix=(mus*duck[:,None])*.62+drums*.62+dry*.8+rev*.55
mix=filt(mix,30,'high'); mix=mix-.38*filt(mix,130); g=np.ones(N); f=int(1.6*SR); g[-f:]=np.linspace(1,0,f)**1.5; mix*=g[:,None]
mix/=np.percentile(np.abs(mix),99.9); mix=np.tanh(mix*.85)*.8
import wave
w=wave.open('music.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix,-1,1)*32767).astype('<i2').tobytes()); w.close(); print('ok',np.abs(mix).max())

for n,a,b in [('intro',0,3.5),('drop',4,8),('home',8,14),('loan',16,27),('alarm',28,29.5),('cowork',30.5,36.5),('data',37,60),('bank',61,66),('suites',71,83),('end',94,98)]:
    x=mix[int(a*SR):int(b*SR)]; hi=filt(x,4000,'high'); lo=filt(x,120); print(f'{n:8s} rms {20*np.log10(np.sqrt((x**2).mean())):6.1f}  low {20*np.log10(np.sqrt((lo**2).mean())):6.1f}  high {20*np.log10(np.sqrt((hi**2).mean())):6.1f}')
