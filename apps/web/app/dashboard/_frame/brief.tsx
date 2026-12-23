/** An act's words, fewer on a phone where a row of acts would otherwise break; read aloud as shown. */
export function Brief({ label, brief }: { label: string; brief?: string | undefined }) {
  if (!brief) return label;
  return (
    <>
      <span className="md:hidden">{brief}</span>
      <span className="max-md:hidden">{label}</span>
    </>
  );
}
