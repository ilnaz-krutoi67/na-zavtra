"""One-time original offline render. No model, photograph, network, or runtime raytracing.
Geometric units M=1; u(theta)=1/r, u''=3*u²-u in Schwarzschild space.
A procedurally emitting, optically thin accretion disc supplies the image.
"""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image
out=Path(__file__).parent
W,H=1664,704
# Cache geodesics by impact radius. Only the disc crossings are sampled per pixel.
db,da=0.012,0.008
b=np.arange(0.15,78,db,dtype=np.float32)
ph=np.arange(0,3.8*np.pi,da,dtype=np.float32)
lut=np.zeros((len(ph),len(b)),dtype=np.float32)
u=np.zeros_like(b); v=1/b; alive=np.ones(len(b),dtype=bool)
def acc(x): return 3*x*x-x
for i in range(1,len(ph)):
    k1=acc(u)
    k2=acc(u+0.5*da*v)
    k3=acc(u+0.5*da*(v+0.5*da*k1))
    k4=acc(u+da*(v+0.5*da*k2))
    uu=u+da/6*(6*v+da*(k1+k2+k3))
    vv=v+da/6*(k1+2*k2+2*k3+k4)
    alive &= (uu>0)&(uu<0.515)
    u=np.where(alive,uu,0); v=np.where(alive,vv,0)
    lut[i]=u
Y,X=np.mgrid[0:H,0:W].astype('float32')
s=H*0.046
X=(X-W*.677)/s; Y=(H*.51-Y)/s
rot=np.deg2rad(17.5)
x=X*np.cos(rot)+Y*np.sin(rot); y=-X*np.sin(rot)+Y*np.cos(rot)
impact=np.sqrt(x*x+y*y); sy=y/np.maximum(impact,.001); sx=x/np.maximum(impact,.001)
idx=np.clip((impact-b[0])/db,0,len(b)-2-1e-3); j=idx.astype(int); dj=idx-j
e=np.deg2rad(6.7); normal=np.sin(e)
p=np.mod(np.arctan2(-normal,np.cos(e)*sy),np.pi)
I=0; temperature=0; trans=1
clip=lambda a: np.clip(a,0,1)
for order in range(4):
    a=p+order*np.pi
    ai=np.clip(a/da,0,len(ph)-2-.001); k=ai.astype(int); dk=ai-k
    inv=((1-dk)*((1-dj)*lut[k,j]+dj*lut[k,j+1])+dk*((1-dj)*lut[k+1,j]+dj*lut[k+1,j+1]))
    r=np.clip(1/np.maximum(inv,1e-6),2,200)
    # Azimuth in the disc plane at the crossing.
    ang=np.arctan2(np.cos(a)*np.cos(e)-np.sin(a)*sy*np.sin(e),np.sin(a)*sx)
    taper=clip((r-5.8)/.45)*(1-clip((r-29)/7))**2
    shear=ang+.58*r+1.6*np.log(r)
    # Coherent hot gas filaments: neighboring radii wind at differing rates.
    s1=np.sin(3.2*r + 3*ang+.7*np.sin(shear*2))
    s2=np.sin(1.7*r-2*ang+.8*np.sin(ang+.33*r))
    s3=np.sin(8*r+4*ang+.8*s1)
    filament=.82+.10*s1+.05*s2+.035*s3
    # Thermal energy bright near the inner edge; mild approaching-side enhancement.
    emit=taper*(6.35/np.maximum(r,5.8))**2.25*np.exp(-((r-6.0)/26)**2)
    doppler=np.clip(1/(1-.36*np.cos(ang)*np.sqrt(6/r)),.71,1.43)
    v=emit*filament*doppler**1.8
    add=trans*(.91 if order==0 else .58)*v
    I+=add
    temperature+=add*(.66+.23*np.exp(-((r-7.7)/5)**2)+.18*clip((doppler-.8)/.62))
    trans=trans*(1-.83*taper)
# A narrow critical curve produced by rays which wind around far side.
# Keep it very weak: shadow, disc and major arcs are the geodesic render itself.
rr=impact-5.19615
I+=.065*np.exp(-(rr/.042)**2)*(1+.2*sx)
I=np.maximum(I,0)
T=clip(temperature/np.maximum(I,.0001))
# Two-scale bloom for the glowing dust and hot rim; tone map into amber/gold.
lin=I+.24*gaussian_filter(I,2.1)+.19*gaussian_filter(I,9)+.19*gaussian_filter(I,29)
lum=1-np.exp(-2.75*lin)
red=1.00*lum**.82
green=.95*lum**1.51*(.79+.21*T)
blue=.88*lum**2.8*(.75+.25*T)
rgb=np.stack([red,green,blue],2)
# Fade unobtrusively into pure black edges, safely under text at left.
edge=clip((X - np.min(X))/3.5)*clip((np.max(X)-X)/2.3)*clip((Y-np.min(Y))/1.4)*clip((np.max(Y)-Y)/1.4)
im=Image.fromarray(np.uint8(255*clip(rgb*edge[...,None])))
im.save(out/'blackhole.webp',quality=92,method=6)
im.resize((832,352),Image.Resampling.LANCZOS).save(out/'art-preview.png')
