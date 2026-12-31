"""Original cinematic thin-disk renderer. Schwarzschild photon trajectories,
    lensed disk crossings and advected orbital emission. Illustrative, not a
    calibrated prediction of real astronomical observations."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
import math, sys, time
OUT=Path(__file__).parent
PI=np.pi

# Orbit equation u(phi) = M/r, for a distant observer. RK4 with ray capture
# at the event horizon. The table reuses the same trajectory for all pixels
# with the same impact parameter b/M.
BMAX=56.
DB=.018
DP=.0032
B=np.arange(DB,BMAX+DB,DB,dtype=np.float32)
P=np.arange(0,3*PI+DP,DP,dtype=np.float32)
def table():
    u=np.zeros_like(B); w=1/B
    alive=np.ones_like(B,dtype=bool)
    t=np.zeros((len(B),len(P)),np.float32)
    for k in range(1,len(P)):
        x=u; v=w
        a1=v; b1=3*x*x-x
        a2=v+.5*DP*b1; s=x+.5*DP*a1; b2=3*s*s-s
        a3=v+.5*DP*b2; s=x+.5*DP*a2; b3=3*s*s-s
        a4=v+DP*b3; s=x+DP*a3; b4=3*s*s-s
        u=x+(DP/6)*(a1+2*a2+2*a3+a4)
        w=v+(DP/6)*(b1+2*b2+2*b3+b4)
        alive &= (u>0)&(u<.5)&(np.isfinite(u))
        u=np.where(alive,u,0);w=np.where(alive,w,0)
        t[:,k]=u
    return t
def smooth(x,a,b):
    v=np.clip((x-a)/(b-a),0,1)
    return v*v*(3-2*v)

def lookup(t,b,phi):
    # Bilinear interpolation of reciprocal radius, only between live rays
    bi=np.clip(b/DB-1,0,len(B)-2.001)
    pi=np.clip(phi/DP,0,len(P)-2.001)
    i=bi.astype(np.int32);j=pi.astype(np.int32)
    f=bi-i;g=pi-j
    x=t[i,j]; y=t[i+1,j];z=t[i,j+1];v=t[i+1,j+1]
    result=(x*(1-f)+y*f)*(1-g)+(z*(1-f)+v*f)*g
    # Critical impact parameter is at b=3*sqrt(3). Suppress interpolation
    # across capture/escape boundaries, avoiding an artificial bright ring.
    valid=(x>0)&(y>0)&(z>0)&(v>0)&(b<BMAX)
    return np.where(valid,result,np.nan).astype(np.float32)

def scene(t,w,h):
    # y increases up. The slight screen inclination is a fixed view, never
    # rotated by the animation; the axis remains in the same orientation.
    xx,yy=np.meshgrid(np.arange(w,dtype=np.float32)+.5,np.arange(h,dtype=np.float32)+.5)
    scale=h/23.4
    x=(xx-.681*w)/scale; y=(.497*h-yy)/scale
    angle=np.deg2rad(16.)
    X=np.cos(angle)*x+np.sin(angle)*y
    Y=-np.sin(angle)*x+np.cos(angle)*y
    b=np.sqrt(X*X+Y*Y)
    denom=np.maximum(b,1e-5)
    inc=np.deg2rad(79.)
    # observer O=(sin(i),0,cos(i)); screen vertical V=(-cos(i),0,sin(i))
    frac=Y/denom
    p0=np.arctan2(np.full_like(frac,np.cos(inc)), -frac*np.sin(inc))
    allhits=[]; trans=np.ones_like(b)
    for n in range(3):
        p=p0+n*PI
        u=lookup(t,b,p)
        r=np.divide(1,u,out=np.full_like(u,1000),where=np.isfinite(u)&(u>0))
        dx=np.sin(inc)*np.cos(p)-frac*np.cos(inc)*np.sin(p)
        dy=(X/denom)*np.sin(p)
        theta=np.arctan2(dy,dx).astype(np.float32)
        # radii in units GM/c²; smoothly terminate at ISCO and disk outskirts.
        radial=smooth(r,5.95,6.65)*(1-smooth(r,22.,30.))
        # A hotter inner annulus; tapered outer disc and subtle nested lanes.
        core=np.exp(-((r-8.6)/2.8)**2)
        shoulder=.31*np.exp(-((r-13.6)/6.)**2)
        tail=.09*np.exp(-((r-23.)/6.7)**2)
        rad=(core+shoulder+tail)*radial
        opacity=radial*(.92-.22*smooth(r,14.,31.))
        # Relativistic-inspired gravitational redshift + asymmetric Doppler
        # beaming from a rotating disc. Tone down extreme one-sided contrast.
        beta=np.sqrt(1/np.maximum(r-2.,4.))
        los=-np.sin(theta)*np.sin(inc)
        dop=np.sqrt(np.clip((1-2/r)*(1-beta*beta),.01,1))/(1-beta*los)
        boost=np.clip(.54+.66*dop**2.5,.57,1.9)
        fine=.94+.055*np.cos(22*np.log(np.maximum(r,6)/6))+.032*np.sin(54*np.log(np.maximum(r,6)/6)+.5)
        strength=(rad*trans*boost*fine*1.06*(1-.12*n)).astype(np.float32)
        # A nominal spectral gradient: bluer/whiter on the approaching side
        # and warmer/orange in the cooler outer disk, not a measured spectrum.
        hot=np.clip(.95-.48*smooth(r,8.,25.)+.22*(dop-.75),.18,1.)
        color=np.stack([np.ones_like(hot),.17+.55*hot,.014+.32*hot],axis=-1).astype(np.float32)
        # reduce evaluations to actual contributing pixels
        ids=np.flatnonzero(strength>1e-4)
        allhits.append((ids,r.ravel()[ids],theta.ravel()[ids],strength.ravel()[ids],color.reshape(-1,3)[ids]))
        trans*=1-opacity
    # A gentle horizontal edge mask keeps atlas edges black for app placement.
    edge=(1-smooth(xx/w,.94,1)) * smooth(xx/w,0,.055) * (1-smooth(yy/h,.915,1))*smooth(yy/h,0,.085)
    return (w,h,allhits,edge.astype(np.float32))

# Four smoothly overlapping annuli with decreasing pattern angular velocity.
# Periodic harmonics give a seamless loop, with phase-coherent visible features
# across direct and lensed images of the same disk. Not a fluid simulation.
bands=[
  (7.5,1.95,3,2,13.,.6),
  (10.3,2.7,3,1,16.,1.9),
  (15.1,4.0,4,1,18.,2.8),
  (22.,5.8,5,1,19.,-.65),
]
def prepare(data):
    w,h,hits,edge=data
    mapped=[]
    for ids,r,theta,strength,col in hits:
        bandweights=[]; phase=[]; spotphase=[]; spotweight=[]
        for center,width,m,c,spiral,offset in bands:
            bw=np.exp(-.5*((r-center)/width)**2).astype(np.float32)
            # Direction is chosen to match the Doppler sign convention.
            ph=(m*theta + spiral*np.log(r/center)+offset).astype(np.float32)
            bandweights.append(bw)
            phase.append(ph)
            spotphase.append((m*theta + 1.35*np.log(r/center) + offset+.67).astype(np.float32))
            spotweight.append(np.exp(-.5*((r-center)/(width*.43))**2).astype(np.float32))
        weights=np.stack(bandweights); weights/=np.maximum(weights.sum(axis=0),1e-5)
        # stationary irregular radial structure not dominant
        turb=(1+.09*np.sin(34*np.log(r/6)+.31*np.sin(theta*5))+.03*np.cos(71*np.log(r/6))).astype(np.float32)
        mapped.append((ids,strength,col,weights,phase,spotphase,spotweight,turb))
    return w,h,mapped,edge

def frame(data,t):
    w,h,hits,edge=data
    out=np.zeros((w*h,3),np.float32)
    for ids,strength,col,weights,phase,spotphase,spotweight,turb in hits:
        variation=np.zeros_like(strength); brightspots=np.zeros_like(strength)
        for i,(_,_,m,cycle,_,_) in enumerate(bands):
            a=phase[i]-2*PI*cycle*t
            # Asymmetric bright, curved streams and a few luminous knots that
            # move azimuthally with the flow. Multiple harmonics create detail
            # but keep exact time periodicity at the atlas seam.
            stream=np.cos(a+.46*np.sin(2*a+.8))
            ridge=(.5+.5*stream)**4
            knots=(np.clip(.65*np.cos(a-.6)+.35*np.sin(2*a+.2),0,1))**2.5
            filament=.52*np.sin(2*a+1.6)+.29*np.sin(3*a-.7)+.17*np.sin(5*a+2.2)
            variation+=weights[i]*(.85*stream+.91*ridge+.47*knots+.49*filament-.40)
            # Uneven moving condensations appear as small bright knots/arcs,
            # advecting at the local annular speed rather than as screen roll.
            spot=spotphase[i]-2*PI*cycle*t
            condensation=(.5+.5*np.cos(spot+.26*np.sin(2*spot+.1)))**13
            ribbon=(.5+.5*np.cos(spot-.72))**7
            brightspots+=spotweight[i]*(2.45*condensation+.55*ribbon)
        strength=strength*turb*np.clip(.77+.73*variation+brightspots,.085,3.8)
        out[ids]+=strength[:,None]*col
    rgb=out.reshape(h,w,3)
    # Optical/illustrative bloom. No live bloom is calculated in the app.
    sigma=h/704
    for radius,mix in [(1.2,.07),(3.8,.11),(12,.10),(32,.12),(72,.035)]:
        blur=gaussian_filter(rgb,(radius*sigma,radius*sigma,0),mode='constant',truncate=3)
        if radius==1.2: light=rgb*.83+blur*mix
        else: light+=blur*mix
    light*=edge[:,:,None]
    # Filmic/gamma response preserving an orange-to-white bright lattice.
    mapped=1-np.exp(-np.maximum(light,0)*1.24)
    mapped=np.power(mapped,.70)
    return Image.fromarray(np.uint8(np.clip(mapped*255+.5,0,255)),'RGB')

def main():
    start=time.monotonic();tbl=table(); print('table',time.monotonic()-start,flush=True)
    still=prepare(scene(tbl,1664,704))
    fr=frame(still,0)
    fr.save(OUT/'blackhole.webp',quality=91,method=6)
    fr.resize((832,352)).save(OUT/'still-preview.png')
    if '--still-only' in sys.argv:return
    # 40 × 768×326 frames; 5 columns, 8 rows <=4096 each dimension.
    W,H,N,COLS=768,326,40,5
    data=prepare(scene(tbl,W,H))
    atlas=Image.new('RGB',(W*COLS,H*math.ceil(N/COLS)),(0,0,0))
    preview=[]
    for i in range(N):
        f=frame(data,i/N)
        atlas.paste(f,((i%COLS)*W,(i//COLS)*H))
        if i%10==0:f.save(OUT/f'frame-{i}.png')
        preview.append(f.resize((576,244)))
        print(i,round(time.monotonic()-start,1),flush=True)
    atlas.save(OUT/'blackhole-orbit.webp',quality=84,method=6)
    preview[0].save(OUT/'orbit-preview.gif',save_all=True,append_images=preview[1:],duration=80,loop=0,optimize=True)
    print('done',time.monotonic()-start,flush=True)
if __name__=='__main__':main()
