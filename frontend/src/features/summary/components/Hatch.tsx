/**
 * The expense's texture: diagonal stripes in its color. Income and expense are green and red,
 * which some colorblind people cannot tell apart, so expense also carries this pattern.
 */
export function Hatch({ id }: { id: string }) {
  return (
    <pattern
      id={id}
      width="5"
      height="5"
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <rect width="5" height="5" className="fill-expense/35" />
      <rect width="2.5" height="5" className="fill-expense" />
    </pattern>
  );
}
