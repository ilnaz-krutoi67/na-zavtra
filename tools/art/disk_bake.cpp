// CPU offline only; texture rotates around the disk azimuth, not screen coordinates.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <string>
#include <vector>
#include <fstream>
template<typename T> std::vector<T> readv(std::string p){std::ifstream s(p,std::ios::binary|std::ios::ate);if(!s)std::exit(2);auto n=s.tellg();s.seekg(0);std::vector<T> v((size_t)n/sizeof(T));s.read((char*)v.data(),n);return v;}
struct Hit{uint32_t id;float th,r,power;};struct Row{uint32_t id;int x,y;float v,xf,yf,blend,ca,sa,cb,sb,weight;};
inline float sat(float a){return std::max(0.f,std::min(1.f,a));}
int main(int argc,char** argv){
 std::string dir=argv[1];const int n=std::atoi(argv[2]),W=3840,H=2160,TW=1024,TH=1536;const float pi=3.14159265359f;
 auto hits=readv<Hit>(dir+"/hits");auto tex=readv<uint16_t>(dir+"/tex");auto base=readv<float>(dir+"/base");
 std::vector<Row> rows;rows.reserve(hits.size());
 for(auto h:hits){float rad=std::log(h.r/5.96f)/std::log(32.f/5.96f);float u=(h.th/(2*pi)*2.0f+0.27f*rad+.055f*std::sin(10*rad))*TW;float v=std::clamp(rad,0.f,.999f)*(TH-1);
  float tr=sat((h.r-7.f)/11.f);tr=tr*tr*(3.f-2.f*tr);
  // Orbiting condensations follow curved-ray crossings in disk space, not screen coordinates.
  float phi=h.th+1.85f*std::log(std::max(6.f,h.r)/9.3f);
  float ca=std::cos(phi),sa=std::sin(phi),cb=std::cos(2.f*phi-.72f),sb=std::sin(2.f*phi-.72f);
  float weight=.65f+.35f*std::exp(-std::pow((h.r-12.f)/7.f,2.f));
  Row row{h.id,(int)std::floor(u)&(TW-1),std::min((int)v,TH-2)*TW,h.power,u-std::floor(u),v-std::floor(v),tr,ca,sa,cb,sb,weight};rows.push_back(row);}
 std::vector<Hit>().swap(hits);std::vector<uint8_t> rgb(W*H),tone(65536);std::vector<float> L(W*H);
 for(int i=0;i<65536;i++){float x=(float)i/12000.f;float val=std::pow(1.f-std::exp(-1.36f*x),.78f);tone[i]=(uint8_t)std::round(255*val);}
 for(int it=0;it<n;it++){
  L=base;float a=TW*float(it)/n,b=2*a;
  float phase=2.f*pi*it/n,ca=std::cos(phase),sa=std::sin(phase),cb=std::cos(2*phase),sb=std::sin(2*phase);
  auto sample=[&](const Row& h,float shift){
   float t=h.xf+shift;int add=(int)t;float m=t-add;int i=(h.x+add)&(TW-1),j=(i+1)&(TW-1);int y=h.y;
   float x1=tex[y+i]+m*(int(tex[y+j])-int(tex[y+i]));float x2=tex[y+TW+i]+m*(int(tex[y+TW+j])-int(tex[y+TW+i]));return (x1+h.yf*(x2-x1))*.001f;};
  for(const auto& h:rows){float s=sample(h,b);if(h.blend>0)s+=(sample(h,a)-s)*h.blend;
   float x=.5f+.5f*(ca*h.ca-sa*h.sa),y=.5f+.5f*(cb*h.cb-sb*h.sb);
   float emission=.54f+1.60f*(x*x*x*x)+.34f*(y*y*y);
   L[h.id]+=s*h.v*(1.f+h.weight*(emission-1.f));}
  for(size_t k=0;k<L.size();k++) rgb[k]=tone[std::min(65535,int(L[k]*12000+.5f))];
  if(it==0){std::ofstream f(dir+"/poster.raw",std::ios::binary);f.write((char*)rgb.data(),rgb.size());}
  if(std::fwrite(rgb.data(),1,rgb.size(),stdout)!=rgb.size())return 3;
 }
}
