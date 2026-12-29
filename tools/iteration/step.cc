// Linux x64 numerical kernels for the unchanged local preparation.
// All input tables, constants, masks and state arrays come from JS.
// Do not fuse, reassociate or round a row or a time step differently.
#include <node_api.h>
#include <immintrin.h>
#include <cmath>
#include <cstdint>
#include <algorithm>
#include <stdexcept>

namespace {
struct Args {
  napi_env env;
  napi_value a[18];
  Args(napi_env e,napi_callback_info cb,size_t expected):env(e){
    size_t n=18;
    if(napi_get_cb_info(e,cb,&n,a,nullptr,nullptr)!=napi_ok || n!=expected)
      throw std::runtime_error("wrong argument count");
  }
  template<class T> T* checked(unsigned i,size_t n,napi_typedarray_type type) {
    size_t length;
    void* raw;
    napi_typedarray_type kind;
    if(napi_get_typedarray_info(env,a[i],&kind,&length,&raw,nullptr,nullptr)!=napi_ok ||
       length!=n || type!=kind || !raw || reinterpret_cast<uintptr_t>(raw)%alignof(T))
      throw std::runtime_error("wrong buffer for numerical kernel");
    return static_cast<T*>(raw);
  }
  double* d(unsigned i,size_t n){return checked<double>(i,n,napi_float64_array);}
  uint8_t* u(unsigned i,size_t n){return checked<uint8_t>(i,n,napi_uint8_array);}
  double number(unsigned i){
    double v;
    if(napi_get_value_double(env,a[i],&v)!=napi_ok || !std::isfinite(v))
      throw std::runtime_error("expected finite number");
    return v;
  }
  unsigned size(unsigned i,unsigned lim){
    const double v=number(i);
    if(v<1 || v>lim || v!=std::floor(v))throw std::runtime_error("invalid shape");
    return static_cast<unsigned>(v);
  }
};
napi_value fail(napi_env e,const std::exception& ex){napi_throw_error(e,nullptr,ex.what());return nullptr;}
napi_value nil(napi_env e){napi_value v;napi_get_undefined(e,&v);return v;}

// Eight independent dot products per vector. No horizontal summation.
napi_value project(napi_env e,napi_callback_info cb){
 try{
  Args a(e,cb,5);
  const unsigned n=a.size(0,512), cols=a.size(1,65536);
  const unsigned blocks=(n+7)/8;
  const auto *weights=a.d(2,blocks*8*cols), *src=a.d(3,cols);
  auto *out=a.d(4,n);
  for(unsigned b=0;b<blocks;++b){
    __m512d sum=_mm512_setzero_pd();
    const auto *w=weights+b*cols*8;
    for(unsigned j=0;j<cols;++j){
      sum=_mm512_add_pd(sum,_mm512_mul_pd(_mm512_loadu_pd(w+8*j),_mm512_set1_pd(src[j])));
    }
    const unsigned lanes=std::min(8u,n-8*b);
    _mm512_mask_storeu_pd(out+8*b,(__mmask8)((1u<<lanes)-1u),sum);
  }
  return nil(e);
 }catch(const std::exception& ex){return fail(e,ex);}
}

// Inputs and delays in radial/motion.mjs are unchanged. T4 and T5 can be
// disabled separately in JS, where mask-dependent trials remain available.
napi_value motion(napi_env e,napi_callback_info cb){
 try{
  Args args(e,cb,13);
  const unsigned n=args.size(0,32768);
  auto *p=args.d(1,n),*q=args.d(2,n),*r=args.d(3,n);
  const auto *source=args.d(4,n),*mid=args.d(5,n),*end=args.d(6,n),*sign=args.d(7,n);
  auto *drive=args.d(8,n),*t=args.d(9,n);
  const auto *brake=args.d(10,n),*k=args.d(11,3);
  unsigned mask=static_cast<unsigned>(args.size(12,4)-1);
  auto A=_mm512_set1_pd(k[0]),B=_mm512_set1_pd(k[1]),K=_mm512_set1_pd(k[2]);
  const auto zero=_mm512_setzero_pd(),base=_mm512_set1_pd(.02),half=_mm512_set1_pd(.5);
  unsigned i=0;
  for(;i+8<=n;i+=8){
    const auto pol=_mm512_loadu_pd(sign+i);
    const auto h=_mm512_mul_pd(_mm512_loadu_pd(mid+i),pol);
    auto a=_mm512_loadu_pd(p+i),b=_mm512_loadu_pd(q+i),c=_mm512_loadu_pd(r+i);
    a=_mm512_add_pd(a,_mm512_mul_pd(A,_mm512_sub_pd(_mm512_mul_pd(_mm512_loadu_pd(source+i),pol),a)));
    b=_mm512_add_pd(b,_mm512_mul_pd(B,_mm512_sub_pd(h,b)));
    c=_mm512_add_pd(c,_mm512_mul_pd(A,_mm512_sub_pd(_mm512_mul_pd(_mm512_loadu_pd(end+i),pol),c)));
    _mm512_storeu_pd(p+i,a);_mm512_storeu_pd(q+i,b);_mm512_storeu_pd(r+i,c);
    const auto num=_mm512_mul_pd(_mm512_max_pd(a,zero),_mm512_max_pd(_mm512_sub_pd(h,b),zero));
    const auto raw=_mm512_div_pd(num,_mm512_add_pd(base,_mm512_max_pd(c,zero)));
    _mm512_storeu_pd(drive+i,raw);
    auto f=_mm512_sub_pd(raw,_mm512_mul_pd(half,_mm512_loadu_pd(brake+i)));
    auto v=_mm512_loadu_pd(t+i);
    v=_mm512_add_pd(v,_mm512_mul_pd(K,_mm512_sub_pd(_mm512_max_pd(f,zero),v)));
    if(mask){
      const auto pos=_mm512_cmp_pd_mask(pol,zero,_CMP_GT_OQ);
      const __mmask8 keep=mask==3 ? 0 : mask==1 ? ~pos : pos;
      v=_mm512_maskz_mov_pd(keep,v);
    }
    _mm512_storeu_pd(t+i,v);
  }
  for(;i<n;++i){
    double s=sign[i],h=mid[i]*s;
    p[i]+=k[0]*(source[i]*s-p[i]);
    q[i]+=k[1]*(h-q[i]);
    r[i]+=k[0]*(end[i]*s-r[i]);
    double x=std::max(0.,p[i])*std::max(0.,h-q[i])/(.02+std::max(0.,r[i]));
    drive[i]=x;
    t[i]=((s>0 && (mask&1)) || (s<0 && (mask&2)))?0.:t[i]+k[2]*(std::max(0.,x-.5*brake[i])-t[i]);
  }
  return nil(e);
 }catch(const std::exception& ex){return fail(e,ex);}
}

inline void advance(double &v,double &g,unsigned &dead,unsigned &count,uint8_t* time,double drive,
                    unsigned from,unsigned n,const double *k){
  const auto *leak=k,*syn=k+101;
  if(std::max(std::max(v,g),drive)<=7.0){
    const unsigned skip=std::min(n,dead);
    if(skip){
      dead-=skip;n-=skip;
      g=drive+(g-drive)*syn[skip];v=0;
    }
    if(n){
      v=drive+(v-drive)*leak[n]+((g-drive)*(leak[n]-syn[n]))/3;
      g=drive+(g-drive)*syn[n];
    }
  }else{
    for(unsigned j=0;j<n;++j){
      v=dead?0.:drive+(v-drive)*leak[1]+((g-drive)*(leak[1]-syn[1]))/3;
      g=drive+(g-drive)*syn[1];
      if(dead){--dead;continue;}
      if(v>7){
        if(count>=5)throw std::runtime_error("spike interval overflow");
        time[count++]=from+j+1;dead=22;v=0;
      }
    }
  }
}
napi_value release(napi_env e,napi_callback_info cb){
 try{
  Args args(e,cb,14);
  const unsigned n=args.size(0,65536);
  auto *v=args.d(1,n),*g=args.d(2,n),*prev=args.d(3,n);
  auto *ref=args.u(4,n),*count=args.u(5,n);
  auto *total=args.d(6,n);
  auto *time=args.u(7,n*5);
  auto *drive=args.d(8,n),*activity=args.d(9,n);
  const auto *mask=args.u(10,n);
  const double hz=args.number(11),scale=args.number(12);
  const auto *k=args.d(13,304);
  for(unsigned i=0;i<n;++i){
    if(mask[i]){
      v[i]=g[i]=prev[i]=activity[i]=0;
      ref[i]=count[i]=0;
      continue;
    }
    const double target=drive[i]*hz*scale;
    double vm=v[i],current=g[i];
    unsigned dead=ref[i],spikes=0;
    auto *times=time+i*5;
    advance(vm,current,dead,spikes,times,prev[i],0,18,k);
    advance(vm,current,dead,spikes,times,target,18,82,k);
    v[i]=vm;g[i]=current;prev[i]=target;ref[i]=dead;count[i]=spikes;total[i]+=spikes;
    double rate=activity[i]*k[202];
    for(unsigned j=0;j<spikes;++j)rate+=k[203+times[j]];
    activity[i]=rate;
  }
  return nil(e);
 }catch(const std::exception& ex){return fail(e,ex);}
}
napi_value init(napi_env e,napi_value exports){
  const napi_property_descriptor entries[]={
    {"project",nullptr,project,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"motion",nullptr,motion,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"release",nullptr,release,nullptr,nullptr,nullptr,napi_default,nullptr}
  };
  if(napi_define_properties(e,exports,3,entries)!=napi_ok){
    napi_throw_error(e,nullptr,"Cannot create iteration functions");return nullptr;
  }
  return exports;
}
}
NAPI_MODULE(NODE_GYP_MODULE_NAME,init)
