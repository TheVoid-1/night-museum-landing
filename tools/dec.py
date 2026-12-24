import sys,numpy as np,fast_simplification as fs,time
sys.path.insert(0,'tools');from prev import load
n,targets=sys.argv[1],[int(x) for x in sys.argv[2].split(',')]
t=time.time();V,F=load(f'bin/{n}.bin');V=np.array(V);F=np.array(F)
for k in targets:
    v,f=(V,F) if len(F)<=k else fs.simplify(V,F,target_count=k,agg=3)
    # drop unused/tiny components handled later
    np.savez(f'bin/{n}_{k//1000}k.npz',V=v.astype(np.float32),F=f.astype(np.int32));print(n,k,len(v),len(f),round(time.time()-t),flush=True);V,F=v,f
