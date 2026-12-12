/** A point in the window. */
export interface Point {
  x: number;
  y: number;
}

/** A box in the window, as `getBoundingClientRect` gives one. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Which side of the line from `a` to `b` a point lies on, by its sign. */
const side = (p: Point, a: Point, b: Point) =>
  (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/** Whether a point is in a triangle or on its rim, whichever way the corners wind. */
const inTriangle = (p: Point, a: Point, b: Point, c: Point) => {
  const sides = [side(p, a, b), side(p, b, c), side(p, c, a)];
  return !(sides.some((s) => s < 0) && sides.some((s) => s > 0));
};

/**
 * Whether a pointer that set out from `from` is still on its way to a box: in the box grown by
 * `slack`, or in the stretch between that and where it set out. What floats beside the thing
 * hovered is reached across whatever lies between, so that ground must not count as leaving for
 * something else.
 */
export function onTheWay(at: Point, from: Point, box: Box, slack: number): boolean {
  const left = box.left - slack;
  const right = box.right + slack;
  const top = box.top - slack;
  const bottom = box.bottom + slack;
  if (at.x >= left && at.x <= right && at.y >= top && at.y <= bottom) return true;
  // Past both the box and the start is beyond the stretch, which also settles a start in line
  // with one of the box's sides, where a triangle is flat.
  if (
    at.x < Math.min(left, from.x) ||
    at.x > Math.max(right, from.x) ||
    at.y < Math.min(top, from.y) ||
    at.y > Math.max(bottom, from.y)
  )
    return false;
  const corners: Point[] = [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
  return corners.some((corner, i) => {
    const next = corners[(i + 1) % corners.length] as Point;
    return inTriangle(at, from, corner, next);
  });
}
