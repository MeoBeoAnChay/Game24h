function pt(r, deg) {
  const rad = deg * Math.PI / 180;
  return { x: +(500 + r * Math.cos(rad)).toFixed(1), y: +(500 + r * Math.sin(rad)).toFixed(1) };
}

function polyStr(points) {
  return points.map(p => `${p.x},${p.y}`).join(' ');
}

const sectorAngles = [-90, -18, 54, 126, 198]; // angles for Red(0), Blue(1), Yellow(2), Green(3), Purple(4)
const midAngles = [-54, 18, 90, 162, 234];    // angles between sectors

const r0 = 90;   // Center pentagon radius
const r1 = 205;  // Inner gate radius
const r2 = 330;  // Homeland / Border radius
const r3 = 455;  // Castle corner radius

const tiles = {};

// 1. Center (Id: 1)
tiles[1] = {
  id: 1,
  name: 'Thánh Địa Logos',
  type: 'center',
  centroid: { x: 500, y: 500 },
  points: midAngles.map(deg => pt(r0, deg))
};

// 5 Sectors
const gateIds = [4, 7, 10, 13, 16];
const homeIds = [3, 6, 9, 12, 15];
const castleIds = [2, 5, 8, 11, 14];
const borderIds = [17, 18, 19, 20, 21];

for (let k = 0; k < 5; k++) {
  const sAngle = sectorAngles[k];
  const prevMid = midAngles[(k + 4) % 5];
  const nextMid = midAngles[k];

  // 2. Inner Gate (k)
  tiles[gateIds[k]] = {
    id: gateIds[k],
    type: 'gate',
    sector: k,
    centroid: pt((r0 + r1) / 2 + 10, sAngle),
    points: [
      pt(r0, prevMid),
      pt(r1, prevMid),
      pt(r1, sAngle),
      pt(r1, nextMid),
      pt(r0, nextMid)
    ]
  };

  // 3. Homeland (k)
  tiles[homeIds[k]] = {
    id: homeIds[k],
    type: 'homeland',
    sector: k,
    centroid: pt((r1 + r2) / 2, sAngle),
    points: [
      pt(r1, sAngle - 18),
      pt(r2, sAngle - 20),
      pt(r2, sAngle),
      pt(r2, sAngle + 20),
      pt(r1, sAngle + 18),
      pt(r1, sAngle)
    ]
  };

  // 4. Castle Corner (k)
  tiles[castleIds[k]] = {
    id: castleIds[k],
    type: 'castle',
    sector: k,
    centroid: pt(r2 + 55, sAngle),
    points: [
      pt(r2, sAngle - 20),
      pt(r2 + 35, sAngle - 26),
      pt(r3, sAngle),
      pt(r2 + 35, sAngle + 26),
      pt(r2, sAngle + 20),
      pt(r2, sAngle)
    ]
  };

  // 5. Border (k) between sector k and k+1
  const borderMid = nextMid;
  tiles[borderIds[k]] = {
    id: borderIds[k],
    type: 'border',
    centroid: pt((r1 + r2) / 2 + 10, borderMid),
    points: [
      pt(r1, borderMid),
      pt(r1, sAngle + 18),
      pt(r2, sAngle + 20),
      pt(r2 + 25, borderMid),
      pt(r2, sectorAngles[(k + 1) % 5] - 20),
      pt(r1, sectorAngles[(k + 1) % 5] - 18)
    ]
  };
}

console.log('Generated all 21 contiguous tiles successfully.');
console.log('Sample tile 1 points:', polyStr(tiles[1].points));
console.log('Sample tile 2 (Castle Red) points:', polyStr(tiles[2].points));
console.log('Sample tile 3 (Homeland Red) points:', polyStr(tiles[3].points));
console.log('Sample tile 4 (Gate Red) points:', polyStr(tiles[4].points));
console.log('Sample tile 17 (Border Red-Blue) points:', polyStr(tiles[17].points));

