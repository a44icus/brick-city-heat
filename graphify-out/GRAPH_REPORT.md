# Graph Report - GTA  (2026-12-07)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 450 nodes · 1175 edges · 16 communities (11 shown, 5 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 23 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15

## God Nodes (most connected - your core abstractions)
1. `clamp()` - 31 edges
2. `box()` - 30 edges
3. `W2()` - 27 edges
4. `pick()` - 27 edges
5. `update()` - 26 edges
6. `addObstacle()` - 24 edges
7. `buildBlock()` - 24 edges
8. `drawWorldMap()` - 23 edges
9. `terrainH()` - 23 edges
10. `buildWild()` - 20 edges

## Surprising Connections (you probably didn't know these)
- `buildChunk()` --calls--> `Car`  [EXTRACTED]
  game.js → game.js  _Bridges community 1 → community 2_
- `buildChunk()` --calls--> `Geo`  [EXTRACTED]
  game.js → game.js  _Bridges community 5 → community 2_
- `buildTerrain()` --calls--> `Geo`  [EXTRACTED]
  game.js → game.js  _Bridges community 5 → community 4_
- `ejectDriver()` --calls--> `Ped`  [EXTRACTED]
  game.js → game.js  _Bridges community 5 → community 1_
- `carHits()` --calls--> `clamp()`  [EXTRACTED]
  game.js → game.js  _Bridges community 1 → community 4_

## Import Cycles
- None detected.

## Communities (16 total, 5 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.01
Nodes (158): arrow, AWN, BAY_ISL, bDist, beam, bH, $big, BIND (+150 more)

### Community 1 - "Community 1"
Cohesion: 0.07
Nodes (67): addHeat(), bigText(), Car, carCircles(), carHits(), carVsCar(), carVsWorld(), clearWaypoint() (+59 more)

### Community 2 - "Community 2"
Cohesion: 0.07
Nodes (50): addNode(), addSegX(), addSegZ(), affAt(), affMatrix(), blockAt(), buildCell(), buildChunk() (+42 more)

### Community 3 - "Community 3"
Cohesion: 0.15
Nodes (47): addObstacle(), barn(), bench(), boat(), box(), buildBeach(), buildBlock(), building() (+39 more)

### Community 4 - "Community 4"
Cohesion: 0.11
Nodes (43): barrierF(), barX(), bayF(), bayIslF(), bridgeDeco(), buildTerrain(), buildWorldMap(), canalAt() (+35 more)

### Community 5 - "Community 5"
Cohesion: 0.18
Nodes (10): animFigure(), cornerOf(), cyl(), Geo, getTorsoGeo(), makeCarMesh(), makeFigure(), makeGoldMesh() (+2 more)

### Community 7 - "Community 7"
Cohesion: 0.20
Nodes (11): aiSteer(), blockedAhead(), chooseDir(), initTrafficFromPose(), policeAI(), setEntry(), setExit(), setTraffic() (+3 more)

### Community 8 - "Community 8"
Cohesion: 0.43
Nodes (8): clampMapCenter(), MAP_DPR(), mapKeys(), MAX_ZOOM(), minZoom(), openMap(), resizeMap(), zoomMapAt()

### Community 9 - "Community 9"
Cohesion: 0.25
Nodes (4): fs, http, path, TYPES

### Community 10 - "Community 10"
Cohesion: 0.40
Nodes (4): Batch, colOf(), newBatches(), newVegBatches()

### Community 11 - "Community 11"
Cohesion: 0.67
Nodes (3): canvasTex(), drawStud(), studTex()

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Sfx` connect `Community 6` to `Community 0`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.012195121951219513 - nodes in this community are weakly interconnected._
- **Why does `Geo` connect `Community 5` to `Community 0`, `Community 2`, `Community 4`?**
  _High betweenness centrality (0.010) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.07003129890453834 - nodes in this community are weakly interconnected._
- **Why does `Batch` connect `Community 10` to `Community 0`, `Community 2`?**
  _High betweenness centrality (0.007) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.06588235294117648 - nodes in this community are weakly interconnected._
- **Should `Community 4` be split into smaller, more focused modules?**
  _Cohesion score 0.11295681063122924 - nodes in this community are weakly interconnected._