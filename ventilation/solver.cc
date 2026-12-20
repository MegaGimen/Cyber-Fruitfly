// A fixed ventilation assay. No behavior, neural state or trajectory is an input.
// Grid lengths are mm, time is seconds, concentration is dimensionless.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <stdexcept>
#include <string>
#include <vector>
using std::abs;
using std::max;
using Vec = std::vector<double>;
using Pop = std::array<double, 9>;
constexpr int cx[] = {0, 1,-1, 0, 0, 1,-1, 1,-1};
constexpr int cy[] = {0, 0, 0, 1,-1, 1,-1,-1, 1};
constexpr int opposite[] = {0,2,1,4,3,6,5,8,7};
constexpr double weight[] = {4./9, 1./9,1./9,1./9,1./9, 1./36,1./36,1./36,1./36};
constexpr int dz = 2, nz = 40 / dz;
constexpr double vx = -8., vy = -2.7, exchange = 13., loss = .012;
struct Cell {
    int neighbor[4];
    double in[4], out, escape, source;
};
struct Chamber {
    const double h, nu, D;
    const int nx, ny, n;
    const std::string form;
    std::vector<unsigned char> solid;
    Vec ux, uy, east, north, concentration;
    int flowSteps = 0, pressureSteps = 0, solveSteps = 0;
    double duration = 0, flowChange = 0, maxMach = 0, densityError = 0;
    double divergence = 0, correction = 0, leakage = 0, residual = 0;
    double emitted = 0, exhaust = 0, decay = 0, mass = 0, smallest = 1., largest = 0;
    Chamber(double step, double viscosity, double diffusion, std::string name):
        h(step), nu(viscosity), D(diffusion), nx(int(104/h)), ny(int(64/h)), n(nx*ny),
        form(name), solid(n), ux(n), uy(n), east(n), north(n), concentration(n*nz) {
        if ((h!=1 && h!=.5) || !(nu>0 && D>0) ||
            (form!="high" && form!="wide" && form!="empty")) throw std::runtime_error("assay parameters");
        for (int i=0;i<n;i++) {
            const double x=X(i), y=Y(i);
            const double low=form=="high"?-4.5:-7.5, top=form=="high"?2.7:4.5;
            solid[i]=form!="empty" && x>=-5 && x< -3 && y>=low && y<top;
        }
    }
    double X(int i) const { return (i%nx+.5)*h-52; }
    double Y(int i) const { return (i/nx+.5)*h-32; }
    bool external(int x,int y)const{return x<0||x>=nx||y<0||y>=ny;}
    static Pop equilibrium(double rho, double x,double y) {
        Pop f;
        const double r=1-1.5*(x*x+y*y);
        for(int j=0;j<9;j++){
            const double q=cx[j]*x+cy[j]*y;
            f[j]=rho*weight[j]*(r+3*q+4.5*q*q);
        }
        return f;
    }
    void flow(){
        // Low Mach equilibrium reservoirs. Halfway reflection at each
        // stationary obstacle link including diagonals. Cell-centred BGK.
        const double lattice=.033/std::hypot(vx,vy),dt=h*lattice;
        const double omega=1/(.5+3*nu*dt/(h*h));
        const Pop inlet=equilibrium(1.,vx*lattice,vy*lattice);
        std::vector<Pop> f(n,inlet),g(n,inlet);
        std::vector<std::array<int,9>> link(n);
        for(int i=0;i<n;i++)for(int j=0;j<9;j++){
            const int x=i%nx-cx[j], y=i/nx-cy[j],k=x+y*nx;
            link[i][j]=external(x,y)? -1:solid[k]?-2:k;
        }
        const int interval=int(std::ceil(.5/dt));
        for(flowSteps=1;flowSteps<=int(60/dt);flowSteps++){
            const bool observe=flowSteps%interval==0;
            double change=0,peak=0,drho=0;
            for(int i=0;i<n;i++){
                if(solid[i])continue;
                Pop t;
                double r=0,x=0,y=0;
                for(int j=0;j<9;j++){
                    const int k=link[i][j];
                    const double z=k>=0?f[k][j]:k==-1?inlet[j]:f[i][opposite[j]];
                    t[j]=z;r+=z;x+=cx[j]*z;y+=cy[j]*z;
                }
                x/=r;y/=r;
                const Pop q=equilibrium(r,x,y);
                for(int j=0;j<9;j++)g[i][j]=t[j]+omega*(q[j]-t[j]);
                if(observe){
                    if(!std::isfinite(r+x+y)||r<.8||r>1.2)throw std::runtime_error("unstable air");
                    drho=max(drho,abs(r-1));peak=max(peak,std::sqrt(3*(x*x+y*y)));
                    change=max(change,std::hypot(x/lattice-ux[i],y/lattice-uy[i]));
                    ux[i]=x/lattice;uy[i]=y/lattice;
                }
            }
            f.swap(g);
            if(observe){
                maxMach=peak;densityError=drho;
                duration=dt*flowSteps;flowChange=change;
                if(duration>4 && change<.0001)return;
            }
        }
        throw std::runtime_error("ventilation not stationary");
    }
    double div(int i)const{
        const double west=i%nx?east[i-1]:vx, south=i<nx?vy:north[i-nx];
        return (east[i]-west)+(north[i]-south);
    }
    void project(){
        Vec p(n,0.),rhs(n);
        // Face interpolation with exactly matching open boundary fluxes.
        for(int i=0;i<n;i++){
            if(solid[i])continue;
            east[i]=i%nx==nx-1?vx:solid[i+1]?0.:(ux[i]+ux[i+1])*.5;
            north[i]=i/nx==ny-1?vy:solid[i+nx]?0.:(uy[i]+uy[i+nx])*.5;
            rhs[i]=div(i);
        }
        for(pressureSteps=1;pressureSteps<=15000;pressureSteps++){
            double err=0.;
            for(int i=0;i<n;i++){
                if(solid[i])continue;
                double total=-rhs[i];
                int count=0;
                for(int j=1;j<=4;j++){
                    const int k=i+cx[j]+cy[j]*nx;
                    if(!external(i%nx+cx[j],i/nx+cy[j])&&!solid[k]){
                        total+=p[k];count++;
                    }
                }
                const double delta=(total/count-p[i]);
                p[i]+=(h<1?1.949:1.92)*delta;
                err=max(err,abs(delta));
            }
            if(err<1e-10)break;
        }
        for(int i=0;i<n;i++){
            if(solid[i])continue;
            if(i%nx<nx-1&&!solid[i+1])east[i]+=p[i]-p[i+1];
            if(i/nx<ny-1&&!solid[i+nx])north[i]+=p[i]-p[i+nx];
        }
        for(int i=0;i<n;i++){
            if(solid[i])continue;
            divergence=max(divergence,abs(div(i))/h);
            double x=.5*(east[i]+(i%nx?east[i-1]:vx));
            double y=.5*(north[i]+(i<nx?vy:north[i-nx]));
            correction=max(correction,std::hypot(x-ux[i],y-uy[i]));
            ux[i]=x;uy[i]=y;
        }
        if(divergence>1e-5||maxMach>.2)throw std::runtime_error("flow residual");
    }
    void vapor(){
        // Finite volume transport at steady state. Same-face coefficients
        // on adjacent cells give exactly opposite advective/diffusive flux.
        const double a=D/(h*h),v=D/(dz*dz);
        std::vector<Cell> row(n);
        for(int i=0;i<n;i++){
            if(solid[i])continue;
            auto& r=row[i];
            r.source=std::hypot(X(i)-6,Y(i)-3.2)<4.9?exchange:0.;
            r.out=loss;r.escape=0;
            const double outward[]={east[i],-(i%nx?east[i-1]:vx),north[i],-(i<nx?vy:north[i-nx])};
            for(int j=0;j<4;j++){
                const double dir=outward[j]/h;
                const int k=i+cx[j+1]+cy[j+1]*nx;
                r.neighbor[j]=i;r.in[j]=0;
                if(external(i%nx+cx[j+1],i/nx+cy[j+1])){
                    r.out+=max(dir,0.);r.escape+=max(dir,0.);
                }else if(solid[k]){
                    leakage=max(leakage,abs(dir));
                }else{
                    r.out+=a+max(dir,0.);
                    r.in[j]=a+max(-dir,0.);
                    r.neighbor[j]=k;
                }
            }
        }
        auto& q=concentration;
        // A sweep order is a numerical preconditioner only. The same
        // discrete transport residual is checked after all sweeps.
        auto target=[&](int i,int z){
            const auto& r=row[i];
            const int k=z*n;
            const double input=z==0?r.source:0.;
            double sum=input,rate=r.out+input;
            for(int j=0;j<4;j++)sum+=q[k+r.neighbor[j]]*r.in[j];
            if(z>0){rate+=v;sum+=q[k+i-n]*v;}
            if(z+1<nz){rate+=v;sum+=q[k+i+n]*v;}
            return sum/rate;
        };
        for(solveSteps=1;solveSteps<=9000;solveSteps++){
            double delta=0;
            for(int z=0;z<nz;z++)for(int i=n-1;i>=0;i--){
                if(solid[i])continue;
                double& value=q[z*n+i];
                const double next=target(i,z);
                delta=max(delta,abs(next-value));
                value=next;
            }
            if(delta<3e-12)break;
        }
        const double volume=h*h*dz;
        for(int z=0;z<nz;z++)for(int i=0;i<n;i++){
            if(solid[i])continue;
            const double u=q[z*n+i];
            if(!std::isfinite(u))throw std::runtime_error("nonfinite concentration");
            smallest=std::min(smallest,u);largest=max(largest,u);
            residual=max(residual,abs(target(i,z)-u));
            emitted+=z==0?volume*row[i].source*(1-u):0;
            mass+=volume*u;
            exhaust+=volume*u*row[i].escape;
            decay+=volume*u*loss;
        }
        if(smallest<0 || largest>1.000001 || residual>1e-8 || emitted<=0 ||
            abs(emitted-exhaust-decay)>1e-5*emitted || leakage>1e-12)
            throw std::runtime_error("scalar flux residual");
    }
    void write(const char *name){
        FILE *f=std::fopen(name,"wb");
        if(!f)throw std::runtime_error("field path");
        for(const auto *a:{&ux,&uy,&east,&north,&concentration}){
            std::vector<float> tmp(a->begin(),a->end());
            if(std::fwrite(tmp.data(),sizeof(float),tmp.size(),f)!=tmp.size())
                throw std::runtime_error("writing field");
        }
        if(std::fwrite(solid.data(),1,n,f)!=size_t(n)||std::fclose(f))
            throw std::runtime_error("writing solid mask");
        std::printf("{\"form\":\"%s\",\"spacing\":%g,\"nx\":%d,\"ny\":%d,\"nz\":%d,\"dz\":%d,"
                    "\"nu\":%.12g,\"D\":%.12g,\"flowSteps\":%d,\"pressureSteps\":%d,\"solveSteps\":%d,"
                    "\"duration\":%.10g,\"flowChange\":%.10g,\"mach\":%.10g,\"densityError\":%.10g,"
                    "\"divergence\":%.10g,\"correction\":%.10g,\"wallFlux\":%.10g,\"residual\":%.10g,"
                    "\"emitted\":%.12g,\"outflow\":%.12g,\"decay\":%.12g,\"mass\":%.12g,"
                    "\"minimum\":%.12g,\"maximum\":%.12g}\n",form.c_str(),h,nx,ny,nz,dz,nu,D,
                    flowSteps,pressureSteps,solveSteps,duration,flowChange,maxMach,densityError,divergence,
                    correction,leakage,residual,emitted,exhaust,decay,mass,smallest,largest);
    }
};
int main(int argc,char **argv){
    if(argc!=6)return 2;
    try{
        Chamber body(std::atof(argv[2]),std::atof(argv[3]),std::atof(argv[4]),argv[1]);
        body.flow();body.project();body.vapor();body.write(argv[5]);
    }catch(const std::exception& e){
        std::fprintf(stderr,"%s\n",e.what());
        return 1;
    }
}
