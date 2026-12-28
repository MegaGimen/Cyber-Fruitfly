// Optional N-API implementation of the lazy 0.1-ms pulse updates in
// observe/world/cns.mjs. Each active neuron and outgoing edge is visited
// in JS order. JS supplies decay coefficients, including the long tail.
#include <node_api.h>
#include <algorithm>
#include <cstdint>
#include <cmath>
#include <stdexcept>

namespace {
using u32 = uint32_t;
using u8 = uint8_t;
constexpr u32 NCOEF = 150001;
constexpr u32 MASK = (1U << 18) - 1;

template<class T> T* view(napi_env env, napi_value arg,napi_typedarray_type want,size_t len){
    napi_typedarray_type got;
    size_t n=0; void* ptr=nullptr;
    if(napi_get_typedarray_info(env,arg,&got,&n,&ptr,nullptr,nullptr)!=napi_ok ||
       got!=want || !ptr || len!=n || (uintptr_t(ptr)%alignof(T))) throw std::runtime_error("invalid spike array");
    return static_cast<T*>(ptr);
}
inline u32 checked(double x,u32 hi) {
    if(!(x>=0&&x<=hi&&x==std::floor(x))) throw std::runtime_error("invalid spike index");
    return static_cast<u32>(x);
}
napi_value run(napi_env env,napi_callback_info info){
 try{
    constexpr int count=25;
    napi_value args[count]; size_t argc=count;
    if(napi_get_cb_info(env,info,&argc,args,nullptr,nullptr)!=napi_ok||argc!=count)throw std::runtime_error("bad argument count");
    auto d64=[&](int i,size_t n){return view<double>(env,args[i],napi_float64_array,n);};
    auto f32=[&](int i,size_t n){return view<float>(env,args[i],napi_float32_array,n);};
    auto i32=[&](int i,size_t n){return view<u32>(env,args[i],napi_uint32_array,n);};
    auto b8=[&](int i,size_t n){return view<u8>(env,args[i],napi_uint8_array,n);};
    double *s=d64(0,19);
    const u32 n=checked(s[0],MASK),pSize=checked(s[1],n+1),len=checked(s[2],UINT32_MAX),asz=checked(s[3],UINT32_MAX);
    const u32 steps=checked(s[4],10000),capacity=n+1;
    if(!n||!pSize||!len||!asz)throw std::runtime_error("invalid graph");
    u32 size=checked(s[5],n),head=checked(s[6],n),tail=checked(s[7],n),nEmit=checked(s[8],n),distinct=checked(s[9],n);
    double now=s[10],gain=s[11],depression=s[12];
    if(!(now>=0&&now<9e15&&std::floor(now)==now))throw std::runtime_error("invalid clock");
    auto* v=f32(1,n);auto*g=f32(2,n);auto*current=f32(3,n);auto*r=b8(4,n);
    auto*last=d64(5,n);auto*active=i32(6,n);auto*flags=b8(7,n);
    auto*spikes=view<uint16_t>(env,args[8],napi_uint16_array,n);
    auto*queue=i32(9,capacity);auto*pending=i32(10,19);
    auto*silent=b8(11,n);auto*eff=f32(12,n);auto*used=f32(13,n);
    auto*emission=d64(14,n);auto*seen=b8(15,n);auto*emitted=i32(16,n);
    const auto*sign=f32(17,n);const auto*motor=b8(18,n);const auto*sens=b8(19,n);
    const auto*ptr=i32(20,pSize);const auto*links=i32(21,len);
    const auto*region=i32(22,n*2);const auto*local=i32(23,asz);
    const auto*av=d64(24,NCOEF*3);const auto*ag=av+NCOEF;const auto*dep=ag+NCOEF;
    const auto cell=[&](u32 j){
      if(j>=n)throw std::runtime_error("cell out of bounds");
      return j;
    };
    for(u32 i=0;i<nEmit;i++)spikes[cell(emitted[i])]=0;
    nEmit=0;
    uint64_t countAll=0,action=0,input=0,events=0;
    const auto update=[&](u32 i, u32 d){
       const double a=av[d],b=ag[d];
       v[i]=float(a*v[i]+(1.-a)*current[i]+(double(g[i])*(a-b))/3.);
       g[i]=float(double(g[i])*b);
    };
    const auto settle=[&](u32 i){
       double gap=now-last[i];
       if(!(gap>0))return;
       last[i]=now;
       const int ref=r[i];
       if(ref){
           r[i]=u8(std::max(0.,ref-gap));
           gap-=std::min(gap,double(ref-1));
       }
       if(gap>0)update(i,u32(std::min(double(NCOEF-1),gap)));
    };
    u32 t=u32(std::fmod(now,19.));
    for(u32 step=0;step<steps;step++,now++,t=t==18?0:t+1){
       const u32 f=t==0?18:t-1;u32 first=tail,kept=0;
       for(u32 j=0;j<size;j++){
          const u32 i=cell(active[j]);
          if(r[i]==0&&last[i]==now-1){last[i]=now;update(i,1);}
          else settle(i);
          if(silent[i]){flags[i]=0;continue;}
          if(v[i]>7&&r[i]==0){
            queue[tail]=i;
            if(++tail==capacity)tail=0;
            pending[f]++;
            if(!spikes[i]){
              if(nEmit==n)throw std::runtime_error("spike queue overflow");
              emitted[nEmit++]=i;
            }
            spikes[i]++;countAll++;action+=motor[i];input+=sens[i];
            if(!seen[i]){seen[i]=1;distinct++;}
          }
          if(v[i]>7||current[i]>7||double(current[i])+g[i]>7)active[kept++]=i;
          else flags[i]=0;
       }
       size=kept;
       if(pending[t]>n)throw std::runtime_error("invalid pending count");
       for(u32 j=0;j<pending[t];j++){
          const u32 src=cell(queue[head]);
          if(++head==capacity)head=0;
          double weight=gain*sign[src];
          if(depression){
             const double gap=now-emission[src];
             if(!(gap>=0))throw std::runtime_error("invalid spike history");
             const double remaining=1.-used[src]*dep[u32(std::min(gap,double(NCOEF-1)))];
             used[src]=float(1.-remaining*(1.-depression));emission[src]=now;
             weight*=remaining;
          }
          if(weight==0)continue;
          const bool patched=region[2*src]!=UINT32_MAX;
          if(!patched&&src+1>=pSize)throw std::runtime_error("missing extended row");
          const u32 start=patched?region[2*src]:ptr[src];
          const u32 end=patched?region[2*src+1]:ptr[src+1];
          if(start>end||end>(patched?asz:len))throw std::runtime_error("invalid source row");
          const u32 *row=patched?local:links;
          events+=end-start;
          for(u32 k=start;k<end;k++){
             const u32 edge=row[k],i=cell(edge&MASK);
             settle(i);
             if(r[i]||silent[i])continue;
             g[i]=float(g[i]+weight*(edge>>18)*eff[i]);
             if(!flags[i]){
                if(size==n)throw std::runtime_error("active overflow");
                flags[i]=1;active[size++]=i;
             }
          }
       }
       pending[t]=0;
       for(;first!=tail;first=(first+1==capacity?0:first+1)){
         const u32 i=cell(queue[first]);
         v[i]=0;g[i]=0;r[i]=22;
       }
    }
    s[5]=size;s[6]=head;s[7]=tail;s[8]=nEmit;s[9]=distinct;s[10]=now;
    s[13]=countAll;s[14]=input;s[15]=action;s[16]=events;
    return args[0];
 }catch(const std::exception &e){
    napi_throw_error(env,nullptr,e.what());return nullptr;
 }
}
napi_value init(napi_env env,napi_value exports){
    napi_value fn;
    napi_create_function(env,"advance",NAPI_AUTO_LENGTH,run,nullptr,&fn);
    napi_set_named_property(env,exports,"advance",fn);return exports;
}
}
NAPI_MODULE(NODE_GYP_MODULE_NAME,init)
