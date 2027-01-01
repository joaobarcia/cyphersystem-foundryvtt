/**
 * The portraits in icons/portraits/ that players can choose for their character. See ReadMe.md for the sources and licenses.
 */

const PORTRAITS = [
  {file: "traveler", title: "Portrait of an Arab", artist: "Konstantin Makovsky"},
  {file: "gentleman", title: "George Griffin Stonestreet", artist: "Thomas Lawrence"},
  {file: "cavalier", title: "Portrait of a Man", artist: "Johannes Verspronck"},
  {file: "monk", title: "Portrait of a Monk in Prayer", artist: "Unknown artist"},
  {file: "wild-man", title: "Ivan Shishkin", artist: "Ilya Repin"},
  {file: "artist", title: "Self-Portrait", artist: "Ilya Repin"},
  {file: "merchant", title: "Arab in a Turban", artist: "Konstantin Makovsky"},
  {file: "nomad", title: "Bedouin", artist: "Konstantin Makovsky"},
  {file: "cossack", title: "Cossack", artist: "Konstantin Makovsky"},
  {file: "preacher", title: "The Catholic Preacher", artist: "Konstantin Makovsky"},
  {file: "lady", title: "Portrait of a Lady", artist: "Konstantin Makovsky"},
  {file: "princess", title: "Princess Zinaida Yusupova", artist: "Konstantin Makovsky"},
  {file: "sorceress", title: "The Crystal Ball", artist: "John William Waterhouse"},
  {file: "knight", title: "Guard", artist: "Viktor Vasnetsov"},
  {file: "squire", title: "Tristan and Isolde with the Potion", artist: "John William Waterhouse"},
  {file: "pirate", title: "The Buccaneer", artist: "Howard Pyle"},
  {file: "jester", title: "Touchstone, the Jester", artist: "John William Waterhouse"},
  {file: "queen", title: "Cleopatra", artist: "John William Waterhouse"},
  {file: "enchantress", title: "Circe Offering the Cup to Odysseus", artist: "John William Waterhouse"},
  {file: "musician", title: "Sophie Menter", artist: "Ilya Repin"},
  {file: "welder", title: "Welder", artist: "Alfred T. Palmer"},
  {file: "pilot", title: "Army Test Pilot", artist: "Alfred T. Palmer"}
];

export const portraits = PORTRAITS.map(({file, title, artist}) => ({
  path: `systems/cyphersystem/icons/portraits/${file}.webp`,
  title: `${title}, ${artist}`
}));
