export interface Plant {
  slug: string;
  name: string;
  light: string;
  petSafe: boolean;
  price: number;
  text: string;
}

export const plants: Plant[] = [
  {
    slug: "snake-plant",
    name: "Snake plant",
    light: "Any light",
    petSafe: false,
    price: 24,
    text: "Water it once a month and forget about it the rest of the time.",
  },
  {
    slug: "spider-plant",
    name: "Spider plant",
    light: "Bright, no direct sun",
    petSafe: true,
    price: 12,
    text: "It makes small plants on long stems. Cut them off, pot them and give them away.",
  },
  {
    slug: "cast-iron-plant",
    name: "Cast iron plant",
    light: "Shade",
    petSafe: true,
    price: 32,
    text: "It grows slowly, and it copes with a dark hall better than anything else we sell.",
  },
  {
    slug: "pothos",
    name: "Pothos",
    light: "Any light",
    petSafe: false,
    price: 15,
    text: "It hangs down from a shelf and droops when it is thirsty, so you always know.",
  },
  {
    slug: "ponytail-palm",
    name: "Ponytail palm",
    light: "Full sun",
    petSafe: true,
    price: 28,
    text: "It keeps water in its thick foot. Let the soil dry out fully before you water it again.",
  },
];
