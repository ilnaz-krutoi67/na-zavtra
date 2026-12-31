"""Generate the original monochrome 4K scene, three silent local movies and matching
posters. Offline only; no spatial upscaling or stock image/footage. Requires numpy,
scipy, Pillow, C++17 and FFmpeg with libx264. Intermediate files are disposable.
Usage: python tools/art/render_uhd.py OUTPUT_ASSET_DIR [BUILD_DIR]
"""
import os,subprocess,sys,time,tempfile,math
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image
W,H,N=3840,2160,96
TW,TH=1024,1536
A=Path(sys.argv[1]).resolve(); A.mkdir(parents=True,exist_ok=True)
D=Path(sys.argv[2] if len(sys.argv)>2 else tempfile.mkdtemp(prefix='nazavtra-orbit-')).resolve();D.mkdir(parents=True,exist_ok=True)
t0=time.monotonic()
def msg(s):print(f'{s} ({time.monotonic()-t0:.1f}s)',flush=True)
rng=np.random.default_rng(20261228)
f32=np.float32
def smooth(a,b,x):
 q=np.clip((x-a)/(b-a),0,1);return q*q*(3-2*q)
def tex():
 yy,xx=np.mgrid[0:TH,0:TW].astype(f32)
 def noise(sy,sx):
  n=gaussian_filter(rng.standard_normal((TH,TW),dtype=f32),(sy,sx),mode=('reflect','wrap'))
  return n/n.std()
 broad=noise(65,49); mid=noise(18,33); fine=noise(2.6,15)
 bend=(10.5*broad+4.4*mid+1.5*fine)
 z=yy+bend
 r1=.5+.5*np.cos(z*.135+1.35*mid)
 r2=.5+.5*np.cos(z*.37+.65*mid+.32*fine)
 r3=.5+.5*np.cos(z*.80+.4*fine)
 gust=noise(11,28); shear=noise(4.5,26); sub=noise(.9,10)
 # Stratified, curved gas strands with irregular bright condensations. Texture
 # tiles exactly around azimuth; different radii read a different band.
 gain=(.43+.23*broad+.19*gust+.15*shear+.075*sub+.38*r1**2+.26*r2**4+.105*r3**6)
 plume=np.maximum(gust*.65+broad*.35,0)
 gain+=.36*np.minimum(plume**2.5,5)
 np.round(np.clip(gain,0,3.8)*1000).astype('<u2').tofile(D/'tex')
tex();msg('emissivity texture')
DB=.012;DP=.004;BMAX=56
B=np.arange(DB,BMAX+DB,DB,dtype=f32);P=np.arange(0,3*np.pi+DP,DP,dtype=f32)
u=np.zeros_like(B);v=1/B;alive=np.ones(B.shape,bool);table=np.zeros((len(B),len(P)),f32)
for k in range(1,len(P)):
 a=v;b=3*u*u-u;c=v+.5*DP*b;s=u+.5*DP*a;d=3*s*s-s
 e=v+.5*DP*d;s=u+.5*DP*c;f=3*s*s-s;g=v+DP*f;s=u+DP*e;h=3*s*s-s
 u+=DP/6*(a+2*c+2*e+g);v+=DP/6*(b+2*d+2*f+h)
 alive &= (u>0)&(u<.5);u=np.where(alive,u,0);v=np.where(alive,v,0);table[:,k]=u
msg('Schwarzschild trajectories')
# One record per visible disk crossing, evaluated in the renderer every frame.
dt=np.dtype([('id','<u4'),('theta','<f4'),('radius','<f4'),('strength','<f4')])
total=0; lumin=np.zeros((H,W),f32);clipmask=np.zeros((H,W),f32)
ang=np.deg2rad(14.5);inc=np.deg2rad(79.4);ci,si=np.cos(inc),np.sin(inc)
with (D/'hits').open('wb') as out:
 for y0 in range(0,H,64):
  n=min(64,H-y0);Y,X=np.mgrid[y0:y0+n,0:W].astype(f32);X+=.5;Y+=.5
  scale=H/26
  dx=(X-.681*W)/scale;dy=(.497*H-Y)/scale
  x=(np.cos(ang)*dx+np.sin(ang)*dy).astype(f32);y=(-np.sin(ang)*dx+np.cos(ang)*dy).astype(f32)
  imp=np.sqrt(x*x+y*y);norm=np.maximum(imp,1e-4);fy=y/norm
  p0=np.arctan2(np.full_like(fy,ci),-fy*si)
  pos=np.clip(imp/DB-1,0,len(B)-2.001);ii=pos.astype('i4');fr=pos-ii
  tr=np.ones_like(y)
  edge=(smooth(0,.045,X/W)*(1-smooth(.94,1.,X/W))*smooth(0,.06,Y/H)*(1-smooth(.92,1.,Y/H)))
  clipmask[y0:y0+n]=(smooth(4.72,5.25,imp)*edge).astype(f32)
  for order in range(3):
   a=p0+order*np.pi;pos2=np.clip(a/DP,0,len(P)-2.001);jj=pos2.astype('i4');ff=pos2-jj
   q00=table[ii,jj];q10=table[ii+1,jj];q01=table[ii,jj+1];q11=table[ii+1,jj+1]
   inv=((1-fr)*q00+fr*q10)*(1-ff)+((1-fr)*q01+fr*q11)*ff
   valid=(q00>0)&(q10>0)&(q01>0)&(q11>0)&(imp<BMAX)
   r=np.where(valid,1/np.maximum(inv,1e-6),1000).astype(f32)
   th=np.arctan2(x/norm*np.sin(a),si*np.cos(a)-fy*ci*np.sin(a)).astype(f32)
   rad=smooth(5.96,6.52,r)*(1-smooth(24.,32.,r))
   # Inner thermal crescent, optically thin outer streams; lensed far side and
   # higher-order arcs come from separate ray crossings, not painted ellipses.
   core=.67*np.exp(-((r-7.9)/2.5)**2)+.32*np.exp(-((r-11.7)/4.3)**2)+.17*np.exp(-((r-17.5)/6.7)**2)+.048*np.exp(-((r-25)/5.5)**2)
   beta=np.sqrt(1/np.maximum(r-2.,4.));dop=np.sqrt(np.clip((1-2/r)*(1-beta*beta),.01,1))/(1+beta*np.sin(th)*si)
   boost=np.clip(.22+.89*dop**2.7,.3,2.4)
   # A narrow high-frequency radial component resolves individual striations at UHD.
   lr=np.log(np.maximum(r,6)/6);grain=1+.09*np.sin(78*lr+.5*np.sin(th*3))+.028*np.cos(313*lr+np.sin(th*5))
   I=tr*rad*core*boost*grain*(1-.13*order)*edge
   idx=np.flatnonzero(I>.0014);z=np.empty(len(idx),dt);z['id']=idx+y0*W;z['theta']=th.ravel()[idx];z['radius']=r.ravel()[idx];z['strength']=I.ravel()[idx];z.tofile(out);total+=len(z)
   tr*=1-rad*(.93-.21*smooth(14.,32.,r))
   lumin[y0:y0+n]+=I
 # Soft photographic halo is static and intentionally vanishes inside the shadow.
msg('native 4K intersecting rays: '+str(total))
g=Image.fromarray(lumin).resize((W//5,H//5),Image.Resampling.BOX)
g=np.asarray(g)
bloom=gaussian_filter(g,1.1)*.059+gaussian_filter(g,4.2)*.080+gaussian_filter(g,13.)*.071+gaussian_filter(g,26)*.045
bloom=np.asarray(Image.fromarray(bloom).resize((W,H),Image.Resampling.BILINEAR))*clipmask
# Few fixed pinpoints in the far field. Keep the compact shadow at RGB 0.
sky=np.zeros((H,W),f32)
for _ in range(420):
 cx=rng.integers(3,W-3);cy=rng.integers(3,H-3)
 if lumin[cy,cx]>.003 or clipmask[cy,cx]<.95:continue
 val=.002+.026*rng.random()**4;size=rng.uniform(.31,.77)
 for j in range(-2,3):
  for i in range(-2,3): sky[cy+j,cx+i]+=val*math.exp(-(i*i+j*j)/(2*size**2))
(bloom+sky).astype('<f4').tofile(D/'base')
code=Path(__file__).with_name('disk_bake.cpp')
subprocess.run(['c++','-O3','-march=native','-std=c++17',str(code),'-o',str(D/'baker')],check=True)
args=[str(D/'baker'),str(D),str(N)]
with subprocess.Popen(args,stdout=subprocess.PIPE) as p:
 cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','gray','-video_size',f'{W}x{H}','-framerate','16','-i','pipe:0','-an','-vf','scale=in_range=full:out_range=tv,format=yuv420p','-c:v','libx264','-preset','medium','-threads','5','-g',str(N),'-crf','22','-profile:v','high','-level','5.1','-movflags','+faststart',str(A/'orbit-uhd.mp4')]
 z=subprocess.run(cmd,stdin=p.stdout);p.stdout.close()
 if p.wait() or z.returncode:raise SystemExit('UHD encoding failed')
msg('3840x2160 H264')
poster=Image.frombytes('L',(W,H),(D/'poster.raw').read_bytes())
for name,width,q in [('orbit-uhd.webp',3840,94),('blackhole.webp',1920,91),('orbit-mobile.webp',960,90)]:
 im=poster if width==W else poster.resize((width,width*9//16),Image.Resampling.LANCZOS)
 im.save(A/name,quality=q,method=5)
for name,width in [('hd',1920),('mobile',960)]:
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-threads','3','-i',str(A/'orbit-uhd.mp4'),'-an','-vf',f'scale={width}:-2:flags=lanczos','-c:v','libx264','-threads','3','-preset','medium','-crf','20','-profile:v','main','-movflags','+faststart',str(A/f'orbit-{name}.mp4')],check=True)
# Policy/codec-independent native animated-image tier, loaded only on video failure.
subprocess.run(['ffmpeg','-v','error','-y','-i',str(A/'orbit-mobile.mp4'),'-an','-vf','fps=12,scale=720:406:flags=lanczos,setsar=1','-c:v','libwebp_anim','-lossless','0','-q:v','71','-compression_level','3','-loop','0',str(A/'orbit-loop.webp')],check=True)
msg('ready')
