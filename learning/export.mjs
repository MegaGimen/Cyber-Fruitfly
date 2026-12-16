import {Memory,kc,profile,train} from './assay.mjs'
import fs from 'node:fs'
const g={}
for(const sign of [-1,0,1])g[sign]=train(new Memory(),kc[0],kc[1],sign).g.map(x=>Array.from(x))
fs.writeFileSync('results/learning/gains.json',JSON.stringify({g,profile:profile.slice(0,2),kc:kc.slice(0,2).map(x=>Array.from(x))}))
