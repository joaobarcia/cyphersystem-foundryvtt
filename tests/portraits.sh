#!/bin/bash
# The portraits of the example characters. They are photos from Pexels, which may not be passed on as separate files, so they
# are only on your computer. Run by the other scripts with the folder in PORTRAITS. Downloads only what isn't there yet.
set -eu
: "${PORTRAITS:?Set PORTRAITS to the folder for the portraits}"
mkdir -p "$PORTRAITS"

# Name, number of the photo on Pexels, and the part of it at a width of 1600
portrait() {
  [ ! -s "$PORTRAITS/$1.webp" ] || return 0
  echo "Downloading the portrait \"$1\" from Pexels"
  local photo="$PORTRAITS/$1.part"
  if curl -sSfL --max-time 30 -o "$photo" "https://images.pexels.com/photos/$2/pexels-photo-$2.jpeg?auto=compress&cs=tinysrgb&w=1600" \
    && convert "$photo" -crop "$3" +repage -resize 400x400 -strip -quality 84 "webp:$photo.webp"; then
    mv "$photo.webp" "$PORTRAITS/$1.webp"
    rm "$photo"
  else
    rm -f "$photo" "$photo.webp"
    echo "The portrait \"$1\" is missing in $PORTRAITS and could not be downloaded." >&2
    return 1
  fi
}

# Only the names that are given, or all
[ $# -gt 0 ] || set -- barbarian vigilante starpilot survivor
for name in "$@"; do
  case "$name" in
    barbarian) portrait "$name" 29426270 880x880+380+240 ;;
    vigilante) portrait "$name" 6203471 768x768+358+800 ;;
    starpilot) portrait "$name" 7180656 1024x1024+368+304 ;;
    survivor) portrait "$name" 4888457 1280x1280+144+208 ;;
    *) echo "There is no portrait \"$name\"." >&2; exit 1 ;;
  esac
done
