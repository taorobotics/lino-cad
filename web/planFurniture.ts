import type { FurniturePlacement } from './core'
import type { Parts } from './houseModel'

// Local X/Z footprints follow drawing_primitives._place. The room mesh owns
// the translation and uniform scale so that small rooms and door clearances
// agree with the CAD symbols even when the layout is regenerated.
const chalk = 0xfcfcf9
const linen = 0xe6ddcd
const oak = 0xc2a98e
const walnut = 0x846d55
const slate = 0x4b6168
const ink = 0x29424b
const mist = 0xbecfd1
const sage = 0xa1bdb4
const clay = 0xd69a79
const steel = 0x99acad

function bed(p: Parts, throwColor: number, single = false) {
  // Recessed oak plinth, mattress, two pillows, folded linen and a woven throw.
  p.box(65, 101, 0, 1900, 1498, 118, walnut)
  p.box(0, 30, 118, 2060, 1640, 172, oak, 32)
  p.box(30, 45, 260, 126, 1610, 648, linen, 38)
  p.box(156, 42, 290, 1890, 1616, 206, chalk, 62)
  if (single) p.box(205, 274, 489, 406, 1152, 146, chalk, 70)
  else for (const z of [120, 915]) p.box(226, z, 489, 402, 668, 146, chalk, 70)
  p.box(710, 30, 465, 1350, 1640, 134, linen, 56)
  p.box(710, 38, 578, 75, 1624, 48, chalk, 22)
  p.box(1615, 30, 583, 315, 1640, 44, throwColor, 16)
  for (const x of [1644, 1870]) p.box(x, 44, 627, 14, 1612, 3, chalk)
}

function bedroom(p: Parts, room: string) {
  bed(p, room === 'R02' ? sage : room === 'R03' ? mist : clay)
  // Three individual wardrobe fronts and inset handles.
  p.box(2370, 36, 0, 442, 1628, 90, walnut)
  for (const z of [0, 565, 1130]) {
    p.box(2346, z + 3, 90, 504, 559, 1020, oak, 7)
    p.box(2328, z + 5, 92, 18, 555, 996, linen)
    p.box(2320, z + 455, 570, 8, 22, 326, walnut)
  }
}

function study(p: Parts) {
  // Low bookcase with five open bays. Keep spines on the east face.
  p.box(0, 0, 0, 32, 1700, 1080, oak)
  for (const y of [40, 550, 1050]) p.box(0, 0, y, 406, 1700, 30, oak)
  for (let i = 0; i <= 5; i++) {
    const z = i * 340
    p.box(20, Math.min(z, 1674), 50, 386, 26, 1010, oak)
    if (i === 5) break
    if (i % 2 === 0) {
      p.box(80, z + 50, 580, 287, 224, 288, linen)
      p.box(367, z + 120, 754, 7, 85, 22, walnut)
    } else {
      for (const [j, color] of [ink, linen, sage, clay, mist].entries()) {
        p.box(98, z + 36 + 47 * j, 580, 254, 45, j % 2 ? 370 : 320, color)
      }
    }
  }
  // Desk, keyboard, display, notebook and potted foliage.
  for (const x of [826, 2506]) p.box(x, 88, 0, 68, 574, 708, slate)
  p.box(770, 0, 708, 1860, 750, 58, oak, 18)
  p.box(1400, 100, 766, 575, 295, 18, steel, 7)
  p.box(1655, 178, 784, 65, 51, 155, slate)
  p.box(1400, 151, 878, 575, 30, 322, ink, 9)
  p.box(1417, 181, 898, 541, 5, 286, mist)
  p.box(1410, 428, 766, 555, 148, 24, chalk, 9)
  p.box(967, 302, 766, 237, 310, 32, sage, 6, -0.13)
  p.plant(2360, 294, 766, 106)

  p.disc(1672, 1134, 0, 207, 24, slate)
  p.disc(1672, 1134, 24, 34, 396, steel)
  p.box(1390, 866, 420, 565, 536, 126, sage, 62)
  p.box(1390, 1320, 510, 565, 130, 416, mist, 54)
}

function bathroom(p: Parts) {
  // Shower tray, tiled floor, short screen, rain head and drain.
  p.box(0, 0, 0, 1440, 708, 90, steel)
  for (const x of [0, 480, 960]) {
    for (const z of [0, 354]) p.box(x, z, 90, 475, 349, 16, mist)
  }
  p.disc(710, 354, 106, 58, 6, slate)
  p.box(0, 679, 90, 805, 29, 902, 0xb1cccc, 6)
  p.box(0, 675, 992, 805, 33, 20, steel)
  p.box(262, 35, 106, 31, 32, 1044, slate)
  p.box(262, 35, 1150, 31, 257, 25, slate)
  p.disc(277, 272, 1125, 110, 25, steel)

  p.box(22, 851, 0, 392, 708, 728, oak, 10)
  p.box(0, 820, 728, 440, 770, 66, chalk, 16)
  p.box(55, 895, 794, 330, 640, 95, chalk, 38)
  p.box(77, 917, 889, 286, 596, 4, 0xe1eceb)
  p.disc(226, 1210, 893, 36, 6, steel)
  p.box(18, 1172, 794, 28, 42, 214, slate)
  p.box(18, 1172, 994, 113, 42, 24, slate)
  p.box(1260, 960, 0, 180, 475, 750, chalk, 28)
  p.box(1140, 1085, 280, 130, 220, 139, chalk)
  p.disc(1350, 1195, 750, 35, 7, steel)
  p.disc(1020, 1195, 0, 165, 308, chalk)
  p.disc(1020, 1195, 308, 238, 123, chalk)
  p.disc(1020, 1195, 431, 173, 10, mist)
  p.disc(1020, 1195, 441, 164, 14, chalk)
}

function kitchen(p: Parts) {
  // L-shaped oak base units with a pale worktop.
  for (let i = 0; i < 3; i++) {
    p.box(i * 480 + 4, 0, 0, 472, 462, 816, oak, 6)
    p.box(i * 480 + 140, 462, 712, 200, 22, 18, walnut)
  }
  for (const z of [488, 1038]) p.box(961, z + 4, 0, 479, 542, 816, linen, 6)
  p.box(0, 0, 816, 1440, 488, 68, chalk, 14)
  p.box(940, 488, 816, 500, 1100, 68, chalk, 14)
  p.box(92, 40, 884, 745, 403, 12, slate, 6)
  p.box(113, 59, 896, 703, 365, 6, mist)
  p.disc(226, 241, 902, 46, 6, steel)
  p.disc(865, 232, 884, 24, 237, slate)
  p.box(698, 217, 1106, 184, 30, 30, slate)
  p.box(988, 574, 884, 405, 930, 20, ink, 8)
  for (const z of [816, 1250]) {
    p.disc(1190, z, 904, 158, 5, steel)
    p.disc(1190, z, 909, 143, 6, slate)
    p.disc(1190, z, 915, 115, 6, ink)
  }
  p.box(0, 1096, 0, 574, 492, 1188, mist, 22)
  p.box(0, 995, 0, 574, 101, 414, steel, 15)
  p.box(0, 995, 423, 574, 101, 765, mist, 15)
  p.box(44, 974, 568, 25, 23, 483, slate)
}

function tv(p: Parts, detailed = false) {
  p.box(0, 275, 0, 310, 1500, 398, oak, 12)
  p.box(68, 781, 398, 170, 488, 21, slate)
  p.box(105, 500, 419, 80, 1050, 626, ink, 9)
  p.box(185, 517, 439, 4, 1016, 588, slate)
  if (detailed) {
    p.plant(156, 448, 398, 89)
    p.box(65, 1320, 398, 203, 275, 32, slate)
    p.box(71, 1335, 430, 197, 248, 24, linen, 4, -0.12)
  }
}

function rug(p: Parts, detailed = false) {
  p.box(830, 125, 3, 2160, 1800, 19, linen)
  for (const x of [886, 918]) p.box(x, 126, 22, 11, 1798, 3, oak)
  if (detailed) for (const z of [197, 1841]) p.box(930, z, 22, 1175, 11, 3, oak)
}

function sofa(p: Parts, detailed = false) {
  p.box(2240, 52, 0, 684, 1946, 56, walnut)
  p.box(2170, 0, 52, 825, 2050, 258, sage, 52)
  for (const z of [145, 735, 1325]) p.box(2215, z, 300, 570, 570, 156, mist, 68)
  for (const z of [0, 1905]) p.box(2170, z, 215, 825, 145, 386, sage, 58)
  p.box(2840, 145, 278, 115, 1750, 482, sage, 54)
  for (const z of [210, 1550]) p.box(2575, z, 449, 236, 293, 247, linen, 74, 0.08)
  if (detailed) p.box(2530, 934, 452, 244, 236, 177, 0xc88d69, 61, -0.11)
}

function coffee(p: Parts, base = 22) {
  for (const z of [597, 1393]) p.box(1210, z, base, 455, 70, 293 - base, walnut, 8)
  p.box(1140, 485, 293, 595, 1090, 61, oak, 28)
  p.disc(1430, 790, 354, 138, 36, linen)
  p.disc(1430, 790, 390, 108, 8, chalk)
  p.box(1325, 1120, 354, 230, 265, 27, slate)
  p.box(1345, 1130, 381, 193, 245, 24, chalk, 3, -0.09)
}

function living(p: Parts, detailed = false) {
  tv(p, detailed)
  rug(p, detailed)
  sofa(p, detailed)
  coffee(p)
}

function dining(p: Parts, t: number, fourSeats = false) {
  function chairLegs(x: number, z: number, w: number, d: number) {
    for (const u of [x + 42, x + w - 78]) {
      for (const v of [z + 42, z + d - 78]) p.box(u, v, 0, 36, 36, 429, walnut)
    }
  }
  for (const x of [t + 744, t + 2296]) p.box(x, 678, 0, 80, 694, 706, walnut, 10)
  p.box(t + 600, 575, 706, 1920, 900, 64, oak, 28)
  for (const u of [865, 1715]) {
    for (const z of [70, 1535]) {
      const x = t + u
      chairLegs(x, z, 510, 440)
      p.box(x, z, 425, 510, 440, 105, sage, 40)
      p.box(x, z + (z === 70 ? 0 : 368), 480, 510, 72, 326, mist, 32)
    }
    for (const z of [805, 1245]) {
      p.disc(t + u + 255, z, 770, 124, 15, chalk)
      p.disc(t + u + 255, z, 785, 95, 3, linen)
    }
  }
  for (const u of fourSeats ? [] : [100, 2580]) {
    chairLegs(t + u, 760, 445, 530)
    p.box(t + u, 760, 425, 445, 530, 105, sage, 40)
    p.box(t + u + (u === 100 ? 0 : 373), 760, 480, 72, 530, 326, mist, 32)
  }
  p.plant(t + 1550, 1025, 770, 130)
}

// Individual objects placed by the tracing engine. The mesh fitter handles
// the orientation and footprint, keeping vertical dimensions in millimetres.
export function buildTraceItem(p: Parts, item: FurniturePlacement, single: boolean) {
  switch (item.kind) {
    case 'bed': {
      const fabrics = [0x8faeb6, sage, 0xd0a483, 0x95aaa4]
      const throwColor = fabrics[item.room.charCodeAt(item.room.length - 1) % fabrics.length] ?? sage
      bed(p, throwColor, single)
      // Upholstered headboard seam, quilt stitching and folded blanket fringe.
      p.box(76, 49, 905, 31, 1602, 4, oak)
      for (let i = 1; i < 6; i++) p.box(812, 30 + 270 * i, 598, 796, 5, 3, 0xd9cfbe)
      for (let z = 80; z < 1640; z += 52) p.box(1580, z, 600, 39, 13, 4, throwColor)
      break
    }
    case 'wardrobe':
      p.box(10, 20, 0, 433, 1610, 84, walnut)
      p.box(0, 0, 84, 488, 1650, 1016, oak, 9)
      for (const z of [0, 550, 1100]) {
        p.box(488, z + 4, 86, 26, 542, 995, z === 550 ? 0xd4c3aa : linen, 5)
        p.box(514, z + 451, 423, 16, 19, 422, walnut)
        for (const y of [330, 650]) p.box(502, z + 8, y, 12, 534, 4, oak)
      }
      p.box(0, 0, 1100, 519, 1650, 26, 0xd8c5a9, 6)
      for (const z of [550, 1100]) p.box(12, z, 1126, 494, 6, 1, oak)
      break
    case 'lounge':
      living(p, true)
      break
    case 'tv':
      tv(p, true)
      break
    case 'rug':
      rug(p, true)
      break
    case 'sofa':
      sofa(p, true)
      break
    case 'coffee':
      coffee(p, 0)
      break
    case 'dining':
      dining(p, 0, true)
      for (const x of [1120, 1970])
        for (const z of [805, 1245]) {
          p.box(x + 156, z - 80, 770, 15, 163, 9, slate)
          p.disc(x - 168, z + 64, 770, 39, 72, 0xc5d7d5)
          p.disc(x - 168, z + 64, 842, 30, 2, steel)
        }
      break
    case 'sink':
      // Short return of the L. Match the toe kick, stone and backsplash heights.
      p.box(20, 25, 0, 1000, 445, 94, walnut)
      for (const x of [10, 524]) {
        p.box(x, 0, 94, 506, 510, 732, oak, 6)
        p.box(x + 149, 510, 752, 208, 20, 15, slate)
      }
      p.box(0, 0, 826, 1040, 550, 48, chalk, 11)
      p.box(0, 0, 874, 1040, 17, 74, linen)
      p.box(220, 91, 874, 600, 397, 13, slate, 6)
      p.box(235, 106, 887, 570, 367, 6, mist)
      p.disc(520, 319, 893, 38, 5, steel)
      p.disc(520, 56, 874, 18, 220, slate)
      p.box(504, 53, 1066, 32, 180, 28, slate, 5)
      for (const x of [852, 891, 930, 969]) p.box(x, 145, 874, 7, 271, 2, steel)
      break
    case 'cooktop':
    case 'kitchenette': {
      p.box(20, 25, 0, 1810, 445, 94, walnut)
      for (let i = 0; i < 3; i++) {
        const x = 10 + i * 610
        p.box(x, 0, 94, 602, 510, 732, i === 1 ? linen : oak, 6)
        for (const y of i === 1 ? [256, 504, 752] : [752]) {
          p.box(x + 197, 510, y, 208, 20, 15, slate)
          if (y < 752) p.box(x, 510, y + 65, 602, 2, 5, walnut)
        }
      }
      p.box(0, 0, 826, 1850, 550, 48, chalk, 11)
      p.box(0, 0, 874, 1850, 17, 74, linen)
      const centered = item.kind === 'cooktop'
      if (!centered) {
        p.box(55, 91, 874, 571, 397, 13, slate, 6)
        p.box(70, 106, 887, 541, 367, 6, mist)
        p.disc(341, 319, 893, 38, 5, steel)
        p.disc(340, 56, 874, 18, 220, slate)
        p.box(324, 53, 1066, 32, 180, 28, slate, 5)
      }
      p.box(centered ? 594 : 1205, 75, 874, centered ? 662 : 597, 412, 16, ink, 7)
      for (const x of centered ? [1850 * 0.41, 1850 * 0.59] : [1353, 1653]) {
        p.disc(x, 263, 890, 122, 5, steel)
        p.disc(x, 263, 895, 110, 6, ink)
        p.disc(x, 263, 901, 57, 3, slate)
      }
      p.box(centered ? 184 : 782, 165, 874, 264, 304, 20, oak, 8, -0.13)
      break
    }
    case 'toilet':
      p.box(0, 0, 0, 189, 430, 716, chalk, 46)
      p.box(174, 61, 242, 316, 308, 181, chalk, 40)
      p.disc(97, 215, 716, 35, 7, steel)
      p.disc(478, 215, 0, 161, 303, chalk)
      p.disc(504, 215, 303, 215, 125, chalk)
      p.disc(504, 215, 428, 164, 8, mist)
      p.disc(504, 215, 436, 155, 15, chalk)
      break
    case 'vanity':
      p.box(33, 0, 0, 634, 360, 117, walnut)
      for (const y of [117, 414]) {
        p.box(12, 0, y, 676, 423, 290, oak, 8)
        p.box(251, 423, y + 201, 198, 18, 16, slate)
      }
      p.box(0, 0, 704, 700, 460, 60, chalk, 14)
      p.box(70, 92, 764, 560, 318, 95, chalk, 38)
      p.box(94, 116, 859, 512, 270, 6, 0xdcebea)
      p.disc(350, 236, 865, 29, 5, steel)
      p.disc(350, 54, 764, 18, 204, slate)
      p.box(334, 46, 940, 32, 138, 28, slate, 5)
      break
    default:
      return false
  }
  return true
}

export function buildFurniture(p: Parts, item: FurniturePlacement): void {
  switch (item.kind) {
    case 'bedroom':
      bedroom(p, item.room)
      break
    case 'study':
      study(p)
      break
    case 'bathroom':
      bathroom(p)
      break
    case 'kitchen':
      kitchen(p)
      break
    case 'living':
      living(p)
      dining(p, item.table)
      break
  }
}
