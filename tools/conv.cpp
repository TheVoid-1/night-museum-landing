#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include <unordered_map>
#include <string>
#include <sys/mman.h>
#include <sys/stat.h>
#include <fcntl.h>
using namespace std;
struct K{float a,b,c;bool operator==(const K&o)const{return a==o.a&&b==o.b&&c==o.c;}};
struct H{size_t operator()(const K&k)const{unsigned x[3];memcpy(x,&k,12);return (x[0]*73856093ull)^(x[1]*19349663ull)^(x[2]*83492791ull);}};
// usage: conv in out ; out: nv,nf (u32), verts f32, faces u32, [hasuv u32, per-corner uv f32]
int main(int c,char**v){int fd=open(v[1],O_RDONLY);struct stat s;fstat(fd,&s);char*d=(char*)mmap(0,s.st_size,PROT_READ,MAP_PRIVATE,fd,0);char*e=d+s.st_size;
vector<K>P;vector<float>T;vector<unsigned>F,FT;string n=v[1];
if(strcasecmp(n.c_str()+n.size()-3,"stl")==0){unsigned m;memcpy(&m,d+80,4);unordered_map<K,unsigned,H>M;M.reserve(m);char*p=d+84;for(unsigned i=0;i<m;i++,p+=50){for(int j=0;j<3;j++){K k;memcpy(&k,p+12+12*j,12);auto r=M.emplace(k,P.size());if(r.second)P.push_back(k);F.push_back(r.first->second);}}}
else{char*p=d;while(p<e){if(p[0]=='v'&&p[1]==' '){char*q=p+2;K k;k.a=strtof(q,&q);k.b=strtof(q,&q);k.c=strtof(q,&q);P.push_back(k);}
else if(p[0]=='v'&&p[1]=='t'){char*q=p+3;float a=strtof(q,&q),b=strtof(q,&q);T.push_back(a);T.push_back(b);}
else if(p[0]=='f'&&p[1]==' '){char*q=p+2;long I[8],U[8];int m=0;while(q<e&&*q!='\n'&&m<8){while(*q==' '||*q=='\r')q++;if(*q=='\n')break;long i=strtol(q,&q,10),u=0;if(*q=='/'){q++;if(*q!='/')u=strtol(q,&q,10);if(*q=='/'){q++;strtol(q,&q,10);}}if(!i)break;I[m]=i>0?i-1:(long)P.size()+i;U[m]=u>0?u-1:0;m++;}
for(int j=2;j<m;j++){F.push_back(I[0]);F.push_back(I[j-1]);F.push_back(I[j]);if(T.size()){FT.push_back(U[0]);FT.push_back(U[j-1]);FT.push_back(U[j]);}}}
char*nl=(char*)memchr(p,'\n',e-p);if(!nl)break;p=nl+1;}
// weld
unordered_map<K,unsigned,H>M;M.reserve(P.size());vector<unsigned>R(P.size());vector<K>Q;for(size_t i=0;i<P.size();i++){auto r=M.emplace(P[i],Q.size());if(r.second)Q.push_back(P[i]);R[i]=r.first->second;}for(auto&f:F)f=R[f];P.swap(Q);}
FILE*o=fopen(v[2],"wb");unsigned h[3]={(unsigned)P.size(),(unsigned)F.size()/3,FT.size()?1u:0u};fwrite(h,4,3,o);fwrite(P.data(),12,P.size(),o);fwrite(F.data(),4,F.size(),o);if(h[2]){vector<float>u(FT.size()*2);for(size_t i=0;i<FT.size();i++){u[2*i]=T[2*FT[i]];u[2*i+1]=T[2*FT[i]+1];}fwrite(u.data(),4,u.size(),o);}fclose(o);
printf("%s v%u f%u uv%u\n",v[2],h[0],h[1],h[2]);}
