import sys,numpy as np
from embreex import rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh
from PIL import Image
def load(p):
    a=np.memmap(p,np.uint8,'r');nv,nf,uv=np.frombuffer(a[:12],np.uint32)
    V=np.frombuffer(a[12:12+12*int(nv)],np.float32).reshape(-1,3);F=np.frombuffer(a[12+12*int(nv):12+12*int(nv)+12*int(nf)],np.uint32).reshape(-1,3).astype(np.int32)
    return V,F
def vn(V,F):
    n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);N=np.zeros((len(V),3))
    for k in range(3):
        for c in range(3): N[:,c]+=np.bincount(F[:,k],n[:,c],len(V))
    return (N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-20)).astype(np.float32)
if __name__=='__main__':
    p,out,up=sys.argv[1:4]; W=int(sys.argv[4]) if len(sys.argv)>4 else 560; angs=[float(x) for x in (sys.argv[5].split(',') if len(sys.argv)>5 else '0,90,180,270'.split(','))]
    V,F=load(p);V=V-(V.max(0)+V.min(0))/2;V=V/np.abs(V).max()
    if up=='z':V=np.stack([V[:,0],V[:,2],-V[:,1]],1)
    V=np.ascontiguousarray(V.astype(np.float32));N=vn(V,F)
    zoom=float(sys.argv[6]) if len(sys.argv)>6 else 1.15; cx,cy=[float(x) for x in sys.argv[7].split(',')] if len(sys.argv)>7 else (0,0)
    S=rs.EmbreeScene();TriangleMesh(S,V,F);ims=[]
    for a in angs:
        t=np.radians(a);r=np.array([np.cos(t),0,-np.sin(t)]);f=np.array([np.sin(t),0,np.cos(t)]);u=np.array([0,1,0.])
        x,y=np.meshgrid(np.linspace(-1,1,W)*zoom+cx,np.linspace(1,-1,W)*zoom+cy)
        O=(x[...,None]*r+y[...,None]*u+f*4).reshape(-1,3).astype(np.float32);D=np.broadcast_to(-f,O.shape).astype(np.float32).copy()
        q=S.run(O,D,output=1);h=q['primID']>=0;im=np.zeros((W*W,3))+.03
        if h.any():
            i=F[q['primID'][h]];uu=q['u'][h][:,None];vv=q['v'][h][:,None];n=N[i[:,0]]*(1-uu-vv)+N[i[:,1]]*uu+N[i[:,2]]*vv;n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
            L=(-.6*r+.7*u+.55*f);L/=np.linalg.norm(L);P=O[h]+D[h]*q['tfar'][h][:,None]+n*.004
            sh=S.run(P.astype(np.float32),np.broadcast_to(L,P.shape).astype(np.float32).copy(),output=1)['primID']<0
            im[h]=((n@L).clip(0)*sh*.9+.06+.08*(n@f).clip(0))[:,None]
        ims.append(im.reshape(W,W,3))
    Image.fromarray((np.concatenate(ims,1).clip(0,1)**(1/2.2)*255).astype(np.uint8)).save(out);print(out,V.min(0),V.max(0))
