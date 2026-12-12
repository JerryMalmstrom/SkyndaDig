// Alla balanseringsvärden på ett ställe. Tider i sekunder, avstånd i meter.
export const CONFIG = {
  roundSeconds: 90,
  maxDt: 0.1,
  player: {
    radius: 0.35,
    speed: 4,
    walkFactor: 0.5,
    walkThreshold: 0.6,
    interactRange: 1.2,
    exitRange: 0.9,
  },
  tasks: {
    undress: 4,
    packTrunk: 2,
    towel: 1,
    shower: 8,
    dryWithTowel: 2,
    dryWithoutTowel: 6,
    dress: 4,
    grabBag: 1,
  },
  showers: {
    count: 3,
    initialBusyMin: 2,
    initialBusyMax: 3,
    initialTimeMin: 5,
    initialTimeMax: 20,
    freeGrace: 3,
    npcTakeRate: 0.1,
    npcTimeMin: 8,
    npcTimeMax: 15,
    coldChance: 0.4,
    coldPause: 2,
    // Andel av duschen (0–1) där vattnet tidigast och senast blir kallt.
    coldAtMin: 0.3,
    coldAtMax: 0.7,
  },
  sock: { searchSeconds: 1 },
  // Momenten: det man gör medan GÖR-knappen hålls in.
  minigames: {
    undressPresses: 12,
    dryPressesWithTowel: 8,
    dryPressesWithoutTowel: 20,
    // Pricka. zoneWidth är det gröna fältets andel av mätaren, mitt på.
    timing: { sweepSeconds: 0.8, zoneWidth: 0.3, hits: 3, missBlock: 0.4 },
    // Lagom varmt. Farterna är andel av mätaren per sekund.
    balance: { zoneWidth: 0.4, seconds: 6, driftSpeed: 0.28, steerSpeed: 0.6, driftMin: 0.6, driftMax: 1.6 },
    // Rätt ordning.
    sequence: { rows: 3, length: 3 },
  },
  parent: {
    visits: 2,
    earliest: 10,
    latest: 70,
    minGap: 25,
    warning: 2,
    stay: 8,
    stun: 3,
    // 9 m · sin 33° = 4,90 m, så synfältet håller sig innanför väggarna (z = ±5).
    coneHalfAngleDeg: 33,
    coneRange: 9,
    // Den som står så här nära föräldern syns alltid, oavsett riktning.
    closeRange: 1.2,
  },
  chatty: {
    visits: 2,
    earliest: 15,
    latest: 75,
    minGap: 20,
    speedFactor: 0.7,
    catchRange: 1,
    stun: 3,
    giveUpAfter: 10,
  },
  puddles: {
    min: 3,
    max: 5,
    radius: 0.6,
    minSpacing: 1.3,
    slipSeconds: 1.5,
    immuneAfter: 1,
  },
  scoring: {
    perSecond: 10,
    towelBonus: 100,
    noSlipBonus: 100,
    noParentBonus: 100,
    twoStarSeconds: 15,
    threeStarSeconds: 30,
  },
} as const;
