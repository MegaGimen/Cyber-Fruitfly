// Optional Linux x86-64 Node-API projections. Parallelize independent output rows, retaining the
// input order and rounding of every add/multiply within a row.
#include <node_api.h>
#include <immintrin.h>
#include <algorithm>
#include <cstdint>
#include <numeric>
#include <vector>
#include <memory>
#include <stdexcept>
#include <cmath>

namespace {
template<class T> T* checked(napi_env env, napi_value v, napi_typedarray_type type, size_t expected) {
  void *p=nullptr;
  napi_typedarray_type t;
  size_t n=0;
  if(napi_get_typedarray_info(env,v,&t,&n,&p,nullptr,nullptr)!=napi_ok || !p || type!=t ||
     n!=expected || reinterpret_cast<uintptr_t>(p)%alignof(T)!=0)
    throw std::runtime_error("Invalid projection argument");
  return static_cast<T*>(p);
}
napi_value fail(napi_env e, const char* msg) {
  napi_throw_error(e,nullptr,msg);
  return nullptr;
}
uint32_t scalar(napi_env env,napi_value v) {
  uint32_t n;
  if (napi_get_value_uint32(env,v,&n)!=napi_ok || !n || n>2000000)
    throw std::runtime_error("Invalid size");
  return n;
}
struct Table {
  size_t rows,cols;
  virtual void run(const double*,const double*,double*)const=0;
  virtual ~Table()=default;
};
struct Sparse final:Table {
  std::vector<int> indices,locations,counts;
  std::vector<double> data;
  Sparse(size_t n,size_t m,size_t terms,const uint32_t* ptr,const uint16_t* idx,const double* weights){
    rows=n;cols=m;
    if(ptr[0]!=0 || ptr[n]!=terms || m>65536 || n>20000)
      throw std::runtime_error("Sparse size mismatch");
    std::vector<int> order(n);
    std::iota(order.begin(),order.end(),0);
    for(size_t j=0;j<n;j++)if(ptr[j]>ptr[j+1] || ptr[j+1]>terms)
      throw std::runtime_error("Bad row offset");
    for(size_t j=0;j<terms;j++)if(idx[j]>=m)
      throw std::runtime_error("Sparse index out of bounds");
    auto len=[&](int j){return ptr[j+1]-ptr[j];};
    std::stable_sort(order.begin(),order.end(),[&](int i,int j){return len(i)<len(j);});
    for(size_t a=0;a<n;a+=8){
      const int end=std::min(n,a+8);
      counts.push_back(len(order[end-1]));
      for(size_t j=a;j<a+8;j++)locations.push_back(j<size_t(end) ? order[j] : 0);
      for(uint32_t k=0;k<len(order[end-1]);k++)for(size_t j=a;j<a+8;j++){
        const bool pad=j>=size_t(end) || k>=len(order[j]);
        indices.push_back(pad?0:idx[ptr[order[j]]+k]);
        data.push_back(pad?0.:weights[ptr[order[j]]+k]);
      }
    }
  }
  void run(const double* x,const double*,double* y) const override {
    size_t k=0;
    for(size_t r=0;r<rows;r+=8){
      __m512d acc=_mm512_setzero_pd();
      const size_t end=k+counts[r/8]*8;
      while(k<end){
        __m256i offsets=_mm256_loadu_si256(reinterpret_cast<const __m256i*>(&indices[k]));
        __m512d v=_mm512_i32gather_pd(offsets,x,8);
        acc=_mm512_add_pd(acc,_mm512_mul_pd(v,_mm512_loadu_pd(&data[k])));
        k+=8;
      }
      __mmask8 mask=rows-r>=8?255:((1u<<(rows-r))-1);
      _mm512_mask_i32scatter_pd(y,mask,_mm256_loadu_si256(reinterpret_cast<const __m256i*>(&locations[r])),acc,8);
    }
  }
};
struct Dense final:Table {
  std::vector<double> c,d;
  Dense(size_t n,size_t m,const float* raw) {
    rows=n;cols=m;
    for(size_t j=0;j<n;j+=8)for(size_t k=0;k<m;k++)for(size_t i=j;i<j+8;i++){
      c.push_back(i<n ? raw[(2*i)*m+k] : 0.);
      d.push_back(i<n ? raw[(2*i+1)*m+k] : 0.);
    }
  }
  void run(const double* x,const double* z,double* y) const override {
    size_t k=0;
    for(size_t r=0;r<rows;r+=8){
      __m512d acc=_mm512_setzero_pd();
      for(size_t j=0;j<cols;j++){
        auto l=_mm512_mul_pd(_mm512_set1_pd(x[j]),_mm512_loadu_pd(&c[k]));
        auto h=_mm512_mul_pd(_mm512_set1_pd(z[j]),_mm512_loadu_pd(&d[k]));
        acc=_mm512_add_pd(acc,_mm512_add_pd(l,h));
        k+=8;
      }
      __mmask8 mask=rows-r>=8?255:((1u<<(rows-r))-1);
      _mm512_mask_storeu_pd(y+r,mask,acc);
    }
  }
};
napi_value evaluate(napi_env env,napi_callback_info info){
  size_t argc=3;
  napi_value args[3];
  void *raw;
  if(napi_get_cb_info(env,info,&argc,args,nullptr,&raw)!=napi_ok || !raw) return fail(env,"Invalid matrix");
  try{
    const Table* t=static_cast<Table*>(raw);
    const bool dense=dynamic_cast<const Dense*>(t)!=nullptr;
    if(argc!=(dense?3u:2u))return fail(env,"Invalid arity");
    auto x=checked<double>(env,args[0],napi_float64_array,t->cols);
    auto y=checked<double>(env,args[argc-1],napi_float64_array,t->rows);
    auto z=dense?checked<double>(env,args[1],napi_float64_array,t->cols):nullptr;
    t->run(x,z,y);
    return args[argc-1];
  }catch(const std::exception& e){return fail(env,e.what());}
}
void destroy(napi_env,void* p,void*){delete static_cast<Table*>(p);}
napi_value create(napi_env env,napi_callback_info info){
  size_t argc=6;
  napi_value args[6],f;
  if(napi_get_cb_info(env,info,&argc,args,nullptr,nullptr)!=napi_ok || (argc!=3&&argc!=6))
    return fail(env,"Invalid matrix arguments");
  try{
    size_t n=scalar(env,args[0]),m=scalar(env,args[1]);
    std::unique_ptr<Table> table;
    if(argc==3){
      if(n>512 || m>2048)return fail(env,"Oversize dense");
      table.reset(new Dense(n,m,checked<float>(env,args[2],napi_float32_array,2*n*m)));
    } else {
      size_t terms=scalar(env,args[2]);
      table.reset(new Sparse(n,m,terms,checked<uint32_t>(env,args[3],napi_uint32_array,n+1),
          checked<uint16_t>(env,args[4],napi_uint16_array,terms),checked<double>(env,args[5],napi_float64_array,terms)));
    }
    if(napi_create_function(env,"project",7,evaluate,table.get(),&f)!=napi_ok ||
        napi_add_finalizer(env,f,table.get(),destroy,nullptr,nullptr)!=napi_ok)
      return fail(env,"Cannot register projection");
    table.release();
    return f;
  }catch(const std::exception& e){return fail(env,e.what());}
}
napi_value init(napi_env env,napi_value exports){
  napi_value f;
  if(napi_create_function(env,"matrix",6,create,nullptr,&f)!=napi_ok)return fail(env,"Initialization failed");
  return f;
}
NAPI_MODULE(retina_kernel,init)
}
