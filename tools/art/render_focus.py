"""Original, quiet instrumental loop for Na Zavtra. No samples/source tracks."""
import numpy as np, wave, pathlib
rng=np.random.default_rng(4118)
sr=44100
bpm=76
beat=60/bpm
bar=4*beat
bars=24
N=round(sr*bar*bars)
mix=np.zeros((N,2),dtype=np.float32)
def f(n): return 440*2**((n-69)/12)
def note(n, at, length, amp, pan, kind):
    dur=length+({'keys':1.7,'pad':1.8,'bass':.7}[kind])
    t=np.arange(round(sr*dur))/sr
    x=2*np.pi*f(n)*t
    if kind=='keys':
        env=(1-np.exp(-t/.015))*np.exp(-t/(.8+length*.32))
        env*=np.exp(-np.maximum(t-length,0)/.42)
        signal=(np.sin(x+.16*np.exp(-t/.24)*np.sin(x*2.002))+.26*np.sin(2.003*x)*np.exp(-t/.64)+.08*np.sin(3.008*x)*np.exp(-t/.25))
    elif kind=='pad':
        env=np.minimum(t/.65,1)*np.exp(-np.maximum(t-length,0)/.52)
        signal=.55*np.sin(x+.11*np.sin(2*np.pi*.17*t))+.25*np.sin(x*1.0018)+.15*np.sin(x*.9987)+.08*np.sin(x*2)
    else:
        env=(1-np.exp(-t/.08))*np.exp(-t/(1.2+length*.2))*np.exp(-np.maximum(t-length,0)/.32)
        signal=np.sin(x)+.10*np.sin(2*x)
    env*=np.minimum((dur-t)/.10,1)
    y=(signal*env*amp).astype(np.float32)
    l,r=np.cos(pan*np.pi/2),np.sin(pan*np.pi/2)
    # Wrap sustained tails so the phrase loops naturally.
    inds=(round(at*sr)+np.arange(len(y)))%N
    mix[inds,0]+=y*l;mix[inds,1]+=y*r
# An eight-bar progression with varied gentle voicings and sparse replies.
chords=[
 (50,[57,61,64,69,76]), # D major 9
 (45,[57,61,64,66,73]), # F#m7/A
 (47,[54,57,62,69,73]), # Bm9
 (43,[55,59,62,66,69]), # Gmaj9
 (40,[55,59,62,66,71]), # Em9
 (45,[55,59,62,66,74]), # A13sus
 (42,[54,57,61,64,69]), # Dmaj7/F#
 (43,[55,59,62,66,71]), # Gmaj7
]
for i in range(bars):
    root,voicing=chords[i%8]
    start=i*bar
    note(root-12,start,bar*.84,.102,.50,'bass')
    if i%4==2: note(root,start+2.6*beat,beat*.8,.045,.52,'bass')
    for j,n in enumerate(voicing[:4]):
        note(n,start+(.08*j),bar*.91,.027,.24+j*.16,'pad')
    # Deliberately sparse off-grid human-like electric piano.
    pattern=[(0.06,0),(.52,2),(1.57,3),(2.31,1),(3.10,4)] if (i%2==0) else [(0.15,1),(1.08,3),(1.81,0),(2.76,2)]
    if i//8==1: pattern=[(0.07,2),(.85,0),(1.54,4),(2.66,1)] if i%2==0 else [(0.13,0),(1.22,2),(2.38,3)]
    if i//8==2: pattern=[(0.03,0),(.68,1),(1.52,3),(2.6,2)] if i%2==0 else [(0.19,1),(1.48,4),(2.75,2)]
    for j,(offset,k) in enumerate(pattern):
        n=voicing[k]
        note(n,start+offset*beat+rng.uniform(-.015,.015),beat*(.88 if j%2==0 else .60),.083*rng.uniform(.78,1.08),.31+.35*(k/4),'keys')
# Short, quiet stereo reflections (circular to preserve seam).
dry=mix.copy()
for delay, gain in [(0.093,.085),(.153,.065),(.239,.042),(.377,.026),(.611,.018)]:
    mix += np.roll(dry[:,::-1],round(sr*delay),axis=0)*gain
# Gentle soft saturation and quiet but consistent level.
mix=np.tanh(mix*1.55)
mix-=mix.mean(axis=0)
mix*=.66/max(abs(mix).max(),1e-6)
# Tiny seam fade avoids decoder padding making a click.
fade=round(sr*.035)
mix[:fade]*=np.linspace(0,1,fade)[:,None]
mix[-fade:]*=np.linspace(1,0,fade)[:,None]
out=pathlib.Path(__file__).with_name('focus-study.wav')
with wave.open(str(out),'wb') as w:
    w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes(np.int16(np.clip(mix,-1,1)*32767).tobytes())
print(f'Duration {N/sr:.2f} seconds; peak {abs(mix).max():.3f}; RMS {np.sqrt(np.mean(mix**2)):.3f}')
