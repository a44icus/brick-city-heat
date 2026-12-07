# Graph Report - GTA  (2026-12-07)

## Corpus Check
- 4 files · ~44,001 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 2, .bat 1)

## Summary
- 472 nodes · 1207 edges · 15 communities (12 shown, 3 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 24 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `dfa895ca`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- game.js
- W2
- clamp
- box
- clamp
- buildChunk
- Sfx
- trafficAI
- explode
- serve.js
- studTex
- genBlocks
- mat
- stylizeScene
- updateXray

## God Nodes (most connected - your core abstractions)
1. `clamp()` - 31 edges
2. `box()` - 30 edges
3. `pick()` - 27 edges
4. `W2()` - 27 edges
5. `update()` - 26 edges
6. `addObstacle()` - 24 edges
7. `buildBlock()` - 24 edges
8. `terrainH()` - 23 edges
9. `drawWorldMap()` - 23 edges
10. `srand` - 20 edges

## Surprising Connections (you probably didn't know these)
- `genGold()` --calls--> `mulberry()`  [EXTRACTED]
  game.js → game.js  _Bridges community 2 → community 1_
- `genRoads()` --calls--> `mulberry()`  [EXTRACTED]
  game.js → game.js  _Bridges community 2 → community 12_
- `buildSea()` --calls--> `srand`  [EXTRACTED]
  game.js → game.js  _Bridges community 3 → community 2_
- `buildChunk()` --calls--> `pick()`  [EXTRACTED]
  game.js → game.js  _Bridges community 3 → community 5_
- `chooseDir()` --calls--> `pick()`  [EXTRACTED]
  game.js → game.js  _Bridges community 3 → community 7_

## Import Cycles
- None detected.

## Communities (15 total, 3 thin omitted)

### Community 0 - "game.js"
Cohesion: 0.01
Nodes (174): arrow, AWN, BAY_ISL, bDist, beam, bH, $big, BIND (+166 more)

### Community 1 - "W2"
Cohesion: 0.07
Nodes (60): aiSteer(), animFigure(), bigText(), blockAt(), Car, carPhysics(), clearWaypoint(), cornerOf() (+52 more)

### Community 2 - "clamp"
Cohesion: 0.10
Nodes (38): addNode(), addSegX(), addSegZ(), affAt(), bridgeDeco(), buildCell(), buildLmCell(), buildSea() (+30 more)

### Community 3 - "box"
Cohesion: 0.15
Nodes (47): addObstacle(), barn(), bench(), boat(), box(), buildBeach(), buildBlock(), building() (+39 more)

### Community 4 - "clamp"
Cohesion: 0.15
Nodes (32): barrierF(), barX(), bayF(), bayIslF(), buildTerrain(), canalAt(), cityMask(), classify() (+24 more)

### Community 5 - "buildChunk"
Cohesion: 0.11
Nodes (21): affMatrix(), Batch, buildChunk(), chunkRectDist(), ckey(), colOf(), cyl(), Geo (+13 more)

### Community 7 - "trafficAI"
Cohesion: 0.25
Nodes (8): blockedAhead(), chooseDir(), initTrafficFromPose(), setEntry(), setExit(), setTraffic(), trafficAI(), unstuck()

### Community 8 - "explode"
Cohesion: 0.16
Nodes (20): addHeat(), carCircles(), carHits(), carVsCar(), carVsWorld(), damageCar(), ejectDriver(), enterCar() (+12 more)

### Community 9 - "serve.js"
Cohesion: 0.25
Nodes (4): fs, http, path, TYPES

### Community 11 - "studTex"
Cohesion: 0.67
Nodes (3): canvasTex(), drawStud(), studTex()

### Community 12 - "genBlocks"
Cohesion: 0.18
Nodes (19): buildLattice(), chooseType(), drawChunkMap(), drawRoadLines(), findRoute(), genBlocks(), genDistricts(), genRoads() (+11 more)

### Community 13 - "mat"
Cohesion: 0.67
Nodes (3): mat(), mesh(), texturize()

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Sfx` connect `Sfx` to `game.js`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Should `game.js` be split into smaller, more focused modules?**
  _Cohesion score 0.011111111111111112 - nodes in this community are weakly interconnected._
- **Why does `Geo` connect `buildChunk` to `game.js`, `clamp`?**
  _High betweenness centrality (0.009) - this node is a cross-community bridge._
- **Should `W2` be split into smaller, more focused modules?**
  _Cohesion score 0.06829488919041157 - nodes in this community are weakly interconnected._
- **Why does `Batch` connect `buildChunk` to `game.js`?**
  _High betweenness centrality (0.007) - this node is a cross-community bridge._
- **Should `clamp` be split into smaller, more focused modules?**
  _Cohesion score 0.10241820768136557 - nodes in this community are weakly interconnected._
- **Should `clamp` be split into smaller, more focused modules?**
  _Cohesion score 0.14717741935483872 - nodes in this community are weakly interconnected._