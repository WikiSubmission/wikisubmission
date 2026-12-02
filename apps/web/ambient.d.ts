// The ambient types the app needs, kept in the repository. Next generates `next-env.d.ts` with
// these (it declares what `import logo from "x.png"` returns) but the file is not tracked, since
// Next rewrites it between its dev and build paths on every run, so a fresh checkout, which is
// what CI is, has nothing without this one. Both files reference the same types, so having both
// is harmless.
/// <reference types="next" />
/// <reference types="next/image-types/global" />
