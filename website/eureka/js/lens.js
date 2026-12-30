// Where a photograph and its lens go on the screen. Plain arithmetic, apart
// from the 3D code, so that scripts/check-photographs.mjs can test it.
const WHOLE = [0, 0, 1, 1];

/** Keep one album entry even when the survey calls for a different place to stand. */
export function cameraFor(view, year) {
  const lens = view.cameras?.[year];
  return lens ? { ...view, ...lens } : view;
}

/** The largest rectangle for the print that fits the room, in the scan's own proportions. */
export function fitPrint({ size: [width, height], print: [, , w, h] = WHOLE }, room) {
  const ratio = width * w / (height * h), across = Math.min(room.width, room.height * ratio), down = across / ratio;
  return { left: room.left + (room.width - across) / 2, top: room.top + (room.height - down) / 2, width: across, height: down };
}

/**
 * The lens for a whole screen whose `rect` shows what the photograph shows:
 * its focal length in screen heights, and the optical centre as a fraction of
 * the screen. `fov` covers the height of the scan, and `center` and `shift`
 * place the optical centre on it. A crop or a mount therefore moves the whole
 * picture and never bends it, and the town carries on past the edges.
 */
export function lensOn(view, rect, screen) {
  const [width, height] = view.size, [u, v, , h] = view.print || WHOLE, scale = rect.height / (height * h);
  return {
    focal: height * scale / 2 / Math.tan(view.fov * Math.PI / 360) / screen.height,
    cx: (rect.left + ((view.center ?? .5) - u) * width * scale) / screen.width,
    cy: (rect.top + (view.shift - v) * height * scale) / screen.height,
  };
}

/** Which way the middle of the print lies, as the visitor's own turn and tilt. A lens can be shifted well off its axis. */
export function aim(view) {
  const [width, height] = view.size, [u, v, w, h] = view.print || WHOLE, k = 2 * Math.tan(view.fov * Math.PI / 360) / height;
  return {
    yaw: -view.bearing * Math.PI / 180 - Math.atan((u + w / 2 - (view.center ?? .5)) * width * k),
    look: view.pitch * Math.PI / 180 + Math.atan((view.shift - v - h / 2) * height * k),
  };
}
