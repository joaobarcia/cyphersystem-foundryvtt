/**
 * The portraits that players can choose for their character. See ReadMe.md for the sources and licenses.
 * The paintings are in icons/portraits/. The photos are on Pexels, because its license doesn't allow the system to include them.
 * They are cropped and painted in the browser. A chosen photo is saved in the folder of the world.
 */

import {paintCanvas} from "./paint-filter.js";

export const PORTRAIT_TAGS = {
  fantasy: "CYPHERSYSTEM.Builder.PortraitsFantasy",
  modern: "CYPHERSYSTEM.Builder.PortraitsModern",
  scienceFiction: "CYPHERSYSTEM.Builder.PortraitsScienceFiction"
};

const PORTRAITS = [
  {file: "traveler", title: "Portrait of an Arab", artist: "Konstantin Makovsky", tags: ["fantasy"]},
  {file: "gentleman", title: "George Griffin Stonestreet", artist: "Thomas Lawrence", tags: ["fantasy", "modern"]},
  {file: "cavalier", title: "Portrait of a Man", artist: "Johannes Verspronck", tags: ["fantasy"]},
  {file: "monk", title: "Portrait of a Monk in Prayer", artist: "Unknown artist", tags: ["fantasy"]},
  {file: "wild-man", title: "Ivan Shishkin", artist: "Ilya Repin", tags: ["fantasy"]},
  {file: "artist", title: "Self-Portrait", artist: "Ilya Repin", tags: ["modern"]},
  {file: "merchant", title: "Arab in a Turban", artist: "Konstantin Makovsky", tags: ["fantasy"]},
  {file: "nomad", title: "Bedouin", artist: "Konstantin Makovsky", tags: ["fantasy"]},
  {file: "cossack", title: "Cossack", artist: "Konstantin Makovsky", tags: ["fantasy"]},
  {file: "preacher", title: "The Catholic Preacher", artist: "Konstantin Makovsky", tags: ["modern"]},
  {file: "lady", title: "Portrait of a Lady", artist: "Konstantin Makovsky", tags: ["fantasy", "modern"]},
  {file: "princess", title: "Princess Zinaida Yusupova", artist: "Konstantin Makovsky", tags: ["fantasy"]},
  {file: "sorceress", title: "The Crystal Ball", artist: "John William Waterhouse", tags: ["fantasy"]},
  {file: "knight", title: "Guard", artist: "Viktor Vasnetsov", tags: ["fantasy"]},
  {file: "squire", title: "Tristan and Isolde with the Potion", artist: "John William Waterhouse", tags: ["fantasy"]},
  {file: "pirate", title: "The Buccaneer", artist: "Howard Pyle", tags: ["fantasy"]},
  {file: "jester", title: "Touchstone, the Jester", artist: "John William Waterhouse", tags: ["fantasy"]},
  {file: "queen", title: "Cleopatra", artist: "John William Waterhouse", tags: ["fantasy"]},
  {file: "enchantress", title: "Circe Offering the Cup to Odysseus", artist: "John William Waterhouse", tags: ["fantasy"]},
  {file: "musician", title: "Sophie Menter", artist: "Ilya Repin", tags: ["modern"]},
  {file: "welder", title: "Welder", artist: "Alfred T. Palmer", tags: ["modern", "scienceFiction"]},
  {file: "pilot", title: "Army Test Pilot", artist: "Alfred T. Palmer", tags: ["modern"]}
];

// Number of the photo on Pexels, and the square with the portrait when the photo is 1600 pixels wide
const PHOTOS = [
  {id: 29426270, x: 380, y: 240, size: 880, title: "Warrior", artist: "Omar Tapia", tags: ["fantasy"]},
  {id: 6203471, x: 358, y: 800, size: 768, title: "Vigilante", artist: "cottonbro studio", tags: ["modern"]},
  {id: 7661458, x: 320, y: 53, size: 1147, title: "Astronaut", artist: "Mikhail Nilov", tags: ["scienceFiction"]},
  {id: 7180666, x: 53, y: 80, size: 1493, title: "Alien", artist: "cottonbro studio", tags: ["scienceFiction"]},
  {id: 4888457, x: 144, y: 208, size: 1280, title: "Survivor", artist: "cottonbro studio", tags: ["modern", "scienceFiction"]},
  {id: 4904556, x: 180, y: 560, size: 920, title: "Scavenger", artist: "cottonbro studio", tags: ["scienceFiction"]},
  {id: 8108427, x: 560, y: 0, size: 900, title: "Mercenary", artist: "Mikhail Nilov", tags: ["scienceFiction"]},
  {id: 27944996, x: 460, y: 0, size: 900, title: "Cyborg", artist: "jiang hua", tags: ["scienceFiction"]},
  {id: 8108367, x: 300, y: 460, size: 920, title: "Hacker", artist: "Mikhail Nilov", tags: ["scienceFiction"]},
  {id: 8108388, x: 200, y: 0, size: 1200, title: "Soldier", artist: "Mikhail Nilov", tags: ["scienceFiction"]},
  {id: 30572593, x: 0, y: 160, size: 1600, title: "Raider", artist: "Anya Juárez Tenorio", tags: ["scienceFiction"]},
  {id: 8107817, x: 80, y: 140, size: 1440, title: "Smuggler", artist: "Mikhail Nilov", tags: ["scienceFiction"]},
  {id: 6582763, x: 220, y: 520, size: 1040, title: "Pilgrim", artist: "Teddy tavan", tags: ["fantasy"]},
  {id: 6151982, x: 120, y: 140, size: 1480, title: "Diplomat", artist: "Gifty Dzenyo", tags: ["modern"]},
  {id: 4757976, x: 200, y: 520, size: 1320, title: "Druid", artist: "Maksim Goncharenok", tags: ["fantasy", "modern"]},
  {id: 5330469, x: 340, y: 100, size: 1160, title: "Professor", artist: "Moe Magners", tags: ["modern"]},
  {id: 5273717, x: 40, y: 160, size: 1400, title: "Executive", artist: "Monstera Production", tags: ["modern"]},
  {id: 5514883, x: 80, y: 120, size: 1280, title: "Mystic", artist: "Ivan S", tags: ["modern"]},
  {id: 10494327, x: 230, y: 102, size: 1120, title: "Elf", artist: "Vika Glitter", tags: ["fantasy"]},
  {id: 18305605, x: 186, y: 326, size: 1216, title: "Demon", artist: "Miguel González", tags: ["fantasy"]},
  {id: 36275685, x: 294, y: 205, size: 960, title: "Dark Elf", artist: "Fran Tobi Nagashi", tags: ["fantasy"]},
  {id: 10848365, x: 179, y: 166, size: 1280, title: "Warlock", artist: "SLAYTINA", tags: ["fantasy"]},
  {id: 40627831, x: 608, y: 518, size: 832, title: "Ranger", artist: "Ahmet Mert", tags: ["fantasy"]},
  {id: 30486248, x: 320, y: 205, size: 960, title: "Ice Witch", artist: "Ahmet Mert", tags: ["fantasy"]},
  {id: 8984030, x: 300, y: 64, size: 1152, title: "Inventor", artist: "Vika Glitter", tags: ["fantasy"]},
  {id: 30812828, x: 173, y: 0, size: 1280, title: "Fey", artist: "Cris Ramos", tags: ["fantasy"]}
];
const SAVED_SIZE = 400;
const THUMBNAIL_SIZE = 280;

export const portraits = [
  ...PHOTOS.map(({id, title, artist, tags}) => ({photo: id, title: `${title}, ${artist} (Pexels)`, tags})),
  ...PORTRAITS.map(({file, title, artist, tags}) => ({
    path: `systems/cyphersystem/icons/portraits/${file}.webp`,
    title: `${title}, ${artist} (Wikimedia)`,
    tags
  }))
];

// Photos that are already saved still belong to their portrait in the gallery
export function isPortrait({photo, path}, img) {
  return photo ? !!img?.includes(`/pexels-${photo}.`) : path == img;
}

async function paintPhoto(id, size, width) {
  // Players send the number to the GM, so only the photos of the list are allowed
  const photo = PHOTOS.find(photo => photo.id === id);
  if (!photo) throw new Error(`There is no portrait ${id}`);
  const response = await fetch(`https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${width}`);
  if (!response.ok) throw new Error(`Pexels answered with ${response.status}`);
  const picture = await createImageBitmap(await response.blob());
  const canvas = Object.assign(document.createElement("canvas"), {width: size, height: size});
  const context = canvas.getContext("2d", {willReadFrequently: true});
  context.imageSmoothingQuality = "high";
  const [x, y, side] = [photo.x, photo.y, photo.size].map(value => value * picture.width / 1600);
  context.drawImage(picture, x, y, side, side, 0, 0, size, size);
  picture.close();
  // Painting takes a moment, so Foundry can react between two photos
  await new Promise(resolve => setTimeout(resolve));
  paintCanvas(canvas);
  return new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.85));
}

const thumbnails = new Map();

export function photoThumbnail(id) {
  if (!thumbnails.has(id)) {
    const thumbnail = paintPhoto(id, THUMBNAIL_SIZE, 800).then(blob => URL.createObjectURL(blob));
    thumbnail.catch(() => thumbnails.delete(id));
    thumbnails.set(id, thumbnail);
  }
  return thumbnails.get(id);
}

async function uploadPhoto(id) {
  const blob = await paintPhoto(id, SAVED_SIZE, 1600);
  // The same photo always has the same name, so the world doesn't collect copies
  const file = new File([blob], `pexels-${id}.${blob.type.split("/")[1]}`, {type: blob.type});
  const result = await foundry.applications.apps.FilePicker.implementation.upload("data", `worlds/${game.world.id}`, file, {}, {notify: false});
  return result?.path;
}

// Most players can't upload files, so the GM's browser does it for them. The result is the path, or nothing if it isn't possible.
export async function savePhoto(id) {
  try {
    if (game.user.can("FILES_UPLOAD")) return await uploadPhoto(id);
    return await game.users.activeGM?.query("cyphersystem.savePhoto", {id}, {timeout: 30000});
  } catch (error) {
    console.error(error);
  }
}

export function registerPortraitQuery() {
  CONFIG.queries["cyphersystem.savePhoto"] = ({id}) => uploadPhoto(id);
}
