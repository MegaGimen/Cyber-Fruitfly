## Correction to the oral identities

The archived experiments that used the label Clavicle directly targeted GNG228 (17079 and 25992). The v1 annotation identifies ANXXX462a as Clavicle, and GNG042 as Quasimodo. See the [identity audit and original identifiers](../audit/ORAL_IDENTITIES.md). Earlier results remain evidence about the original body IDs. Below, GNG228 means those original cells.

# Evidence & Connectome Audit for `thirst_circuit`

Every claim below is strictly separated into three layers: **(A) Published literature**, **(B) Single-specimen MaleCNS connectome facts** (`results/thirst_circuit/connectome_survey.json`), and **(C) Biophysical modeling hypotheses & data gaps**. Female FlyWire IDs are never mixed into male graphs.

## (A) Published Literature (Retrieved via Consensus MCP)

1. **Hypo-osmotic water taste (`ppk28`) vs solute concentration**
   - Cameron, Hiroi, Ngai & Scott (2010), *Nature* 465:91–95 (`DOI: 10.1038/nature09011`): `ppk28` labellar water cells respond robustly to pure water (12.0 ± 0.9 spikes/s; `ppk28` null 0.8 ± 0.1; rescue 6.4 ± 1.0) and are inhibited in a **concentration-dependent manner** by NaCl, sucrose, citric acid, ribose, NMDG, and PEG-3350. This shows `ppk28` encodes **low osmolarity**, not binary presence/absence of water molecules.
   - Chen, Wang & Wang (2010), *J Neurosci* 30:6247–6252 (`DOI: 10.1523/jneurosci.0627-10.2010`): `ppk28` null reduces water PER from ~60% to ~30% without affecting sucrose/bitter responses (26.01 ± 1.33 vs 1.18 ± 0.44 spikes/s in their recording window).
   - Implication for this model: `aqueous` (peripheral `ppk28` hypo-osmotic response) must be separated from `waterFraction` (post-ingestion water content absorbed from the gut). A 700 mM sucrose juice dish has realistic water vapor activity and high `waterFraction`, yet strongly suppressed `ppk28` firing.

2. **Hunger / thirst antagonism and feeding initiation**
   - Jourjine, Mullaney et al. (2016), *Cell* 166:855–866 (`DOI: 10.1016/j.cell.2016.06.046`): 4 ISN neurons co-express AKHR (hunger) and Nanchung (osmolarity). Activating ISNs promotes sugar and suppresses water consumption; inhibiting ISNs does the opposite.
   - González-Segarra, Pontes et al. (2023), *eLife* 12:e88143 (`DOI: 10.7554/elife.88143.3`): ISNs inhibit BiT (`PRW004`/`CB4203`). Activating BiT suppresses sugar and promotes water consumption; silencing BiT increases sugar and decreases water consumption. Downstream neuroendocrine hubs include IPCs and CCAP neurons.
   - Shiu, Sterne et al. (2022), *eLife* 11:e79887 (`DOI: 10.7554/elife.79887`): SEZ feeding-initiation circuit connects sugar GRNs to MN9 through 3 interneuron layers, amplified by hunger at 2nd-order relays. Notably, **Clavicle** (`CB0501`/`SEZ-501`) responds to **both water and sugar in a thirsty-like state**, but only to sugar in a hungry state. **Usnea** (`CB0008`) responds specifically to water; **Phantom** (`CB0062`) responds to both water and sugar.
   - Shiu, Sterne et al. (2024), *Nature* (`DOI: 10.1038/s41586-024-07763-9`): whole-brain LIF connectome model highlights that `Usnea` silencing sharply reduces water PER (`31/40 → 4/40` in Table 9B) and suggests a possible neuropeptide (`Amontillado`) co-transmitter role.
   - Arntsen, Earle et al. (2026), *iScience* (`DOI: 10.1016/j.isci.2026.117524`): insulin receptor (InR) signaling at sweet GRN axon terminals suppresses sugar taste sensitivity in fed flies.

3. **Hygrosensation, state switching, and unrewarded moist-patch leaving**
   - Chu, Tai & Chiang (2024), *PNAS* (`DOI: 10.1073/pnas.2404454121`): `IR40a` (dry-avoid), `IR68a` (moist-attract), and `IR8a` (DP1m, wet-avoid when hydrated; suppressed by Leucokinin/Lkr during thirst so its calcium response inverts downward to rising humidity).
   - Knecht et al. (2017), *eLife* (`DOI: 10.7554/elife.26654`): `IR40a` and `IR68a` act as opposing dry/moist hygrosensors; double loss abolishes moist-seeking when dehydrated.
   - Giri, Nagloo & Enjin (2024), *J Exp Biol* (`DOI: 10.1242/jeb.247195`): desiccated/starved flies seek ~65–70% RH in a dynamic humidity arena; rehydration abolishes seeking; `Ir93a` mutants show no preference.
   - Landayan, Wang et al. (2021), *eLife* (`DOI: 10.7554/elife.66286`): Janu-GABA and Janu-AstA promote water seeking and suppress feeding; NPF neurons act downstream via AstA-R2.
   - Lee, Chiang et al. (2025), *PNAS* (`DOI: 10.1073/pnas.2422028122`): humidity memory (requires `IR40a`/`IR93a`, independent of `ppk28`) is erased if water is not found, driving flies to search in different directions; drinking water activates `PAM-γ4` to form water memory and erase humidity memory.

## (B) Single-Specimen MaleCNS Connectome Facts (`connectome_survey.json`)

All indices, bodyIds, `somaSide`/`rootSide`, predicted NT signs (`ntsign.bin`), and synapse counts come strictly from the single male specimen in `native_fly/graph/` (165,122 nodes) and `doomfly/connectome_data/malecns_v1/annotations.feather`. Reproducible via `python3 tools/thirst_circuit_survey.py --check`.

### 1. MaleCNS Type Crosswalk (`flywireType` matches inside the male specimen)
| Role | MaleCNS `type` | `flywireType` | Male `bodyId`s | Predicted Sign |
|---|---|---|---|---|
| Clavicle | `ANXXX462a` | `AN_GNG_30` | `19480`, `514625` | `+1` |
| Quasimodo | `GNG042` | `CB0118` | `15321`, `15734` | `-1` |
| GNG228 | `GNG228` | `CB0501` | `17079` (L), `25992` (R) | `+1` |
| Usnea | `GNG175` | `CB0008` | `17709`, `518540` | `-1` (GABA pred.) |
| Phantom | `GNG229` | `CB0062` | `13083`, `18590` | `-1` (GABA pred.) |
| Fdg | `GNG588` | `CB0038` | `12617`, `14321` | `+1` |
| Roundup | `GNG108` | `CB0553` | `26764`, `523040` | `+1` |
| G2N-1 | `GNG232` | `CB0616` | `31018`, `89638` | `+1` |
| Rattle | `GNG132` | `CB0499` | `15259`, `18474` | — |
| BiT | `PRW004` | `CB4203` | `555259` | — |

### 2. Taste & Thirst Interoceptive Wiring
- **`ISN` (4 cells) → `GNG094` (416 syn)**, `PRW004`/BiT (442 syn), `AstA1` (454 syn), `DNd01` (1,386 syn), `GNG353` (13 syn), `GNG468` (3 syn).
- **`GNG094` (predicted inhibitory `-1`) → `GNG228` (91 syn)** and **`GNG089` (135 syn)**, forming an anatomical disinhibition motif when `ISN` is silenced by thirst.
- **`GNG228` (2 cells, excitatory)**:
  - Incoming: `LB3d` (247), `GNG542` (190), `LB3c` (184), `GNG198` (104), `GNG582` (103), **`GNG094` (91)**, **`LB3a` (51)**, **`LB3b` (50)**.
  - Outgoing: `GNG498` (110), `GNG128` (107), `DNg96` (95), **`GNG588`/Fdg (95)**, **`DNge173`/Bract (88)**, **`DNge174`/Bract (57)**, `GNG572` (70).
- **Complete excitatory chains in `thirst_circuit/circuit.json` (`oral`: 109 nodes, 1,451 edges; zero motor shortcuts)**:
  - Tarsal sugar: `LgAG2` (11) → `GNG353` (292) → `GNG468` (226) → `GNG588`/Fdg (459) → `GNG143` (292) → `GNG108`/Roundup (359) → `MN9` (381), `MN4a` (135), `MN4b` (92), `MN6` (63).
  - Labellar sugar: `LB3b`/`LB3c` → `GNG232`/G2N-1 (537) → `GNG108`/Roundup (114) → `MN9`/`MN4a`/`MN4b`/`MN6`.
  - Labellar water: `LB3a` → `GNG228` (51) → `GNG588`/Fdg (95) & `DNge173/174`/Bract (145) → `GNG143` → `GNG108`/Roundup → `MN9`/`MN4a`/`MN4b`/`MN6`; and `LB3a` → `GNG089` (163) → `MN7` (305) + `GNG108` (61).
- **Other tarsal GRNs**: `LgAG5` (4) projects strongly to `GNG087`/Scapula (734) and `GNG016` (522).
- **Labellar water GRNs (`LB3a`, 17 cells)**: `GNG175`/Usnea (486, reciprocal 824), `GNG229`/Phantom (481), `DNg67` (388), `GNG042` (196), `GNG452` (173), `GNG089` (163), `GNG054` (155), `GNG228` (51).

### 3. Hygrosensory 2-Hop Laterality to `DNa02` / `DNg13` / `DNa03` (using `somaSide` + predicted `ntsign`)
Direct `HRN → PN`:
- `HRN_VP4` (28, IR40a dry, `+1`): `VP4_vPN` (1,336, `-1`), `VP4+VL1_l2PN` (1,274, `+1`), `VP4+_vPN` (871, `-1`), `VP1d+VP4_l2PN1` (668, `+1`), `VP1d+VP4_l2PN2` (619, `+1`).
- `HRN_VP5` (12, IR68a moist, `+1`): `VP5+VP3_l2PN` (1,135, `+1`), `VP1m+VP5_ilPN` (501, `+1`), `VP5+Z_adPN` (480, `+1`).
- `ORN_DP1m` (31, IR8a wet, `+1`): `DP1m_adPN` (15,523, `+1`), `DP1m_vPN` (461, `-1`).

2-hop signed `PN → mid → DNa02` (`ipsi − contra` using `w1 × mid_sign × w2`; all three PNs are excitatory `+1`):
| Channel | Receptor | Paths | Same-side signed | Cross-side signed | `ipsi − contra` | Top relay (`mid_type`) |
|---|---|---:|---:|---:|---:|---|
| `VP4+VL1_l2PN → DNa02` | IR40a (dry) | 9 | `+362.0` | `-310.0` | **`+672.0`** | `SAD013` (`-1`), `PS234` (`+1`), `LAL157` (`+1`) |
| `DP1m_adPN → DNa02` | IR8a (wet) | 2 | `+451.0` | `0.0` | **`+451.0`** | `AVLP299_c` (`+1`) |
| `VP5+VP3_l2PN → DNa02` | IR68a (moist) | 6 | `0.0` | `+2433.0` | **`−2433.0`** | `WED125` (`+1`, contralateral!) |

**Key structural finding**: With strictly single-specimen MaleCNS connectivity, `somaSide`, and predicted fast transmitter signs, **both `VP4` (dry) and `DP1m` (wet) have POSITIVE `ipsi − contra` net 2-hop sign onto `DNa02`, whereas `VP5` (moist) has the OPPOSITE (negative, contralateral via `WED125`) sign.** This matches the Chu et al. (2024) valence symmetry without manually flipping individual channel signs! (Notice `motor/periphery.mjs` had to hand-write `r5 - r4 - rd`.)

## (C) Explicit Modeling Hypotheses & Remaining Data Gaps

1. **Tarsal water GRN identity**: No single MaleCNS `LgAG*` type has been electrophysiologically verified as `ppk28+` tarsal water GRN. We do NOT silently treat `LgAG5` as proven water taste; tarsal water enters through a clearly labeled hypothesis channel gated by continuous hypo-osmotic `ppk28` transduction.
2. **`ppk28` osmolarity curve**: Cameron 2010 demonstrates monotonic solute suppression, but exact continuous EC50 for sucrose on MaleCNS `LB3a` firing is not tabulated in raw data here. We parameterize a smooth Hill-type hypo-osmotic suppression curve `1 / (1 + (molarity / K_osm)^n)` (with `K_osm ≈ 0.08 M`, `n = 2`, giving `1.0` at 0 mM pure water, `~0.39` at 100 mM, `~0.013` at 700 mM sucrose) and sweep concentrations `0–1000 mM` in Step 4.
3. **Physical water activity**: Juice vapor pressure follows a Raoult-law approximation `a_w = 55.5 / (55.5 + molarity)` (~0.988 at 700 mM sucrose) — NOT zeroed!
4. **Slow hygrosensory adaptation**: `IR68a`/`IR40a`/`IR8a` exhibit a tonic + phasic-adapting receptor current (time constant `τ_adapt` on the order of seconds, qualitatively consistent with Chu 2024 Fig S2 25 s decay), so sustained static high humidity without water ingestion naturally reduces `VP5` moist-drive contrast.
5. **Fast transmitter vs neuropeptide co-transmission**: `Usnea` (`GNG175`) is predicted GABAergic (`-1`) yet necessary for water PER in Shiu 2024 (`Amontillado` neuropeptide hypothesis). The original circuit retained its inhibitory sign and the anatomical `LB3a → GNG228 → Fdg(GNG588)/Bract` pathway plus state-dependent interoceptive modulation at `GNG228`/`GNG094`/`ISN`/`BiT` as explicit, documented membrane-level hypotheses.
6. **Tonic receptor vs central background drive**: Exact resting firing rates and synaptic efficacy scales (mV per contact) are estimated physiological parameters, fixed before running the 10 held-out seeds.
