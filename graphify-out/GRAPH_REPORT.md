# Graph Report - GTA  (2026-12-07)

## Corpus Check
- 7 files · ~52,622 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 2, .bat 1)

## Summary
- 575 nodes · 1476 edges · 17 communities (12 shown, 5 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 32 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2ce00e0a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- game.js
- clamp
- clamp
- box
- clamp
- updateWeapons
- Sfx
- explode
- serve.js
- trafficAI
- studTex
- buildLattice
- mat
- stylizeScene
- openMap
- updateXray

## God Nodes (most connected - your core abstractions)
1. `clamp()` - 38 edges
2. `update()` - 36 edges
3. `W2()` - 35 edges
4. `pick()` - 31 edges
5. `box()` - 30 edges
6. `Sfx` - 28 edges
7. `ppos()` - 27 edges
8. `groundY()` - 26 edges
9. `addObstacle()` - 24 edges
10. `buildBlock()` - 24 edges

## Surprising Connections (you probably didn't know these)
- `drawMiniBlock()` --calls--> `mulberry()`  [EXTRACTED]
  game.js → game.js  _Bridges community 2 → community 3_
- `genGold()` --calls--> `mulberry()`  [EXTRACTED]
  game.js → game.js  _Bridges community 2 → community 1_
- `bloodSplat()` --calls--> `pick()`  [EXTRACTED]
  game.js → game.js  _Bridges community 3 → community 8_
- `buildChunk()` --calls--> `pick()`  [EXTRACTED]
  game.js → game.js  _Bridges community 3 → community 1_
- `chooseDir()` --calls--> `pick()`  [EXTRACTED]
  game.js → game.js  _Bridges community 3 → community 10_

## Import Cycles
- None detected.

## Communities (17 total, 5 thin omitted)

### Community 0 - "game.js"
Cohesion: 0.01
Nodes (216): arrow, arsenal, AWN, BAGS, BAY_ISL, bDist, beam, bH (+208 more)

### Community 1 - "clamp"
Cohesion: 0.06
Nodes (81): addBag(), addDecal(), animFigure(), answerCall(), bigText(), blockAt(), buildChunk(), Car (+73 more)

### Community 2 - "clamp"
Cohesion: 0.12
Nodes (28): addNode(), addSegX(), addSegZ(), buildCell(), buildLmCell(), cellAff(), cellAffC(), drawChunkMap() (+20 more)

### Community 3 - "box"
Cohesion: 0.14
Nodes (51): addObstacle(), barn(), bench(), boat(), box(), buildBeach(), buildBlock(), building() (+43 more)

### Community 4 - "clamp"
Cohesion: 0.10
Nodes (41): barrierF(), barX(), bayF(), bayIslF(), buildTerrain(), buildWorldMap(), canalAt(), chooseType() (+33 more)

### Community 5 - "updateWeapons"
Cohesion: 0.09
Nodes (24): affAt(), affMatrix(), autoAim(), Batch, colOf(), cyl(), getTorsoGeo(), jacAt() (+16 more)

### Community 8 - "explode"
Cohesion: 0.10
Nodes (39): addHeat(), alarm(), bloodSplat(), bridgeDeco(), carCircles(), carHits(), carVsCar(), carVsWorld() (+31 more)

### Community 9 - "serve.js"
Cohesion: 0.25
Nodes (4): fs, http, path, TYPES

### Community 10 - "trafficAI"
Cohesion: 0.22
Nodes (10): aiSteer(), blockedAhead(), chooseDir(), initTrafficFromPose(), policeAI(), setEntry(), setExit(), setTraffic() (+2 more)

### Community 11 - "studTex"
Cohesion: 0.67
Nodes (3): canvasTex(), drawStud(), studTex()

### Community 13 - "mat"
Cohesion: 0.67
Nodes (3): mat(), mesh(), texturize()

### Community 15 - "openMap"
Cohesion: 0.31
Nodes (9): clampMapCenter(), keyDown(), MAP_DPR(), mapKeys(), MAX_ZOOM(), minZoom(), openMap(), resizeMap() (+1 more)

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Sfx` connect `Sfx` to `game.js`, `openMap`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `update()` (e.g. with `.sync()` and `.update()`) actually correct?**
  _`update()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `game.js` be split into smaller, more focused modules?**
  _Cohesion score 0.008928571428571428 - nodes in this community are weakly interconnected._
- **Why does `Ped` connect `clamp` to `game.js`, `explode`?**
  _High betweenness centrality (0.009) - this node is a cross-community bridge._
- **Should `clamp` be split into smaller, more focused modules?**
  _Cohesion score 0.05703599812996728 - nodes in this community are weakly interconnected._
- **Why does `Geo` connect `clamp` to `game.js`, `clamp`, `updateWeapons`?**
  _High betweenness centrality (0.007) - this node is a cross-community bridge._
- **Should `clamp` be split into smaller, more focused modules?**
  _Cohesion score 0.12433862433862433 - nodes in this community are weakly interconnected._