/** The picture is in, whatever came before. */
export const markIn = (img: HTMLImageElement) => {
  delete img.dataset.failed;
  img.dataset.loaded = "";
};

/** The picture did not come: settled as well as failed, so what waited on it shows. */
export const markFailed = (img: HTMLImageElement) => {
  img.dataset.failed = "";
  img.dataset.loaded = "";
};

/**
 * A picture the browser had before the page woke, settled as it mounts, since its load was over
 * before anything listened. Complete with no pixels says nothing: it is a picture that failed
 * before the page woke, or, in Safari 27, a lazy one whose width is not yet known and which has not
 * been asked for, whose `decode` refuses just as a failed one's does. Marking that one failed hid
 * it, and a lazy picture that is hidden is never fetched. So its address is set again, and its own
 * load or error says which it was.
 */
export function settleMounted(
  img: HTMLImageElement | null,
  shown: (img: HTMLImageElement) => void,
) {
  if (!img?.complete || "loaded" in img.dataset) return;
  if (img.naturalWidth > 0) return shown(img);
  const { src } = img;
  img.src = src;
}
