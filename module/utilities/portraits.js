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

// The gallery shows them in this order. In each section, strong ones come first, and similar faces, colors, and roles are apart.
// Paintings have the name of their file. Photos have their number on Pexels, and the square with the portrait when the photo is
// 1600 pixels wide.
const PORTRAITS = [
  {id: 36846148, x: 490, y: 530, size: 820, title: "Huntress", artist: "Riedelmax", tags: ["fantasy"]},
  {id: 36745391, x: 540, y: 790, size: 660, title: "Detective", artist: "Iban Lopez Luna", tags: ["modern"]},
  {id: 7662473, x: 770, y: 140, size: 480, title: "Starpilot", artist: "Mikhail Nilov", tags: ["scienceFiction"]},
  {id: 41275498, x: 580, y: 430, size: 880, title: "Archmage", artist: "Syazani Zahari", tags: ["fantasy"]},
  {id: 30722678, x: 130, y: 190, size: 1340, title: "Doctor", artist: "creative photographer", tags: ["modern"]},
  {id: 38386093, x: 250, y: 330, size: 980, title: "Rogue", artist: "Ahmet Mert", tags: ["fantasy"]},
  {id: 17674653, x: 330, y: 120, size: 1050, title: "Soldier", artist: "GMB VISUALS", tags: ["scienceFiction"]},
  {id: 16342010, x: 90, y: 400, size: 1200, title: "Bard", artist: "Arian Fernandez", tags: ["fantasy"]},
  {id: 13466263, x: 130, y: 70, size: 1100, title: "Firefighter", artist: "Atlantic Ambience", tags: ["modern"]},
  {id: 27944996, x: 460, y: 0, size: 900, title: "Cyborg", artist: "jiang hua", tags: ["scienceFiction"]},
  {file: "sorceress", title: "The Crystal Ball", artist: "John William Waterhouse", tags: ["fantasy"]},
  {file: "lady", title: "Portrait of a Lady", artist: "Konstantin Makovsky", tags: ["modern"]},
  {id: 14017468, x: 480, y: 310, size: 720, title: "Goblin", artist: "Christina Petsos", tags: ["fantasy"]},
  {id: 8108427, x: 560, y: 0, size: 900, title: "Mercenary", artist: "Mikhail Nilov", tags: ["scienceFiction"]},
  {id: 29426270, x: 380, y: 240, size: 880, title: "Warrior", artist: "Omar Tapia", tags: ["fantasy"]},
  {id: 381843, x: 400, y: 570, size: 1160, title: "Journalist", artist: "Mustafa Husnii", tags: ["modern"]},
  {id: 7180666, x: 53, y: 80, size: 1493, title: "Alien", artist: "cottonbro studio", tags: ["scienceFiction"]},
  {id: 6531724, x: 425, y: 45, size: 450, title: "Agent", artist: "cottonbro studio", tags: ["modern", "scienceFiction"]},
  {id: 18121475, x: 130, y: 130, size: 1470, title: "Punk", artist: "Peter Holmboe", tags: ["modern"]},
  {id: 33752546, x: 355, y: 880, size: 690, title: "Monk", artist: "Deddy Lynn", tags: ["fantasy", "modern"]},
  {id: 36275690, x: 515, y: 165, size: 490, title: "Elf", artist: "Fran Tobi Nagashi", tags: ["fantasy"]},
  {file: "knight", title: "Guard", artist: "Viktor Vasnetsov", tags: ["fantasy"]},
  {id: 30279985, x: 640, y: 30, size: 580, title: "Druid", artist: "Lucas Pezeta", tags: ["fantasy"]},
  {id: 31971484, x: 20, y: 290, size: 1380, title: "Samurai", artist: "James Bat Barrera", tags: ["scienceFiction"]},
  {id: 10068852, x: 520, y: 115, size: 660, title: "Viking", artist: "Fernando Cortés", tags: ["fantasy"]},
  {file: "merchant", title: "Arab in a Turban", artist: "Konstantin Makovsky", tags: ["fantasy"]},
  {id: 19316898, x: 265, y: 170, size: 1120, title: "Android", artist: "EZA HELDER NGAM", tags: ["scienceFiction"]},
  {id: 7714752, x: 590, y: 70, size: 895, title: "Police Officer", artist: "Kindel Media", tags: ["modern"]},
  {id: 30328716, x: 390, y: 60, size: 1170, title: "Trickster", artist: "Martin.que", tags: ["fantasy"]},
  {file: "artist", title: "Self-Portrait", artist: "Ilya Repin", tags: ["modern"]},
  {id: 20893105, x: 630, y: 40, size: 800, title: "Veteran", artist: "Anya Juárez Tenorio", tags: ["fantasy"]},
  {id: 27581190, x: 360, y: 220, size: 780, title: "Shaman", artist: "Alex Urezkov", tags: ["fantasy"]},
  {id: 6151982, x: 120, y: 140, size: 1480, title: "Diplomat", artist: "Gifty Dzenyo", tags: ["modern"]},
  {id: 8439003, x: 590, y: 300, size: 980, title: "Scientist", artist: "Pavel Danilyuk", tags: ["modern", "scienceFiction"]},
  {id: 20468723, x: 340, y: 90, size: 1210, title: "Operative", artist: "Rob Ruth", tags: ["scienceFiction"]},
  {file: "pirate", title: "The Buccaneer", artist: "Howard Pyle", tags: ["fantasy"]},
  {id: 34150174, x: 70, y: 120, size: 1530, title: "Seer", artist: "Moisés Fonseca", tags: ["fantasy"]},
  {id: 17709922, x: 540, y: 590, size: 560, title: "Champion", artist: "Andrea Mosti", tags: ["fantasy"]},
  {id: 1189428, x: 380, y: 10, size: 760, title: "Rapper", artist: "spotlight karlito", tags: ["modern"]},
  {file: "queen", title: "Cleopatra", artist: "John William Waterhouse", tags: ["fantasy"]},
  {file: "musician", title: "Sophie Menter", artist: "Ilya Repin", tags: ["modern"]},
  {id: 15324248, x: 370, y: 350, size: 1180, title: "Engineer", artist: "Recep Fatih KAYA", tags: ["modern", "scienceFiction"]},
  {id: 30572593, x: 0, y: 160, size: 1600, title: "Raider", artist: "Anya Juárez Tenorio", tags: ["scienceFiction"]},
  {id: 33006401, x: 345, y: 150, size: 620, title: "Wizard", artist: "Aj Collins Artistry", tags: ["fantasy"]},
  {id: 8877104, x: 700, y: 80, size: 560, title: "Researcher", artist: "cottonbro studio", tags: ["scienceFiction"]},
  {file: "nomad", title: "Bedouin", artist: "Konstantin Makovsky", tags: ["fantasy"]},
  {id: 30812828, x: 173, y: 0, size: 1280, title: "Fey", artist: "Cris Ramos", tags: ["fantasy"]},
  {id: 35462651, x: 350, y: 90, size: 1000, title: "Enforcer", artist: "Deddy Lynn", tags: ["scienceFiction"]},
  {id: 6203471, x: 358, y: 800, size: 768, title: "Vigilante", artist: "cottonbro studio", tags: ["modern"]},
  {id: 19159910, x: 590, y: 150, size: 780, title: "Jarl", artist: "Breizh Clichés", tags: ["fantasy"]},
  {id: 8107817, x: 80, y: 140, size: 1440, title: "Smuggler", artist: "Mikhail Nilov", tags: ["scienceFiction"]},
  {file: "squire", title: "Tristan and Isolde with the Potion", artist: "John William Waterhouse", tags: ["fantasy"]},
  {file: "wild-man", title: "Ivan Shishkin", artist: "Ilya Repin", tags: ["modern"]},
  {id: 6582763, x: 220, y: 520, size: 1040, title: "Pilgrim", artist: "Teddy tavan", tags: ["fantasy"]},
  {id: 7661458, x: 320, y: 53, size: 1147, title: "Astronaut", artist: "Mikhail Nilov", tags: ["scienceFiction"]},
  {id: 5514883, x: 80, y: 120, size: 1280, title: "Mystic", artist: "Ivan S", tags: ["modern"]},
  {id: 35248220, x: 330, y: 240, size: 920, title: "Chieftain", artist: "Ahmet Mert", tags: ["fantasy"]},
  {file: "jester", title: "Touchstone, the Jester", artist: "John William Waterhouse", tags: ["fantasy"]},
  {id: 8355223, x: 460, y: 570, size: 820, title: "Scholar", artist: "Henri Mathieu-Saint-Laurent", tags: ["modern", "scienceFiction"]},
  {id: 30812871, x: 80, y: 0, size: 1360, title: "Warlord", artist: "Cris Ramos", tags: ["fantasy"]},
  {id: 4888457, x: 144, y: 208, size: 1280, title: "Survivor", artist: "cottonbro studio", tags: ["scienceFiction"]},
  {file: "preacher", title: "The Catholic Preacher", artist: "Konstantin Makovsky", tags: ["modern"]},
  {file: "traveler", title: "Portrait of an Arab", artist: "Konstantin Makovsky", tags: ["fantasy"]}
];

const SAVED_SIZE = 400;
const THUMBNAIL_SIZE = 280;

export const portraits = PORTRAITS.map(({id, file, title, artist, tags}) => id
  ? {photo: id, title: `${title}, ${artist} (Pexels)`, tags}
  : {path: `systems/cyphersystem/icons/portraits/${file}.webp`, title: `${title}, ${artist} (Wikimedia)`, tags});

// Photos that are already saved still belong to their portrait in the gallery
export function isPortrait({photo, path}, img) {
  return photo ? !!img?.includes(`/pexels-${photo}.`) : path == img;
}

async function paintPhoto(id, size, width) {
  // Players send the number to the GM, so only the photos of the list are allowed
  const photo = id && PORTRAITS.find(photo => photo.id === id);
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
