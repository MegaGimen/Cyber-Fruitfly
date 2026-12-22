// Output channels only. All labels refer to the mapped cells in the current
// male connectome. No value from this file is sent back into the simulation.
export const signals = [
  ['ORN_DA1', 'Or67d / DA1', 204],
  ['v2LN36', 'v2LN36', 2],
  ['ORN_VA1v', 'Or47b / VA1v', 130],
  ['VA1v_adPN', 'VA1v 投射', 8],
  ['pC1cluster', '全图 pC1', 148],
  ['F', '前足 F 组', 27],
  ['M', '前足 M 组', 37],
  ['AN09B017e', 'vAB3 e', 2],
  ['AN09B017f', 'vAB3 f', 2],
  ['AN09B017g', 'vAB3 g', 2],
  ['mAL', 'mAL', 98],
  ['pC1_3c', 'pC1 3c', 4],
  ['pC1_4a', 'pC1 4a', 6],
  ['pC1_4b', 'pC1 4b', 2],
  ['DA1_lPN', 'DA1 lPN', 13],
  ['DA1_lPN_L', 'lPN 左', 7],
  ['DA1_lPN_R', 'lPN 右', 6],
  ['il3LN6_L', 'il3LN6 左局部', 2],
  ['il3LN6_R', 'il3LN6 右局部', 2],
  ['M_lvPNm45', 'lvPN m45', 7],
  ['M_lvPNm43', 'lvPN m43', 4],
  ['DL3_lPN', 'DL3 lPN', 11],
  ['LgAG1', 'LgAG1', 25],
  ['AN05B023a', 'AN05B023a', 2],
  ['AN05B102a', 'PPN1', 2],
  ['SS59911', 'pC1x a,b,d', 6],
  ['SS86900', 'aIPg 选择组', 14],
  ['SMP054', 'SMP054', 2],
  ['TuTuA_1', 'TuTuA 1', 2],
  ['TuTuA_2', 'TuTuA 2', 2],
  ['Tk', 'Tk-FruM', 5],
  ['AIP', 'AIP', 10],
  ['DNpe050', 'DNpe050', 2],
  ['DNp60', 'DNp60', 2],
  ['DNp31', 'DNp31', 2],
  ['pIP10', 'pIP10', 2],
  ['pMP2', 'pMP2', 2],
  ['dPR1', 'dPR1', 2],
  ['left', '左翅 MN', 9],
  ['right', '右翅 MN', 9],
]
export const feet = ['左前足', '右前足', '左中足', '右中足', '左后足', '右后足']
// Read lazy state without materializing it: writing back each frame would
// alter the floating-point integration order.
export function membrane(n, i) {
  const d = Math.max(0, n.clock - 1 - n.last[i] - Math.max(n.refractory[i] - 1, 0))
  const a = Math.exp(-d * 0.005)
  return -52 + n.v[i] * a + n.current[i] * (1 - a) + (n.g[i] * (a - Math.exp(-d * 0.02))) / 3
}
