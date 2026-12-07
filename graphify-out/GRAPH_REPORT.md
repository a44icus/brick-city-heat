# Graph Report - GTA  (2026-12-07)

## Corpus Check
- 4 files · ~42,119 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 2, .bat 1)

## Summary
- 454 nodes · 1180 edges · 15 communities (11 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 23 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `95b91403`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- game.js
- W2
- drawWorldMap
- box
- clamp
- buildChunk
- Sfx
- trafficAI
- openMap
- serve.js
- studTex
- buildLattice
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
- `buildSea()` --calls--> `srand`  [EXTRACTED]
  game.js → game.js  _Bridges community 3 → community 4_
- `buildChunk()` --calls--> `pick()`  [EXTRACTED]
  game.js → game.js  _Bridges community 3 → community 5_
- `chooseDir()` --calls--> `pick()`  [EXTRACTED]
  game.js → game.js  _Bridges community 3 → community 7_
- `drawMiniBlock()` --calls--> `pick()`  [EXTRACTED]
  game.js → game.js  _Bridges community 3 → community 2_

## Import Cycles
- None detected.

## Communities (15 total, 4 thin omitted)

### Community 0 - "game.js"
Cohesion: 0.01
Nodes (161): arrow, AWN, BAY_ISL, bDist, beam, bH, $big, BIND (+153 more)

### Community 1 - "W2"
Cohesion: 0.06
Nodes (75): addHeat(), animFigure(), bigText(), blockAt(), Car, carCircles(), carHits(), carVsCar() (+67 more)

### Community 2 - "drawWorldMap"
Cohesion: 0.11
Nodes (31): addNode(), addSegX(), addSegZ(), buildCell(), buildLmCell(), drawChunkMap(), drawMiniBlock(), drawRoadLines() (+23 more)

### Community 3 - "box"
Cohesion: 0.15
Nodes (47): addObstacle(), barn(), bench(), boat(), box(), buildBeach(), buildBlock(), building() (+39 more)

### Community 4 - "clamp"
Cohesion: 0.10
Nodes (48): affAt(), barrierF(), barX(), bayF(), bayIslF(), bridgeDeco(), buildSea(), buildTerrain() (+40 more)

### Community 5 - "buildChunk"
Cohesion: 0.10
Nodes (21): affMatrix(), Batch, buildChunk(), chunkRectDist(), ckey(), colOf(), cornerOf(), cyl() (+13 more)

### Community 7 - "trafficAI"
Cohesion: 0.22
Nodes (10): aiSteer(), blockedAhead(), chooseDir(), initTrafficFromPose(), policeAI(), setEntry(), setExit(), setTraffic() (+2 more)

### Community 8 - "openMap"
Cohesion: 0.43
Nodes (8): clampMapCenter(), MAP_DPR(), mapKeys(), MAX_ZOOM(), minZoom(), openMap(), resizeMap(), zoomMapAt()

### Community 9 - "serve.js"
Cohesion: 0.25
Nodes (4): fs, http, path, TYPES

### Community 11 - "studTex"
Cohesion: 0.67
Nodes (3): canvasTex(), drawStud(), studTex()

### Community 13 - "mat"
Cohesion: 0.67
Nodes (3): mat(), mesh(), texturize()

## Knowledge Gaps
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Sfx` connect `Sfx` to `game.js`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **Should `game.js` be split into smaller, more focused modules?**
  _Cohesion score 0.011976047904191617 - nodes in this community are weakly interconnected._
- **Why does `Geo` connect `buildChunk` to `game.js`, `clamp`?**
  _High betweenness centrality (0.009) - this node is a cross-community bridge._
- **Should `W2` be split into smaller, more focused modules?**
  _Cohesion score 0.06080246913580247 - nodes in this community are weakly interconnected._
- **Why does `Batch` connect `buildChunk` to `game.js`?**
  _High betweenness centrality (0.007) - this node is a cross-community bridge._
- **Should `drawWorldMap` be split into smaller, more focused modules?**
  _Cohesion score 0.11182795698924732 - nodes in this community are weakly interconnected._
- **Should `clamp` be split into smaller, more focused modules?**
  _Cohesion score 0.09929078014184398 - nodes in this community are weakly interconnected._