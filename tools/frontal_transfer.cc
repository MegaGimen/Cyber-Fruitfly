// Stream one side of the published visual hierarchy at a time. For each
// destination, sum the products of signed fractions along ALL increasing
// paths. Two bits on each path indicate traversal of Dm3 and/or TmY21.
// The full incoming count includes recurrent and unmodelled sources.
#include <algorithm>
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>
#include <vector>

template<class T> const T *mapArray(const char *name, size_t n, const char *format) {
    const int fd=open(name,O_RDONLY);
    assert(fd>=0);
    struct stat st;
    assert(fstat(fd,&st)==0);
    const auto *p=static_cast<unsigned char *>(mmap(nullptr,st.st_size,PROT_READ,MAP_PRIVATE,fd,0));
    assert(p!=MAP_FAILED);
    close(fd);
    size_t offset=0;
    if(format){
        assert(p[0]==147 && p[6]==1 && p[7]==0);
        offset=10+p[8]+256*p[9];
        char header[512]{};
        assert(offset<sizeof(header));
        memcpy(header,p,offset);
        assert(strstr(header+10,format));
    }
    assert(static_cast<size_t>(st.st_size)==offset+sizeof(T)*n);
    return reinterpret_cast<const T *>(p+offset);
}
struct Signal {
    double signedSum[4]{};
    double mass[4]{};
};
struct Edge { int post; uint16_t count; };
int main(int argc,char **argv){
    assert(argc==3);
    constexpr int N=165122;
    const auto ptr=mapArray<int64_t>("native_fly/graph/ptr.npy",N+1,"'<i8'");
    const auto post=mapArray<int>("native_fly/graph/post.npy",ptr[N],"'<i4'");
    const auto weight=mapArray<uint16_t>("native_fly/graph/counts.npy",ptr[N],"'<u2'");
    const auto sign=mapArray<float>("fly-brain/public/data/ntsign.bin",N,nullptr);
    std::vector<int> total(N,0);
    int64_t sum=0;
    for(int i=0;i<ptr[N];i++){
        total[post[i]]+=weight[i];
        sum+=weight[i];
    }
    assert(sum==124025046);
    FILE *in=fopen(argv[1],"r"), *out=fopen(argv[2],"wb");
    assert(in&&out);
    for(int eye=0;eye<2;eye++){
        std::vector<double> layer(N,-1);
        std::vector<int> mark(N,0),nodes,sources,targets;
        int n,ns,nt;
        assert(fscanf(in,"%d %d %d",&n,&ns,&nt)==3);
        for(int k=0;k<n;k++){
            int i;
            assert(fscanf(in,"%d",&i)==1 && i>=0 && i<N && layer[i]<0);
            assert(fscanf(in,"%lf %d",&layer[i],&mark[i])==2);
            nodes.push_back(i);
        }
        for(int k=0;k<ns+nt;k++){
            int i;
            assert(fscanf(in,"%d",&i)==1 && i>=0 && i<N && layer[i]>=0);
            (k<ns?sources:targets).push_back(i);
        }
        std::sort(nodes.begin(),nodes.end(),[&](int a,int b) {
            return layer[a]==layer[b]?a<b:layer[a]>layer[b];
        });
        std::vector<Edge> edges;
        edges.reserve(3900000);
        std::vector<size_t> starts;
        for(int i:nodes){
            starts.push_back(edges.size());
            for(int p=ptr[i];p<ptr[i+1];p++){
                const int j=post[p];
                if(layer[j]>layer[i])edges.push_back({j,weight[p]});
            }
        }
        starts.push_back(edges.size());
        fprintf(stderr,"eye=%d nodes=%zu edges=%zu inputs=%d targets=%d\n",eye,nodes.size(),edges.size(),ns,nt);
        // Validate against the independently published projection in this repo.
        assert(edges.size()==(eye==0?3214101u:3704663u));
        std::vector<Signal> v(N);
        for(int target:targets){
            std::fill(v.begin(),v.end(),Signal{});
            v[target].mass[0]=v[target].signedSum[0]=1;
            for(size_t row=0;row<nodes.size();row++){
                const int i=nodes[row];
                if(layer[i]>=layer[target])continue;
                auto &x=v[i];
                for(size_t p=starts[row];p<starts[row+1];p++){
                    const auto &e=edges[p];
                    const auto &y=v[e.post];
                    const double d=e.count/static_cast<double>(total[e.post]);
                    for(int m=0;m<4;m++){
                        x.signedSum[m|mark[i]]+=d*y.signedSum[m]*sign[i];
                        x.mass[m|mark[i]]+=d*y.mass[m];
                    }
                }
            }
            for(int source:sources)
                assert(fwrite(&v[source],sizeof(double),8,out)==8);
        }
    }
    fclose(in);
    assert(fclose(out)==0);
}
