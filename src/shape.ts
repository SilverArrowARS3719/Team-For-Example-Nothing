/** Storybook proportions: a big head on shorter legs. Everything below the hip is squashed to fit. */
export const HIP = 0.87, LEG = 0.84, KNEE = HIP - (HIP - 0.47) * LEG
export const SHAPE = { drop: HIP * (1 - LEG), hip: HIP, knee: KNEE, head: 1.46 }
